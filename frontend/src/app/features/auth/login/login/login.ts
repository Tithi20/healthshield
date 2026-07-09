import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { CardModule } from 'primeng/card';
import { SelectButtonModule } from 'primeng/selectbutton';
import { InputTextModule } from 'primeng/inputtext';
import { PasswordModule } from 'primeng/password';
import { ButtonModule } from 'primeng/button';
import { AuthService } from '../../../../core/services/auth.service';
import { ToastModule } from 'primeng/toast';
import { MessageService } from 'primeng/api';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [
    FormsModule,
    CardModule,
    SelectButtonModule,
    InputTextModule,
    PasswordModule,
    ButtonModule,
    RouterLink,
    ToastModule,
  ],
  providers: [MessageService],
  templateUrl: './login.html',
  styleUrl: './login.scss',
})
export class Login {
  roles = [
    { label: 'Applicant', value: 'APPLICANT' },
    { label: 'Policy Mgr', value: 'POLICY_MANAGER' },
    { label: 'Manager', value: 'MANAGER' },
  ];
  selectedRole = 'APPLICANT';

  email = '';
  password = '';

  isLoading = false;
  isLocked = false;
  lockMinutes = 0;
  attemptsLeft: number | null = null;

  errorMessage = '';
  emailError = '';
  passwordError = '';
  route = '';

  constructor(
    private authService: AuthService,
    private router: Router,
    private messageService: MessageService,
  ) {}

  validateEmail() {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!this.email.trim()) {
      this.emailError = 'Email is required.';
    } else if (!emailRegex.test(this.email)) {
      this.emailError = 'Please enter a valid email address.';
    } else {
      this.emailError = '';
    }
  }

  validatePassword() {
    if (!this.password) {
      this.passwordError = 'Password is required.';
    } else {
      this.passwordError = '';
    }
  }

  signIn() {
    this.validateEmail();
    this.validatePassword();

    if (this.emailError || this.passwordError) return;

    this.isLoading = true;
    this.errorMessage = '';
    this.attemptsLeft = null;

    // Note: role sent here is only used by the UI selector — the backend
    // determines the actual role from the DB regardless of what's selected
    const roleMap: Record<string, string> = {
      APPLICANT: 'applicant',
      POLICY_MANAGER: 'policy_manager',
      MANAGER: 'manager',
    };

    this.authService
      .login({
        email: this.email,
        password: this.password,
        role: roleMap[this.selectedRole],
      })
      .subscribe({
        next: (response) => {
          this.isLoading = false;
          const user_details = response.user;
          const user_role = response.user.role;

          this.messageService.add({
            severity: 'success',
            summary: 'Login Successful',
            detail: `Welcome ${user_details.name}!`,
            life: 3000,
          });

          // getRedirectRoute() lives in auth.service.ts — maps role to base route
          this.route = this.authService.getRedirectRoute(user_role);

          // 1.5s delay so the success toast is visible before navigation
          setTimeout(() => {
            this.router.navigate([this.route]);
          }, 1000);
        },
        error: (err: Error) => {
          this.isLoading = false;

          const msg = err.message;

          if (msg.includes('locked')) {
            this.isLocked = true;

            const match = msg.match(/(\d+)\s*minute/);
            this.lockMinutes = match ? parseInt(match[1]) : 15;

            this.messageService.add({
              severity: 'warn',
              summary: 'Account Locked',
              detail: msg,
              life: 5000,
            });
          } else if (msg.includes('attempt')) {
            const match = msg.match(/(\d+)\s*attempt/);
            this.attemptsLeft = match ? parseInt(match[1]) : null;

            this.messageService.add({
              severity: 'error',
              summary: 'Invalid Credentials',
              detail: msg,
              life: 4000,
            });
          } else {
            this.messageService.add({
              severity: 'error',
              summary: 'Login Failed',
              detail: msg,
              life: 4000,
            });

            this.isLocked = false;
          }
        },
      });
  }
}