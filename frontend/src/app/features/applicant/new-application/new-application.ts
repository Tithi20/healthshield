import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { ToastModule } from 'primeng/toast';
import { SkeletonModule } from 'primeng/skeleton';
import { MessageService } from 'primeng/api';
import { DialogModule } from 'primeng/dialog';
import { ApplicationService } from '../../../core/services/application.service';
import { RulesPopup } from './rules-popup/rules-popup';

export interface FieldState {
  value: string;
  valid: boolean;
  errorReason: string | null;
  locked: boolean;
}

export interface AiVerification {
  completeness: string;
  confidence: string;
  recommendation: string;
  anomalies?: string[];
  suggestions?: string[];
  policyInsights?: string[];
}

@Component({
  selector: 'app-new-application',
  standalone: true,
  imports: [CommonModule, FormsModule, ToastModule, SkeletonModule, DialogModule, RulesPopup],
  providers: [MessageService],
  templateUrl: './new-application.html',
  styleUrl: './new-application.scss',
})
export class NewApplication implements OnInit, OnDestroy {
  // ── Upload state ─────────────────────────────────────────────────────────
  selectedFile: File | null = null;
  uploadedFileName: string = '';
  uploadedFileSize: string = '';
  pdfObjectUrl: string = '';
  safePdfUrl: SafeResourceUrl = '';
  isExtracting: boolean = false;
  extractionDone: boolean = false;

  // ── Draft restore state ───────────────────────────────────────────────────
  isDraftRestore: boolean = false;
  isLoadingDraftPdf: boolean = false; // spinner while fetching PDF from backend

  // ── Rules popup ────────────────────────────────────────────────────────────
  showRulesPopup = false;
  openRulesPopup() {
    this.showRulesPopup = true;
  }
  closeRulesPopup() {
    this.showRulesPopup = false;
  }

  // ── AI results ────────────────────────────────────────────────────────────
  aiSummary: string[] = [];
  aiVerification: AiVerification = {
    completeness: '',
    confidence: '',
    recommendation: '',
    anomalies: [],
    suggestions: [],
    policyInsights: [
      'Health insurance premiums depend on age, BMI, pre-existing conditions, and coverage amount.',
      'A longer policy term (20–30 years) generally gives a lower annual premium.',
      'Declare all pre-existing conditions honestly to avoid claim rejection.',
      'Nominating a spouse or child ensures faster claim settlement.',
    ],
  };
  llmProvider: string = '';

  // ── Form fields ───────────────────────────────────────────────────────────
  fields: Record<string, FieldState> = {};

  get errorCount(): number {
    return Object.values(this.fields).filter((f) => !f.valid).length;
  }

  get allValid(): boolean {
    return this.errorCount === 0 && this.extractionDone;
  }

  currentApplicationId: string | null = null;
  currentApplicationNumber: string = '';

  // ── Dropdown options ──────────────────────────────────────────────────────
  dropdownFields: Record<string, string[]> = {
    gender: ['Male', 'Female', 'Other'],
    employmentType: ['Service Based', 'Business', 'Self-Employed', 'Unemployed', 'Retired'],
    smoker: ['Yes', 'No'],
    alcoholic: ['Yes', 'No'],
    premiumPaymentMode: ['Annual', 'Quarterly', 'Monthly'],
    nomineeRelation: ['Spouse', 'Child', 'Parent', 'Sibling', 'Other'],
  };

  sections = [
    {
      label: 'A. Personal Information',
      fields: [
        'fullName',
        'dateOfBirth',
        'gender',
        'panNumber',
        'aadhaarNumber',
        'phoneNumber',
        'emailId',
      ],
    },
    {
      label: 'B. Occupation Details',
      fields: ['occupation', 'employerName', 'annualIncome', 'employmentType'],
    },
    {
      label: 'C. Health Information',
      fields: ['preExistingConditions', 'smoker', 'alcoholic', 'heightCm', 'weightKg'],
    },
    {
      label: 'D. Insurance Coverage',
      fields: ['coverageAmount', 'policyTermYears', 'premiumPaymentMode'],
    },
    {
      label: 'E. Nominee Details',
      fields: ['nomineeName', 'nomineeRelation', 'nomineeDateOfBirth'],
    },
  ];

