import { keyScanUrl, pointsToLocalhost, resolvePublicBaseUrl } from './public-url';

const page = (url: string) => {
  const parsed = new URL(url);
  return {
    protocol: parsed.protocol,
    hostname: parsed.hostname,
    port: parsed.port,
    origin: parsed.origin,
  };
};

describe('resolvePublicBaseUrl', () => {
  it('localhost zamienia na IP komputera i zostawia port (DEV)', () => {
    const info = { publicBaseUrl: null, lanAddresses: ['192.168.1.50', '10.0.0.5'] };
    expect(resolvePublicBaseUrl(info, page('https://localhost:4200/admin'))).toBe('https://192.168.1.50:4200');
  });

  it('localhost zamienia na IP komputera (.exe, port 5001)', () => {
    const info = { publicBaseUrl: null, lanAddresses: ['192.168.1.50'] };
    expect(resolvePublicBaseUrl(info, page('https://127.0.0.1:5001/admin'))).toBe('https://192.168.1.50:5001');
  });

  it('strona otwarta już pod IP – zostaje ten adres', () => {
    const info = { publicBaseUrl: null, lanAddresses: ['192.168.1.50'] };
    expect(resolvePublicBaseUrl(info, page('https://192.168.1.77:5001/admin'))).toBe('https://192.168.1.77:5001');
  });

  it('App:PublicBaseUrl z serwera ma pierwszeństwo przed IP', () => {
    const info = { publicBaseUrl: 'https://kluczyki.example.com/', lanAddresses: ['192.168.1.50'] };
    expect(resolvePublicBaseUrl(info, page('https://localhost:5001/'))).toBe('https://kluczyki.example.com');
  });

  it('bez odpowiedzi serwera – bieżący adres strony', () => {
    expect(resolvePublicBaseUrl(null, page('https://localhost:4200/admin'))).toBe('https://localhost:4200');
  });
});

describe('keyScanUrl / pointsToLocalhost', () => {
  it('składa adres naklejki', () => {
    expect(keyScanUrl('https://192.168.1.50:5001/', '01 AB')).toBe('https://192.168.1.50:5001/key/01%20AB');
  });

  it('wykrywa localhost', () => {
    expect(pointsToLocalhost('https://localhost:4200')).toBe(true);
    expect(pointsToLocalhost('https://192.168.1.50:4200')).toBe(false);
  });
});
