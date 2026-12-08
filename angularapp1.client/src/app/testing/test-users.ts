import { AppUser, UserRole } from '../models/user.model';

// Pomocnicze dane do testów jednostkowych (nie trafiają do builda aplikacji – nikt ich nie importuje).

// Niepodpisany token JWT z polem exp (sekundy). Frontend czyta tylko exp – podpisu nie sprawdza.
export function makeToken(expiresInSeconds: number): string {
  const encode = (value: object) =>
    btoa(JSON.stringify(value)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
  const exp = Math.floor(Date.now() / 1000) + expiresInSeconds;
  return `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ exp })}.podpis`;
}

export function makeUser(role: UserRole, expiresInSeconds = 3600): AppUser {
  return {
    token: makeToken(expiresInSeconds),
    username: role === 'Admin' ? 'admin' : 'jan',
    displayName: role === 'Admin' ? 'Administrator' : 'Jan',
    role,
  };
}
