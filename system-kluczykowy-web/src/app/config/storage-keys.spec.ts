import { migrateLegacyStorageKeys, StorageKeys } from './storage-keys';

describe('migrateLegacyStorageKeys', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it('przenosi zapamiętany login i motyw ze starego prefiksu', () => {
    localStorage.setItem('klucz-zapas.rememberMe', '1');
    localStorage.setItem('klucz-zapas.savedUsername', 'pracownik');
    localStorage.setItem('klucz-zapas.theme', 'dark');

    migrateLegacyStorageKeys();

    expect(localStorage.getItem(StorageKeys.rememberMe)).toBe('1');
    expect(localStorage.getItem(StorageKeys.savedUsername)).toBe('pracownik');
    expect(localStorage.getItem(StorageKeys.theme)).toBe('dark');
    expect(localStorage.getItem('klucz-zapas.rememberMe')).toBeNull();
    expect(localStorage.getItem('klucz-zapas.theme')).toBeNull();
  });

  it('przenosi sesję z sessionStorage i zapamiętaną sesję z localStorage', () => {
    sessionStorage.setItem('klucz-zapas.currentUser', '{"token":"a"}');
    localStorage.setItem('klucz-zapas.currentUser.persist', '{"token":"b"}');

    migrateLegacyStorageKeys();

    expect(sessionStorage.getItem(StorageKeys.sessionUser)).toBe('{"token":"a"}');
    expect(localStorage.getItem(StorageKeys.persistUser)).toBe('{"token":"b"}');
    expect(sessionStorage.getItem('klucz-zapas.currentUser')).toBeNull();
    expect(localStorage.getItem('klucz-zapas.currentUser.persist')).toBeNull();
  });

  it('nie nadpisuje wartości zapisanej już pod nowym kluczem', () => {
    localStorage.setItem(StorageKeys.theme, 'light');
    localStorage.setItem('klucz-zapas.theme', 'dark');

    migrateLegacyStorageKeys();

    expect(localStorage.getItem(StorageKeys.theme)).toBe('light');
    expect(localStorage.getItem('klucz-zapas.theme')).toBeNull();
  });

  it('nie rusza innych kluczy', () => {
    localStorage.setItem('inna-aplikacja.theme', 'dark');

    migrateLegacyStorageKeys();

    expect(localStorage.getItem('inna-aplikacja.theme')).toBe('dark');
  });
});
