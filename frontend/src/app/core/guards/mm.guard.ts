import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

// Place this file at: frontend/src/app/core/guards/mm.guard.ts
//
// This is the FRONTEND route guard — not the backend NestJS MmGuard
// (which lives at backend/src/mm/guards/mm.guard.ts and does the real
// security enforcement). This one only controls whether Angular's
// router lets the /manager/* routes render.
//
// Mirrors core/guards/pm.guard.ts exactly, just checking for
// role === 'main_manager' instead of 'policy_manager'.
export const MmGuard: CanActivateFn = (route) => {
  const authService = inject(AuthService);
  const router = inject(Router);

  // Step 1 — must be logged in at all
  if (!authService.isLoggedIn()) {
    router.navigate(['/login']);
    return false;
  }

  // Step 2 — role on the logged-in user must match what this route expects.
  // route.data['role'] is set to 'main_manager' in app.routes.ts on the
  // /manager parent route.
  const user = authService.getCurrentUser();
  const requiredRole = route.data?.['role'];

  if (!user || user.role !== requiredRole) {
    router.navigate(['/login']);
    return false;
  }

  return true;
};
