import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { SkeletonModule } from 'primeng/skeleton';
import { PmService } from '../../../core/services/pm.service';
import { PmQueueItem } from '../../../shared/models/pm.model';

type FilterTab = 'all' | 'pending' | 'high_risk';

@Component({
  selector: 'app-pm-queue',
  standalone: true,
  imports: [CommonModule, FormsModule, SkeletonModule],
  templateUrl: './pm-queue.html',
  styleUrl: './pm-queue.scss',
})
export class PmQueue implements OnInit {
  // ── Raw data from API ─────────────────────────────────────────────────────
  allApplications: PmQueueItem[] = [];

  // ── UI state ──────────────────────────────────────────────────────────────
  isLoading = true;
  loadError = '';
  activeTab: FilterTab = 'all';
  searchTerm = '';

  // ── Pagination ────────────────────────────────────────────────────────────
  pageSize = 5;
  currentPage = 1;

  constructor(
    private pmService: PmService,
    private router: Router,
    private cdr: ChangeDetectorRef,
  ) {}

  ngOnInit() {
    this.loadQueue();
  }

  loadQueue() {
    this.isLoading = true;
    this.loadError = '';

    this.pmService.getQueue().subscribe({
      next: (res) => {
        this.allApplications = res.applications;
        this.isLoading = false;
        this.cdr.detectChanges(); // see note in pm-dashboard.ts fix — same issue applies here
      },
      error: (err) => {
        this.isLoading = false;
        this.loadError = err?.message ?? 'Failed to load applications queue.';
        this.cdr.detectChanges();
      },
    });
  }

  // ── Filtering (client-side, derived getter) ──────────────────────────────
  get filteredApplications(): PmQueueItem[] {
    let result = this.allApplications;

    if (this.activeTab === 'pending') {
      result = result.filter((a) => a.status === 'submitted');
    } else if (this.activeTab === 'high_risk') {
      result = result.filter((a) => a.risk_level === 'high');
    }

    if (this.searchTerm.trim()) {
      const term = this.searchTerm.trim().toLowerCase();
      result = result.filter((a) => (a.full_name ?? '').toLowerCase().includes(term));
    }

    return result;
  }

  // ── Counts for filter tab badges ──────────────────────────────────────────
  get allCount(): number {
    return this.allApplications.length;
  }
  get pendingCount(): number {
    return this.allApplications.filter((a) => a.status === 'submitted').length;
  }
  get highRiskCount(): number {
    return this.allApplications.filter((a) => a.risk_level === 'high').length;
  }

  // ── Pagination logic ──────────────────────────────────────────────────────
  get totalPages(): number {
    return Math.max(1, Math.ceil(this.filteredApplications.length / this.pageSize));
  }

  get paginatedApplications(): PmQueueItem[] {
    const start = (this.currentPage - 1) * this.pageSize;
    return this.filteredApplications.slice(start, start + this.pageSize);
  }

  get pageNumbers(): number[] {
    return Array.from({ length: this.totalPages }, (_, i) => i + 1);
  }

  // Used in template instead of calling Math.min directly (not accessible in Angular templates)
  get paginationEnd(): number {
    return Math.min(this.currentPage * this.pageSize, this.filteredApplications.length);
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

  // Reset to page 1 whenever the filter or search changes
  setTab(tab: FilterTab) {
    this.activeTab = tab;
    this.currentPage = 1;
  }

  onSearchChange() {
    this.currentPage = 1;
  }

  // ── Helpers (shared visual logic with Dashboard) ──────────────────────────
  getRiskClass(level: string | null): string {
    if (level === 'high') return 'risk-high';
    if (level === 'medium') return 'risk-medium';
    if (level === 'low') return 'risk-low';
    return 'risk-unknown';
  }

  getRiskLabel(level: string | null): string {
    if (level === 'high') return 'High';
    if (level === 'medium') return 'Medium';
    if (level === 'low') return 'Low';
    return 'Pending';
  }

  getRiskIcon(level: string | null): string {
    if (level === 'high') return 'pi pi-flame';
    if (level === 'medium') return 'pi pi-exclamation-triangle';
    if (level === 'low') return 'pi pi-shield';
    return 'pi pi-clock';
  }

  getStatusClass(status: string): string {
    const map: Record<string, string> = {
      submitted: 'status-pending',
      escalated: 'status-escalated',
      pm_approved: 'status-approved',
    };
    return map[status] ?? 'status-pending';
  }

  getStatusLabel(status: string): string {
    const map: Record<string, string> = {
      submitted: 'Pending Review',
      escalated: 'Escalated',
      pm_approved: 'Approved by You',
    };
    return map[status] ?? status;
  }

  formatCoverage(amount: number | null): string {
    if (!amount) return '—';
    if (amount >= 10000000) return `₹${(amount / 10000000).toFixed(1)}Cr`;
    if (amount >= 100000) return `₹${(amount / 100000).toFixed(0)}L`;
    return `₹${amount.toLocaleString('en-IN')}`;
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

  // ── Navigation ────────────────────────────────────────────────────────────
  openReview(applicationId: string) {
    this.router.navigate(['/policy-manager/review', applicationId]);
  }
}
