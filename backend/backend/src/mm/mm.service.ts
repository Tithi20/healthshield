import {
  Injectable,
  Inject,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import Database from 'better-sqlite3';
import { v4 as uuidv4 } from 'uuid';
import { LlmService } from '../llm/llm.services';
import { NotificationService } from '../notifications/notification.service';
import { MmDecisionDto } from './dto/mm-decision.dto';
import { UnderwritingService } from '../underwriting/underwriting.service';

@Injectable()
export class MmService {
  constructor(
    @Inject('DATABASE') private readonly db: Database.Database,
    private readonly llmService: LlmService,
    private readonly notificationService: NotificationService,
    private readonly underwritingService: UnderwritingService,
  ) {}

  // ═══════════════════════════════════════════════════════════════════════
  // GET /api/v1/mm/dashboard-stats
  // ═══════════════════════════════════════════════════════════════════════
  getDashboardStats(mmUserId: string) {
    const totalEscalated = this.db
      .prepare(
        `SELECT COUNT(*) as count FROM pm_decisions WHERE decision = 'escalated'`,
      )
      .get() as any;

    const pendingFinal = this.db
      .prepare(
        `SELECT COUNT(*) as count FROM applications WHERE status IN ('escalated', 'pm_approved')`,
      )
      .get() as any;

    const finalApprovals = this.db
      .prepare(
        `SELECT COUNT(*) as count FROM mm_decisions WHERE mm_user_id = ? AND decision = 'approved'`,
      )
      .get(mmUserId) as any;

    const finalRejections = this.db
      .prepare(
        `SELECT COUNT(*) as count FROM mm_decisions WHERE mm_user_id = ? AND decision = 'rejected'`,
      )
      .get(mmUserId) as any;

    const recentPending = this.db
      .prepare(
        `
        SELECT a.id, a.application_number, a.status, a.reviewed_at, a.risk_score, a.risk_level,
               bd.full_name, ic.coverage_amount
        FROM applications a
        LEFT JOIN basic_details bd       ON bd.application_id = a.id
        LEFT JOIN insurance_coverage ic  ON ic.application_id = a.id
        WHERE a.status IN ('escalated', 'pm_approved')
        ORDER BY a.reviewed_at ASC
        LIMIT 5
      `,
      )
      .all();

    return {
      stats: {
        totalEscalated: totalEscalated.count,
        pendingFinal: pendingFinal.count,
        finalApprovals: finalApprovals.count,
        finalRejections: finalRejections.count,
      },
      recentPending,
    };
  }

  // ═══════════════════════════════════════════════════════════════════════
  // GET /api/v1/mm/queue
  // ═══════════════════════════════════════════════════════════════════════
  getQueue(pathFilter?: string) {
    let query = `
      SELECT a.id, a.application_number, a.status, a.reviewed_at,
             a.risk_score, a.risk_level, a.escalation_reason,
             bd.full_name, bd.email,
             ic.coverage_amount,
             reviewer.first_name || ' ' || reviewer.surname AS reviewed_by_name
      FROM applications a
      LEFT JOIN basic_details bd      ON bd.application_id = a.id
      LEFT JOIN insurance_coverage ic ON ic.application_id = a.id
      LEFT JOIN users reviewer        ON reviewer.id = a.reviewed_by
      WHERE a.status IN ('escalated', 'pm_approved')
    `;

    if (pathFilter === 'escalated') {
      query += ` AND a.status = 'escalated'`;
    } else if (pathFilter === 'pm_approved') {
      query += ` AND a.status = 'pm_approved'`;
    }

    query += ` ORDER BY a.reviewed_at ASC`;

    const applications = this.db.prepare(query).all();
    return { applications };
  }

  // ═══════════════════════════════════════════════════════════════════════
  // GET /api/v1/mm/review/:id
  // ═══════════════════════════════════════════════════════════════════════
  // ═══════════════════════════════════════════════════════════════════════
  async getReviewData(applicationId: string) {
    const application = this.db
      .prepare(
        `
        SELECT a.*, bd.full_name, bd.email, bd.phone
        FROM applications a
        LEFT JOIN basic_details bd ON bd.application_id = a.id
        WHERE a.id = ?
      `,
      )
      .get(applicationId) as any;

    if (!application) {
      throw new NotFoundException('Application not found.');
    }

    // MM can only review applications that have been through PM stage
    if (
      !['escalated', 'pm_approved', 'approved', 'rejected'].includes(
        application.status,
      )
    ) {
      throw new ForbiddenException(
        `This application has not yet been reviewed by a Policy Manager (status: '${application.status}').`,
      );
    }

    const basicDetails = this.db
      .prepare('SELECT * FROM basic_details WHERE application_id = ?')
      .get(applicationId) as any;
    const occupationDetails = this.db
      .prepare('SELECT * FROM occupation_details WHERE application_id = ?')
      .get(applicationId) as any;
    const healthInformation = this.db
      .prepare('SELECT * FROM health_information WHERE application_id = ?')
      .get(applicationId) as any;
    const insuranceCoverage = this.db
      .prepare('SELECT * FROM insurance_coverage WHERE application_id = ?')
      .get(applicationId) as any;
    const nomineeDetails = this.db
      .prepare('SELECT * FROM nominee_details WHERE application_id = ?')
      .get(applicationId) as any;

    const fieldsForAnalysis = {
      ...basicDetails,
      ...occupationDetails,
      ...healthInformation,
      ...insuranceCoverage,
      ...nomineeDetails,
    };

    // ── PM decision summary — used by the AI prompt and shown in the MM UI ──
    const pmDecisionRow = this.db
      .prepare(
        `
        SELECT
          pd.decision,
          pd.reason,
          pd.escalation_reason,
          pd.remarks,
          pd.created_at,
          u.first_name || ' ' || u.surname AS pm_name
        FROM pm_decisions pd
        LEFT JOIN users u ON u.id = pd.pm_user_id
        WHERE pd.application_id = ?
        ORDER BY pd.created_at DESC
        LIMIT 1
      `,
      )
      .get(applicationId) as any;

    const pmDecisionSummary = pmDecisionRow
      ? {
          reviewedByName: pmDecisionRow.pm_name ?? 'Unknown',
          decision: pmDecisionRow.decision,
          escalationReason: pmDecisionRow.escalation_reason,
          remarks: pmDecisionRow.remarks,
          decidedAt: pmDecisionRow.created_at,
        }
      : null;

    // ── Run underwriting rules (synchronous) ─────────────────────────────
    const underwriting = this.underwritingService.evaluate(fieldsForAnalysis);

    // ── Run MM-specific AI analysis (3-section, context-aware) ───────────
    // Passes PM context so the AI knows who reviewed it and why it was escalated.
    const aiAnalysis = await this.llmService.generateMmAnalysis(
      fieldsForAnalysis,
      pmDecisionSummary,
    );

    return {
      application: {
        id: application.id,
        applicationNumber: application.application_number,
        status: application.status,
        submittedAt: application.submitted_at,
        applicantName: application.full_name,
        applicantEmail: application.email,
        applicantPhone: application.phone,
      },
      pmDecisionSummary, // PM context panel shown in MM review screen
      sections: {
        basicDetails,
        occupationDetails,
        healthInformation,
        insuranceCoverage,
        nomineeDetails,
      },
      underwriting, // underwriting violations panel
      aiAnalysis, // snapshot + keyFlags + finalRecommendation
    };
  }

  // ═══════════════════════════════════════════════════════════════════════
  // GET /api/v1/mm/decisions   ← NEW for Milestone 14
  // ═══════════════════════════════════════════════════════════════════════
  // Returns this Main Manager's decision history, with the corresponding
  // Policy Manager decision joined in for each row — this is what powers
  // the "PM's original decision + MM's final decision side by side" view
  // in the mm-history.ts detail dialog.
  getDecisionHistory(mmUserId: string, decisionFilter?: string) {
    let query = `
      SELECT
        md.id, md.decision, md.reason, md.remarks,
        md.risk_score, md.risk_level, md.created_at,
        a.application_number,
        bd.full_name, ic.coverage_amount,
        pd.decision          AS pm_decision,
        pd.escalation_reason AS pm_escalation_reason,
        pd.remarks           AS pm_remarks,
        pd.created_at        AS pm_decided_at,
        pmu.first_name || ' ' || pmu.surname AS pm_name
      FROM mm_decisions md
      JOIN applications a               ON a.id = md.application_id
      LEFT JOIN basic_details bd        ON bd.application_id = a.id
      LEFT JOIN insurance_coverage ic   ON ic.application_id = a.id
      LEFT JOIN pm_decisions pd         ON pd.application_id = a.id
      LEFT JOIN users pmu               ON pmu.id = pd.pm_user_id
      WHERE md.mm_user_id = ?
    `;
    const params: any[] = [mmUserId];

    // Only 'approved' and 'rejected' are ever valid here — MM cannot
    // escalate, so there is no third filter value to support
    if (decisionFilter && ['approved', 'rejected'].includes(decisionFilter)) {
      query += ` AND md.decision = ?`;
      params.push(decisionFilter);
    }

    query += ` ORDER BY md.created_at DESC`;

    const decisions = this.db.prepare(query).all(...params);
    return { decisions };
  }

  // ═══════════════════════════════════════════════════════════════════════
  // POST /api/v1/mm/decide/:id
  // ═══════════════════════════════════════════════════════════════════════
  async decide(applicationId: string, mmUserId: string, dto: MmDecisionDto) {
    const application = this.db
      .prepare(
        `
        SELECT a.*, bd.full_name, bd.email, ic.coverage_amount
        FROM applications a
        LEFT JOIN basic_details bd      ON bd.application_id = a.id
        LEFT JOIN insurance_coverage ic ON ic.application_id = a.id
        WHERE a.id = ?
      `,
      )
      .get(applicationId) as any;

    if (!application) {
      throw new NotFoundException('Application not found.');
    }

    if (!['escalated', 'pm_approved'].includes(application.status)) {
      throw new ForbiddenException(
        `This application cannot be acted on — current status is '${application.status}'. ` +
          `Only applications with status 'escalated' or 'pm_approved' can receive a final decision.`,
      );
    }

    const newStatus = dto.decision === 'approved' ? 'approved' : 'rejected';

    try {
      this.db
        .prepare(
          `
          UPDATE applications
          SET status = ?, approved_by = ?, approved_at = datetime('now'),
              rejection_reason = ?, updated_at = datetime('now')
          WHERE id = ?
        `,
        )
        .run(
          newStatus,
          mmUserId,
          dto.decision === 'rejected' ? (dto.reason ?? null) : null,
          applicationId,
        );
    } catch (err: any) {
      throw new BadRequestException(
        `Failed to update application status (${err.message}). ` +
          `If this mentions a CHECK constraint, restart the backend server.`,
      );
    }

    try {
      const decisionId = uuidv4();
      this.db
        .prepare(
          `
          INSERT INTO mm_decisions
            (id, application_id, mm_user_id, decision, reason, remarks, risk_score, risk_level)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `,
        )
        .run(
          decisionId,
          applicationId,
          mmUserId,
          dto.decision,
          dto.decision === 'rejected' ? dto.reason : null,
          dto.remarks ?? null,
          application.risk_score ?? null,
          application.risk_level ?? null,
        );
    } catch (err: any) {
      throw new BadRequestException(
        `Failed to record the decision (${err.message}). Restart the backend and try again.`,
      );
    }

    try {
      this.db
        .prepare(
          `
          INSERT INTO audit_log (id, application_id, action, performed_by, remarks)
          VALUES (?, ?, ?, ?, ?)
        `,
        )
        .run(
          uuidv4(),
          applicationId,
          `mm_${dto.decision}`,
          mmUserId,
          dto.remarks ?? `Main Manager final decision: ${dto.decision}`,
        );
    } catch (err: any) {
      console.error('Audit log insert failed (non-critical):', err.message);
    }

    if (dto.decision === 'rejected') {
      await this.notificationService.sendRejectionEmail({
        applicantName: application.full_name ?? 'Applicant',
        applicantEmail: application.email ?? '',
        applicationNumber: application.application_number,
        coverageAmount: application.coverage_amount ?? null,
        submittedAt: application.submitted_at ?? null,
        rejectionReason: dto.reason ?? 'No specific reason provided.',
        rejectedBy: 'Main Manager',
      });
    } else {
      await this.notificationService.sendApprovalEmail({
        applicantName: application.full_name ?? 'Applicant',
        applicantEmail: application.email ?? '',
        applicationNumber: application.application_number,
        coverageAmount: application.coverage_amount ?? null,
        submittedAt: application.submitted_at ?? null,
        approvedBy: 'Main Manager',
      });
    }

    return {
      applicationId,
      applicationNumber: application.application_number,
      newStatus,
      decision: dto.decision,
    };
  }

  async getFaq() {
  const faq = await this.llmService.generateMmFaqAnswers();
  return { faq };
}
}