  fieldLabels: Record<string, string> = {
    fullName: 'Full Name',
    dateOfBirth: 'Date of Birth',
    gender: 'Gender',
    panNumber: 'PAN Number',
    aadhaarNumber: 'Aadhaar Number',
    phoneNumber: 'Phone Number',
    emailId: 'Email ID',
    occupation: 'Occupation',
    employerName: 'Employer Name',
    annualIncome: 'Annual Income (₹)',
    employmentType: 'Employment Type',
    preExistingConditions: 'Pre-existing Conditions',
    smoker: 'Smoker',
    alcoholic: 'Alcoholic',
    heightCm: 'Height (cm)',
    weightKg: 'Weight (kg)',
    coverageAmount: 'Coverage Amount (₹)',
    policyTermYears: 'Policy Term (Years)',
    premiumPaymentMode: 'Premium Payment Mode',
    nomineeName: 'Nominee Name',
    nomineeRelation: 'Relationship',
    nomineeDateOfBirth: 'Nominee Date of Birth',
  };

  isSavingDraft = false;
  isSubmitting = false;

  constructor(
    private appService: ApplicationService,
    private messageService: MessageService,
    private sanitizer: DomSanitizer,
    private router: Router,
  ) {}

  ngOnInit() {
    this.initEmptyFields();

    // Read router navigation state — only available during the navigation
    // that triggered this component load
    const state = history.state as any;

    if (state?.isDraftRestore && state?.fields && state?.applicationId) {
      this.restoreDraftFromState(state);
    }
  }

  // ── Restore draft: populate fields + fetch PDF from backend ───────────────
  private restoreDraftFromState(state: any) {
    this.isDraftRestore = true;
    this.extractionDone = true; // go straight to review view
    this.currentApplicationId = state.applicationId;
    this.currentApplicationNumber = state.applicationNumber ?? '';
    this.uploadedFileName = state.pdfOriginalName ?? 'Saved application PDF';
    this.uploadedFileSize = '';

    // ── Restore field states ────────────────────────────────────────────────
    if (state.fields && typeof state.fields === 'object') {
      Object.keys(state.fields).forEach((key) => {
        const saved = state.fields[key];

        let value = saved.value ?? '';

        if (key === 'nomineeRelation') {
          switch (value.toLowerCase()) {
            case 'father':
            case 'mother':
              value = 'Parent';
              break;

            case 'husband':
            case 'wife':
              value = 'Spouse';
              break;

            case 'son':
            case 'daughter':
              value = 'Child';
              break;

            case 'brother':
            case 'sister':
              value = 'Sibling';
              break;
          }
        }

        this.fields[key] = {
          value,
          valid: saved.valid ?? false,
          errorReason: saved.errorReason ?? null,
          locked: saved.locked ?? saved.valid,
        };
      });
    }

    // ── Fetch the stored PDF from the backend and show in viewer ────────────
    // This avoids asking the user to re-upload the same file
    this.isLoadingDraftPdf = true;

    this.appService.getPdfBlob(state.applicationId).subscribe({
      next: (blob) => {
        this.isLoadingDraftPdf = false;

        // Revoke any previous blob URL
        if (this.pdfObjectUrl) URL.revokeObjectURL(this.pdfObjectUrl);

        // Create a local blob URL from the downloaded PDF bytes
        this.pdfObjectUrl = URL.createObjectURL(blob);
        this.safePdfUrl = this.sanitizer.bypassSecurityTrustResourceUrl(this.pdfObjectUrl);

        // Create a pseudo File object so Save Draft / Submit can re-use
        // the same PDF without forcing a new upload
        // We store the blob as a File so saveApplication() can send it
        const file = new File([blob], state.pdfOriginalName ?? 'application.pdf', {
          type: 'application/pdf',
        });
        this.selectedFile = file;

        this.messageService.add({
          severity: 'info',
          summary: 'Draft Restored',
          detail: `${state.applicationNumber} loaded. ${this.errorCount} field(s) need correction.`,
          life: 5000,
        });
      },
      error: () => {
        this.isLoadingDraftPdf = false;
        // PDF fetch failed — still show fields, just not the PDF viewer
        this.messageService.add({
          severity: 'warn',
          summary: 'Draft Restored',
          detail: `Fields restored for ${state.applicationNumber}. PDF could not be loaded — please re-upload.`,
          life: 6000,
        });
      },
    });
  }

