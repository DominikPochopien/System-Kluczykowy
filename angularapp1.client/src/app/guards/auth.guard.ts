import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

function redirectToLogin(auth: AuthService, returnUrl: string) {
  const router = inject(Router);
  // Token po terminie ważności – czyścimy go i pokazujemy „Sesja wygasła” na ekranie logowania.
  if (auth.hasExpiredSession()) {
    auth.expireSession();
  }
  return router.createUrlTree(['/login'], { queryParams: { returnUrl } });
}


// Wymaga zalogowania.
export const authGuard: CanActivateFn = (_route, state) => {
  const auth = inject(AuthService);

  if (auth.isAuthenticated()) {
    return true;
  }

  return redirectToLogin(auth, state.url);
};


// Wymaga roli Admin.
export const adminGuard: CanActivateFn = (_route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);

  if (auth.hasRole('Admin')) {
    return true;
  }

  if (!auth.isAuthenticated()) {
    return redirectToLogin(auth, state.url);
  }

  return router.createUrlTree(['/panel']);
};


// Wymaga roli Pracownik (Admin też przechodzi).
export const employeeGuard: CanActivateFn = (_route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);

  if (auth.hasRole('Pracownik')) {
    return true;
  }

  if (!auth.isAuthenticated()) {
    return redirectToLogin(auth, state.url);
  }

  return router.createUrlTree(['/admin']);
};


// Przekierowuje zalogowanego użytkownika poza /login.
// returnUrl czytamy z trasy, do której prowadzi nawigacja (parametr route), a nie
// z ActivatedRoute – ten w guardzie wskazuje jeszcze poprzednią stronę.
export const guestGuard: CanActivateFn = (route) => {
  const auth = inject(AuthService);
  const router = inject(Router);

  if (!auth.isAuthenticated()) {
    return true;
  }

  const returnUrl = route.queryParamMap.get('returnUrl') ?? '';
  if (returnUrl.startsWith('/') && !returnUrl.startsWith('//')) {
    return router.parseUrl(returnUrl);
  }

  const user = auth.currentUser();
  return router.createUrlTree([user?.role === 'Admin' ? '/admin' : '/panel']);
};
