import {
  AfterViewInit,
  ChangeDetectorRef,
  Component,
  OnDestroy,
  OnInit,
  computed,
  signal,
} from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Car } from '../models/car.model';
import { CarService } from '../services/car.service';
import { QrCameraOptions, QrCameraService } from '../services/qr-camera.service';

type CameraStatus = 'loading' | 'active' | 'denied' | 'error';
type InventoryPhase = 'scan' | 'report';
type ScanFlag = 'ok' | 'attention' | 'unknown';
type FixAction = 'return' | 'found' | 'lost';

type ScanEntry = {
  qrCode: string;
  carId: number | null;
  registration: string;
  brand: string;
  model: string;
  keyKind: string;
  status: Car['status'] | null;
  heldBy: string | null;
  flag: ScanFlag;
  scannedAt: number;
};

type ReportRow = {
  car: Car;
  keyKind: string;
  category: 'check' | 'missing' | 'ok' | 'out';
  detail: string;
};

type PendingFix = {
  car: Car;
  action: FixAction;
  title: string;
  copy: string;
};

const CAMERA_OPTIONS: QrCameraOptions = { minBox: 140, maxBox: 240, fallbackHeight: 280 };

@Component({
  selector: 'app-inventory',
  imports: [FormsModule],
  providers: [QrCameraService],
  templateUrl: './inventory.component.html',
  styleUrl: './inventory.component.scss',
})
export class InventoryComponent implements OnInit, AfterViewInit, OnDestroy {
  readonly scannerElementId = 'inventory-qr-reader';

  phase: InventoryPhase = 'scan';
  cameraStatus: CameraStatus = 'loading';
  cameraError = '';
  manualCode = '';
  toastMessage = '';
  loadingRegistry = true;
  registryError = '';

  readonly cars = signal<Car[]>([]);
  readonly scans = signal<ScanEntry[]>([]);
  readonly showOkSection = signal(false);
  readonly actionBusyId = signal<number | null>(null);
  readonly pendingFix = signal<PendingFix | null>(null);

  readonly scannedCount = computed(() => this.scans().filter((s) => s.carId != null).length);
  readonly totalCount = computed(() => this.cars().length);
  readonly recentScans = computed(() => this.scans().slice(0, 5));

  readonly reportRows = computed(() => this.buildReportRows());
  readonly checkRows = computed(() => this.reportRows().filter((r) => r.category === 'check'));
  readonly missingRows = computed(() => this.reportRows().filter((r) => r.category === 'missing'));
  readonly okRows = computed(() => this.reportRows().filter((r) => r.category === 'ok'));
  readonly outRows = computed(() => this.reportRows().filter((r) => r.category === 'out'));
  readonly unknownScans = computed(() => this.scans().filter((s) => s.flag === 'unknown'));

  private scanLockUntil = 0;
  private destroyed = false;
  private toastTimer?: ReturnType<typeof setTimeout>;
  private carsByQr = new Map<string, Car>();

  constructor(
    private readonly carsApi: CarService,
    private readonly router: Router,
    private readonly cdr: ChangeDetectorRef,
    private readonly camera: QrCameraService,
  ) {}

  ngOnInit(): void {
    this.carsApi.getRegistry().subscribe({
      next: (data) => {
        this.cars.set(data);
        this.carsByQr = new Map(
          data.map((car) => [car.qrCode.trim().toLowerCase(), car]),
        );
        this.loadingRegistry = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.loadingRegistry = false;
        this.registryError = 'Nie udało się pobrać rejestru kluczy.';
        this.cdr.detectChanges();
      },
    });
  }