  ngOnDestroy() {
    if (this.pdfObjectUrl) URL.revokeObjectURL(this.pdfObjectUrl);
  }

  initEmptyFields() {
    Object.keys(this.fieldLabels).forEach((k) => {
      this.fields[k] = { value: '', valid: false, errorReason: 'Not yet extracted', locked: false };
    });
  }

  // ── File selection (upload or replace PDF) ────────────────────────────────
  onFileSelected(event: Event | DragEvent) {
    let file: File | null = null;

    if (event instanceof DragEvent) {
      event.preventDefault();
      file = event.dataTransfer?.files?.[0] ?? null;
    } else {
      file = (event.target as HTMLInputElement).files?.[0] ?? null;
    }

    if (!file) return;

    if (file.type !== 'application/pdf') {
      this.messageService.add({
        severity: 'error',
        summary: 'Invalid File',
        detail: 'Only PDF files are accepted.',
        life: 4000,
      });
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      this.messageService.add({
        severity: 'error',
        summary: 'File Too Large',
        detail: 'Maximum file size is 10 MB.',
        life: 4000,
      });
      return;
    }

    if (this.pdfObjectUrl) URL.revokeObjectURL(this.pdfObjectUrl);

    this.selectedFile = file;
    this.uploadedFileName = file.name;
    this.uploadedFileSize = (file.size / 1024).toFixed(1) + ' KB';
    this.pdfObjectUrl = URL.createObjectURL(file);
    this.safePdfUrl = this.sanitizer.bypassSecurityTrustResourceUrl(this.pdfObjectUrl);

    // ── Key fix: distinguish REPLACE vs fresh upload ─────────────────────
    // If we're in draft restore mode, replacing the PDF should update the
    // viewer but NOT trigger re-extraction or clear field data
    if (this.isDraftRestore && this.extractionDone) {
      // Just update the viewer — keep all existing field states
      // The applicant has replaced the PDF but their corrections remain
      this.messageService.add({
        severity: 'info',
        summary: 'PDF Updated',
        detail: 'PDF viewer updated. Your field data is preserved.',
        life: 3000,
      });
      return;
    }

    // Fresh upload (not a draft restore) — reset extraction state
    if (this.extractionDone) {
      this.extractionDone = false;
      this.initEmptyFields();
      this.aiSummary = [];
      this.isDraftRestore = false;
    }
  }

  // ── Upload + LLM extraction (fresh upload flow only) ─────────────────────
  uploadAndExtract() {
    if (!this.selectedFile) return;
    this.isExtracting = true;

    this.appService.extractPdf(this.selectedFile).subscribe({
      next: (res) => {
        this.isExtracting = false;
        this.extractionDone = true;
        this.isDraftRestore = false;
        this.aiSummary = res.summary ?? [];
        this.llmProvider = res.aiVerification?.llmProvider ?? 'gemini-2.5-flash';

        this.aiVerification = {
          completeness: res.aiVerification?.completeness ?? '',
          confidence: res.aiVerification?.confidence ?? '',
          recommendation: res.aiVerification?.recommendation ?? '',
          anomalies: res.aiVerification?.anomalies ?? [],
          suggestions: res.aiVerification?.suggestions ?? [],
          policyInsights: res.aiVerification?.policyInsights ?? this.aiVerification.policyInsights,
        };

        if (res.fields) {
          Object.keys(res.fields).forEach((k) => {
            const f = res.fields[k];

            let value = f.value ?? '';

            // Normalize nominee relation
            if (k === 'nomineeRelation') {
              switch (value.toLowerCase()) {
                case 'father':
                case 'mother':
                  value = 'Parent';
                  break;

                case 'husband':
                case 'wife':
                  value = 'Spouse';
                  break;

                case 'son':
                case 'daughter':
                  value = 'Child';
                  break;

                case 'brother':
                case 'sister':
                  value = 'Sibling';
                  break;
              }
            }

            this.fields[k] = {
              value,
              valid: f.valid,
              errorReason: f.errorReason ?? null,
              locked: f.valid,
            };
          });
        }

        this.messageService.add({
          severity: this.errorCount > 0 ? 'warn' : 'success',
          summary: 'PDF Analysed',
          detail:
            this.errorCount > 0
              ? `${this.errorCount} field(s) need your attention.`
              : 'All fields extracted and validated successfully.',
          life: 4000,
        });
      },
      error: (err) => {
        this.isExtracting = false;
        this.messageService.add({
          severity: 'error',
          summary: 'Extraction Failed',
          detail: err.message,
          life: 5000,
        });
      },
    });
  }

