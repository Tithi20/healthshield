import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { SkeletonModule } from 'primeng/skeleton';
import { PmService } from '../../../core/services/pm.service';
import { AuthService } from '../../../core/services/auth.service';
import { PmDashboardStats, PmPendingPreview } from '../../../shared/models/pm.model';

@Component({
  selector: 'app-pm-dashboard',
  standalone:true,
  imports: [CommonModule, SkeletonModule],
  templateUrl: './pm-dashboard.html',
  styleUrl: './pm-dashboard.scss',
})
export class PmDashboard implements OnInit {
  userName = '';

  stats: PmDashboardStats = {
    pending: 0,
    approvedThisMonth: 0,
    rejectedThisMonth: 0,
    escalated: 0,
  };

  pendingPreview: PmPendingPreview[] = [];

  isLoading = true;
  loadError = '';

  constructor(
    private pmService: PmService,
    private authService: AuthService,
    private router: Router,
    private cdr: ChangeDetectorRef,
  ) {
    console.log('PM Dashboard constructor');
  }

  ngOnInit() {
    console.log('PM Dashboard ngOnInit');
    const user = this.authService.getCurrentUser();
    if (user) this.userName = user.name.split(' ')[0]; // first name only

    this.loadDashboard();
  }

  loadDashboard() {
    console.log('loadDashboard START');
    this.isLoading = true;
    this.loadError = '';

    this.pmService.getDashboardStats().subscribe({
      next: (res) => {
        this.isLoading = false;
        console.log('SUCCESS', res);
        this.stats = res.stats;
        this.pendingPreview = res.recentPending;
        console.log('isLoading =', this.isLoading);
        this.cdr.detectChanges();   
      },
      error: (err) => {
        console.log('ERROR', err);
        this.isLoading = false;
        console.log('isLoading =', this.isLoading);
        this.loadError = err?.message ?? 'Failed to load dashboard.';

        this.cdr.detectChanges();
      },
      complete: () => {
        console.log('COMPLETE');
      },
    });
  }

  // ── Risk chip helpers ─────────────────────────────────────────────────────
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

  goToQueue() {
    this.router.navigate(['/policy-manager/queue']);
  }
}
