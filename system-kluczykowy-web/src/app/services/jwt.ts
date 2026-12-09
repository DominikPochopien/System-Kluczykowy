// Odczyt czasu wygaśnięcia z tokena JWT – bez bibliotek. Token to trzy części base64url
// oddzielone kropkami; środkowa (payload) to JSON z polem exp (sekundy od 1970-01-01 UTC).
// Podpisu tu NIE sprawdzamy – to robi backend; frontend chce tylko wiedzieć, czy sesja minęła.

// Czas wygaśnięcia w milisekundach; undefined = token bez pola exp; null = nieczytelny token.
export function readTokenExpiry(token: string): number | null | undefined {
  const payload = token.split('.')[1];
  if (!payload) return null;

  try {
    const json = JSON.parse(decodeBase64Url(payload)) as { exp?: unknown };
    if (json.exp === undefined) return undefined;
    return typeof json.exp === 'number' ? json.exp * 1000 : null;
  } catch {
    return null;
  }
}

// true, gdy token jest nieczytelny albo jego exp już minął.
export function isTokenExpired(token: string, now = Date.now()): boolean {
  const expiry = readTokenExpiry(token);
  if (expiry === undefined) return false;
  return expiry === null || expiry <= now;
}

function decodeBase64Url(value: string): string {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}
