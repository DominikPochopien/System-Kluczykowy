import { environment } from '../../environments/environment';

// Fragment adresu-wzoru z environment.ts – jeśli nadal tam jest, adres nie został uzupełniony.
const PLACEHOLDER_MARKER = 'TWOJA-USLUGA';

// Adres strony, pod który prowadzą kody QR (bez ukośnika na końcu).
// Puste publicBaseUrl = adres bieżącej strony.
export function publicBaseUrl(): string {
  const configured = environment.publicBaseUrl.trim().replace(/\/+$/, '');
  return configured || window.location.origin;
}

// Pełny adres zapisywany w kodzie QR naklejki, np. https://serwer/key/01AB.
export function keyScanUrl(code: string): string {
  return `${publicBaseUrl()}/key/${encodeURIComponent(code)}`;
}

// true = w environment.ts został adres-wzór; etykiety prowadziłyby pod nieistniejący adres.
export function isPublicBaseUrlPlaceholder(): boolean {
  return environment.publicBaseUrl.toUpperCase().includes(PLACEHOLDER_MARKER);
}
