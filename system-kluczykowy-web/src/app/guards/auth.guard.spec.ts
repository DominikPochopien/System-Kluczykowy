import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  CanActivateFn,
  Router,
  RouterStateSnapshot,
  UrlTree,
  convertToParamMap,
  provideRouter,
} from '@angular/router';
import { AppUser } from '../models/user.model';
import { AuthService } from '../services/auth.service';
import { makeUser } from '../testing/test-users';
import { adminGuard, authGuard, guestGuard } from './auth.guard';

describe('guardy tras', () => {
  let auth: AuthService;
  let router: Router;

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    auth = TestBed.inject(AuthService);
    router = TestBed.inject(Router);
  });

  function loginAs(user: AppUser | null): void {
    auth.currentUser.set(user);
  }

  function run(guard: CanActivateFn, url: string, queryParams: Record<string, string> = {}) {
    const route = { queryParamMap: convertToParamMap(queryParams) } as ActivatedRouteSnapshot;
    const state = { url } as RouterStateSnapshot;
    return TestBed.runInInjectionContext(() => guard(route, state));
  }

  // Wynik guarda jako adres („true” = wpuszcza).
  function target(result: ReturnType<CanActivateFn>): string | true {
    if (result === true) return true;
    expect(result).toBeInstanceOf(UrlTree);
    return router.serializeUrl(result as UrlTree);
  }

  describe('authGuard', () => {
    it('wpuszcza zalogowanego', () => {
      loginAs(makeUser('Pracownik'));
      expect(target(run(authGuard, '/scanner'))).toBe(true);
    });

    it('niezalogowanego przekierowuje na /login z returnUrl', () => {
      loginAs(null);
      expect(target(run(authGuard, '/key/01AB'))).toBe('/login?returnUrl=%2Fkey%2F01AB');
    });

    it('przy wygasłej sesji wylogowuje i ustawia komunikat „Sesja wygasła”', () => {
      loginAs(makeUser('Pracownik', -60));

      expect(target(run(authGuard, '/scanner'))).toBe('/login?returnUrl=%2Fscanner');
      expect(auth.currentUser()).toBeNull();
      expect(auth.consumeLoginNotice()).toContain('Sesja wygasła');
    });
  });

  describe('adminGuard', () => {
    it('wpuszcza admina', () => {
      loginAs(makeUser('Admin'));
      expect(target(run(adminGuard, '/admin'))).toBe(true);
    });

    it('pracownika odsyła do /panel', () => {
      loginAs(makeUser('Pracownik'));
      expect(target(run(adminGuard, '/admin'))).toBe('/panel');
    });

    it('niezalogowanego przekierowuje na /login', () => {
      loginAs(null);
      expect(target(run(adminGuard, '/inventory'))).toBe('/login?returnUrl=%2Finventory');
    });

    it('admina z wygasłym tokenem przekierowuje na /login', () => {
      loginAs(makeUser('Admin', -60));
      expect(target(run(adminGuard, '/admin'))).toBe('/login?returnUrl=%2Fadmin');
    });
  });

  describe('guestGuard', () => {
    it('wpuszcza niezalogowanego na /login', () => {
      loginAs(null);
      expect(target(run(guestGuard, '/login'))).toBe(true);
    });

    it('wpuszcza na /login użytkownika z wygasłą sesją', () => {
      loginAs(makeUser('Pracownik', -60));
      expect(target(run(guestGuard, '/login'))).toBe(true);
    });

    it('zalogowanego admina odsyła do /admin', () => {
      loginAs(makeUser('Admin'));
      expect(target(run(guestGuard, '/login'))).toBe('/admin');
    });

    it('zalogowanego pracownika odsyła do /panel', () => {
      loginAs(makeUser('Pracownik'));
      expect(target(run(guestGuard, '/login'))).toBe('/panel');
    });

    it('zalogowanego odsyła pod returnUrl z trasy docelowej', () => {
      loginAs(makeUser('Pracownik'));
      expect(target(run(guestGuard, '/login', { returnUrl: '/key/01AB' }))).toBe('/key/01AB');
    });

    it('ignoruje returnUrl prowadzący poza aplikację', () => {
      loginAs(makeUser('Pracownik'));
      expect(target(run(guestGuard, '/login', { returnUrl: '//zly.example' }))).toBe('/panel');
      expect(target(run(guestGuard, '/login', { returnUrl: 'https://zly.example' }))).toBe(
        '/panel',
      );
    });
  });
});
