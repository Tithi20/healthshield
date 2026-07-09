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

@Component({
  selector: 'app-applicant-shell',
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
  templateUrl: './applicant-shell.html',
  styleUrl: './applicant-shell.scss',
})
export class ApplicantShell implements OnInit {
  sidebarOpen = signal(true);

  userName = '';
  userEmail = '';
  userInitials = '';

  // Controls the logout confirmation dialog
  showLogoutConfirm = false;

  navItems = [
    { label: 'Dashboard', icon: 'pi pi-home', route: '/applicant/dashboard' },
    { label: 'New Application', icon: 'pi pi-file-plus', route: '/applicant/new-application' },
    { label: 'History', icon: 'pi pi-history', route: '/applicant/history' },
    { label: 'Support', icon: 'pi pi-question-circle', route: '/applicant/support' },
  ];

  constructor(
    private authService: AuthService,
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
        // Even if the API call fails, clear local session and redirect
        this.router.navigate(['/login']);
      },
    });
  }
}
