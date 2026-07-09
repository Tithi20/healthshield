import { Injectable } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Observable, throwError } from 'rxjs';
import { catchError } from 'rxjs/operators';
import {
  MmDashboardResponse,
  MmQueueResponse,
  MmReviewResponse,
  MmDecisionRequest,
  MmDecisionResult,
  MmDecisionHistoryResponse,
  MmFaqResponse,
} from '../../shared/models/mm.model';

// Place this file at: frontend/src/app/core/services/mm.service.ts
//
// Mirrors core/services/pm.service.ts exactly — same HttpClient pattern,
// same error handling, same base-URL structure, just pointed at the
// /api/v1/mm/* backend routes instead of /api/v1/pm/*.

@Injectable({ providedIn: 'root' })
export class MmService {
  private readonly api = 'http://localhost:3000/api/v1/mm';

  constructor(private http: HttpClient) {}

  // GET /api/v1/mm/dashboard-stats
  getDashboardStats(): Observable<MmDashboardResponse> {
    return this.http
      .get<MmDashboardResponse>(`${this.api}/dashboard-stats`)
      .pipe(catchError(this.handleError));
  }

  // GET /api/v1/mm/queue?status=escalated|pm_approved
  getQueue(status?: 'escalated' | 'pm_approved'): Observable<MmQueueResponse> {
    const url = status ? `${this.api}/queue?status=${status}` : `${this.api}/queue`;
    return this.http.get<MmQueueResponse>(url).pipe(catchError(this.handleError));
  }

  // GET /api/v1/mm/review/:id
  getReviewData(applicationId: string): Observable<MmReviewResponse> {
    return this.http
      .get<MmReviewResponse>(`${this.api}/review/${applicationId}`)
      .pipe(catchError(this.handleError));
  }

  // POST /api/v1/mm/decide/:id
  decide(applicationId: string, payload: MmDecisionRequest): Observable<MmDecisionResult> {
    return this.http
      .post<MmDecisionResult>(`${this.api}/decide/${applicationId}`, payload)
      .pipe(catchError(this.handleError));
  }

  // GET /api/v1/mm/decisions — the backend endpoint for this arrives in
  // Milestone 14. This method is safe to leave here now; it will simply
  // 404 if called before that endpoint exists.
  getDecisionHistory(decision?: string): Observable<MmDecisionHistoryResponse> {
    const url = decision ? `${this.api}/decisions?decision=${decision}` : `${this.api}/decisions`;
    return this.http.get<MmDecisionHistoryResponse>(url).pipe(catchError(this.handleError));
  }

  getFaq() {
    return this.http.get<MmFaqResponse>(`${this.api}/faq`);
  }

  private handleError(error: HttpErrorResponse) {
    let message = 'Something went wrong. Please try again.';

    if (error.status === 0) {
      message = 'Cannot connect to server. Is the backend running?';
    } else if (Array.isArray(error.error?.message)) {
      message = error.error.message[0];
    } else if (error.error?.message) {
      message = error.error.message;
    }

    return throwError(() => new Error(message));
  }
}
