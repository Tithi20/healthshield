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
import { MmService } from '../../../core/services/mm.service';

@Component({
  selector: 'app-mm-shell',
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
  templateUrl: './mm-shell.html',
  styleUrl: './mm-shell.scss',
})
export class MmShell implements OnInit {
  sidebarOpen = signal(true);

  userName = '';
  userEmail = '';
  userInitials = '';

  // Badge on "Escalated Queue" nav item — shows applications currently
  // awaiting a final decision (both escalated and pm_approved combined)
  pendingCount = signal(0);

  showLogoutConfirm = false;

  navItems = [
    { label: 'Dashboard', icon: 'pi pi-home', route: '/manager/dashboard' },
    { label: 'Escalated Queue', icon: 'pi pi-inbox', route: '/manager/queue', hasBadge: true },
    { label: 'Decision History', icon: 'pi pi-history', route: '/manager/history' },
    { label: 'Support', icon: 'pi pi-question-circle', route: '/manager/support' },
  ];

  constructor(
    private authService: AuthService,
    private mmService: MmService,
    private router: Router,
    private messageService: MessageService,
  ) {}

  ngOnInit() {
    const user = this.authService.getCurrentUser();
    if (user) {
      this.userName = user.name;
      this.userEmail = user.email;
      this.userInitials = user.name
        .split(' ')
        .map((n: string) => n[0])
        .join('')
        .toUpperCase()
        .slice(0, 2);
    }

    this.loadPendingCount();
  }

  loadPendingCount() {
    this.mmService.getDashboardStats().subscribe({
      next: (res) => this.pendingCount.set(res.stats.pendingFinal),
      error: () => this.pendingCount.set(0),
    });
  }

  toggleSidebar() {
    this.sidebarOpen.update((v) => !v);
  }

  openLogoutConfirm() {
    this.showLogoutConfirm = true;
  }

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
        this.router.navigate(['/login']);
      },
    });
  }
}
