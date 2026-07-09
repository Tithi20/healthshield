import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { PmService } from '../../../core/services/pm.service';
import { ApplicationService } from '../../../core/services/application.service';
import {
  PmApplicationHeader,
  PmReviewSections,
  PmAiAnalysis,
  PmDecisionType,
  ESCALATION_REASONS,
} from '../../../shared/models/pm.model';
import { UnderwritingResult } from '../../../shared/models/underwriting.model';
import { UnderwritingPanel } from '../../../shared/components/underwriting-panel/underwriting-panel';

@Component({
  selector: 'app-pm-review',
  standalone: true,
  imports: [CommonModule, FormsModule, UnderwritingPanel],
  templateUrl: './pm-review.html',
  styleUrl: './pm-review.scss',
})
export class PmReview implements OnInit, OnDestroy {
  applicationId = '';

  // ── 6a — header state ─────────────────────────────────────────────────────
  application: PmApplicationHeader | null = null;
  isLoadingReview = true;
  loadError = '';

  // ── 6b — PDF viewer state ─────────────────────────────────────────────────
  pdfObjectUrl = '';
  safePdfUrl: SafeResourceUrl = '';
  isLoadingPdf = true;
  pdfLoadError = '';

  // ── 6c — AI analysis state ────────────────────────────────────────────────
  aiAnalysis: PmAiAnalysis | null = null;

  // ── 6d — OCR field details state ──────────────────────────────────────────
  sections: PmReviewSections | null = null;

  sectionLabels: Record<string, string> = {
    basicDetails: 'A. Personal Information',
    occupationDetails: 'B. Occupation Details',
    healthInformation: 'C. Health Information',
    insuranceCoverage: 'D. Insurance Coverage',
    nomineeDetails: 'E. Nominee Details',
  };

  fieldLabels: Record<string, string> = {
    full_name: 'Full Name',
    date_of_birth: 'Date of Birth',
    pan_number: 'PAN Number',
    aadhaar_number: 'Aadhaar Number',
    address: 'Address',
    phone: 'Phone',
    email: 'Email',
    occupation: 'Occupation',
    employer_name: 'Employer Name',
    annual_income: 'Annual Income',
    employment_type: 'Employment Type',
    pre_existing_conditions: 'Pre-existing Conditions',
    smoker: 'Smoker',
    alcoholic: 'Alcoholic',
    height_cm: 'Height (cm)',
    weight_kg: 'Weight (kg)',
    bmi: 'BMI',
    blood_group: 'Blood Group',
    policy_term_years: 'Policy Term (Years)',
    coverage_amount: 'Coverage Amount',
    premium_payment_mode: 'Payment Mode',
    nominee_name: 'Nominee Name',
    nominee_date_of_birth: 'Nominee DOB',
    relationship: 'Relationship',
    share_percentage: 'Share %',
  };

  hiddenFields = ['id', 'application_id', 'created_at', 'updated_at'];

  // ── underwriting panel state ──────────────────────────────────────────────
  underwritingResult: UnderwritingResult | null = null;

  // ── 6f — decision dialogs state ───────────────────────────────────────────
  // remarks lives here and is bound inside each dialog — cleared on close
  remarks = '';

  showApproveDialog = false;
  showEscalateDialog = false;
  showRejectDialog = false;
  showSuccessScreen = false;

  escalationReasons = ESCALATION_REASONS;
  selectedEscalationReason = '';
  rejectReason = '';

