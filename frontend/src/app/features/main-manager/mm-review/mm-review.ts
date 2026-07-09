import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { MmService } from '../../../core/services/mm.service';
import { ApplicationService } from '../../../core/services/application.service';
import {
  MmApplicationHeader,
  MmPmDecisionSummary,
  MmReviewSections,
  MmAiAnalysis,
  MmDecisionType,
} from '../../../shared/models/mm.model';
import { UnderwritingResult } from '../../../shared/models/underwriting.model';
import { UnderwritingPanel } from '../../../shared/components/underwriting-panel/underwriting-panel';

@Component({
  selector: 'app-mm-review',
  standalone: true,
  imports: [CommonModule, FormsModule, UnderwritingPanel],
  templateUrl: './mm-review.html',
  styleUrl: './mm-review.scss',
})
export class MmReview implements OnInit, OnDestroy {
  applicationId = '';

  // ── 13a — header state ────────────────────────────────────────────────────
  application: MmApplicationHeader | null = null;
  isLoadingReview = true;
  loadError = '';

  // ── 13b — PDF viewer state ───────────────────────────────────────────────
  pdfObjectUrl = '';
  safePdfUrl: SafeResourceUrl = '';
  isLoadingPdf = true;
  pdfLoadError = '';

  // ── 13c — AI analysis state ──────────────────────────────────────────────
  aiAnalysis: MmAiAnalysis | null = null;

  // ── 13d — OCR field details state ────────────────────────────────────────
  sections: MmReviewSections | null = null;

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

  // ── 13e — PM Decision Summary state ──────────────────────────────────────
  pmDecisionSummary: MmPmDecisionSummary | null = null;

  // ── underwriting panel state ──────────────────────────────────────────────
  underwritingResult: UnderwritingResult | null = null;

  // ── 13g — decision dialogs state ─────────────────────────────────────────
  // remarks lives here and is bound inside each dialog — cleared on close
  remarks = '';

  showApproveDialog = false;
  showRejectDialog = false;
  showSuccessScreen = false;

  rejectReason = '';

  isSubmittingDecision = false;
  decisionResultType: MmDecisionType | null = null;
  decisionResultMessage = '';

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private mmService: MmService,
    private applicationService: ApplicationService,
    private sanitizer: DomSanitizer,
    private cdr: ChangeDetectorRef,
  ) {}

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
    this.mmService.getReviewData(this.applicationId).subscribe({
      next: (res) => {
        this.application = res.application;
        this.pmDecisionSummary = res.pmDecisionSummary;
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

  // ── AI analysis getters ───────────────────────────────────────────────────
  get recommendationVerdict(): 'APPROVE' | 'REJECT' | null {
    const rec = this.aiAnalysis?.finalRecommendation;
    if (!rec) return null;
    const first = rec.trim().split(/\s+/)[0].toUpperCase();
    if (first === 'APPROVE') return 'APPROVE';
    if (first === 'REJECT') return 'REJECT';
    return null;
  }

  get recommendationBody(): string {
    const rec = this.aiAnalysis?.finalRecommendation;
    if (!rec) return '';
    return rec.trim().split(/\s+/).slice(1).join(' ');
  }

  get recommendationVerdictClass(): string {
    if (this.recommendationVerdict === 'APPROVE') return 'verdict-approve';
    if (this.recommendationVerdict === 'REJECT') return 'verdict-reject';
    return '';
  }

  // ── OCR section helpers ───────────────────────────────────────────────────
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

  // ── PM Decision Summary helpers ───────────────────────────────────────────
  getPmDecisionClass(): string {
    const d = this.pmDecisionSummary?.decision;
    if (d === 'escalated') return 'pm-escalated';
    if (d === 'approved') return 'pm-approved';
    return '';
  }

  getPmDecisionLabel(): string {
    const d = this.pmDecisionSummary?.decision;
    if (d === 'escalated') return 'Escalated';
    if (d === 'approved') return 'Approved & Forwarded';
    return d ?? '—';
  }

  formatDateTime(dateStr: string | null | undefined): string {
    if (!dateStr) return '—';
    try {
      return new Date(dateStr).toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return '—';
    }
  }

  // ── Status pill helpers ───────────────────────────────────────────────────
  getStatusPillClass(): string {
    const s = this.application?.status;
    if (s === 'escalated') return 'pill-escalated';
    if (s === 'pm_approved') return 'pill-pm-approved';
    if (s === 'approved') return 'pill-approved';
    if (s === 'rejected') return 'pill-rejected';
    return 'pill-unknown';
  }

  getStatusPillLabel(): string {
    const s = this.application?.status;
    if (s === 'escalated') return 'Escalated by Policy Manager';
    if (s === 'pm_approved') return 'Approved by PM — Awaiting Final Decision';
    if (s === 'approved') return 'Finally Approved';
    if (s === 'rejected') return 'Finally Rejected';
    return 'Loading...';
  }

  // ── Decision locking ──────────────────────────────────────────────────────
  get isActionable(): boolean {
    const s = this.application?.status;
    return s === 'escalated' || s === 'pm_approved';
  }

  get lockedReasonText(): string {
    const s = this.application?.status;
    if (s === 'approved') return 'This application has already received final approval.';
    if (s === 'rejected') return 'This application has already been finally rejected.';
    return '';
  }

  // ── Decision dialogs ──────────────────────────────────────────────────────

  openApproveDialog() {
    if (!this.isActionable) return;
    this.remarks = '';
    this.showApproveDialog = true;
  }

  openRejectDialog() {
    if (!this.isActionable) return;
    this.remarks = '';
    this.rejectReason = '';
    this.showRejectDialog = true;
  }

  closeAllDialogs() {
    this.showApproveDialog = false;
    this.showRejectDialog = false;
    this.remarks = '';
  }

  get isRejectReasonValid(): boolean {
    return this.rejectReason.trim().length >= 10;
  }

  confirmApprove() {
    this.isSubmittingDecision = true;
    this.mmService
      .decide(this.applicationId, {
        decision: 'approved',
        remarks: this.remarks.trim() || undefined,
      })
      .subscribe({
        next: (res) => this.handleDecisionSuccess('approved', res.applicationNumber),
        error: (err) => this.handleDecisionError(err),
      });
  }

  confirmReject() {
    if (!this.isRejectReasonValid) return;
    this.isSubmittingDecision = true;
    this.mmService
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

  private handleDecisionSuccess(type: MmDecisionType, applicationNumber: string) {
    this.isSubmittingDecision = false;
    this.closeAllDialogs();
    this.decisionResultType = type;
    const messages: Record<MmDecisionType, string> = {
      approved: `${applicationNumber} has received final approval. The applicant has been notified by email.`,
      rejected: `${applicationNumber} has been finally rejected. The applicant has been notified by email.`,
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
    this.router.navigate(['/manager/queue']);
  }
  goBack() {
    this.router.navigate(['/manager/queue']);
  }
}
