import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Resend } from 'resend';

interface RejectionEmailData {
  applicantName: string;
  applicantEmail: string;
  applicationNumber: string;
  coverageAmount?: number | null;
  submittedAt?: string | null;
  rejectionReason: string;
  rejectedBy: 'Policy Manager' | 'Main Manager';
}

interface ApprovalEmailData {
  applicantName: string;
  applicantEmail: string;
  applicationNumber: string;
  coverageAmount?: number | null;
  submittedAt?: string | null;
  approvedBy: 'Main Manager';
}

@Injectable()
export class NotificationService {
  private readonly logger = new Logger(NotificationService.name);
  private resend: Resend;

  constructor(private config: ConfigService) {
    const apiKey = this.config.get<string>('RESEND_API_KEY');
    const notifyEmail = this.config.get<string>('REJECTION_NOTIFY_EMAIL');

    console.log('');
    console.log('========== NOTIFICATION SERVICE INIT ==========');
    console.log(
      'RESEND_API_KEY        :',
      apiKey ? `✅ SET (first6=${apiKey.slice(0, 6)}...)` : '❌ NOT SET',
    );
    console.log('REJECTION_NOTIFY_EMAIL:', notifyEmail ?? '❌ NOT SET');
    console.log('===============================================');
    console.log('');

    if (!apiKey) {
      console.error('❌ RESEND_API_KEY is missing from .env');
    }

    this.resend = new Resend(apiKey);
  }

  // ═══════════════════════════════════════════════════════════════════════
  // REJECTION EMAIL — unchanged from your working version
  // ═══════════════════════════════════════════════════════════════════════
  async sendRejectionEmail(data: RejectionEmailData): Promise<void> {
    console.log('');
    console.log('========== SENDING REJECTION EMAIL ==========');
    console.log('Application  :', data.applicationNumber);
    console.log('Applicant    :', data.applicantName);
    console.log('Rejected by  :', data.rejectedBy);
    console.log('Reason       :', data.rejectionReason);

    // ── STEP 3: Read recipient and sender from env ────────────────────
    const recipient =
      this.config.get<string>('REJECTION_NOTIFY_EMAIL') ?? data.applicantEmail;

    const fromAddress = 'HealthShield <onboarding@resend.dev>';

    console.log('From         :', fromAddress);
    console.log('To           :', recipient);

    // ── STEP 5: Build the email HTML ──────────────────────────────────
    console.log('');
    console.log('STEP 5 — Building email HTML...');
    const html = this.buildRejectionEmailHtml(data);
    console.log('✅ HTML built — length:', html.length, 'characters');

    // ── STEP 6: Attempt to send ───────────────────────────────────────
    console.log('');
    console.log('STEP 6 — Sending email via Resend...');

    try {
      const result = await this.resend.emails.send({
        from: fromAddress,
        to: recipient,
        subject: `We're unable to approve application ${data.applicationNumber}`,
        html,
      });

      console.log('');
      console.log('✅ EMAIL SENT SUCCESSFULLY');
      console.log(result);
      console.log('=============================================');
      console.log('');
    } catch (err: any) {
      console.error('');
      console.error('❌ EMAIL SEND FAILED');
      console.error(err);
      console.error('=============================================');
      console.error('');
    }
  }

  // ═══════════════════════════════════════════════════════════════════════
  // APPROVAL EMAIL — same structure, steps, and logging style as
  // sendRejectionEmail above, just green-themed content and a different
  // subject line. Called from mm.service.ts's decide() when the Main
  // Manager gives the final approval.
  // ═══════════════════════════════════════════════════════════════════════
  async sendApprovalEmail(data: ApprovalEmailData): Promise<void> {
    console.log('');
    console.log('========== SENDING APPROVAL EMAIL ==========');
    console.log('Application  :', data.applicationNumber);
    console.log('Applicant    :', data.applicantName);
    console.log('Approved by  :', data.approvedBy);

    // ── STEP 3: Read recipient and sender from env ────────────────────
    const recipient =
      this.config.get<string>('REJECTION_NOTIFY_EMAIL') ?? data.applicantEmail;

    const fromAddress = 'HealthShield <onboarding@resend.dev>';

    console.log('From         :', fromAddress);
    console.log('To           :', recipient);

    // ── STEP 5: Build the email HTML ──────────────────────────────────
    console.log('');
    console.log('STEP 5 — Building email HTML...');
    const html = this.buildApprovalEmailHtml(data);
    console.log('✅ HTML built — length:', html.length, 'characters');

    // ── STEP 6: Attempt to send ───────────────────────────────────────
    console.log('');
    console.log('STEP 6 — Sending email via Resend...');

    try {
      const result = await this.resend.emails.send({
        from: fromAddress,
        to: recipient,
        subject: `Your application ${data.applicationNumber} has been approved`,
        html,
      });

      console.log('');
      console.log('✅ EMAIL SENT SUCCESSFULLY');
      console.log(result);
      console.log('=============================================');
      console.log('');
    } catch (err: any) {
      console.error('');
      console.error('❌ EMAIL SEND FAILED');
      console.error(err);
      console.error('=============================================');
      console.error('');
    }
  }