  replacePdf(fileInput: HTMLInputElement) {
    fileInput.value = '';
    fileInput.click();
  }

  // ── Live re-validation ────────────────────────────────────────────────────
  onFieldChange(key: string) {
    const error = this.validateField(key, this.fields[key]?.value ?? '');
    this.fields[key].valid = error === null;
    this.fields[key].errorReason = error;
    if (error === null) this.fields[key].locked = false;
  }

  validateField(key: string, value: string): string | null {
    const v = value?.toString().trim() ?? '';
    switch (key) {
      case 'fullName':
      case 'nomineeName':
        if (!v) return 'This field is required.';
        if (!/^[a-zA-Z\s\-]+$/.test(v)) return 'Must contain letters only.';
        return null;
      case 'dateOfBirth':
      case 'nomineeDateOfBirth':
        if (!v) return 'Date is required.';
        if (!/(\d{4}-\d{2}-\d{2}|\d{2}\/\d{2}\/\d{4})/.test(v))
          return 'Use YYYY-MM-DD or DD/MM/YYYY.';
        return null;
      case 'gender':
        if (!v) return 'Gender is required.';
        if (!['Male', 'Female', 'Other'].includes(v)) return 'Select Male, Female, or Other.';
        return null;
      case 'panNumber':
        if (!v) return 'PAN is required.';
        if (!/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(v.toUpperCase())) return 'Format: ABCDE1234F';
        return null;
      case 'aadhaarNumber':
        if (!v) return 'Aadhaar is required.';
        if (!/^\d{12}$/.test(v)) return 'Must be 12 digits.';
        return null;
      case 'phoneNumber':
        if (!v) return 'Phone is required.';
        if (!/^\d{10}$/.test(v)) return 'Must be 10 digits.';
        return null;
      case 'emailId':
        if (!v) return 'Email is required.';
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return 'Enter a valid email.';
        return null;
      case 'annualIncome':
        if (!v) return 'Income is required.';
        if (isNaN(Number(v.replace(/[^0-9.]/g, ''))) || Number(v.replace(/[^0-9.]/g, '')) <= 0)
          return 'Must be a positive number.';
        return null;
      case 'heightCm':
        if (!v) return 'Height is required.';
        if (isNaN(Number(v)) || Number(v) < 50 || Number(v) > 250) return 'Must be 50–250 cm.';
        return null;
      case 'weightKg':
        if (!v) return 'Weight is required.';
        if (isNaN(Number(v)) || Number(v) < 10 || Number(v) > 300) return 'Must be 10–300 kg.';
        return null;
      case 'coverageAmount':
        if (!v) return 'Coverage is required.';
        if (
          isNaN(Number(v.replace(/[^0-9.]/g, ''))) ||
          Number(v.replace(/[^0-9.]/g, '')) < 100000 ||
          Number(v.replace(/[^0-9.]/g, '')) > 10000000
        )
          return '₹1L–₹1Cr only.';
        return null;
      case 'policyTermYears':
        if (!v) return 'Policy term is required.';
        if (!['1', '2', '3', '5', '10', '15', '20', '30'].includes(v.toString()))
          return '1,2,3,5,10,15,20 or 30 years.';
        return null;
      case 'employmentType':
        if (!v) return 'Employment Type is required.';
        if (!['Service Based', 'Business', 'Self-Employed', 'Unemployed', 'Retired'].includes(v))
          return 'Invalid employment type.';
        return null;
      case 'smoker':
      case 'alcoholic':
        if (!v) return 'Required.';
        if (!['Yes', 'No'].includes(v)) return 'Yes or No only.';
        return null;
      case 'premiumPaymentMode':
        if (!v) return 'Payment mode is required.';
        if (!['Annual', 'Quarterly', 'Monthly'].includes(v))
          return 'Select Annual, Quarterly, or Monthly.';
        return null;
      case 'nomineeRelation':
        if (!v) return 'Relation is required.';
        if (!['Spouse', 'Child', 'Parent', 'Sibling', 'Other'].includes(v))
          return 'Select a valid relation.';
        return null;
      default:
        if (!v) return 'Required.';
        return null;
    }
  }

