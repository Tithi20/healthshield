import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { SkeletonModule } from 'primeng/skeleton';
import { MmService } from '../../../core/services/mm.service';
import { MmQueueItem } from '../../../shared/models/mm.model';

type FilterTab = 'all' | 'escalated' | 'pm_approved';

@Component({
  selector: 'app-mm-queue',
  standalone: true,
  imports: [CommonModule, FormsModule, SkeletonModule],
  templateUrl: './mm-queue.html',
  styleUrl: './mm-queue.scss',
})
export class MmQueue implements OnInit {
  // ── Raw data from API ─────────────────────────────────────────────────────
  allApplications: MmQueueItem[] = [];

  // ── UI state ──────────────────────────────────────────────────────────────
  isLoading = true;
  loadError = '';
  activeTab: FilterTab = 'all';
  searchTerm = '';

  // ── Pagination ────────────────────────────────────────────────────────────
  pageSize = 5;
  currentPage = 1;

  constructor(
    private mmService: MmService,
    private router: Router,
    private cdr: ChangeDetectorRef,
  ) {}

  ngOnInit() {
    this.loadQueue();
  }

  loadQueue() {
    this.isLoading = true;
    this.loadError = '';

    // Backend enforces status IN ('escalated', 'pm_approved') server-side
    // in mm.service.ts's getQueue() — this call can never return anything
    // outside that set, regardless of what filter is requested.
    this.mmService.getQueue().subscribe({
      next: (res) => {
        this.allApplications = res.applications;
        this.isLoading = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.isLoading = false;
        this.loadError = err?.message ?? 'Failed to load the escalated queue.';
        this.cdr.detectChanges();
      },
    });
  }

  // ── Filtering (client-side, derived getter) ──────────────────────────────
  get filteredApplications(): MmQueueItem[] {
    let result = this.allApplications;

    if (this.activeTab === 'escalated') {
      result = result.filter((a) => a.status === 'escalated');
    } else if (this.activeTab === 'pm_approved') {
      result = result.filter((a) => a.status === 'pm_approved');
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
  get escalatedCount(): number {
    return this.allApplications.filter((a) => a.status === 'escalated').length;
  }
  get pmApprovedCount(): number {
    return this.allApplications.filter((a) => a.status === 'pm_approved').length;
  }

  // ── Pagination logic ──────────────────────────────────────────────────────
  get totalPages(): number {
    return Math.max(1, Math.ceil(this.filteredApplications.length / this.pageSize));
  }

  get paginatedApplications(): MmQueueItem[] {
    const start = (this.currentPage - 1) * this.pageSize;
    return this.filteredApplications.slice(start, start + this.pageSize);
  }

  get pageNumbers(): number[] {
    return Array.from({ length: this.totalPages }, (_, i) => i + 1);
  }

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

  setTab(tab: FilterTab) {
    this.activeTab = tab;
    this.currentPage = 1;
  }

  onSearchChange() {
    this.currentPage = 1;
  }

  // ── Helpers ────────────────────────────────────────────────────────────────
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

  // Distinguishes which path brought this application into the MM queue
  getPathClass(status: string): string {
    return status === 'escalated' ? 'path-escalated' : 'path-approved';
  }

  getPathLabel(status: string): string {
    return status === 'escalated' ? 'Escalated' : 'Approved by PM';
  }

  getPathIcon(status: string): string {
    return status === 'escalated' ? 'pi pi-arrow-up-right' : 'pi pi-check-circle';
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
    this.router.navigate(['/manager/review', applicationId]);
  }
}
