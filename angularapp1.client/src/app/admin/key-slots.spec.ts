import { buildQrCode, nextKeySlot, parseQrSlot } from './key-slots';

const key = (keyNumber: string, qrCode: string) => ({ keyNumber, qrCode });

describe('buildQrCode', () => {
  it('slot dwucyfrowy + 2 ostatnie znaki tablic', () => {
    expect(buildQrCode(1, 'SB 10231')).toBe('0131');
    expect(buildQrCode(12, 'sb-12ab')).toBe('12AB');
  });

  it('slot od 100 bez dopełniania zerami', () => {
    expect(buildQrCode(100, 'SB 10231')).toBe('10031');
  });

  it('krótkie lub puste tablice dopełnia zerami', () => {
    expect(buildQrCode(3, 'A')).toBe('030A');
    expect(buildQrCode(3, '')).toBe('0300');
  });
});

describe('parseQrSlot', () => {
  it('czyta slot z obecnego i starego formatu', () => {
    expect(parseQrSlot('0131')).toBe(1);
    expect(parseQrSlot('10031')).toBe(100);
    expect(parseQrSlot('QR-Z-7')).toBe(7);
  });

  it('inny format = null', () => {
    expect(parseQrSlot('ABC-DEF')).toBeNull();
    expect(parseQrSlot('')).toBeNull();
  });
});

describe('nextKeySlot', () => {
  it('pusty rejestr → pierwszy klucz i slot 01', () => {
    expect(nextKeySlot([], 'O', 'SB 12345')).toEqual({ keyNumber: 'K-O-01', qrCode: '0145' });
  });

  it('bierze pierwszy wolny numer danego rodzaju i pierwszy wolny slot QR', () => {
    const existing = [key('K-O-01', '0131'), key('K-O-02', '0232'), key('K-Z-01', '0431')];

    expect(nextKeySlot(existing, 'O', 'SB 99')).toEqual({ keyNumber: 'K-O-03', qrCode: '0399' });
    expect(nextKeySlot(existing, 'Z', 'SB 99')).toEqual({ keyNumber: 'K-Z-02', qrCode: '0399' });
  });

  it('wypełnia luki w numeracji', () => {
    const existing = [key('K-O-01', '0131'), key('K-O-03', '0333')];

    expect(nextKeySlot(existing, 'O', 'SB 50')).toEqual({ keyNumber: 'K-O-02', qrCode: '0250' });
  });

  it('porównuje numery i kody bez względu na wielkość liter i spacje', () => {
    const existing = [key(' k-o-01 ', ' 01ab ')];

    expect(nextKeySlot(existing, 'O', 'XX AB')).toEqual({ keyNumber: 'K-O-02', qrCode: '02AB' });
  });

  it('para kluczy: zapas nie dostaje numeru ani kodu oryginału', () => {
    const existing = [key('K-O-01', '0131')];
    const original = nextKeySlot(existing, 'O', 'SB 777');
    const spare = nextKeySlot(existing, 'Z', 'SB 777', {
      keys: [original.keyNumber],
      qrs: [original.qrCode],
    });

    expect(original).toEqual({ keyNumber: 'K-O-02', qrCode: '0277' });
    expect(spare).toEqual({ keyNumber: 'K-Z-01', qrCode: '0377' });
  });

  it('stary format QR-O-n zajmuje slot, nierozpoznany kod nie zajmuje', () => {
    const existing = [key('K-O-01', 'QR-O-1'), key('K-O-02', 'STARY-KOD')];

    expect(nextKeySlot(existing, 'Z', 'SB 12345')).toEqual({ keyNumber: 'K-Z-01', qrCode: '0245' });
  });
});
