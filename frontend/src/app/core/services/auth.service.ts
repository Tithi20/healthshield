import { Injectable } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Observable, throwError } from 'rxjs';
import { tap, catchError } from 'rxjs/operators';

import {
  LoginRequest,
  LoginResponse,
  RegisterRequest,
  RegisterResponse,
} from '../../shared/models/auth.model';

const TOKEN_KEY = 'hs_token';
const USER_KEY = 'hs_user';

@Injectable({
  providedIn: 'root',
})
export class AuthService {
  private readonly apiUrl = 'http://localhost:3000/api/v1/auth';

  constructor(private http: HttpClient) {}

  /**
   * Safe access to localStorage.
   * During Angular SSR/Vite rendering, localStorage does not exist.
   */
  private get storage(): Storage | null {
    return typeof window !== 'undefined' ? window.localStorage : null;
  }

  // ─────────────────────────────────────────────────────────
  // LOGIN
  // ─────────────────────────────────────────────────────────

  login(payload: LoginRequest): Observable<LoginResponse> {
    return this.http
      .post<LoginResponse>(`${this.apiUrl}/login`, {
        email: payload.email,
        password: payload.password,
        role: payload.role,
      })
      .pipe(
        tap((response) => {
          this.storage?.setItem(TOKEN_KEY, response.token);
          this.storage?.setItem(USER_KEY, JSON.stringify(response.user));
        }),
        catchError(this.handleError),
      );
  }

  // ─────────────────────────────────────────────────────────
  // REGISTER
  // ─────────────────────────────────────────────────────────

  register(payload: RegisterRequest): Observable<RegisterResponse> {
    return this.http
      .post<RegisterResponse>(`${this.apiUrl}/register`, payload)
      .pipe(catchError(this.handleError));
  }

  // ─────────────────────────────────────────────────────────
  // LOGOUT
  // ─────────────────────────────────────────────────────────

  logout(): Observable<any> {
    return this.http.post(`${this.apiUrl}/logout`, {}).pipe(
      tap(() => this.clearSession()),
      catchError((error) => {
        this.clearSession();
        return throwError(() => error);
      }),
    );
  }

  // ─────────────────────────────────────────────────────────
  // SESSION HELPERS
  // ─────────────────────────────────────────────────────────

  getToken(): string | null {
    return this.storage?.getItem(TOKEN_KEY) ?? null;
  }

  getCurrentUser(): LoginResponse['user'] | null {
    const stored = this.storage?.getItem(USER_KEY);

    if (!stored) {
      return null;
    }

    try {
      return JSON.parse(stored);
    } catch {
      this.clearSession();
      return null;
    }
  }

  isLoggedIn(): boolean {
    return !!this.storage?.getItem(TOKEN_KEY);
  }

  clearSession(): void {
    this.storage?.removeItem(TOKEN_KEY);
    this.storage?.removeItem(USER_KEY);
  }

  // ─────────────────────────────────────────────────────────
  // ROLE REDIRECTION
  // ─────────────────────────────────────────────────────────

  getRedirectRoute(role: string): string {
    const map: Record<string, string> = {
      applicant: '/applicant/dashboard',
      policy_manager: '/policy-manager/dashboard',
      manager: '/manager/dashboard',
    };
    return map[role] ?? '/login';
  }

  // ─────────────────────────────────────────────────────────
  // ERROR HANDLING
  // ─────────────────────────────────────────────────────────

  private handleError(error: HttpErrorResponse) {
    let message = 'Something went wrong. Please try again.';

    if (error.error?.message) {
      message = error.error.message;
    } else if (error.status === 0) {
      message = 'Cannot connect to server. Please check if backend is running.';
    }

    return throwError(() => new Error(message));
  }
}
