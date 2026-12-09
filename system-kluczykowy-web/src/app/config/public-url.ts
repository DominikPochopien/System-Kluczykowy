import { environment } from '../../environments/environment';

// Odpowiedź GET /api/app/public-url.
export interface PublicUrlInfo {
  // Stały adres z konfiguracji serwera (App:PublicBaseUrl); null = nie ustawiono.
  publicBaseUrl: string | null;
  // Adresy IPv4 komputera z aplikacją w sieci lokalnej, np. 192.168.1.50.
  lanAddresses: string[];
}

type PageLocation = Pick<Location, 'protocol' | 'hostname' | 'port' | 'origin'>;

const LOCAL_HOSTNAMES = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

function trimUrl(value: string | null | undefined): string {
  return (value ?? '').trim().replace(/\/+$/, '');
}

export function isLocalHostname(hostname: string): boolean {
  return LOCAL_HOSTNAMES.has(hostname.toLowerCase());
}

// Adres strony, pod który prowadzą kody QR (bez ukośnika na końcu). Kolejność:
// 1. environment.publicBaseUrl (ustawiony na sztywno przy budowaniu),
// 2. App:PublicBaseUrl z konfiguracji serwera,
// 3. bieżący adres strony z „localhost” zamienionym na IP komputera w sieci
//    (port zostaje: DEV → :4200, .exe → :5001) – telefon w tym samym Wi-Fi go otworzy,
// 4. bieżący adres strony.
export function resolvePublicBaseUrl(
  info: PublicUrlInfo | null,
  location: PageLocation = window.location,
): string {
  const fromBuild = trimUrl(environment.publicBaseUrl);
  if (fromBuild) return fromBuild;

  const fromServer = trimUrl(info?.publicBaseUrl);
  if (fromServer) return fromServer;

  const lanAddress = info?.lanAddresses?.[0];
  if (lanAddress && isLocalHostname(location.hostname)) {
    const port = location.port ? `:${location.port}` : '';
    return `${location.protocol}//${lanAddress}${port}`;
  }

  return location.origin;
}

// Pełny adres zapisywany w kodzie QR naklejki, np. https://192.168.1.50:5001/key/01AB.
export function keyScanUrl(baseUrl: string, code: string): string {
  return `${trimUrl(baseUrl)}/key/${encodeURIComponent(code)}`;
}

// true = kod prowadziłby na „localhost” – telefon go nie otworzy.
export function pointsToLocalhost(baseUrl: string): boolean {
  try {
    return isLocalHostname(new URL(baseUrl).hostname);
  } catch {
    return false;
  }
}
