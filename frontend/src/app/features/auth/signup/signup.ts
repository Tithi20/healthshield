import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { CardModule } from 'primeng/card';
import { InputTextModule } from 'primeng/inputtext';
import { PasswordModule } from 'primeng/password';
import { ButtonModule } from 'primeng/button';
import { ToastModule } from 'primeng/toast';
import { MessageService } from 'primeng/api';
import { AuthService } from '../../../core/services/auth.service';

@Component({
  selector: 'app-signup',
  standalone: true,
  imports: [
    FormsModule,
    CardModule,
    InputTextModule,
    PasswordModule,
    ButtonModule,
    ToastModule,
    RouterLink,
  ],
  providers: [MessageService],
  templateUrl: './signup.html',
  styleUrl: './signup.scss',
})
export class Signup {
  // ── Step control ──────────────────────────────────────────────────────────
  // 1 = Personal details, 2 = Security (password)
  currentStep = 1;

  // ── Form data ─────────────────────────────────────────────────────────────
  form = {
    firstName: '',
    surname: '',
    phone: '',
    email: '',
    password: '',
    confirmPassword: '',
  };

  // ── Field-level error messages ────────────────────────────────────────────
  errors: Record<string, string> = {
    firstName: '',
    surname: '',
    phone: '',
    email: '',
    password: '',
    confirmPassword: '',
  };

  // ── Password strength rule tracking (drives the checklist UI) ────────────
  passwordRules = {
    length: false,
    uppercase: false,
    number: false,
    special: false,
  };

  // ── UI state ──────────────────────────────────────────────────────────────
  isLoading = false;

  constructor(
    private authService: AuthService,
    private router: Router,
    private messageService: MessageService,
  ) {}

  // ── Step navigation ───────────────────────────────────────────────────────

  goToStep2() {
    // Validate all Step 1 fields before advancing
    this.validateFirstName();
    this.validateSurname();
    this.validatePhone();
    this.validateEmail();

    const step1Valid =
      !this.errors['firstName'] &&
      !this.errors['surname'] &&
      !this.errors['phone'] &&
      !this.errors['email'] &&
      this.form.firstName.trim() !== '' &&
      this.form.surname.trim() !== '' &&
      this.form.phone.trim() !== '' &&
      this.form.email.trim() !== '';

    if (!step1Valid) return;

    this.currentStep = 2;
  }

  goToStep1() {
    this.currentStep = 1;
  }

  // ── Field validators ──────────────────────────────────────────────────────

  validateFirstName() {
    const v = this.form.firstName.trim();
    if (!v) {
      this.errors['firstName'] = 'First name is required.';
    } else if (!/^[a-zA-Z\s\-]+$/.test(v)) {
      this.errors['firstName'] = 'First name must contain letters only.';
    } else if (v.length > 50) {
      this.errors['firstName'] = 'First name must not exceed 50 characters.';
    } else {
      this.errors['firstName'] = '';
    }
  }

  validateSurname() {
    const v = this.form.surname.trim();
    if (!v) {
      this.errors['surname'] = 'Surname is required.';
    } else if (!/^[a-zA-Z\s\-]+$/.test(v)) {
      this.errors['surname'] = 'Surname must contain letters only.';
    } else if (v.length > 50) {
      this.errors['surname'] = 'Surname must not exceed 50 characters.';
    } else {
      this.errors['surname'] = '';
    }
  }

  validatePhone() {
    const v = this.form.phone.trim();
    if (!v) {
      this.errors['phone'] = 'Phone number is required.';
    } else if (!/^\d{10}$/.test(v)) {
      this.errors['phone'] = 'Phone number must be exactly 10 digits.';
    } else {
      this.errors['phone'] = '';
    }
  }

  validateEmail() {
    const v = this.form.email.trim();
    if (!v) {
      this.errors['email'] = 'Email address is required.';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) {
      this.errors['email'] = 'Please enter a valid email address.';
    } else {
      this.errors['email'] = '';
    }
  }

  validatePassword() {
    const v = this.form.password;

    // Update live password rule checklist
    this.passwordRules.length = v.length >= 8;
    this.passwordRules.uppercase = /[A-Z]/.test(v);
    this.passwordRules.number = /\d/.test(v);
    this.passwordRules.special = /[@$!%*?&]/.test(v);

    if (!v) {
      this.errors['password'] = 'Password is required.';
    } else if (v.length < 8) {
      this.errors['password'] = 'Password must be at least 8 characters.';
    } else if (!this.passwordRules.uppercase) {
      this.errors['password'] = 'Password must contain at least one uppercase letter.';
    } else if (!this.passwordRules.number) {
      this.errors['password'] = 'Password must contain at least one number.';
    } else if (!this.passwordRules.special) {
      this.errors['password'] = 'Password must contain at least one special character (@$!%*?&).';
    } else {
      this.errors['password'] = '';
    }

    // Re-validate confirm password if already filled
    if (this.form.confirmPassword) {
      this.validateConfirmPassword();
    }
  }

  validateConfirmPassword() {
    if (!this.form.confirmPassword) {
      this.errors['confirmPassword'] = 'Please confirm your password.';
    } else if (this.form.password !== this.form.confirmPassword) {
      this.errors['confirmPassword'] = 'Passwords do not match.';
    } else {
      this.errors['confirmPassword'] = '';
    }
  }

  // ── Submit ────────────────────────────────────────────────────────────────
  submit() {
    // Validate Step 2 fields
    this.validatePassword();
    this.validateConfirmPassword();

    const step2Valid =
      !this.errors['password'] &&
      !this.errors['confirmPassword'] &&
      this.form.password !== '' &&
      this.form.confirmPassword !== '';

    if (!step2Valid) return;

    this.isLoading = true;

    this.authService
      .register({
        firstName: this.form.firstName.trim(),
        surname: this.form.surname.trim(),
        phone: this.form.phone.trim(),
        email: this.form.email.trim(),
        password: this.form.password,
      })
      .subscribe({
        next: () => {
          this.isLoading = false;

          this.messageService.add({
            severity: 'success',
            summary: 'Account Created',
            detail: 'Your account has been created. Redirecting to sign in...',
            life: 3000,
          });

          // Redirect to login after a short delay so user sees the success toast
          setTimeout(() => {
            this.router.navigate(['/login']);
          }, 2000);
        },
        error: (err: Error) => {
          this.isLoading = false;
          const msg = err.message;

          // Email already exists — send user back to Step 1 to see the error
          if (msg.toLowerCase().includes('already exists') || msg.includes('409')) {
            this.errors['email'] = 'An account with this email already exists.';
            this.currentStep = 1;

            this.messageService.add({
              severity: 'warn',
              summary: 'Email Already Registered',
              detail: 'An account with this email already exists. Please sign in instead.',
              life: 5000,
            });
          } else {
            this.messageService.add({
              severity: 'error',
              summary: 'Registration Failed',
              detail: msg,
              life: 5000,
            });
          }
        },
      });
  }
}
