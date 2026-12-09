import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { StorageKeys } from '../config/storage-keys';
import { makeToken, makeUser } from '../testing/test-users';
import { AuthService, SESSION_EXPIRED_MESSAGE } from './auth.service';

describe('AuthService', () => {
  let service: AuthService;

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(AuthService);
  });

  it('bez użytkownika nie jest zalogowany', () => {
    expect(service.isAuthenticated()).toBe(false);
    expect(service.hasExpiredSession()).toBe(false);
  });

  it('z ważnym tokenem jest zalogowany', () => {
    service.currentUser.set(makeUser('Pracownik', 3600));

    expect(service.isAuthenticated()).toBe(true);
    expect(service.hasRole('Pracownik')).toBe(true);
    expect(service.hasRole('Admin')).toBe(false);
  });

  it('z wygasłym tokenem nie jest zalogowany', () => {
    service.currentUser.set(makeUser('Admin', -60));

    expect(service.isAuthenticated()).toBe(false);
    expect(service.hasExpiredSession()).toBe(true);
    // Rola z wygasłej sesji nie daje dostępu.
    expect(service.hasRole('Admin')).toBe(false);
  });

  it('z nieczytelnym tokenem nie jest zalogowany', () => {
    service.currentUser.set({ ...makeUser('Pracownik'), token: 'to-nie-jest-jwt' });

    expect(service.isAuthenticated()).toBe(false);
  });

  it('expireSession wylogowuje i zostawia komunikat dla ekranu logowania', () => {
    const user = makeUser('Pracownik');
    sessionStorage.setItem(StorageKeys.sessionUser, JSON.stringify(user));
    service.currentUser.set(user);

    service.expireSession();

    expect(service.currentUser()).toBeNull();
    expect(sessionStorage.getItem(StorageKeys.sessionUser)).toBeNull();
    expect(service.consumeLoginNotice()).toBe(SESSION_EXPIRED_MESSAGE);
    // Komunikat odczytywany tylko raz.
    expect(service.consumeLoginNotice()).toBe('');
  });

  it('getToken zwraca token zalogowanego użytkownika', () => {
    const token = makeToken(3600);
    service.currentUser.set({ ...makeUser('Pracownik'), token });

    expect(service.getToken()).toBe(token);
  });
});
