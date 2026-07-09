import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { SkeletonModule } from 'primeng/skeleton';
import { MmService } from '../../../core/services/mm.service';
import { MmDecisionHistoryItem, MmDecisionType } from '../../../shared/models/mm.model';

type FilterTab = 'all' | 'approved' | 'rejected';

@Component({
  selector: 'app-mm-history',
  standalone: true,
  imports: [CommonModule, SkeletonModule],
  templateUrl: './mm-history.html',
  styleUrl: './mm-history.scss',
})
export class MmHistory implements OnInit {
  decisions: MmDecisionHistoryItem[] = [];
  isLoading = true;
  loadError = '';

  // Only 2 outcomes possible for MM — no 'escalated' tab, unlike pm-history.ts
  activeTab: FilterTab = 'all';

  selectedDecision: MmDecisionHistoryItem | null = null;
  showDetail = false;

  constructor(
    private mmService: MmService,
    private cdr: ChangeDetectorRef,
  ) {}

  ngOnInit() {
    this.cdr.detectChanges();
    this.loadHistory();
  }

  loadHistory() {
    this.isLoading = true;
    this.loadError = '';

    this.mmService.getDecisionHistory().subscribe({
      next: (res) => {
        this.decisions = res.decisions;
        this.isLoading = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.isLoading = false;
        this.loadError = err?.message ?? 'Failed to load decision history.';
        this.cdr.detectChanges();
      },
    });
  }

  // ── Filtering ─────────────────────────────────────────────────────────
  get filteredDecisions(): MmDecisionHistoryItem[] {
    if (this.activeTab === 'all') return this.decisions;
    return this.decisions.filter((d) => d.decision === this.activeTab);
  }

  get allCount(): number {
    return this.decisions.length;
  }
  get approvedCount(): number {
    return this.decisions.filter((d) => d.decision === 'approved').length;
  }
  get rejectedCount(): number {
    return this.decisions.filter((d) => d.decision === 'rejected').length;
  }

  setTab(tab: FilterTab) {
    this.activeTab = tab;
  }

  // ── Detail dialog ─────────────────────────────────────────────────────
  viewDetail(decision: MmDecisionHistoryItem) {
    this.selectedDecision = decision;
    this.showDetail = true;
  }

  // ── Visual helpers — MM decision (final) ─────────────────────────────
  getDecisionBadgeClass(decision: MmDecisionType): string {
    return decision === 'approved' ? 'badge-approved' : 'badge-rejected';
  }

  getDecisionLabel(decision: MmDecisionType): string {
    return decision === 'approved' ? 'Approved' : 'Rejected';
  }

  getDecisionIcon(decision: MmDecisionType): string {
    return decision === 'approved' ? 'pi pi-check-circle' : 'pi pi-times-circle';
  }

  // ── Visual helpers — PM's original decision (for comparison) ────────
  getPmBadgeClass(decision: string | null): string {
    if (decision === 'approved') return 'badge-approved';
    if (decision === 'escalated') return 'badge-escalated';
    if (decision === 'rejected') return 'badge-rejected';
    return '';
  }

  getPmLabel(decision: string | null): string {
    if (decision === 'approved') return 'Approved';
    if (decision === 'escalated') return 'Escalated';
    if (decision === 'rejected') return 'Rejected';
    return 'Unknown';
  }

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
    return '—';
  }

  formatCoverage(amount: number | null): string {
    if (!amount) return '—';
    if (amount >= 10000000) return `₹${(amount / 10000000).toFixed(1)}Cr`;
    if (amount >= 100000) return `₹${(amount / 100000).toFixed(0)}L`;
    return `₹${amount.toLocaleString('en-IN')}`;
  }

  formatDateTime(dateStr: string | null): string {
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
}
