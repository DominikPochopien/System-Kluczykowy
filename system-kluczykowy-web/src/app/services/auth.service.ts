import { HttpClient } from '@angular/common/http';
import { Injectable, signal } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { StorageKeys } from '../config/storage-keys';
import { AppUser, LoginRequest } from '../models/user.model';
import { isTokenExpired } from './jwt';

const SESSION_USER_KEY = StorageKeys.sessionUser;
const PERSIST_USER_KEY = StorageKeys.persistUser;
const REMEMBER_KEY = StorageKeys.rememberMe;
const SAVED_USERNAME_KEY = StorageKeys.savedUsername;

export const SESSION_EXPIRED_MESSAGE = 'Sesja wygasła – zaloguj się ponownie';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly apiUrl = '/api/auth';

  // Aktualnie zalogowany użytkownik (null = brak sesji).
  readonly currentUser = signal<AppUser | null>(this.readFromStorage());

  // Komunikat dla ekranu logowania (np. po wygaśnięciu sesji); odczytywany raz.
  private readonly loginNotice = signal('');

  constructor(private readonly http: HttpClient) {}

  login(credentials: LoginRequest, rememberMe = false): Observable<AppUser> {
    return this.http.post<AppUser>(`${this.apiUrl}/login`, credentials).pipe(
      tap((user) => {
        this.persistUser(user, rememberMe);
        this.persistRememberPreference(rememberMe, credentials.username.trim());
      }),
    );
  }

  logout(): void {
    this.currentUser.set(null);
    sessionStorage.removeItem(SESSION_USER_KEY);
    localStorage.removeItem(PERSIST_USER_KEY);
  }

  isRememberMeEnabled(): boolean {
    return localStorage.getItem(REMEMBER_KEY) === '1';
  }

  getSavedUsername(): string {
    if (!this.isRememberMeEnabled()) {
      return '';
    }
    return localStorage.getItem(SAVED_USERNAME_KEY) ?? '';
  }

  // Token JWT do nagłówka Authorization.
  getToken(): string | null {
    return this.currentUser()?.token ?? null;
  }

  // Zalogowany = jest token i jego czas ważności (exp) jeszcze nie minął.
  isAuthenticated(): boolean {
    const token = this.getToken();
    return !!token && !isTokenExpired(token);
  }

  // Zapisany token, którego czas ważności już minął.
  hasExpiredSession(): boolean {
    const token = this.getToken();
    return !!token && isTokenExpired(token);
  }

  hasRole(role: 'Admin' | 'Pracownik'): boolean {
    const user = this.currentUser();
    if (!user || !this.isAuthenticated()) {
      return false;
    }
    return user.role === role || user.role === 'Admin';
  }

  // Wylogowanie z komunikatem „Sesja wygasła” na ekranie logowania.
  expireSession(): void {
    this.logout();
    this.loginNotice.set(SESSION_EXPIRED_MESSAGE);
  }

  consumeLoginNotice(): string {
    const notice = this.loginNotice();
    this.loginNotice.set('');
    return notice;
  }

  private persistUser(user: AppUser, rememberMe: boolean): void {
    this.currentUser.set(user);
    const serialized = JSON.stringify(user);

    // Sesja w sessionStorage przeżywa odświeżenie karty.
    sessionStorage.setItem(SESSION_USER_KEY, serialized);
    if (rememberMe) {
      localStorage.setItem(PERSIST_USER_KEY, serialized);
    } else {
      localStorage.removeItem(PERSIST_USER_KEY);
    }
  }

  private persistRememberPreference(rememberMe: boolean, username: string): void {
    if (rememberMe) {
      localStorage.setItem(REMEMBER_KEY, '1');
      localStorage.setItem(SAVED_USERNAME_KEY, username);
    } else {
      localStorage.removeItem(REMEMBER_KEY);
      localStorage.removeItem(SAVED_USERNAME_KEY);
    }
  }

  private readFromStorage(): AppUser | null {
    const raw =
      localStorage.getItem(PERSIST_USER_KEY) ?? sessionStorage.getItem(SESSION_USER_KEY);
    if (!raw) {
      return null;
    }

    try {
      const user = JSON.parse(raw) as AppUser;
      if (!user?.token) {
        this.clearStoredUser();
        return null;
      }
      return user;
    } catch {
      this.clearStoredUser();
      return null;
    }
  }

  private clearStoredUser(): void {
    sessionStorage.removeItem(SESSION_USER_KEY);
    localStorage.removeItem(PERSIST_USER_KEY);
  }
}