  // ── The branded, hi-fi HTML email template — rejection ────────────────
  private buildRejectionEmailHtml(data: RejectionEmailData): string {
    const coverageDisplay = this.formatCoverage(data.coverageAmount);
    const submittedDisplay = this.formatDate(data.submittedAt);
    const decisionDateDisplay = this.formatDate(new Date().toISOString());

    const pmStepIsRejector = data.rejectedBy === 'Policy Manager';

    const pmStepHtml = pmStepIsRejector
      ? `<div style="width:32px;height:32px;border-radius:50%;background:#fdf3f3;border:2px solid #c0392b;margin:0 auto 6px;line-height:28px;">
           <span style="color:#a93226;font-size:14px;">&#10005;</span>
         </div>
         <div style="font-size:11px;font-weight:600;color:#1c2b3f;">Policy manager</div>
         <div style="font-size:10px;color:#a93226;">Rejected</div>`
      : `<div style="width:32px;height:32px;border-radius:50%;background:#eaf3de;border:2px solid #7fb544;margin:0 auto 6px;line-height:28px;">
           <span style="color:#3b6d11;font-size:14px;">&#10003;</span>
         </div>
         <div style="font-size:11px;font-weight:600;color:#1c2b3f;">Policy manager</div>
         <div style="font-size:10px;color:#3b6d11;">Approved</div>`;

    const mmStepHtml = pmStepIsRejector
      ? `<div style="width:32px;height:32px;border-radius:50%;background:#f4f5f7;border:2px solid #c9d0da;margin:0 auto 6px;"></div>
         <div style="font-size:11px;font-weight:600;color:#8b95a3;">Main manager</div>
         <div style="font-size:10px;color:#8b95a3;">Not reached</div>`
      : `<div style="width:32px;height:32px;border-radius:50%;background:#fdf3f3;border:2px solid #c0392b;margin:0 auto 6px;line-height:28px;">
           <span style="color:#a93226;font-size:14px;">&#10005;</span>
         </div>
         <div style="font-size:11px;font-weight:600;color:#1c2b3f;">Main manager</div>
         <div style="font-size:10px;color:#a93226;">Rejected</div>`;

    return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Application Not Approved</title>
</head>
<body style="margin:0; padding:0; background-color:#eef2f7; font-family:Arial, Helvetica, sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#eef2f7; padding:40px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="640" cellpadding="0" cellspacing="0" style="max-width:640px; background-color:#ffffff; border-radius:18px; overflow:hidden; border:1px solid #e5eaf1;">

          <tr>
            <td style="background-color:#15294a; padding:36px 40px 30px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="vertical-align:middle;">
                    <span style="color:#ffffff; font-size:19px; font-weight:bold; letter-spacing:0.2px;">&#9906; HealthShield</span>
                  </td>
                  <td style="text-align:right; vertical-align:middle;">
                    <span style="color:#7a93b8; font-size:11px; letter-spacing:0.5px;">REF: ${this.escapeHtml(data.applicationNumber)}</span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <tr>
            <td style="padding:36px 40px 8px; text-align:center;">
              <div style="width:64px; height:64px; border-radius:50%; background-color:#fef2f2; border:2px solid #f5b8b8; margin:0 auto 18px; line-height:60px;">
                <span style="color:#c0392b; font-size:30px; font-weight:bold;">&times;</span>
              </div>
              <div style="font-size:21px; font-weight:bold; color:#1c2b3f; letter-spacing:-0.2px;">
                We're unable to approve your application
              </div>
              <div style="font-size:13px; color:#8b95a3; margin-top:8px;">
                Decision finalized on ${decisionDateDisplay}
              </div>
            </td>
          </tr>

          <tr>
            <td style="padding:24px 40px 0;">
              <p style="font-size:14.5px; color:#2c3a4f; line-height:1.65; margin:0 0 4px;">
                Dear <strong>${this.escapeHtml(data.applicantName)}</strong>,
              </p>
              <p style="font-size:14px; color:#5b6776; line-height:1.75; margin:14px 0 0;">
                Thank you for choosing HealthShield for your health insurance needs. After a
                thorough review by our underwriting team, we are writing to let you know that
                your application has not been approved at this time.
              </p>
            </td>
          </tr>

          <tr>
            <td style="padding:24px 40px 0;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f7f9fb; border:1px solid #e8edf3; border-radius:12px;">
                <tr>
                  <td style="padding:20px 22px;">
                    <div style="font-size:11px; font-weight:bold; color:#8b95a3; text-transform:uppercase; letter-spacing:0.6px; margin-bottom:14px;">
                      Application summary
                    </div>
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:13px;">
                      <tr>
                        <td style="padding:6px 0; color:#8b95a3;">Application ID</td>
                        <td style="padding:6px 0; text-align:right; color:#1c2b3f; font-weight:bold; font-family:monospace;">${this.escapeHtml(data.applicationNumber)}</td>
                      </tr>
                      <tr>
                        <td style="padding:6px 0; color:#8b95a3; border-top:1px solid #eaeef3;">Coverage requested</td>
                        <td style="padding:6px 0; text-align:right; color:#1c2b3f; font-weight:bold; border-top:1px solid #eaeef3;">${coverageDisplay}</td>
                      </tr>
                      <tr>
                        <td style="padding:6px 0; color:#8b95a3; border-top:1px solid #eaeef3;">Submitted on</td>
                        <td style="padding:6px 0; text-align:right; color:#1c2b3f; border-top:1px solid #eaeef3;">${submittedDisplay}</td>
                      </tr>
                      <tr>
                        <td style="padding:6px 0; color:#8b95a3; border-top:1px solid #eaeef3;">Reviewed by</td>
                        <td style="padding:6px 0; text-align:right; color:#1c2b3f; border-top:1px solid #eaeef3;">${this.escapeHtml(data.rejectedBy)}</td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <tr>
            <td style="padding:20px 40px 0;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="background-color:#fdf3f3; border-left:3px solid #c0392b; padding:16px 20px;">
                    <div style="font-size:11px; font-weight:bold; color:#a93226; text-transform:uppercase; letter-spacing:0.6px; margin-bottom:7px;">
                      Reason for this decision
                    </div>
                    <div style="font-size:13.5px; color:#1c2b3f; line-height:1.6;">
                      ${this.escapeHtml(data.rejectionReason)}
                    </div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <tr>
            <td style="padding:26px 40px 0;">
              <div style="font-size:11px; font-weight:bold; color:#8b95a3; text-transform:uppercase; letter-spacing:0.6px; margin-bottom:14px;">
                Application journey
              </div>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td width="33%" style="text-align:center;">
                    <div style="width:32px; height:32px; border-radius:50%; background-color:#eaf3de; border:2px solid #7fb544; margin:0 auto 6px; line-height:28px;">
                      <span style="color:#3b6d11; font-size:14px;">&#10003;</span>
                    </div>
                    <div style="font-size:11px; font-weight:600; color:#1c2b3f;">Applicant</div>
                    <div style="font-size:10px; color:#3b6d11;">Submitted</div>
                  </td>
                  <td width="33%" style="text-align:center;">${pmStepHtml}</td>
                  <td width="33%" style="text-align:center;">${mmStepHtml}</td>
                </tr>
              </table>
            </td>
          </tr>

          <tr>
            <td style="padding:28px 40px 0;">
              <p style="font-size:14px; color:#5b6776; line-height:1.75; margin:0;">
                We know this isn't the news you were hoping for. This decision reflects our
                current underwriting guidelines and not a judgment on your circumstances.
                You're welcome to submit a revised application addressing the reason above at any time.
              </p>
            </td>
          </tr>

          <tr>
            <td style="padding:26px 40px 0; text-align:center;">
              <a href="#" style="display:inline-block; background-color:#15294a; color:#ffffff; font-size:13.5px; font-weight:bold; text-decoration:none; padding:13px 34px; border-radius:9px;">
                Start a new application
              </a>
            </td>
          </tr>

          <tr>
            <td style="padding:22px 40px 32px; text-align:center;">
              <p style="font-size:12.5px; color:#8b95a3; line-height:1.6; margin:0;">
                Questions about this decision? Reach our support team at
                <a href="mailto:support@healthshield.in" style="color:#15294a; text-decoration:none; font-weight:bold;">support@healthshield.in</a>
              </p>
            </td>
          </tr>

          <tr>
            <td style="background-color:#f7f9fb; padding:20px 40px; border-top:1px solid #e8edf3; text-align:center;">
              <div style="font-size:11px; color:#a3acba;">
                This is an automated message from HealthShield. Please don't reply to this email.
              </div>
              <div style="font-size:11px; color:#c2cad6; margin-top:4px;">
                &copy; 2026 HealthShield Insurance Portal. All rights reserved.
              </div>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>
    `.trim();
  }

  private buildApprovalEmailHtml(data: ApprovalEmailData): string {
    const coverageDisplay = this.formatCoverage(data.coverageAmount);
    const submittedDisplay = this.formatDate(data.submittedAt);
    const decisionDateDisplay = this.formatDate(new Date().toISOString());

    return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Application Approved</title>
</head>
<body style="margin:0; padding:0; background-color:#eef2f7; font-family:Arial, Helvetica, sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#eef2f7; padding:40px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="640" cellpadding="0" cellspacing="0" style="max-width:640px; background-color:#ffffff; border-radius:18px; overflow:hidden; border:1px solid #e5eaf1;">

          <tr>
            <td style="background-color:#15294a; padding:36px 40px 30px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="vertical-align:middle;">
                    <span style="color:#ffffff; font-size:19px; font-weight:bold; letter-spacing:0.2px;">&#9906; HealthShield</span>
                  </td>
                  <td style="text-align:right; vertical-align:middle;">
                    <span style="color:#7a93b8; font-size:11px; letter-spacing:0.5px;">REF: ${this.escapeHtml(data.applicationNumber)}</span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <tr>
            <td style="padding:36px 40px 8px; text-align:center;">
              <div style="width:64px; height:64px; border-radius:50%; background-color:#eaf3de; border:2px solid #97c459; margin:0 auto 18px; line-height:60px;">
                <span style="color:#3b6d11; font-size:30px; font-weight:bold;">&#10003;</span>
              </div>
              <div style="font-size:21px; font-weight:bold; color:#1c2b3f; letter-spacing:-0.2px;">
                Your application has been approved
              </div>
              <div style="font-size:13px; color:#8b95a3; margin-top:8px;">
                Final decision made on ${decisionDateDisplay}
              </div>
            </td>
          </tr>

          <tr>
            <td style="padding:24px 40px 0;">
              <p style="font-size:14.5px; color:#2c3a4f; line-height:1.65; margin:0 0 4px;">
                Dear <strong>${this.escapeHtml(data.applicantName)}</strong>,
              </p>
              <p style="font-size:14px; color:#5b6776; line-height:1.75; margin:14px 0 0;">
                Congratulations. After a thorough review by our underwriting team, we're
                pleased to let you know that your health insurance application has been
                fully approved.
              </p>
            </td>
          </tr>

          <tr>
            <td style="padding:24px 40px 0;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f7f9fb; border:1px solid #e8edf3; border-radius:12px;">
                <tr>
                  <td style="padding:20px 22px;">
                    <div style="font-size:11px; font-weight:bold; color:#8b95a3; text-transform:uppercase; letter-spacing:0.6px; margin-bottom:14px;">
                      Policy summary
                    </div>
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:13px;">
                      <tr>
                        <td style="padding:6px 0; color:#8b95a3;">Application ID</td>
                        <td style="padding:6px 0; text-align:right; color:#1c2b3f; font-weight:bold; font-family:monospace;">${this.escapeHtml(data.applicationNumber)}</td>
                      </tr>
                      <tr>
                        <td style="padding:6px 0; color:#8b95a3; border-top:1px solid #eaeef3;">Coverage approved</td>
                        <td style="padding:6px 0; text-align:right; color:#1c2b3f; font-weight:bold; border-top:1px solid #eaeef3;">${coverageDisplay}</td>
                      </tr>
                      <tr>
                        <td style="padding:6px 0; color:#8b95a3; border-top:1px solid #eaeef3;">Submitted on</td>
                        <td style="padding:6px 0; text-align:right; color:#1c2b3f; border-top:1px solid #eaeef3;">${submittedDisplay}</td>
                      </tr>
                      <tr>
                        <td style="padding:6px 0; color:#8b95a3; border-top:1px solid #eaeef3;">Approved by</td>
                        <td style="padding:6px 0; text-align:right; color:#1c2b3f; border-top:1px solid #eaeef3;">${this.escapeHtml(data.approvedBy)}</td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <tr>
            <td style="padding:20px 40px 0;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="background-color:#eaf3de; border-left:3px solid #3b6d11; padding:16px 20px;">
                    <div style="font-size:11px; font-weight:bold; color:#3b6d11; text-transform:uppercase; letter-spacing:0.6px; margin-bottom:7px;">
                      Next steps
                    </div>
                    <div style="font-size:13.5px; color:#1c2b3f; line-height:1.6;">
                      Your policy document will be generated and sent to this email address
                      within 3&ndash;5 business days. Please ensure your first premium payment
                      is completed to activate coverage.
                    </div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <tr>
            <td style="padding:26px 40px 0;">
              <div style="font-size:11px; font-weight:bold; color:#8b95a3; text-transform:uppercase; letter-spacing:0.6px; margin-bottom:14px;">
                Application journey
              </div>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td width="33%" style="text-align:center;">
                    <div style="width:32px; height:32px; border-radius:50%; background-color:#eaf3de; border:2px solid #7fb544; margin:0 auto 6px; line-height:28px;">
                      <span style="color:#3b6d11; font-size:14px;">&#10003;</span>
                    </div>
                    <div style="font-size:11px; font-weight:600; color:#1c2b3f;">Applicant</div>
                    <div style="font-size:10px; color:#3b6d11;">Submitted</div>
                  </td>
                  <td width="33%" style="text-align:center;">
                    <div style="width:32px; height:32px; border-radius:50%; background-color:#eaf3de; border:2px solid #7fb544; margin:0 auto 6px; line-height:28px;">
                      <span style="color:#3b6d11; font-size:14px;">&#10003;</span>
                    </div>
                    <div style="font-size:11px; font-weight:600; color:#1c2b3f;">Policy manager</div>
                    <div style="font-size:10px; color:#3b6d11;">Approved</div>
                  </td>
                  <td width="33%" style="text-align:center;">
                    <div style="width:32px; height:32px; border-radius:50%; background-color:#eaf3de; border:2px solid #7fb544; margin:0 auto 6px; line-height:28px;">
                      <span style="color:#3b6d11; font-size:14px;">&#10003;</span>
                    </div>
                    <div style="font-size:11px; font-weight:600; color:#1c2b3f;">Main manager</div>
                    <div style="font-size:10px; color:#3b6d11;">Approved</div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <tr>
            <td style="padding:28px 40px 0;">
              <p style="font-size:14px; color:#5b6776; line-height:1.75; margin:0;">
                Thank you for choosing HealthShield to protect what matters most. We're glad
                to have you covered, and our support team is here if you have any questions
                before your policy documents arrive.
              </p>
            </td>
          </tr>

          <tr>
            <td style="padding:26px 40px 0; text-align:center;">
              <a href="#" style="display:inline-block; background-color:#15294a; color:#ffffff; font-size:13.5px; font-weight:bold; text-decoration:none; padding:13px 34px; border-radius:9px;">
                View my application
              </a>
            </td>
          </tr>

          <tr>
            <td style="padding:22px 40px 32px; text-align:center;">
              <p style="font-size:12.5px; color:#8b95a3; line-height:1.6; margin:0;">
                Questions about your policy? Reach our support team at
                <a href="mailto:support@healthshield.in" style="color:#15294a; text-decoration:none; font-weight:bold;">support@healthshield.in</a>
              </p>
            </td>
          </tr>

          <tr>
            <td style="background-color:#f7f9fb; padding:20px 40px; border-top:1px solid #e8edf3; text-align:center;">
              <div style="font-size:11px; color:#a3acba;">
                This is an automated message from HealthShield. Please don't reply to this email.
              </div>
              <div style="font-size:11px; color:#c2cad6; margin-top:4px;">
                &copy; 2026 HealthShield Insurance Portal. All rights reserved.
              </div>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>
    `.trim();
  }

  private formatCoverage(amount: number | null | undefined): string {
    if (!amount) return '—';
    if (amount >= 10000000) return `\u20b9${(amount / 10000000).toFixed(1)} Cr`;
    if (amount >= 100000) return `\u20b9${(amount / 100000).toFixed(0)} L`;
    return `\u20b9${amount.toLocaleString('en-IN')}`;
  }

  private formatDate(dateStr: string | null | undefined): string {
    if (!dateStr) return '—';
    try {
      return new Date(dateStr).toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
    } catch {
      return '—';
    }
  }

  private escapeHtml(text: string): string {
    if (!text) return '';
    return text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }
}