  async ngAfterViewInit(): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, 120));
    if (this.phase === 'scan' && !this.destroyed) {
      await this.startScanner();
    }
  }

  ngOnDestroy(): void {
    // Zatrzymuje kamerę także wtedy, gdy jeszcze się uruchamia.
    this.destroyed = true;
    if (this.toastTimer) clearTimeout(this.toastTimer);
    void this.camera.stop();
  }

  goBack(): void {
    void this.camera.stop();
    this.router.navigate(['/admin']);
  }

  async finishAndShowReport(): Promise<void> {
    await this.camera.stop();
    this.phase = 'report';
    this.showOkSection.set(false);
    this.cdr.detectChanges();
  }

  async continueScanning(): Promise<void> {
    this.phase = 'scan';
    this.cdr.detectChanges();
    await new Promise((resolve) => setTimeout(resolve, 80));
    if (this.destroyed) return;
    await this.startScanner();
  }

  clearSession(): void {
    this.scans.set([]);
    this.showToast('Wyczyszczono listę skanów.');
  }

  askMarkFree(car: Car): void {
    this.pendingFix.set({
      car,
      action: 'return',
      title: 'Oznaczyć jako wolny?',
      copy: 'Kluczyk wróci do stanu wolny. Sesja „w użyciu” zostanie zamknięta w historii.',
    });
  }

  askMarkFound(car: Car): void {
    this.pendingFix.set({
      car,
      action: 'found',
      title: 'Oznaczyć jako znaleziony?',
      copy: 'Kluczyk wróci do stanu wolny i będzie dostępny do wydania.',
    });
  }

  askMarkLost(car: Car): void {
    this.pendingFix.set({
      car,
      action: 'lost',
      title: 'Oznaczyć jako zagubiony?',
      copy: 'Kluczyk zostanie zablokowany w rejestrze jako zagubiony.',
    });
  }

  closeFixConfirm(): void {
    if (this.actionBusyId() != null) return;
    this.pendingFix.set(null);
  }

  confirmFix(): void {
    const pending = this.pendingFix();
    if (!pending || this.actionBusyId() != null) return;

    this.actionBusyId.set(pending.car.id);
    const request =
      pending.action === 'return'
        ? this.carsApi.returnCarById(pending.car.id)
        : pending.action === 'found'
          ? this.carsApi.markFound(pending.car.id)
          : this.carsApi.markLost(pending.car.id);

    request.subscribe({
      next: (updated) => {
        this.applyCarUpdate(updated);
        this.actionBusyId.set(null);
        this.pendingFix.set(null);
        this.showToast(
          pending.action === 'return'
            ? 'Oznaczono jako wolny.'
            : pending.action === 'found'
              ? 'Oznaczono jako znaleziony.'
              : 'Oznaczono jako zagubiony.',
        );
        this.cdr.detectChanges();
      },
      error: (err: HttpErrorResponse) => {
        this.actionBusyId.set(null);
        this.showToast(
          err?.error?.message ?? err?.message ?? 'Nie udało się zmienić statusu.',
        );
        this.cdr.detectChanges();
      },
    });
  }

  isActionBusy(id: number): boolean {
    return this.actionBusyId() === id;
  }

  private applyCarUpdate(updated: Car): void {
    this.cars.update((list) => list.map((car) => (car.id === updated.id ? updated : car)));
    this.carsByQr.set(updated.qrCode.trim().toLowerCase(), updated);
    this.scans.update((list) =>
      list.map((scan) => {
        if (scan.carId !== updated.id) return scan;
        const flag: ScanFlag =
          updated.status === 'IN_USE' || updated.status === 'LOST' ? 'attention' : 'ok';
        return {
          ...scan,
          status: updated.status,
          heldBy: updated.heldBy ?? null,
          flag,
        };
      }),
    );
  }

  submitManualCode(): void {
    const code = this.camera.normalizeCode(this.manualCode);
    if (!code) return;
    this.registerScan(code);
    this.manualCode = '';
  }

  statusLabel(status: string | null): string {
    if (status === 'IN_USE') return 'W użyciu';
    if (status === 'LOST') return 'Zagubiony';
    if (status === 'FREE') return 'Wolne';
    return 'Nieznany';
  }

  keyKindLabel(car: Car): string {
    const key = car.keyNumber?.trim().toUpperCase() ?? '';
    if (key.includes('-Z-') || key.startsWith('K-Z')) return 'Zapasowy';
    return 'Oryginalny';
  }

  async startScanner(): Promise<void> {
    if (this.phase !== 'scan' || this.destroyed) return;

    this.cameraStatus = 'loading';
    this.cameraError = '';
    this.cdr.detectChanges();

    const result = await this.camera.start(
      this.scannerElementId,
      (decodedText) => this.onScanSuccess(decodedText),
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

  private onScanSuccess(decodedText: string): void {
    if (Date.now() < this.scanLockUntil) return;
    const code = this.camera.normalizeCode(decodedText);
    if (!code) return;
    this.scanLockUntil = Date.now() + 1200;
    this.registerScan(code);
  }

  private registerScan(code: string): void {
    const normalized = code.trim().toLowerCase();
    const already = this.scans().some((s) => s.qrCode.toLowerCase() === normalized);
    if (already) {
      this.showToast('Ten klucz był już zeskanowany.');
      return;
    }

    const car = this.carsByQr.get(normalized) ?? null;
    if (!car) {
      const entry: ScanEntry = {
        qrCode: code,
        carId: null,
        registration: '-',
        brand: '',
        model: '',
        keyKind: '-',
        status: null,
        heldBy: null,
        flag: 'unknown',
        scannedAt: Date.now(),
      };
      this.scans.update((list) => [entry, ...list]);
      this.showToast('Nieznany kod QR.');
      this.cdr.detectChanges();
      return;
    }

    const status = car.status;
    const flag: ScanFlag =
      status === 'IN_USE' || status === 'LOST' ? 'attention' : 'ok';

    const entry: ScanEntry = {
      qrCode: car.qrCode,
      carId: car.id,
      registration: car.registration || '-',
      brand: car.brand,
      model: car.model,
      keyKind: this.keyKindLabel(car),
      status,
      heldBy: car.heldBy ?? null,
      flag,
      scannedAt: Date.now(),
    };

    this.scans.update((list) => [entry, ...list]);
    this.showToast(
      flag === 'attention'
        ? `${entry.registration} · ${this.statusLabel(status)} - do sprawdzenia`
        : `${entry.registration} · OK`,
    );
    this.cdr.detectChanges();
  }

  private buildReportRows(): ReportRow[] {
    const scannedIds = new Set(
      this.scans()
        .map((s) => s.carId)
        .filter((id): id is number => id != null),
    );

    const rows: ReportRow[] = [];

    for (const car of this.cars()) {
      const scanned = scannedIds.has(car.id);
      const keyKind = this.keyKindLabel(car);

      if (scanned && car.status === 'FREE') {
        rows.push({
          car,
          keyKind,
          category: 'ok',
          detail: 'Zeskanowany · w systemie wolny',
        });
        continue;
      }

      if (scanned && car.status === 'IN_USE') {
        rows.push({
          car,
          keyKind,
          category: 'check',
          detail: `Zeskanowany w szafce, a w systemie W użyciu${car.heldBy ? ` (${car.heldBy})` : ''}`,
        });
        continue;
      }

      if (scanned && car.status === 'LOST') {
        rows.push({
          car,
          keyKind,
          category: 'check',
          detail: 'Zeskanowany fizycznie, a w systemie Zagubiony',
        });
        continue;
      }

      if (!scanned && car.status === 'FREE') {
        rows.push({
          car,
          keyKind,
          category: 'missing',
          detail: 'W systemie wolny, ale nie zeskanowano',
        });
        continue;
      }

      if (!scanned && car.status === 'IN_USE') {
        rows.push({
          car,
          keyKind,
          category: 'out',
          detail: `Prawdopodobnie poza firmą${car.heldBy ? ` · ${car.heldBy}` : ''}`,
        });
        continue;
      }

      if (!scanned && car.status === 'LOST') {
        rows.push({
          car,
          keyKind,
          category: 'out',
          detail: 'Nadal brak (zagubiony w systemie)',
        });
      }
    }

    return rows;
  }

  private showToast(message: string): void {
    this.toastMessage = message;
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      if (this.toastMessage === message) this.toastMessage = '';
      this.cdr.detectChanges();
    }, 2200);
    this.cdr.detectChanges();
  }
}