  isDropdown(key: string): boolean {
    return key in this.dropdownFields;
  }

  downloadTemplate() {
    this.appService.downloadTemplate().subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'HealthShield_Application_Template.docx';
        a.click();
        URL.revokeObjectURL(url);
      },
      error: () =>
        this.messageService.add({
          severity: 'error',
          summary: 'Download Failed',
          detail: 'Could not download template.',
          life: 4000,
        }),
    });
  }

  // ── Save Draft ────────────────────────────────────────────────────────────
  // Works even without a new file upload — uses existing selectedFile
  // which was set from the backend blob in draft restore mode
  saveDraft() {
    if (!this.selectedFile) {
      this.messageService.add({
        severity: 'warn',
        summary: 'No PDF',
        detail: 'Please upload a PDF before saving.',
        life: 4000,
      });
      return;
    }
    this.isSavingDraft = true;

    this.appService
      .saveApplication(this.buildPayload('draft'), this.selectedFile, this.currentApplicationId)
      .subscribe({
        next: (res) => {
          this.isSavingDraft = false;
          this.currentApplicationId = res.applicationId;
          this.currentApplicationNumber = res.applicationNumber;
          this.messageService.add({
            severity: 'info',
            summary: 'Draft Saved',
            detail: `Saved as ${res.applicationNumber}.`,
            life: 4000,
          });
        },
        error: (err) => {
          this.isSavingDraft = false;
          this.messageService.add({
            severity: 'error',
            summary: 'Save Failed',
            detail: err.message,
            life: 4000,
          });
        },
      });
  }

  // // ── Submit ────────────────────────────────────────────────────────────────

  showSubmitConfirm = false;

  get totalFieldCount(): number {
    return Object.keys(this.fields).length;
  }

  openSubmitConfirm() {
    console.log('inside openSubmit ');
    if (!this.allValid) return;
    if (!this.selectedFile) {
      this.messageService.add({
        severity: 'warn',
        summary: 'No PDF',
        detail: 'Please upload a PDF before submitting.',
        life: 4000,
      });
      return;
    }
    this.showSubmitConfirm = true;
  }

  // Called by "Yes, Submit" inside the confirmation dialog
  confirmSubmit() {
    this.showSubmitConfirm = false;
    this.isSubmitting = true;

    this.appService
      .saveApplication(this.buildPayload('submitted'), this.selectedFile, this.currentApplicationId)
      .subscribe({
        next: (res) => {
          this.isSubmitting = false;
          this.messageService.add({
            severity: 'success',
            summary: 'Application Submitted!',
            detail: `${res.applicationNumber} has been submitted successfully. The Policy Manager will review it shortly.`,
            life: 6000,
          });
          // Reset the form
          if (this.pdfObjectUrl) URL.revokeObjectURL(this.pdfObjectUrl);
          this.selectedFile = null;
          this.pdfObjectUrl = '';
          this.extractionDone = false;
          this.isDraftRestore = false;
          this.initEmptyFields();
          this.aiSummary = [];
          this.currentApplicationId = null;
          this.currentApplicationNumber = '';
        },
        error: (err) => {
          this.isSubmitting = false;
          this.messageService.add({
            severity: 'error',
            summary: 'Submission Failed',
            detail: err.message,
            life: 5000,
          });
        },
      });
  }

  buildPayload(status: 'draft' | 'submitted') {
    const fieldData: Record<string, any> = {};
    Object.keys(this.fields).forEach((k) => {
      let value = this.fields[k].value;
      // Map display label → DB value for employment type
      if (k === 'employmentType') {
        const map: Record<string, string> = {
          'Service Based': 'salaried',
          'Self-Employed': 'self_employed',
          Business: 'business',
          Unemployed: 'unemployed',
          Retired: 'retired',
        };
        value = map[value] ?? value;
      }
      fieldData[k] = {
        value,
        valid: this.fields[k].valid,
        errorReason: this.fields[k].errorReason,
      };
    });
    return { fields: fieldData, status, aiSummary: this.aiSummary };
  }
}
