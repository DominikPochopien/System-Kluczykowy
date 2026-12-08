import {
  AfterViewInit,
  ChangeDetectorRef,
  Component,
  OnDestroy,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { QrCameraOptions, QrCameraService } from '../services/qr-camera.service';

type CameraStatus = 'loading' | 'active' | 'denied' | 'error';

const CAMERA_OPTIONS: QrCameraOptions = { minBox: 160, maxBox: 280, fallbackHeight: 360 };

@Component({
  selector: 'app-scanner',
  imports: [FormsModule, RouterLink],
  providers: [QrCameraService],
  templateUrl: './scanner.component.html',
  styleUrl: './scanner.component.scss',
})
export class ScannerComponent implements AfterViewInit, OnDestroy {
  readonly scannerElementId = 'qr-reader';

  manualCode = '';
  cameraStatus: CameraStatus = 'loading';
  cameraError = '';

  private scanHandled = false;
  private destroyed = false;

  constructor(
    private readonly route: ActivatedRoute,
    private readonly router: Router,
    private readonly cdr: ChangeDetectorRef,
    private readonly camera: QrCameraService,
  ) {}

  get mode(): string {
    return this.route.snapshot.queryParamMap.get('mode') ?? 'take';
  }

  get pageTitle(): string {
    return this.mode === 'return'
      ? 'Zeskanuj kluczyk QR (Oddaj klucz)'
      : 'Zeskanuj kluczyk QR (Zabierz klucz)';
  }

  async ngAfterViewInit(): Promise<void> {
    // Krótka pauza: DOM musi mieć gotowy #qr-reader (szczególnie Safari/iOS).
    await new Promise((resolve) => setTimeout(resolve, 120));
    if (this.destroyed) return;
    await this.startScanner();
  }

  ngOnDestroy(): void {
    // Zatrzymuje kamerę także wtedy, gdy jeszcze się uruchamia.
    this.destroyed = true;
    void this.camera.stop();
  }

  async startScanner(): Promise<void> {
    this.cameraStatus = 'loading';
    this.cameraError = '';
    this.scanHandled = false;
    this.cdr.detectChanges();

    const result = await this.camera.start(
      this.scannerElementId,
      (decodedText) => void this.onScanSuccess(decodedText),
      CAMERA_OPTIONS,
    );
    if (result.status === 'cancelled' || this.destroyed) return;

    if (result.status === 'active') {
      this.cameraStatus = 'active';
    } else {
      this.cameraStatus = 'denied';
      this.cameraError = result.message;
    }
    this.cdr.detectChanges();
  }

  submitManualCode(): void {
    const code = this.camera.normalizeCode(this.manualCode);
    if (!code) {
      return;
    }

    void this.camera.stop();
    this.router.navigate(['/key', code], {
      queryParams: { mode: this.mode },
    });
  }

  private async onScanSuccess(decodedText: string): Promise<void> {
    if (this.scanHandled) {
      return;
    }

    this.scanHandled = true;
    await this.camera.stop();

    const code = this.camera.normalizeCode(decodedText);
    if (!code) {
      this.scanHandled = false;
      if (!this.destroyed) await this.startScanner();
      return;
    }

    this.router.navigate(['/key', code], {
      queryParams: { mode: this.mode },
      replaceUrl: true,
    });
  }
}
