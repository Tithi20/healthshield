import {
  Injectable,
  Inject,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import Database from 'better-sqlite3';
import { v4 as uuidv4 } from 'uuid';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';

@Injectable()
export class ApplicationsService {
  constructor(@Inject('DATABASE') private readonly db: Database.Database) {}

  // ── Dashboard stats ────────────────────────────────────────────────────────
  getDashboardStats(applicantId: string) {
    const rows = this.db
      .prepare('SELECT status FROM applications WHERE applicant_id = ?')
      .all(applicantId) as any[];

    const stats = {
      total: rows.length,
      draft: rows.filter((r) => r.status === 'draft').length,
      submitted: rows.filter((r) => r.status === 'submitted').length,

      // "Under Review" = anything still moving through the pipeline and not
      // yet finally decided. This must include:
      //   - 'submitted'    → waiting for PM to even open it
      //   - 'under_review' → legacy/explicit in-review state if ever set
      //   - 'escalated'    → PM escalated, waiting on Main Manager
      //   - 'pm_approved'  → PM approved, waiting on Main Manager's final sign-off
      underReview: rows.filter(
        (r) =>
          r.status === 'submitted' ||
          r.status === 'under_review' ||
          r.status === 'escalated' ||
          r.status === 'pm_approved',
      ).length,

      // "Approved" should only count the FINAL approval status, not pm_approved
      // (pm_approved is an intermediate state — Main Manager hasn't decided yet)
      approved: rows.filter((r) => r.status === 'approved').length,
      rejected: rows.filter((r) => r.status === 'rejected').length,
    };

    const recent = this.db
      .prepare(
        `
      SELECT a.id, a.application_number, a.status, a.submitted_at,
             ic.coverage_amount
      FROM applications a
      LEFT JOIN insurance_coverage ic ON ic.application_id = a.id
      WHERE a.applicant_id = ?
      ORDER BY a.created_at DESC LIMIT 5
    `,
      )
      .all(applicantId);

    return { stats, recent };
  }

  // ── All applications for applicant ─────────────────────────────────────────
  getAllForApplicant(applicantId: string) {
    const applications = this.db
      .prepare(
        `
        SELECT a.id, a.application_number, a.status, a.submitted_at,
               a.rejection_reason, ic.coverage_amount
        FROM applications a
        LEFT JOIN insurance_coverage ic ON ic.application_id = a.id
        WHERE a.applicant_id = ?
        ORDER BY a.created_at DESC
      `,
      )
      .all(applicantId);

    return { applications };
  }

  // ── Get saved field data for a single application (draft restore) ──────────
  getApplicationFields(applicationId: string, applicantId: string) {
    const application = this.db
      .prepare(
        `
        SELECT id, application_number, status, pdf_path, pdf_original_name
        FROM applications
        WHERE id = ? AND applicant_id = ?
      `,
      )
      .get(applicationId, applicantId) as any;

    if (!application) throw new NotFoundException('Application not found.');
    if (application.status === 'approved') {
      throw new ForbiddenException('Approved applications cannot be edited.');
    }

    const savedFields = this.db
      .prepare(
        `
        SELECT field_name, extracted_value, corrected_value,
               is_valid, error_reason, was_corrected
        FROM field_validations
        WHERE application_id = ?
        ORDER BY section, field_name
      `,
      )
      .all(applicationId) as any[];

    const fields: Record<string, any> = {};
    savedFields.forEach((row) => {
      const value =
        row.was_corrected && row.corrected_value
          ? row.corrected_value
          : (row.extracted_value ?? '');

      fields[row.field_name] = {
        value,
        valid: row.is_valid === 1,
        errorReason: row.error_reason ?? null,
        locked: row.is_valid === 1,
      };
    });

    return {
      applicationId: application.id,
      applicationNumber: application.application_number,
      status: application.status,
      pdfOriginalName: application.pdf_original_name,
      pdfPath: application.pdf_path,
      fields,
    };
  }

  // ── Return just the PDF path for streaming (used by GET :id/pdf) ──────────
  getApplicationPdfPath(
    applicationId: string,
    requesterId: string,
    requesterRole: string,
  ) {
    let application: any;

    if (
      requesterRole === 'policy_manager' ||
      requesterRole === 'manager'
    ) {
      // PM/MM can access any application's PDF — no applicant_id filter
      application = this.db
        .prepare(
          `
        SELECT id, pdf_path, pdf_original_name, applicant_id
        FROM applications
        WHERE id = ?
      `,
        )
        .get(applicationId) as any;
    } else {
      // Applicant — must own the application
      application = this.db
        .prepare(
          `
        SELECT id, pdf_path, pdf_original_name, applicant_id
        FROM applications
        WHERE id = ? AND applicant_id = ?
      `,
        )
        .get(applicationId, requesterId) as any;
    }

    if (!application) {
      throw new NotFoundException('Application not found.');
    }

    if (!application.pdf_path) {
      throw new NotFoundException(
        'No PDF has been uploaded for this application yet.',
      );
    }

    return {
      pdfPath: application.pdf_path as string,
      pdfOriginalName: application.pdf_original_name as string,
    };
  }

  // ── Create new application ─────────────────────────────────────────────────
  createApplication(
    applicantId: string,
    file: Express.Multer.File,
    data: { fields: Record<string, any>; status: string; aiSummary: string[] },
  ) {
    const applicationId = uuidv4();
    const applicationNumber = this.generateAppNumber();
    const pdfPath = this.savePdfFile(file, applicationId);
    const pdfHash = crypto
      .createHash('sha256')
      .update(file.buffer)
      .digest('hex');

    const isSubmitted = data.status === 'submitted';

    this.db
      .prepare(
        `
        INSERT INTO applications
          (id, application_number, applicant_id, pdf_path, pdf_original_name,
           pdf_size_bytes, pdf_hash, status, submitted_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
      )
      .run(
        applicationId,
        applicationNumber,
        applicantId,
        pdfPath,
        file.originalname,
        file.size,
        pdfHash,
        data.status,
        isSubmitted ? new Date().toISOString() : null,
      );

    this.insertSectionData(applicationId, data.fields);
    this.insertFieldValidations(applicationId, data.fields);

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
        isSubmitted ? 'submitted' : 'draft_saved',
        applicantId,
        isSubmitted
          ? 'Application submitted by applicant'
          : 'Draft saved by applicant',
      );

    return { applicationId, applicationNumber, status: data.status };
  }

  // ── Update existing application (PATCH) ───────────────────────────────────
  updateApplication(
    applicationId: string,
    applicantId: string,
    file: Express.Multer.File,
    data: { fields: Record<string, any>; status: string; aiSummary: string[] },
  ) {
    const existing = this.db
      .prepare('SELECT * FROM applications WHERE id = ? AND applicant_id = ?')
      .get(applicationId, applicantId) as any;

    if (!existing) throw new NotFoundException('Application not found.');
    if (existing.status === 'submitted') {
      throw new ForbiddenException('Submitted applications cannot be edited.');
    }

    // If a new PDF was uploaded, save it and update the path
    // If no new PDF (same draft re-saved without re-uploading), keep existing path
    let pdfPath = existing.pdf_path;
    let pdfHash = existing.pdf_hash;
    let pdfOrigName = existing.pdf_original_name;
    let pdfSize = existing.pdf_size_bytes;

    if (file && file.buffer && file.size > 0) {
      pdfPath = this.savePdfFile(file, applicationId);
      pdfHash = crypto.createHash('sha256').update(file.buffer).digest('hex');
      pdfOrigName = file.originalname;
      pdfSize = file.size;
    }

    const isSubmitted = data.status === 'submitted';

    this.db
      .prepare(
        `
        UPDATE applications
        SET pdf_path=?, pdf_original_name=?, pdf_size_bytes=?, pdf_hash=?,
            status=?, submitted_at=?, updated_at=datetime('now')
        WHERE id=?
      `,
      )
      .run(
        pdfPath,
        pdfOrigName,
        pdfSize,
        pdfHash,
        data.status,
        isSubmitted ? new Date().toISOString() : null,
        applicationId,
      );

    this.deleteSectionData(applicationId);
    this.insertSectionData(applicationId, data.fields);

    this.db
      .prepare('DELETE FROM field_validations WHERE application_id = ?')
      .run(applicationId);
    this.insertFieldValidations(applicationId, data.fields);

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
        isSubmitted ? 'submitted' : 'draft_saved',
        applicantId,
        isSubmitted ? 'Application submitted' : 'Draft updated',
      );

    return {
      applicationId,
      applicationNumber: existing.application_number,
      status: data.status,
    };
  }

  // ── Helpers ────────────────────────────────────────────────────────────────

  private savePdfFile(
    file: Express.Multer.File,
    applicationId: string,
  ): string {
    const uploadDir = path.join(process.cwd(), 'uploads');
    if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });
    const filename = `${applicationId}_${Date.now()}.pdf`;
    const filePath = path.join(uploadDir, filename);
    fs.writeFileSync(filePath, file.buffer);
    return `uploads/${filename}`;
  }

  private insertSectionData(appId: string, fields: Record<string, any>) {
    const f = (key: string) => fields[key]?.value ?? null;
    const num = (key: string) => {
      const v = f(key);
      return v ? Number(String(v).replace(/[^0-9.]/g, '')) : null;
    };

    this.db
      .prepare(
        `
      INSERT OR REPLACE INTO basic_details
        (id, application_id, full_name, date_of_birth, pan_number,
         aadhaar_number, phone, email)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `,
      )
      .run(
        uuidv4(),
        appId,
        f('fullName'),
        f('dateOfBirth'),
        f('panNumber'),
        f('aadhaarNumber'),
        f('phoneNumber'),
        f('emailId'),
      );

    this.db
      .prepare(
        `
      INSERT OR REPLACE INTO occupation_details
        (id, application_id, occupation, employer_name, annual_income, employment_type)
      VALUES (?, ?, ?, ?, ?, ?)
    `,
      )
      .run(
        uuidv4(),
        appId,
        f('occupation'),
        f('employerName'),
        num('annualIncome'),
        f('employmentType'),
      );

    const h = num('heightCm');
    const w = num('weightKg');
    const bmi =
      h && w ? Math.round((w / Math.pow(h / 100, 2)) * 10) / 10 : null;

    this.db
      .prepare(
        `
      INSERT OR REPLACE INTO health_information
        (id, application_id, pre_existing_conditions, smoker, alcoholic,
         height_cm, weight_kg, bmi)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `,
      )
      .run(
        uuidv4(),
        appId,
        f('preExistingConditions'),
        f('smoker') === 'Yes' ? 1 : 0,
        f('alcoholic') === 'Yes' ? 1 : 0,
        h,
        w,
        bmi,
      );

    this.db
      .prepare(
        `
      INSERT OR REPLACE INTO insurance_coverage
        (id, application_id, policy_term_years, coverage_amount, premium_payment_mode)
      VALUES (?, ?, ?, ?, ?)
    `,
      )
      .run(
        uuidv4(),
        appId,
        num('policyTermYears'),
        num('coverageAmount'),
        f('premiumPaymentMode')?.toLowerCase(),
      );

    this.db
      .prepare(
        `
      INSERT OR REPLACE INTO nominee_details
        (id, application_id, nominee_name, nominee_date_of_birth, relationship)
      VALUES (?, ?, ?, ?, ?)
    `,
      )
      .run(
        uuidv4(),
        appId,
        f('nomineeName'),
        f('nomineeDateOfBirth'),
        f('nomineeRelation'),
      );
  }

  private insertFieldValidations(appId: string, fields: Record<string, any>) {
    const sectionMap: Record<string, string> = {
      fullName: 'basic_details',
      dateOfBirth: 'basic_details',
      gender: 'basic_details',
      panNumber: 'basic_details',
      aadhaarNumber: 'basic_details',
      phoneNumber: 'basic_details',
      emailId: 'basic_details',
      occupation: 'occupation',
      employerName: 'occupation',
      annualIncome: 'occupation',
      employmentType: 'occupation',
      preExistingConditions: 'health',
      smoker: 'health',
      alcoholic: 'health',
      heightCm: 'health',
      weightKg: 'health',
      coverageAmount: 'coverage',
      policyTermYears: 'coverage',
      premiumPaymentMode: 'coverage',
      nomineeName: 'nominee',
      nomineeRelation: 'nominee',
      nomineeDateOfBirth: 'nominee',
    };

    const stmt = this.db.prepare(`
      INSERT INTO field_validations
        (id, application_id, section, field_name, extracted_value,
         is_valid, error_reason, was_corrected)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);

    Object.keys(fields).forEach((key) => {
      const field = fields[key];
      stmt.run(
        uuidv4(),
        appId,
        sectionMap[key] ?? 'other',
        key,
        field.value ?? '',
        field.valid ? 1 : 0,
        field.errorReason ?? null,
        0,
      );
    });
  }

  private deleteSectionData(appId: string) {
    [
      'basic_details',
      'occupation_details',
      'health_information',
      'insurance_coverage',
      'nominee_details',
    ].forEach((table) => {
      this.db
        .prepare(`DELETE FROM ${table} WHERE application_id = ?`)
        .run(appId);
    });
  }

  private generateAppNumber(): string {
    const result = this.db
      .prepare('SELECT COUNT(*) as count FROM applications')
      .get() as any;
    const next = String(result.count + 1).padStart(3, '0');
    return `APP-${new Date().getFullYear()}-${next}`;
  }
}
