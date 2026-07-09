import { Injectable } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Observable, throwError } from 'rxjs';
import { catchError } from 'rxjs/operators';
import {
  PmDashboardResponse,
  PmQueueResponse,
  PmReviewResponse,
  PmDecisionRequest,
  PmDecisionResult,
  PmDecisionHistoryResponse,
  PmFaqResponse
} from '../../shared/models/pm.model';

@Injectable({ providedIn: 'root' })
export class PmService {
  private readonly api = 'http://localhost:3000/api/v1/pm';

  constructor(private http: HttpClient) {}

  // ── GET /api/v1/pm/dashboard-stats ───────────────────────────────────────
  getDashboardStats(): Observable<PmDashboardResponse> {
    return this.http
      .get<PmDashboardResponse>(`${this.api}/dashboard-stats`)
      .pipe(catchError(this.handleError));
  }

  // ── GET /api/v1/pm/queue?status=pending|high_risk ───────────────────────
  getQueue(status?: 'pending' | 'high_risk'): Observable<PmQueueResponse> {
    const url = status ? `${this.api}/queue?status=${status}` : `${this.api}/queue`;
    return this.http.get<PmQueueResponse>(url).pipe(catchError(this.handleError));
  }

  // ── GET /api/v1/pm/review/:id ────────────────────────────────────────────
  // Triggers the backend AI risk analysis — can take a few seconds
  getReviewData(applicationId: string): Observable<PmReviewResponse> {
    return this.http
      .get<PmReviewResponse>(`${this.api}/review/${applicationId}`)
      .pipe(catchError(this.handleError));
  }

  // ── GET /api/v1/pm/decisions?decision=approved|rejected|escalated ───────
  getDecisionHistory(decision?: string): Observable<PmDecisionHistoryResponse> {
    const url = decision ? `${this.api}/decisions?decision=${decision}` : `${this.api}/decisions`;
    return this.http.get<PmDecisionHistoryResponse>(url).pipe(catchError(this.handleError));
  }

  // ── POST /api/v1/pm/decide/:id ───────────────────────────────────────────
  decide(applicationId: string, payload: PmDecisionRequest): Observable<PmDecisionResult> {
    return this.http
      .post<PmDecisionResult>(`${this.api}/decide/${applicationId}`, payload)
      .pipe(catchError(this.handleError));
  }

  // GET /api/v1/pm/faq — the 15 hardcoded questions with AI-generated answers
  getFaq(): Observable<PmFaqResponse> {
    return this.http.get<PmFaqResponse>(`${this.api}/faq`).pipe(catchError(this.handleError));
  }

  private handleError(error: HttpErrorResponse) {
    let message = 'Something went wrong. Please try again.';

    if (error.status === 0) {
      message = 'Cannot connect to server. Is the backend running?';
    } else if (Array.isArray(error.error?.message)) {
      // NestJS class-validator returns an array of messages
      message = error.error.message[0];
    } else if (error.error?.message) {
      message = error.error.message;
    }

    return throwError(() => new Error(message));
  }
}
