import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { SkeletonModule } from 'primeng/skeleton';
import { MmService } from '../../../core/services/mm.service';
import { AuthService } from '../../../core/services/auth.service';
import { MmDashboardStats, MmPendingPreview } from '../../../shared/models/mm.model';

@Component({
  selector: 'app-mm-dashboard',
  standalone: true,
  imports: [CommonModule, SkeletonModule],
  templateUrl: './mm-dashboard.html',
  styleUrl: './mm-dashboard.scss',
})
export class MmDashboard implements OnInit {
  userName = '';

  stats: MmDashboardStats = {
    totalEscalated: 0,
    pendingFinal: 0,
    finalApprovals: 0,
    finalRejections: 0,
  };

  pendingPreview: MmPendingPreview[] = [];

  isLoading = true;
  loadError = '';

  constructor(
    private mmService: MmService,
    private authService: AuthService,
    private router: Router,
    private cdr: ChangeDetectorRef,
  ) {}

  ngOnInit() {
    const user = this.authService.getCurrentUser();
    if (user) this.userName = user.name.split(' ')[0];
    this.cdr.detectChanges();
    this.loadDashboard();
  }

  loadDashboard() {
    this.isLoading = true;
    this.loadError = '';

    this.mmService.getDashboardStats().subscribe({
      next: (res) => {
        this.stats = res.stats;
        this.pendingPreview = res.recentPending;
        this.isLoading = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.isLoading = false;
        this.loadError = err?.message ?? 'Failed to load dashboard.';
        this.cdr.detectChanges();
      },
    });
  }

  // ── Risk chip helpers — reused as-is from pm-dashboard.ts ────────────────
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

  // ── Path chip — distinguishes escalated vs pm_approved at a glance ───────
  // This is new vs pm-dashboard.ts, since the MM queue is a mix of two
  // different paths that led here, and the dashboard preview should make
  // that distinction visible without needing to open the full queue screen.
  getPathClass(status: string): string {
    return status === 'escalated' ? 'path-escalated' : 'path-approved';
  }

  getPathLabel(status: string): string {
    return status === 'escalated' ? 'Escalated' : 'Approved by PM';
  }

  getPathIcon(status: string): string {
    return status === 'escalated' ? 'pi pi-arrow-up-right' : 'pi pi-check-circle';
  }

  // ── Formatting helpers — reused as-is from pm-dashboard.ts ────────────────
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

  goToQueue() {
    this.router.navigate(['/manager/queue']);
  }
}
