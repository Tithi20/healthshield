import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink, Router } from '@angular/router';
import { TagModule } from 'primeng/tag';
import { ButtonModule } from 'primeng/button';
import { SkeletonModule } from 'primeng/skeleton';
import { DialogModule } from 'primeng/dialog';
import { ToastModule } from 'primeng/toast';
import { MessageService } from 'primeng/api';
import { ApplicationService } from '../../../core/services/application.service';

// One step in the visual progress tracker
interface ProgressStep {
  label: string; // e.g. "Applicant", "Policy Manager", "Main Manager"
  state: 'done' | 'current' | 'pending' | 'rejected' | 'escalated';
  sublabel?: string; // e.g. "Submitted 29 Jun" or "Escalated"
}

@Component({
  selector: 'app-history',
  standalone: true,
  imports: [
    CommonModule,
    RouterLink,
    TagModule,
    ButtonModule,
    SkeletonModule,
    DialogModule,
    ToastModule,
  ],
  providers: [MessageService],
  templateUrl: './history.html',
  styleUrl: './history.scss',
})
export class History implements OnInit {
  applications: any[] = [];
  isLoading = true;
  loadError = '';

  selectedApp: any = null;
  showDetail: boolean = false;
  isLoadingDraft: boolean = false;

  pageSize = 10;
  currentPage = 1;

  constructor(
    private appService: ApplicationService,
    private messageService: MessageService,
    private cdr: ChangeDetectorRef,
    private router: Router,
  ) {}

  ngOnInit(): void {
    this.loadApplications();
  }

  loadApplications(): void {
    this.isLoading = true;
    this.loadError = '';

    this.appService.getApplications().subscribe({
      next: (data) => {
        this.applications = Array.isArray(data?.applications) ? data.applications : [];
        this.isLoading = false;
        this.currentPage = 1;
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.isLoading = false;
        this.loadError = err?.message ?? 'Failed to load applications.';
        this.messageService.add({
          severity: 'error',
          summary: 'Load Failed',
          detail: this.loadError,
          life: 5000,
        });
        this.cdr.detectChanges();
      },
    });
  }

  // ── Pagination ────────────────────────────────────────────────────────────
  get totalPages(): number {
    return Math.max(1, Math.ceil(this.applications.length / this.pageSize));
  }

  get paginatedApplications(): any[] {
    const start = (this.currentPage - 1) * this.pageSize;
    return this.applications.slice(start, start + this.pageSize);
  }

  get pageNumbers(): number[] {
    return Array.from({ length: this.totalPages }, (_, i) => i + 1);
  }

  get paginationStart(): number {
    return this.applications.length === 0 ? 0 : (this.currentPage - 1) * this.pageSize + 1;
  }

  get paginationEnd(): number {
    return Math.min(this.currentPage * this.pageSize, this.applications.length);
  }

  goToPage(page: number) {
    if (page < 1 || page > this.totalPages) return;
    this.currentPage = page;
  }

  nextPage() {
    this.goToPage(this.currentPage + 1);
  }
  prevPage() {
    this.goToPage(this.currentPage - 1);
  }

  // ── Open detail popup ──────────────────────────────────────────────────────
  viewDetail(app: any) {
    this.selectedApp = app;
    this.showDetail = true;
    this.isLoadingDraft = false;
  }

  // ── Review a draft ─────────────────────────────────────────────────────────
  reviewDraft() {
    if (!this.selectedApp) return;

    this.isLoadingDraft = true;

    this.appService.getApplicationFields(this.selectedApp.id).subscribe({
      next: (draftData) => {
        this.isLoadingDraft = false;
        this.showDetail = false;

        this.router.navigate(['/applicant/new-application'], {
          state: {
            isDraftRestore: true,
            applicationId: draftData.applicationId,
            applicationNumber: draftData.applicationNumber,
            pdfOriginalName: draftData.pdfOriginalName,
            fields: draftData.fields,
          },
        });
      },
      error: (err) => {
        this.isLoadingDraft = false;
        this.messageService.add({
          severity: 'error',
          summary: 'Could Not Load Draft',
          detail: err?.message ?? 'Failed to load application data.',
          life: 5000,
        });
      },
    });
  }

  // ═══════════════════════════════════════════════════════════════════════
  // STATUS LABELS — distinct per real backend status, no more ambiguity
  // ═══════════════════════════════════════════════════════════════════════
  //
  // Every distinct backend status now gets its OWN label and colour.
  // No two different statuses ever look the same to the applicant again.

  getSeverity(status: string): 'success' | 'info' | 'warn' | 'danger' | 'secondary' {
    const map: Record<string, any> = {
      draft: 'secondary',
      submitted: 'info',
      under_review: 'info',
      pm_approved: 'info', // blue — still in progress, PM said yes
      escalated: 'warn', // amber — flagged for senior review
      approved: 'success', // green — fully and finally approved
      rejected: 'danger',
    };
    return map[status] ?? 'secondary';
  }

