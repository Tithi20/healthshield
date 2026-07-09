import { HttpInterceptorFn, HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';

// Angular 22 uses functional interceptors (HttpInterceptorFn)
// This automatically attaches the JWT to every outgoing HTTP request
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const router = inject(Router);

  // Read token from localStorage — survives page refresh and navigation
  const token = localStorage.getItem('hs_token');

  // Clone the request and add Authorization header if token exists
  const authReq = token
    ? req.clone({
        setHeaders: {
          Authorization: `Bearer ${token}`,
        },
      })
    : req;

  return next(authReq).pipe(
    catchError((error: HttpErrorResponse) => {
      // If any API returns 401, token expired or invalid — redirect to login
      if (error.status === 401) {
        localStorage.removeItem('hs_token');
        localStorage.removeItem('hs_user');
        router.navigate(['/login'], {
          queryParams: { reason: 'session_expired' },
        });
      }
      return throwError(() => error);
    }),
  );
};