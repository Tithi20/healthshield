import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { CardModule } from 'primeng/card';
import { ButtonModule } from 'primeng/button';
import { TagModule } from 'primeng/tag';
import { SkeletonModule } from 'primeng/skeleton';
import { ApplicationService } from '../../../core/services/application.service';
import { AuthService } from '../../../core/services/auth.service';
import { ChangeDetectorRef } from '@angular/core';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, RouterLink, CardModule, ButtonModule, TagModule, SkeletonModule],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.scss',
})
export class Dashboard implements OnInit {
  userName = '';
  stats = { total: 0, draft: 0, submitted: 0, underReview: 0, approved: 0, rejected: 0 };
  recentApplications: any[] = [];
  isLoading = true;

  constructor(
    private appService: ApplicationService,
    private authService: AuthService,
    private cd: ChangeDetectorRef,
  ) {}

  ngOnInit() {
    const user = this.authService.getCurrentUser();
    if (user) this.userName = user.name.split(' ')[0]; // first name only

    this.appService.getDashboardStats().subscribe({
      next: (data) => {
        console.log('Dashboard Response', data);
        this.stats = data.stats;
        this.recentApplications = data.recent;
        this.isLoading = false;

        this.cd.detectChanges();
      },
      error: () => {
        this.isLoading = false;
        this.cd.detectChanges();
      },
    });
  }

  getSeverity(status: string): 'success' | 'info' | 'warn' | 'danger' | 'secondary' {
    const map: Record<string, any> = {
      approved: 'success',
      submitted: 'info',
      under_review: 'warn',
      rejected: 'danger',
      draft: 'secondary',
    };
    return map[status] ?? 'secondary';
  }

  getStatusLabel(status: string): string {
    const map: Record<string, string> = {
      approved: 'Approved',
      submitted: 'Submitted',
      under_review: 'Under Review',
      rejected: 'Rejected',
      draft: 'Draft',
    };
    return map[status] ?? status;
  }
}