  getStatusLabel(status: string): string {
    const map: Record<string, string> = {
      draft: 'Draft',
      submitted: 'Submitted',
      under_review: 'Under Review',
      pm_approved: 'Approved by Manager', // distinct from final "Approved"
      escalated: 'Escalated for Review', // distinct from generic "Under Review"
      approved: 'Approved',
      rejected: 'Rejected',
    };
    return map[status] ?? status;
  }

  canReview(status: string): boolean {
    return status === 'draft';
  }

  // ═══════════════════════════════════════════════════════════════════════
  // PROGRESS TRACKER — builds the visual Applicant → PM → Manager steps
  // ═══════════════════════════════════════════════════════════════════════
  //
  // Returns an array of 3 steps describing exactly where this application
  // is in the pipeline, used by the detail dialog to render the stylised
  // progress bar instead of a flat status word.
  getProgressSteps(app: any): ProgressStep[] {
    const status = app?.status;

    // Step 1 is always "done" once submitted — the applicant's own part
    // is complete the moment they hit Submit. Drafts never reach this dialog
    // in a meaningful way since canReview() routes drafts to Review instead.
    const step1: ProgressStep = {
      label: 'Applicant',
      state: 'done',
      sublabel: app?.submitted_at ? 'Submitted' : 'Draft saved',
    };

    // Step 2 — Policy Manager's part of the journey
    let step2: ProgressStep;
    // Step 3 — Main Manager's part of the journey
    let step3: ProgressStep;

    switch (status) {
      case 'draft':
        // Not submitted yet — PM and Manager steps haven't started
        step2 = { label: 'Policy Manager', state: 'pending' };
        step3 = { label: 'Main Manager', state: 'pending' };
        step1.state = 'pending';
        break;

      case 'submitted':
      case 'under_review':
        // Sitting in the PM's queue, not yet acted on
        step2 = { label: 'Policy Manager', state: 'current', sublabel: 'Reviewing...' };
        step3 = { label: 'Main Manager', state: 'pending' };
        break;

      case 'pm_approved':
        // PM said yes — now waiting on Main Manager's final sign-off
        step2 = { label: 'Policy Manager', state: 'done', sublabel: 'Approved' };
        step3 = { label: 'Main Manager', state: 'current', sublabel: 'Reviewing...' };
        break;

      case 'escalated':
        // PM flagged this for senior review — also waiting on Main Manager,
        // but the path taken to get there is different, so we label it
        // distinctly even though both end at the same "current" step
        step2 = { label: 'Policy Manager', state: 'escalated', sublabel: 'Escalated' };
        step3 = { label: 'Main Manager', state: 'current', sublabel: 'Final review...' };
        break;

      case 'approved':
        // Fully done — both PM and Manager approved
        step2 = { label: 'Policy Manager', state: 'done', sublabel: 'Approved' };
        step3 = { label: 'Main Manager', state: 'done', sublabel: 'Approved' };
        break;

      case 'rejected':
        // IMPORTANT: In the current workflow, a Policy Manager reject
        // sets status directly to 'rejected' — the application NEVER
        // reaches the Main Manager in this path. So a 'rejected' status
        // always means the Policy Manager rejected it, full stop.
        //
        // (If a future Main Manager final-rejection flow is added with
        // its own distinct status value — e.g. 'mm_rejected' — that case
        // would be handled separately below, showing PM as 'done/Approved'
        // and Main Manager as 'rejected'. Until that exists, every
        // 'rejected' status seen here came from the PM stage.)
        step2 = { label: 'Policy Manager', state: 'rejected', sublabel: 'Rejected' };
        step3 = { label: 'Main Manager', state: 'pending', sublabel: 'Not reached' };
        break;

      default:
        step2 = { label: 'Policy Manager', state: 'pending' };
        step3 = { label: 'Main Manager', state: 'pending' };
    }

    return [step1, step2, step3];
  }

  // Icon shown inside each progress step circle, based on its state
  getStepIcon(state: ProgressStep['state']): string {
    if (state === 'done') return 'pi pi-check';
    if (state === 'current') return 'pi pi-spin pi-spinner';
    if (state === 'rejected') return 'pi pi-times';
    if (state === 'escalated') return 'pi pi-arrow-up-right';
    return 'pi pi-circle'; // pending
  }

  formatDate(dateStr: string | null): string {
    if (!dateStr) return '—';
    try {
      return new Date(dateStr).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
    } catch {
      return '—';
    }
  }

  formatCoverage(amount: number | null): string {
    if (!amount) return '—';
    if (amount >= 10000000) return `₹${(amount / 10000000).toFixed(1)}Cr`;
    if (amount >= 100000) return `₹${(amount / 100000).toFixed(0)}L`;
    return `₹${amount.toLocaleString('en-IN')}`;
  }
}
