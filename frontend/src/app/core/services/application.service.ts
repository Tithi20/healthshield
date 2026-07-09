import { Injectable } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Observable, throwError } from 'rxjs';
import { catchError } from 'rxjs/operators';

@Injectable({ providedIn: 'root' })
export class ApplicationService {
  private readonly api = 'http://localhost:3000/api/v1';

  constructor(private http: HttpClient) {}

  // ── Dashboard stats ───────────────────────────────────────────────────────
  getDashboardStats(): Observable<any> {
    return this.http
      .get(`${this.api}/applications/dashboard-stats`)
      .pipe(catchError(this.handleError));
  }

  // ── History list ──────────────────────────────────────────────────────────
  getApplications(): Observable<any> {
    return this.http.get(`${this.api}/applications`).pipe(catchError(this.handleError));
  }

  // ── Get saved field data for a draft ─────────────────────────────────────
  getApplicationFields(applicationId: string): Observable<any> {
    return this.http
      .get(`${this.api}/applications/${applicationId}/fields`)
      .pipe(catchError(this.handleError));
  }

  // ── Fetch the stored PDF as a blob so it can be shown in the iframe ───────
  // The JWT interceptor automatically adds Authorization: Bearer header
  // This allows NestJS to verify the user owns the file before serving it
  getPdfBlob(applicationId: string): Observable<Blob> {
    return this.http
      .get(`${this.api}/applications/${applicationId}/pdf`, {
        responseType: 'blob',
      })
      .pipe(catchError(this.handleError));
  }

  // ── Download DOCX template ────────────────────────────────────────────────
  downloadTemplate(): Observable<Blob> {
    return this.http
      .get(`${this.api}/pdf/template`, { responseType: 'blob' })
      .pipe(catchError(this.handleError));
  }

  // ── Upload PDF + LLM extraction ───────────────────────────────────────────
  extractPdf(file: File): Observable<any> {
    const form = new FormData();
    form.append('pdf', file);
    return this.http.post(`${this.api}/pdf/extract`, form).pipe(catchError(this.handleError));
  }

  // ── Save draft or submit ──────────────────────────────────────────────────
  // applicationId = null → POST (new); applicationId set → PATCH (update)
  saveApplication(
    payload: any,
    pdfFile: File | null,
    applicationId: string | null,
  ): Observable<any> {
    const form = new FormData();

    // Only append the PDF if one is provided
    // (draft re-saves without a new upload should still work)
    if (pdfFile) {
      form.append('pdf', pdfFile);
    }
    form.append('data', JSON.stringify(payload));

    if (applicationId) {
      return this.http
        .patch(`${this.api}/applications/${applicationId}`, form)
        .pipe(catchError(this.handleError));
    }
    return this.http.post(`${this.api}/applications`, form).pipe(catchError(this.handleError));
  }

  private handleError(error: HttpErrorResponse) {
    let message = 'Something went wrong. Please try again.';
    if (error.status === 0) {
      message = 'Cannot connect to server. Is the backend running?';
    } else if (error.error?.message) {
      message = error.error.message;
    }
    return throwError(() => new Error(message));
  }
}
