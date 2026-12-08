import { Injectable, OnDestroy } from '@angular/core';
import { Html5Qrcode, Html5QrcodeCameraScanConfig } from 'html5-qrcode';

type CameraSource = string | { facingMode: 'environment' | 'user' };

// Rozmiar ramki skanowania – zależy od ekranu (skaner pracownika ma większy podgląd).
export interface QrCameraOptions {
  minBox: number;
  maxBox: number;
  // Wysokość podglądu, gdy element jeszcze nie ma wymiarów.
  fallbackHeight: number;
}

export type QrCameraStartResult =
  | { status: 'active' }
  | { status: 'denied'; message: string }
  // Kamerę zatrzymano (wyjście z ekranu albo nowsze uruchomienie), zanim zdążyła ruszyć.
  | { status: 'cancelled' };

// Kamera do skanowania kodów QR (html5-qrcode) – wspólna dla skanera i inwentaryzacji.
//
// Serwis dodaje się w `providers` komponentu, więc każdy ekran ma własną instancję,
// a zniszczenie komponentu zawsze zatrzymuje kamerę. Uruchamianie trwa (prośba o zgodę,
// lista kamer, kolejne próby), dlatego każde start()/stop() dostaje numer „pokolenia”:
// start, który w międzyczasie został wyprzedzony przez stop() albo zniszczenie ekranu,
// sam zatrzymuje kamerę, którą zdążył otworzyć.
@Injectable()
export class QrCameraService implements OnDestroy {
  private scanner: Html5Qrcode | null = null;
  private elementId = '';
  private generation = 0;
  private destroyed = false;

