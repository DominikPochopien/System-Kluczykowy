// Generowanie nazwy kluczyka (K-O-XX / K-Z-XX) i kodu QR dla nowego klucza.
// Czyste funkcje (bez stanu komponentu) – używa ich formularz klucza, testuje key-slots.spec.ts.

export interface KeySlot {
  keyNumber: string;
  qrCode: string;
}

// Klucze już zarezerwowane w tej samej operacji (np. oryginał przy tworzeniu pary).
export interface ReservedSlots {
  keys?: string[];
  qrs?: string[];
}

// Następny wolny numer klucza danego rodzaju i unikalny QR.
// Parametr reserved chroni przed kolizją przy jednoczesnym tworzeniu obu kluczy.
export function nextKeySlot(
  existing: readonly { keyNumber: string; qrCode: string }[],
  kind: 'O' | 'Z',
  registration: string,
  reserved: ReservedSlots = {},
): KeySlot {
  const takenKeys = new Set(existing.map((row) => row.keyNumber.trim().toUpperCase()));
  const takenQrs = new Set(existing.map((row) => row.qrCode.trim().toUpperCase()));
  for (const key of reserved.keys ?? []) takenKeys.add(key.trim().toUpperCase());
  for (const qr of reserved.qrs ?? []) takenQrs.add(qr.trim().toUpperCase());

  const usedGlobalSlots = new Set<number>();
  for (const qr of [...existing.map((row) => row.qrCode), ...(reserved.qrs ?? [])]) {
    const qrSlot = parseQrSlot(qr);
    if (qrSlot) usedGlobalSlots.add(qrSlot);
  }

  let kindSlot = 1;
  while (takenKeys.has(`K-${kind}-${String(kindSlot).padStart(2, '0')}`)) {
    kindSlot += 1;
  }

  let globalSlot = 1;
  while (usedGlobalSlots.has(globalSlot)) {
    globalSlot += 1;
  }

  const keyNumber = `K-${kind}-${String(kindSlot).padStart(2, '0')}`;
  let qrCode = buildQrCode(globalSlot, registration);
  while (takenQrs.has(qrCode.toUpperCase())) {
    globalSlot += 1;
    qrCode = buildQrCode(globalSlot, registration);
  }

  return { keyNumber, qrCode };
}

// Format QR: slot (01–99 / 100+) + 2 ostatnie litery lub cyfry z rejestracji.
export function buildQrCode(slot: number, registration: string): string {
  const xxx = slot >= 100 ? String(slot) : String(slot).padStart(2, '0');
  const chars = (registration || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  const yy = chars.length >= 2 ? chars.slice(-2) : chars.padStart(2, '0');
  return `${xxx}${yy}`;
}

// Numer slotu z kodu QR („0131” → 1, stary format „QR-O-7” → 7); null = inny format.
export function parseQrSlot(qrCode: string): number | null {
  const legacy = qrCode?.trim().match(/^QR-[OZ]-(\d+)$/i);
  if (legacy) return Number(legacy[1]);
  const modern = qrCode?.trim().match(/^(\d{2,3})([A-Z0-9]{2})$/i);
  return modern ? Number(modern[1]) : null;
}
