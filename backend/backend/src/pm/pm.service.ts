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
import { PmDecisionDto } from './dto/pm-decision.dto';
import { UnderwritingService } from '../underwriting/underwriting.service';

@Injectable()
export class PmService {
  constructor(
    @Inject('DATABASE') private readonly db: Database.Database,
    private readonly llmService: LlmService,
    private readonly notificationService: NotificationService,
    private readonly underwritingService: UnderwritingService,
  ) {}

  // ═══════════════════════════════════════════════════════════════════════
  // GET /api/v1/pm/dashboard-stats
  // ══════════════════════════════════
  getDashboardStats(pmUserId: string) {
    const pending = this.db
      .prepare(
        `SELECT COUNT(*) as count FROM applications WHERE status = 'submitted'`,
      )
      .get() as any;

    const startOfMonth = new Date();
    startOfMonth.setDate(1);
    startOfMonth.setHours(0, 0, 0, 0);
    const monthStart = startOfMonth.toISOString();

    const approved = this.db
      .prepare(
        `
        SELECT COUNT(*) as count FROM pm_decisions
        WHERE pm_user_id = ? AND decision = 'approved' AND created_at >= ?
      `,
      )
      .get(pmUserId, monthStart) as any;

    const rejected = this.db
      .prepare(
        `
        SELECT COUNT(*) as count FROM pm_decisions
        WHERE pm_user_id = ? AND decision = 'rejected' AND created_at >= ?
      `,
      )
      .get(pmUserId, monthStart) as any;

    const escalated = this.db
      .prepare(
        `
        SELECT COUNT(*) as count FROM pm_decisions
        WHERE pm_user_id = ? AND decision = 'escalated' AND created_at >= ?
      `,
      )
      .get(pmUserId, monthStart) as any;

    const recentPending = this.db
      .prepare(
        `
        SELECT a.id, a.application_number, a.submitted_at, a.risk_score, a.risk_level,
               bd.full_name, ic.coverage_amount
        FROM applications a
        LEFT JOIN basic_details bd       ON bd.application_id = a.id
        LEFT JOIN insurance_coverage ic  ON ic.application_id = a.id
        WHERE a.status = 'submitted'
        ORDER BY a.submitted_at ASC
        LIMIT 5
      `,
      )
      .all();

    return {
      stats: {
        pending: pending.count,
        approvedThisMonth: approved.count,
        rejectedThisMonth: rejected.count,
        escalated: escalated.count,
      },
      recentPending,
    };
  }

  // ═══════════════════════════════════════════════════════════════════════
  // GET /api/v1/pm/queue
  // ═══════════════════════════════════════════════════════════════════════
  getQueue(statusFilter?: string) {
    let query = `
      SELECT a.id, a.application_number, a.status, a.submitted_at,
             a.risk_score, a.risk_level,
             bd.full_name, bd.email,
             ic.coverage_amount
      FROM applications a
      LEFT JOIN basic_details bd      ON bd.application_id = a.id
      LEFT JOIN insurance_coverage ic ON ic.application_id = a.id
      WHERE a.status IN ('submitted', 'escalated', 'pm_approved')
    `;

    if (statusFilter === 'pending') {
      query = query.replace(
        "WHERE a.status IN ('submitted', 'escalated', 'pm_approved')",
        "WHERE a.status = 'submitted'",
      );
    } else if (statusFilter === 'high_risk') {
      query += ` AND a.risk_level = 'high'`;
    }

    query += ` ORDER BY a.submitted_at ASC`;

    const applications = this.db.prepare(query).all();
    return { applications };
  }

  // ═══════════════════════════════════════════════════════════════════════
  // GET /api/v1/pm/review/:id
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

    // ── NEW (M2): run the 26-rule underwriting engine ──────────────────────
    // Synchronous, instant, no side effects.
    const underwriting = this.underwritingService.evaluate(fieldsForAnalysis);
    // ──────────────────────────────────────────────────────────────────────

    const aiAnalysis =
      await this.llmService.generatePmAnalysis(fieldsForAnalysis);