  async start(
    elementId: string,
    onScan: (decodedText: string) => void,
    options: QrCameraOptions,
  ): Promise<QrCameraStartResult> {
    const generation = ++this.generation;
    if (this.destroyed) return { status: 'cancelled' };

    await this.stopCurrent();
    if (this.isStale(generation)) return { status: 'cancelled' };
    this.elementId = elementId;

    try {
      if (!window.isSecureContext) {
        throw new Error('Kamera wymaga bezpiecznego połączenia (HTTPS).');
      }
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Ta przeglądarka nie obsługuje kamery. Użyj Chrome lub Edge.');
      }

      // Najpierw prośba o uprawnienie - na iOS/Brave etykiety kamer pojawiają się dopiero potem.
      await this.warmUpCameraPermission();
      if (this.isStale(generation)) return { status: 'cancelled' };

      const sources = await this.buildCameraSources();
      if (this.isStale(generation)) return { status: 'cancelled' };

      let lastError: unknown;
      for (const source of sources) {
        // Najpierw pełniejsza konfiguracja, potem uproszczona (Safari/Brave bywają kapryśne).
        for (const config of this.buildScanConfigs(options)) {
          const scanner = new Html5Qrcode(elementId, { verbose: false });
          this.scanner = scanner;

          try {
            await scanner.start(source, config, (text) => onScan(text), () => undefined);
          } catch (error) {
            lastError = error;
            await this.dispose(scanner);
            if (this.isStale(generation)) return { status: 'cancelled' };
            continue;
          }

          if (this.isStale(generation)) {
            await this.dispose(scanner);
            return { status: 'cancelled' };
          }

          this.applyVideoCompatibilityFixes();
          return { status: 'active' };
        }
      }

      throw lastError ?? new Error('Nie udało się uruchomić kamery.');
    } catch (error) {
      if (this.isStale(generation)) return { status: 'cancelled' };
      await this.stopCurrent();
      return { status: 'denied', message: this.getCameraErrorMessage(error) };
    }
  }

  // Zatrzymuje kamerę – także taką, która jeszcze się uruchamia.
  async stop(): Promise<void> {
    this.generation++;
    await this.stopCurrent();
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    void this.stop();
  }

  // Kod klucza z zeskanowanego tekstu: adres .../key/<kod> albo sam kod.
  normalizeCode(text: string): string {
    const trimmed = text.trim();
    if (!trimmed) return '';

    const fromPath = trimmed.match(/\/key\/([^/?#]+)/i);
    if (fromPath?.[1]) return decodeURIComponent(fromPath[1]).trim();

    try {
      const asUrl = new URL(trimmed);
      const keyMatch = asUrl.pathname.match(/\/key\/([^/]+)/i);
      if (keyMatch?.[1]) return decodeURIComponent(keyMatch[1]).trim();
    } catch {
      // zwykły kod, nie URL
    }

    return trimmed;
  }

  private isStale(generation: number): boolean {
    return this.destroyed || generation !== this.generation;
  }

  private async stopCurrent(): Promise<void> {
    const scanner = this.scanner;
    if (scanner) {
      await this.dispose(scanner);
    } else {
      this.clearElement();
    }
  }

  private async dispose(scanner: Html5Qrcode): Promise<void> {
    try {
      if (scanner.isScanning) await scanner.stop();
    } catch {
      // ignore
    }
    try {
      scanner.clear();
    } catch {
      // ignore
    }
    if (this.scanner === scanner) {
      this.scanner = null;
    }
    this.clearElement();
  }

  private clearElement(): void {
    if (!this.elementId) return;
    const element = document.getElementById(this.elementId);
    if (element) element.innerHTML = '';
  }

  private async warmUpCameraPermission(): Promise<void> {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: 'environment' } },
      });
      for (const track of stream.getTracks()) track.stop();
    } catch {
      // Jeśli tu padnie, właściwy start i tak spróbuje i pokaże czytelny błąd.
    }
  }

  // Kolejność prób: tylna kamera, przednia, potem konkretne urządzenia (tylna jako pierwsza).
  private async buildCameraSources(): Promise<CameraSource[]> {
    const sources: CameraSource[] = [{ facingMode: 'environment' }, { facingMode: 'user' }];

    try {
      const cameras = await Html5Qrcode.getCameras();
      if (cameras.length) {
        const preferredId = this.pickCameraId(cameras);
        sources.push(preferredId);
        for (const camera of cameras) {
          if (camera.id !== preferredId) sources.push(camera.id);
        }
      }
    } catch {
      // Brak listy kamer - zostają facingMode.
    }

    return sources;
  }

  private pickCameraId(cameras: Array<{ id: string; label: string }>): string {
    const back = cameras.find((camera) =>
      /back|rear|environment|tyl|traseira|achter/i.test(camera.label),
    );
    return back?.id ?? cameras[cameras.length - 1]?.id ?? cameras[0].id;
  }

  private buildScanConfigs(options: QrCameraOptions): Html5QrcodeCameraScanConfig[] {
    const viewport = document.getElementById(this.elementId);
    const viewWidth = Math.max(viewport?.clientWidth || 320, 240);
    const viewHeight = Math.max(viewport?.clientHeight || options.fallbackHeight, 240);
    const scanSize = Math.max(
      options.minBox,
      Math.min(options.maxBox, Math.floor(Math.min(viewWidth, viewHeight) * 0.65)),
    );

    return [
      { fps: 10, qrbox: { width: scanSize, height: scanSize }, aspectRatio: 1, disableFlip: false },
      { fps: 8, qrbox: scanSize, disableFlip: false },
      { fps: 8, disableFlip: false },
    ];
  }

  private applyVideoCompatibilityFixes(): void {
    const video = document.getElementById(this.elementId)?.querySelector('video');
    if (!video) return;

    video.setAttribute('playsinline', 'true');
    video.setAttribute('webkit-playsinline', 'true');
    video.muted = true;
    video.setAttribute('muted', 'true');
    video.autoplay = true;

    // Niektóre przeglądarki mobilne pauzują stream po starcie.
    void video.play().catch(() => undefined);
  }

  private getCameraErrorMessage(error: unknown): string {
    const message =
      error instanceof Error
        ? error.message
        : typeof error === 'string'
          ? error
          : String(error ?? '');
    const lower = message.toLowerCase();

    if (lower.includes('notallowed') || lower.includes('permission') || lower.includes('denied')) {
      return 'Brak dostępu do kamery. Zezwól na kamerę w przeglądarce i kliknij „Włącz kamerę”.';
    }
    if (lower.includes('notfound') || lower.includes('requested device not found')) {
      return 'Nie wykryto kamery w tym urządzeniu.';
    }
    if (
      lower.includes('notreadable') ||
      lower.includes('could not start video source') ||
      lower.includes('device in use') ||
      lower.includes('track start failed') ||
      lower.includes('aborterror')
    ) {
      return 'Kamera jest zajęta przez inną aplikację lub kartę. Zamknij ją i kliknij „Włącz kamerę”.';
    }
    if (lower.includes('overconstrained')) {
      return 'Wybrana kamera nie jest dostępna. Kliknij „Włącz kamerę” ponownie.';
    }
    if (message.trim()) return message;
    return 'Nie udało się uruchomić kamery.';
  }
}
