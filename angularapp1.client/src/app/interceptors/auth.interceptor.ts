import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { AuthService } from '../services/auth.service';

// Dołącza JWT do żądań /api/* (poza logowaniem). Odpowiedź 401 (token wygasł albo
// został odrzucony) = wylogowanie i przejście do /login z returnUrl oraz komunikatem
// „Sesja wygasła – zaloguj się ponownie”. Błąd idzie dalej do wywołującego.
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const router = inject(Router);

  const isApi = req.url.includes('/api/');
  const isLogin = req.url.includes('/api/auth/login');
  const token = auth.getToken();

  const request =
    token && isApi && !isLogin
      ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } })
      : req;

  return next(request).pipe(
    catchError((err: unknown) => {
      if (err instanceof HttpErrorResponse && err.status === 401 && isApi && !isLogin) {
        handleUnauthorized(auth, router);
      }
      return throwError(() => err);
    }),
  );
};

function handleUnauthorized(auth: AuthService, router: Router): void {
  // Kilka równoległych żądań może dostać 401 – wylogowujemy i przekierowujemy raz.
  if (!auth.currentUser()) {
    return;
  }

  const currentUrl = router.url;
  auth.expireSession();

  const returnUrl =
    currentUrl && currentUrl !== '/' && !currentUrl.startsWith('/login') ? currentUrl : null;
  void router.navigate(['/login'], {
    queryParams: returnUrl ? { returnUrl } : {},
  });
}