    this.db
      .prepare(
        `UPDATE applications SET risk_score = ?, risk_level = ? WHERE id = ?`,
      )
      .run(
        aiAnalysis.riskScore ?? 0,
        aiAnalysis.riskLevel ?? 'unknown',
        applicationId,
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
      sections: {
        basicDetails,
        occupationDetails,
        healthInformation,
        insuranceCoverage,
        nomineeDetails,
      },
      underwriting, // ← NEW (M2): underwriting result now in API response
      aiAnalysis,
    };
  }
  // ═══════════════════════════════════════════════════════════════════════
  // GET /api/v1/pm/decisions
  // ═══════════════════════════════════════════════════════════════════════
  getDecisionHistory(pmUserId: string, decisionFilter?: string) {
    let query = `
      SELECT pd.id, pd.decision, pd.reason, pd.escalation_reason, pd.remarks,
             pd.risk_score, pd.risk_level, pd.created_at,
             a.application_number, bd.full_name, ic.coverage_amount
      FROM pm_decisions pd
      JOIN applications a               ON a.id = pd.application_id
      LEFT JOIN basic_details bd        ON bd.application_id = a.id
      LEFT JOIN insurance_coverage ic   ON ic.application_id = a.id
      WHERE pd.pm_user_id = ?
    `;
    const params: any[] = [pmUserId];

    if (
      decisionFilter &&
      ['approved', 'rejected', 'escalated'].includes(decisionFilter)
    ) {
      query += ` AND pd.decision = ?`;
      params.push(decisionFilter);
    }

    query += ` ORDER BY pd.created_at DESC`;

    const decisions = this.db.prepare(query).all(...params);
    return { decisions };
  }

  // ═══════════════════════════════════════════════════════════════════════
  // POST /api/v1/pm/decide/:id
  // ═══════════════════════════════════════════════════════════════════════
  async decide(applicationId: string, pmUserId: string, dto: PmDecisionDto) {
    // Fetch applicant name, email, and coverage details up front — needed
    // for the rejection email's summary panel if this turns out to be a reject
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

    if (application.status !== 'submitted') {
      throw new ForbiddenException(
        `This application cannot be acted on — current status is '${application.status}'. ` +
          `Only applications with status 'submitted' can be reviewed.`,
      );
    }

    const statusMap: Record<string, string> = {
      approved: 'pm_approved',
      rejected: 'rejected',
      escalated: 'escalated',
    };
    const newStatus = statusMap[dto.decision];

    try {
      this.db
        .prepare(
          `
          UPDATE applications
          SET status = ?, reviewed_by = ?, reviewed_at = datetime('now'),
              pm_remarks = ?, escalation_reason = ?, rejection_reason = ?,
              updated_at = datetime('now')
          WHERE id = ?
        `,
        )
        .run(
          newStatus,
          pmUserId,
          dto.remarks ?? null,
          dto.decision === 'escalated' ? (dto.escalationReason ?? null) : null,
          dto.decision === 'rejected' ? (dto.reason ?? null) : null,
          applicationId,
        );
    } catch (err: any) {
      throw new BadRequestException(
        `Failed to update application status (${err.message}). ` +
          `If this mentions a CHECK constraint, restart the backend server — ` +
          `the database will automatically migrate to the correct schema on startup.`,
      );
    }

    try {
      const decisionId = uuidv4();
      this.db
        .prepare(
          `
          INSERT INTO pm_decisions
            (id, application_id, pm_user_id, decision, reason, escalation_reason,
             remarks, risk_score, risk_level)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
        )
        .run(
          decisionId,
          applicationId,
          pmUserId,
          dto.decision,
          dto.decision === 'rejected' ? dto.reason : null,
          dto.decision === 'escalated' ? dto.escalationReason : null,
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
          `pm_${dto.decision}`,
          pmUserId,
          dto.remarks ?? `Policy Manager decision: ${dto.decision}`,
        );
    } catch (err: any) {
      console.error('Audit log insert failed (non-critical):', err.message);
    }

    // ── Send rejection email if this decision was a rejection ────────────
    // This runs AFTER the decision is fully recorded in the database, so
    // an email failure can never prevent the actual rejection from being
    // saved. sendRejectionEmail() internally catches its own errors too.
    if (dto.decision === 'rejected') {
      await this.notificationService.sendRejectionEmail({
        applicantName: application.full_name ?? 'Applicant',
        applicantEmail: application.email ?? '',
        applicationNumber: application.application_number,
        coverageAmount: application.coverage_amount ?? null,
        submittedAt: application.submitted_at ?? null,
        rejectionReason: dto.reason ?? 'No specific reason provided.',
        rejectedBy: 'Policy Manager',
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
    const faq = await this.llmService.generateFaqAnswers();
    return { faq };
  }
}
