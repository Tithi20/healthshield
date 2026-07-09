import { Component, OnInit, signal } from '@angular/core';
import { Router, RouterOutlet, RouterLink, RouterLinkActive } from '@angular/router';
import { CommonModule } from '@angular/common';
import { ButtonModule } from 'primeng/button';
import { ToastModule } from 'primeng/toast';
import { AvatarModule } from 'primeng/avatar';
import { TooltipModule } from 'primeng/tooltip';
import { DialogModule } from 'primeng/dialog';
import { MessageService } from 'primeng/api';
import { AuthService } from '../../../core/services/auth.service';
import { PmService } from '../../../core/services/pm.service';

@Component({
  selector: 'app-pm-shell',
  standalone: true,
  imports: [
    CommonModule,
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    ButtonModule,
    ToastModule,
    AvatarModule,
    TooltipModule,
    DialogModule,
  ],
  providers: [MessageService],
  templateUrl: './pm-shell.html',
  styleUrl: './pm-shell.scss',
})
export class PmShell implements OnInit {
  // Sidebar toggle — starts open, same pattern as applicant shell
  sidebarOpen = signal(true);

  // Current user details from auth service
  userName = '';
  userEmail = '';
  userInitials = '';

  // Pending queue count — shown as a badge on the Applications Queue nav item
  pendingCount = signal(0);

  // Controls the logout confirmation dialog
  showLogoutConfirm = false;

  navItems = [
    { label: 'Dashboard', icon: 'pi pi-home', route: '/policy-manager/dashboard' },
    {
      label: 'Applications Queue',
      icon: 'pi pi-inbox',
      route: '/policy-manager/queue',
      hasBadge: true,
    },
    { label: 'Decision History', icon: 'pi pi-history', route: '/policy-manager/history' },
    { label: 'Support', icon: 'pi pi-question-circle', route: '/policy-manager/support' },
  ];

  constructor(
    private authService: AuthService,
    private pmService: PmService,
    private router: Router,
    private messageService: MessageService,
  ) {}

  ngOnInit() {
    const user = this.authService.getCurrentUser();
    if (user) {
      this.userName = user.name;
      this.userEmail = user.email;
      // Build initials from name e.g. "Ananya Mehta" → "AM"
      this.userInitials = user.name
        .split(' ')
        .map((n: string) => n[0])
        .join('')
        .toUpperCase()
        .slice(0, 2);
    }

    this.loadPendingCount();
  }

  // Loads the pending-review count for the sidebar badge
  loadPendingCount() {
    this.pmService.getDashboardStats().subscribe({
      next: (res) => this.pendingCount.set(res.stats.pending),
      error: () => this.pendingCount.set(0),
    });
  }

  toggleSidebar() {
    this.sidebarOpen.update((v) => !v);
  }

  // Opens the logout confirmation dialog
  openLogoutConfirm() {
    this.showLogoutConfirm = true;
  }

  // Called by "Sign Out" inside the confirmation dialog
  confirmLogout() {
    this.showLogoutConfirm = false;

    this.authService.logout().subscribe({
      next: () => {
        this.messageService.add({
          severity: 'info',
          summary: 'Signed Out',
          detail: 'You have been signed out successfully.',
          life: 2000,
        });
        setTimeout(() => this.router.navigate(['/login']), 1500);
      },
      error: () => {
        // Even if the API call fails, redirect anyway — session is cleared client-side
        this.router.navigate(['/login']);
      },
    });
  }
}
