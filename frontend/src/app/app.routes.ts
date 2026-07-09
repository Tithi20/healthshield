import { Routes } from '@angular/router';
import { Login } from "./features/auth/login/login/login"
import {Authguard} from "./core/guards/auth.guard"
import {PmGuard} from "./core/guards/pm.guard";
import {MmGuard} from "./core/guards/mm.guard";

export const routes: Routes = [

    {
    path: '',
    component: Login
  },
  {
    path: 'login',
    loadComponent: () =>
      import('./features/auth/login/login/login').then((m) => m.Login),
  },
   {
    path: 'signup',
    loadComponent: () =>
      import('./features/auth/signup/signup').then((m) => m.Signup),
  },


  // APPLICANT ROUTES
   {
    path: 'applicant',
    loadComponent: () =>
      import('./features/applicant/applicant-shell/applicant-shell').then(m => m.ApplicantShell),
    canActivate: [Authguard],                 // guard: must be logged in as applicant
    data: { role: 'applicant' },
    children: [
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
      {
        path: 'dashboard',
        loadComponent: () =>
          import('./features/applicant/dashboard/dashboard').then(m => m.Dashboard),
      },
      {
        path: 'new-application',
        loadComponent: () =>
          import('./features/applicant/new-application/new-application').then(m => m.NewApplication),
      },
      {
        path: 'history',
        loadComponent: () =>
          import('./features/applicant/history/history').then(m => m.History),
      },
      {
        path: 'support',
        loadComponent: () =>
          import('./features/applicant/support/support').then(m => m.Support),
      },
    ],
  },

  // ── POLICY MANAGER ───────────────────────────────────────────────────────
  {
    path: 'policy-manager',
    loadComponent: () =>
      import('./features/policy-manager/pm-shell/pm-shell').then(m => m.PmShell),
    canActivate: [PmGuard],
    data: { role: 'policy_manager' },
    children: [
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
      {
        path: 'dashboard',
        loadComponent: () =>
          import('./features/policy-manager/pm-dashboard/pm-dashboard').then(m => m.PmDashboard),
      },
      {
        path: 'queue',
        loadComponent: () =>
          import('./features/policy-manager/pm-queue/pm-queue').then(m => m.PmQueue),
      },
      {
        path: 'review/:id',
        loadComponent: () =>
          import('./features/policy-manager/pm-review/pm-review').then(m => m.PmReview),
      },
      {
        path: 'history',
        loadComponent: () =>
          import('./features/policy-manager/pm-history/pm-history').then(m => m.PmHistory),
      },
      {
        path: 'support',
        loadComponent: () =>
          import('./features/policy-manager/pm-support/pm-support').then(m => m.PmSupport),
      },
    ],
  },

  // MAIN MANAGER

   {
    path: 'manager',
    loadComponent: () =>
      import('./features/main-manager/mm-shell/mm-shell').then(m => m.MmShell),
    canActivate: [MmGuard],
    data: { role: 'manager' },
    children: [
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
      {
        path: 'dashboard',
        loadComponent: () =>
          import('./features/main-manager/mm-dashboard/mm-dashboard').then(m => m.MmDashboard),
      },
      {
        path: 'queue',
        loadComponent: () =>
          import('./features/main-manager/mm-queue/mm-queue').then(m => m.MmQueue),
      },
      {
        path: 'review/:id',
        loadComponent: () =>
          import('./features/main-manager/mm-review/mm-review').then(m => m.MmReview),
      },
      {
        path: 'history',
        loadComponent: () =>
          import('./features/main-manager/mm-history/mm-history').then(m => m.MmHistory),
      },
      {
        path: 'support',
        loadComponent: () =>
          import('./features/main-manager/mm-support/mm-support').then(m => m.MmSupport),
      },
    ],
  },

  {path: '**', redirectTo: 'login', pathMatch: 'full'},
];
