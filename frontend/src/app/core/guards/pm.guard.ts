import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

// This is the FRONTEND Angular route guard — not to be confused with the
// backend NestJS PmGuard (same name, different file, different job).
//
// What it does:
// 1. Checks if the user is logged in at all (has a valid token in localStorage)
// 2. Checks if the logged-in user's role matches what the route requires
//    (read from the route's `data: { role: 'policy_manager' }` config in app.routes.ts)
// 3. If either check fails, redirects to /login
//
// This guard does NOT call any API — it only reads what's already stored
// in localStorage from the last successful login. The actual security
// enforcement happens server-side via the backend PmGuard on every API call.
// This frontend guard exists purely for UX — to stop the wrong role from
// even seeing the PM screens, not as a security boundary.
export const PmGuard: CanActivateFn = (route) => {
  const authService = inject(AuthService);
  const router = inject(Router);

  // Step 1 — must be logged in
  if (!authService.isLoggedIn()) {
    router.navigate(['/login']);
    return false;
  }

  // Step 2 — role on the logged-in user must match what this route expects
  const user = authService.getCurrentUser();
  const requiredRole = route.data?.['role']; // 'policy_manager', set in app.routes.ts

  if (!user || user.role !== requiredRole) {
    router.navigate(['/login']);
    return false;
  }

  return true;
};