  isSubmittingDecision = false;
  decisionResultType: PmDecisionType | null = null;
  decisionResultMessage = '';

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private pmService: PmService,
    private applicationService: ApplicationService,
    private sanitizer: DomSanitizer,
    private cdr: ChangeDetectorRef,
  ) {}

  // ── Decision-locking ──────────────────────────────────────────────────────
  get isActionable(): boolean {
    return this.application?.status === 'submitted';
  }

  get lockedReasonText(): string {
    const s = this.application?.status;
    if (s === 'escalated')
      return 'This application has already been escalated to the Main Manager. You can no longer take action on it.';
    if (s === 'pm_approved')
      return 'This application has already been approved and forwarded to the Main Manager. You can no longer take action on it.';
    if (s === 'rejected')
      return 'This application has already been rejected. No further action is possible.';
    return '';
  }

  ngOnInit() {
    this.applicationId = this.route.snapshot.paramMap.get('id') ?? '';
    if (!this.applicationId) {
      this.loadError = 'No application ID provided.';
      this.isLoadingReview = false;
      return;
    }
    this.loadPdf();
    this.loadReviewData();
  }

  ngOnDestroy() {
    if (this.pdfObjectUrl) URL.revokeObjectURL(this.pdfObjectUrl);
  }

  // ── PDF viewer ────────────────────────────────────────────────────────────
  loadPdf() {
    this.isLoadingPdf = true;
    this.pdfLoadError = '';
    this.applicationService.getPdfBlob(this.applicationId).subscribe({
      next: (blob) => {
        this.pdfObjectUrl = URL.createObjectURL(blob);
        this.safePdfUrl = this.sanitizer.bypassSecurityTrustResourceUrl(this.pdfObjectUrl);
        this.isLoadingPdf = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.isLoadingPdf = false;
        this.pdfLoadError = err?.message ?? 'Could not load the PDF document.';
        this.cdr.detectChanges();
      },
    });
  }

  // ── Review data ───────────────────────────────────────────────────────────
  loadReviewData() {
    this.isLoadingReview = true;
    this.loadError = '';
    this.pmService.getReviewData(this.applicationId).subscribe({
      next: (res) => {
        this.application = res.application;
        this.sections = res.sections;
        this.aiAnalysis = res.aiAnalysis;
        this.underwritingResult = res.underwriting;
        this.isLoadingReview = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.isLoadingReview = false;
        this.loadError = err?.message ?? 'Failed to load review data.';
        this.cdr.detectChanges();
      },
    });
  }

  getSectionEntries(sectionKey: string): { label: string; value: string }[] {
    if (!this.sections) return [];
    const data = (this.sections as any)[sectionKey];
    if (!data) return [];
    return Object.keys(data)
      .filter((k) => !this.hiddenFields.includes(k) && data[k] !== null && data[k] !== '')
      .map((k) => ({ label: this.fieldLabels[k] ?? k, value: this.formatFieldValue(k, data[k]) }));
  }

  private formatFieldValue(key: string, value: any): string {
    if (key === 'smoker' || key === 'alcoholic') return value === 1 ? 'Yes' : 'No';
    if (key === 'coverage_amount' || key === 'annual_income')
      return `₹${Number(value).toLocaleString('en-IN')}`;
    if (key === 'share_percentage') return `${value}%`;
    return String(value);
  }

  get sectionKeys(): string[] {
    return Object.keys(this.sectionLabels);
  }

  // ── Risk factor helpers ───────────────────────────────────────────────────
  getRiskFactorIcon(type: string): string {
    if (type === 'bad') return 'pi pi-times-circle';
    if (type === 'warn') return 'pi pi-exclamation-triangle';
    return 'pi pi-check-circle';
  }

  getRiskFactorClass(type: string): string {
    if (type === 'bad') return 'rf-bad';
    if (type === 'warn') return 'rf-warn';
    return 'rf-ok';
  }

  // ── Status pill helpers ───────────────────────────────────────────────────
  getStatusPillClass(): string {
    const s = this.application?.status;
    if (s === 'escalated') return 'pill-escalated';
    if (s === 'pm_approved') return 'pill-approved-by-pm';
    if (s === 'rejected') return 'pill-rejected';
    return 'pill-pending';
  }

  getStatusDotClass(): string {
    const s = this.application?.status;
    if (s === 'escalated') return 'dot-escalated';
    if (s === 'pm_approved') return 'dot-approved';
    if (s === 'rejected') return 'dot-rejected';
    return 'dot-pending';
  }

  getStatusPillLabel(): string {
    const s = this.application?.status;
    if (s === 'escalated') return 'Escalated';
    if (s === 'pm_approved') return 'Approved — Awaiting Main Manager';
    if (s === 'rejected') return 'Rejected';
    if (s === 'submitted') return 'Pending Review';
    return 'Loading...';
  }

  getRiskChipClass(): string {
    const l = this.aiAnalysis?.riskLevel;
    if (l === 'high') return 'pill-high';
    if (l === 'medium') return 'pill-med';
    if (l === 'low') return 'pill-low';
    return 'pill-unknown';
  }

  getRiskChipLabel(): string {
    const l = this.aiAnalysis?.riskLevel;
    if (l === 'high') return 'High Risk';
    if (l === 'medium') return 'Medium Risk';
    if (l === 'low') return 'Low Risk';
    return 'Risk Pending';
  }

  get riskNeedlePosition(): number {
    return this.aiAnalysis?.riskScore ?? 0;
  }

  get riskScoreColor(): string {
    const s = this.aiAnalysis?.riskScore ?? 0;
    if (s >= 80) return '#A32D2D';
    if (s >= 50) return '#854F0B';
    return '#3B6D11';
  }

  // ── Decision dialogs ──────────────────────────────────────────────────────

  openApproveDialog() {
    if (!this.isActionable) return;
    this.remarks = '';
    this.showApproveDialog = true;
  }

  openEscalateDialog() {
    if (!this.isActionable) return;
    this.remarks = '';
    this.selectedEscalationReason = '';
    this.showEscalateDialog = true;
  }

  openRejectDialog() {
    if (!this.isActionable) return;
    this.remarks = '';
    this.rejectReason = '';
    this.showRejectDialog = true;
  }

  closeAllDialogs() {
    this.showApproveDialog = false;
    this.showEscalateDialog = false;
    this.showRejectDialog = false;
    this.remarks = '';
  }

  get isRejectReasonValid(): boolean {
    return this.rejectReason.trim().length >= 10;
  }

  confirmApprove() {
    this.isSubmittingDecision = true;
    this.pmService
      .decide(this.applicationId, {
        decision: 'approved',
        remarks: this.remarks.trim() || undefined,
      })
      .subscribe({
        next: (res) => this.handleDecisionSuccess('approved', res.applicationNumber),
        error: (err) => this.handleDecisionError(err),
      });
  }

  confirmEscalate() {
    if (!this.selectedEscalationReason) return;
    this.isSubmittingDecision = true;
    this.pmService
      .decide(this.applicationId, {
        decision: 'escalated',
        escalationReason: this.selectedEscalationReason,
        remarks: this.remarks.trim() || undefined,
      })
      .subscribe({
        next: (res) => this.handleDecisionSuccess('escalated', res.applicationNumber),
        error: (err) => this.handleDecisionError(err),
      });
  }

  confirmReject() {
    if (!this.isRejectReasonValid) return;
    this.isSubmittingDecision = true;
    this.pmService
      .decide(this.applicationId, {
        decision: 'rejected',
        reason: this.rejectReason.trim(),
        remarks: this.remarks.trim() || undefined,
      })
      .subscribe({
        next: (res) => this.handleDecisionSuccess('rejected', res.applicationNumber),
        error: (err) => this.handleDecisionError(err),
      });
  }

  private handleDecisionSuccess(type: PmDecisionType, applicationNumber: string) {
    this.isSubmittingDecision = false;
    this.closeAllDialogs();
    this.decisionResultType = type;
    const messages: Record<PmDecisionType, string> = {
      approved: `${applicationNumber} has been approved and forwarded to the Main Manager for final sign-off.`,
      escalated: `${applicationNumber} has been escalated to the Main Manager. You can no longer take action on this application.`,
      rejected: `${applicationNumber} has been rejected. The applicant has been notified.`,
    };
    this.decisionResultMessage = messages[type];
    this.showSuccessScreen = true;
    this.cdr.detectChanges();
  }

  private handleDecisionError(err: Error) {
    this.isSubmittingDecision = false;
    alert(err.message);
    this.cdr.detectChanges();
  }

  backToQueue() {
    this.router.navigate(['/policy-manager/queue']);
  }
  goBack() {
    this.router.navigate(['/policy-manager/queue']);
  }
}
