import QRCode from 'qrcode';
import { keyScanUrl } from '../../config/public-url';
import { Car } from '../../models/car.model';
import { KeyKind, keyKindLabel } from '../admin-utils';

// Etykieta QR do druku: kod QR w ramce + kod i dane auta pod spodem (PNG jako data URL).
// baseUrl – adres strony zapisywany w kodzie (AppInfoService.publicBaseUrl).
export async function renderQrLabel(code: string, car: Car, baseUrl: string): Promise<string> {
  const qrOnly = await QRCode.toDataURL(keyScanUrl(baseUrl, code), {
    width: 420,
    margin: 2,
    color: { dark: '#000000', light: '#ffffff' },
  });
  return buildQrLabelImage(qrOnly, code, car);
}

// Nazwa pliku etykiety, np. „Klucz oryginalny Ford Focus BB 1234A 01AB.png”.
export function qrDownloadFileName(car: Car | undefined, code: string, fallbackKind: KeyKind): string {
  const kind = car
    ? keyKindLabel(car)
    : fallbackKind === 'Z'
      ? 'Klucz zapasowy'
      : 'Klucz oryginalny';
  const brand = car?.brand?.trim() || 'Marka';
  const model = car?.model?.trim() || 'Model';
  const registration = car?.registration?.trim() || 'brak tablic';
  return sanitizeFileName(`${kind} ${brand} ${model} ${registration} ${code}.png`);
}

export function uniqueZipFileName(filename: string, used: Set<string>): string {
  if (!used.has(filename.toLowerCase())) {
    used.add(filename.toLowerCase());
    return filename;
  }

  const dot = filename.lastIndexOf('.');
  const base = dot >= 0 ? filename.slice(0, dot) : filename;
  const ext = dot >= 0 ? filename.slice(dot) : '';
  let index = 2;
  let candidate = `${base} (${index})${ext}`;
  while (used.has(candidate.toLowerCase())) {
    index += 1;
    candidate = `${base} (${index})${ext}`;
  }
  used.add(candidate.toLowerCase());
  return candidate;
}

export function dataUrlToBlob(dataUrl: string): Blob {
  const [header, data] = dataUrl.split(',');
  const mime = header.match(/data:(.*?);/)?.[1] || 'image/png';
  const binary = atob(data);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

export function sanitizeFileName(value: string): string {
  return value.replace(/[<>:"/\\|?*]/g, ' ').replace(/\s+/g, ' ').trim();
}

// Pobranie pliku przez tymczasowy link. Adres blob: zwalniamy z opóźnieniem –
// natychmiastowe revokeObjectURL potrafi przerwać pobieranie (np. w Safari i Firefoksie).
export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

function buildQrLabelImage(qrDataUrl: string, code: string, car: Car): Promise<string> {
  return new Promise((resolve, reject) => {
    const qrImage = new Image();
    qrImage.onload = () => {
      const frame = 20;
      const qrSize = 420;
      const footerHeight = 112;
      const width = qrSize + frame * 2;
      const height = frame + qrSize + frame + footerHeight;

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Brak canvas'));
        return;
      }

      const frameColor = '#0b1f33';

      ctx.fillStyle = frameColor;
      ctx.fillRect(0, 0, width, frame + qrSize + frame);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(frame, frame, qrSize, qrSize);
      ctx.drawImage(qrImage, frame, frame, qrSize, qrSize);

      const footerTop = frame + qrSize + frame;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, footerTop, width, footerHeight);

      const stroke = 4;
      ctx.strokeStyle = frameColor;
      ctx.lineWidth = stroke;
      ctx.beginPath();
      ctx.moveTo(stroke / 2, footerTop);
      ctx.lineTo(stroke / 2, height - stroke / 2);
      ctx.lineTo(width - stroke / 2, height - stroke / 2);
      ctx.lineTo(width - stroke / 2, footerTop);
      ctx.stroke();

      const registration = (car.registration || 'BRAK TABLIC').toUpperCase();
      const brand = `${car.brand || ''} ${car.model || ''}`.trim().toUpperCase() || 'AUTO';
      const line1 = `KOD: ${code}`;
      const line2 = `${registration} ${brand}`;
      const textLeft = frame;
      const maxTextWidth = qrSize;

      ctx.fillStyle = frameColor;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';

      ctx.font = '700 28px Manrope, Segoe UI, sans-serif';
      ctx.fillText(fitCanvasText(ctx, line1, maxTextWidth), textLeft, footerTop + 40);

      ctx.font = '700 24px Manrope, Segoe UI, sans-serif';
      ctx.fillText(fitCanvasText(ctx, line2, maxTextWidth), textLeft, footerTop + 78);

      resolve(canvas.toDataURL('image/png'));
    };
    qrImage.onerror = () => reject(new Error('Nie udało się wczytać QR'));
    qrImage.src = qrDataUrl;
  });
}

function fitCanvasText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let value = text;
  while (value.length > 1 && ctx.measureText(`${value}…`).width > maxWidth) {
    value = value.slice(0, -1);
  }
  return `${value}…`;
}
