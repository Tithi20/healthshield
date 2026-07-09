import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

export const Authguard: CanActivateFn = (route) => {
  const auth = inject(AuthService);
  const router = inject(Router);

  // Not logged in
  if (!auth.isLoggedIn()) {
    return router.createUrlTree(['/login']);
  }

  // Get logged in user
  const user = auth.getCurrentUser();

  // Check role if specified
  const requiredRole = route.data?.['role'];

  if (requiredRole && user?.role !== requiredRole) {
    auth.clearSession();
    return router.createUrlTree(['/login']);
  }

  return true;
};
