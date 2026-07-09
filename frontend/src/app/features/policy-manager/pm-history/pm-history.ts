import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { SkeletonModule } from 'primeng/skeleton';
import { PmService } from '../../../core/services/pm.service';
import { PmDecisionHistoryItem, PmDecisionType } from '../../../shared/models/pm.model';

type FilterTab = 'all' | 'approved' | 'escalated' | 'rejected';

@Component({
  selector: 'app-pm-history',
  standalone: true,
  imports: [CommonModule, FormsModule, SkeletonModule],
  templateUrl: './pm-history.html',
  styleUrl: './pm-history.scss',
})
export class PmHistory implements OnInit {
  decisions: PmDecisionHistoryItem[] = [];
  isLoading = true;
  loadError = '';
  activeTab: FilterTab = 'all';

  selectedDecision: PmDecisionHistoryItem | null = null;
  showDetail = false;

  constructor(
    private pmService: PmService,
    private cdr: ChangeDetectorRef,
  ) {}

  ngOnInit() {
    this.loadHistory();
  }

  // Loads ALL of this PM's decisions in one call — filtering happens
  // client-side via the tabs below, same pattern used in pm-queue.ts.
  // Because this re-fetches fresh from the API every time the screen
  // loads, any decision just made in Screen 3 (Review) shows up here
  // immediately the next time this screen is opened in the same session.
  loadHistory() {
    this.isLoading = true;
    this.loadError = '';

    this.pmService.getDecisionHistory().subscribe({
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

  // ── Filtering (client-side, derived getter) ──────────────────────────────
  get filteredDecisions(): PmDecisionHistoryItem[] {
    if (this.activeTab === 'all') return this.decisions;
    return this.decisions.filter((d) => d.decision === this.activeTab);
  }

  get allCount(): number {
    return this.decisions.length;
  }
  get approvedCount(): number {
    return this.decisions.filter((d) => d.decision === 'approved').length;
  }
  get escalatedCount(): number {
    return this.decisions.filter((d) => d.decision === 'escalated').length;
  }
  get rejectedCount(): number {
    return this.decisions.filter((d) => d.decision === 'rejected').length;
  }

  setTab(tab: FilterTab) {
    this.activeTab = tab;
  }

  // ── Detail dialog ──────────────────────────────────────────────────────
  viewDetail(decision: PmDecisionHistoryItem) {
    this.selectedDecision = decision;
    this.showDetail = true;
  }

  // ── Visual helpers ────────────────────────────────────────────────────
  getDecisionBadgeClass(decision: PmDecisionType): string {
    if (decision === 'approved') return 'badge-approved';
    if (decision === 'escalated') return 'badge-escalated';
    if (decision === 'rejected') return 'badge-rejected';
    return '';
  }

  getDecisionLabel(decision: PmDecisionType): string {
    if (decision === 'approved') return 'Approved';
    if (decision === 'escalated') return 'Escalated';
    if (decision === 'rejected') return 'Rejected';
    return decision;
  }

  getDecisionIcon(decision: PmDecisionType): string {
    if (decision === 'approved') return 'pi pi-check-circle';
    if (decision === 'escalated') return 'pi pi-arrow-up-right';
    if (decision === 'rejected') return 'pi pi-times-circle';
    return 'pi pi-circle';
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
