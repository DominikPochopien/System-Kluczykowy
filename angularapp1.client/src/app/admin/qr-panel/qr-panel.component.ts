import JSZip from 'jszip';
import {
  Component,
  ElementRef,
  HostListener,
  OnChanges,
  SimpleChanges,
  ViewChild,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { toSignal } from '@angular/core/rxjs-interop';
import { firstValueFrom } from 'rxjs';
import { pointsToLocalhost } from '../../config/public-url';
import { Car, CarWritePayload } from '../../models/car.model';
import { AppInfoService } from '../../services/app-info.service';
import { CarService } from '../../services/car.service';
import { KeyKind, PanelRequest, carKeyKind, errorMessage } from '../admin-utils';
import {
  dataUrlToBlob,
  downloadBlob,
  qrDownloadFileName,
  renderQrLabel,
  sanitizeFileName,
  uniqueZipFileName,
} from './qr-label';

// Pojazd = klucze o tych samych tablicach (oryginał i/lub zapas).
type QrVehicle = {
  key: string;
  brand: string;
  model: string;
  registration: string;
  original: Car | null;
  spare: Car | null;
};

// Panel „Generuj kod QR”: etykieta dla jednego klucza albo ZIP z etykietami wszystkich kluczy.
@Component({
  selector: 'app-qr-panel',
  templateUrl: './qr-panel.component.html',
  styleUrl: './qr-panel.component.scss',
})
export class QrPanelComponent implements OnChanges {
  private readonly cars = inject(CarService);
  private readonly appInfo = inject(AppInfoService);

  readonly rows = input.required<Car[]>();
  readonly request = input.required<PanelRequest>();

  readonly closed = output<void>();
  readonly toast = output<string>();
  // Zapisano zmianę w rejestrze – panel główny odświeża listę.
  readonly registryChanged = output<void>();
  readonly conflict = output<HttpErrorResponse>();

  @ViewChild('qrDropdownRef') qrDropdownRef?: ElementRef<HTMLElement>;
  @ViewChild('qrKeyDropdownRef') qrKeyDropdownRef?: ElementRef<HTMLElement>;

  // Adres zapisywany w kodach QR, np. https://192.168.1.50:5001 (pusty = jeszcze ustalany).
  readonly baseUrl = toSignal(this.appInfo.publicBaseUrl(), { initialValue: '' });
  // Kod prowadziłby na „localhost” – telefon go nie otworzy, ostrzegamy przed drukiem etykiet.
  readonly baseUrlIsLocal = computed(() => pointsToLocalhost(this.baseUrl()));

  readonly qrCarId = signal<number | null>(null);
  readonly qrKeyName = signal('');
  readonly qrDataUrl = signal<string | null>(null);
  readonly qrGenerating = signal(false);
  readonly qrBulkGenerating = signal(false);
  readonly qrError = signal('');
  readonly qrDropdownOpen = signal(false);
  readonly qrKeyDropdownOpen = signal(false);
  readonly qrVehicleKey = signal<string | null>(null);
  readonly qrKeyKind = signal<KeyKind>('O');
  readonly qrQuery = signal('');

  readonly qrCanGenerate = computed(
    () => this.qrCarId() !== null && this.qrKeyName().trim().length > 0,
  );

  readonly qrVehicles = computed(() => {
    const groups = new Map<string, QrVehicle>();
    for (const row of this.rows()) {
      const registration = row.registration?.trim() ?? '';
      const key = registration.toUpperCase() || `__id_${row.id}`;
      let group = groups.get(key);
      if (!group) {
        group = {
          key,
          brand: row.brand,
          model: row.model,
          registration,
          original: null,
          spare: null,
        };
        groups.set(key, group);
      }
      if (carKeyKind(row) === 'Z') {
        group.spare = row;
      } else {
        group.original = row;
      }
    }
    return [...groups.values()];
  });

  readonly qrSelectedVehicle = computed(
    () => this.qrVehicles().find((item) => item.key === this.qrVehicleKey()) ?? null,
  );

  readonly filteredQrVehicles = computed(() => {
    const query = this.qrQuery().trim().toLowerCase();
    const list = this.qrVehicles();
    const selectedKey = this.qrVehicleKey();
    if (selectedKey) {
      const selected = list.find((item) => item.key === selectedKey);
      const selectedLabel = selected
        ? `${selected.brand} ${selected.model} - ${selected.registration || 'brak tablic'}`.trim().toLowerCase()
        : '';
      if (!query || query === selectedLabel) return list;
    }
    if (!query) return list;
    return list.filter((vehicle) => {
      const haystack = [vehicle.brand, vehicle.model, vehicle.registration, vehicle.key]
        .join(' ')
        .toLowerCase();
      return haystack.includes(query);
    });
  });

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['request']) {
      this.reset(this.request().car);
    }
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    const target = event.target as Node;
    if (this.qrDropdownOpen() && this.qrDropdownRef && !this.qrDropdownRef.nativeElement.contains(target)) {
      this.qrDropdownOpen.set(false);
    }
    if (this.qrKeyDropdownOpen() && this.qrKeyDropdownRef && !this.qrKeyDropdownRef.nativeElement.contains(target)) {
      this.qrKeyDropdownOpen.set(false);
    }
  }

  // Stan jak po otwarciu panelu; z autem – od razu wybrany jego klucz.
  private reset(car: Car | null): void {
    this.qrCarId.set(null);
    this.qrKeyName.set('');
    this.qrDataUrl.set(null);
    this.qrError.set('');
    this.qrVehicleKey.set(null);
    this.qrKeyKind.set('O');
    this.qrQuery.set('');
    this.qrDropdownOpen.set(false);
    this.qrKeyDropdownOpen.set(false);

    if (car) {
      const registration = car.registration?.trim() ?? '';
      this.onQrVehicleSelect(registration.toUpperCase() || `__id_${car.id}`);
      this.onQrKeyKindSelect(carKeyKind(car));
    }
  }

  close(): void {
    this.closed.emit();
  }

  onQrVehicleSelect(key: string | null): void {
    this.qrVehicleKey.set(key);
    this.qrDataUrl.set(null);
    this.qrError.set('');
    const vehicle = this.qrVehicles().find((item) => item.key === key) ?? null;
    if (!vehicle) {
      this.qrCarId.set(null);
      this.qrKeyName.set('');
      this.qrQuery.set('');
      return;
    }

    this.qrQuery.set(`${vehicle.brand} ${vehicle.model} - ${vehicle.registration || 'brak tablic'}`);
    const preferred = this.vehicleHasKind(vehicle, this.qrKeyKind())
      ? this.qrKeyKind()
      : vehicle.original
        ? 'O'
        : 'Z';
    this.qrKeyKind.set(preferred);
    this.applyQrSelection();
  }

  onQrQueryInput(value: string): void {
    this.qrQuery.set(value);
    this.qrDropdownOpen.set(true);
    if (this.qrVehicleKey() != null) {
      this.qrVehicleKey.set(null);
      this.qrCarId.set(null);
      this.qrKeyName.set('');
      this.qrDataUrl.set(null);
    }
  }

  onQrQueryFocus(): void {
    this.qrDropdownOpen.set(true);
  }

  onQrQueryEnter(): void {
    const matches = this.filteredQrVehicles();
    if (matches.length === 1) {
      this.onQrVehicleSelect(matches[0].key);
      this.qrDropdownOpen.set(false);
    }
  }

  onQrKeyKindSelect(kind: KeyKind): void {
    this.qrKeyKind.set(kind);
    this.qrDataUrl.set(null);
    this.applyQrSelection();
  }

  qrKeySelectLabel(): string {
    if (!this.qrVehicleKey()) return 'Wybierz klucz...';
    return this.qrKeyKind() === 'Z' ? 'Klucz zapasowy' : 'Klucz oryginalny';
  }

  qrHasKeyKind(kind: KeyKind): boolean {
    const vehicle = this.qrSelectedVehicle();
    return vehicle ? this.vehicleHasKind(vehicle, kind) : false;
  }

  private applyQrSelection(): void {
    const vehicle = this.qrSelectedVehicle();
    const car = this.qrKeyKind() === 'Z' ? vehicle?.spare ?? null : vehicle?.original ?? null;
    this.qrCarId.set(car?.id ?? null);
    this.qrKeyName.set(car?.qrCode ?? '');
    if (this.qrVehicleKey() && !car) {
      this.qrError.set(
        this.qrKeyKind() === 'Z'
          ? 'To auto nie ma klucza zapasowego.'
          : 'To auto nie ma klucza oryginalnego.',
      );
    }
  }

  private vehicleHasKind(vehicle: QrVehicle, kind: KeyKind): boolean {
    return kind === 'Z' ? vehicle.spare != null : vehicle.original != null;
  }

  async generateQr(): Promise<void> {
    if (!this.qrCanGenerate() || this.qrGenerating()) return;

    const car = this.rows().find((r) => r.id === this.qrCarId());
    if (!car) {
      this.qrError.set('Wybierz auto z listy.');
      return;
    }

    const newCode = this.qrKeyName().trim();
    if (!newCode) {
      this.qrError.set('Podaj kod QR.');
      return;
    }

    this.qrGenerating.set(true);
    this.qrError.set('');

    const renderQr = async () => {
      const baseUrl = await firstValueFrom(this.appInfo.publicBaseUrl());
      this.qrDataUrl.set(await renderQrLabel(newCode, car, baseUrl));
    };

    // Bez zmiany kodu QR tylko renderujemy etykietę - bez zapisu do API.
    if (car.qrCode === newCode) {
      try {
        await renderQr();
      } catch {
        this.qrError.set('Nie udało się wygenerować obrazu QR.');
      } finally {
        this.qrGenerating.set(false);
      }
      return;
    }

    const payload: CarWritePayload = {
      brand: car.brand,
      model: car.model || '-',
      registration: car.registration,
      keyNumber: car.keyNumber,
      qrCode: newCode,
    };

    this.cars.updateCar(car.id, payload).subscribe({
      next: async () => {
        try {
          await renderQr();
          this.registryChanged.emit();
        } catch {
          this.qrError.set('Kod zapisany, ale nie udało się wygenerować obrazu QR.');
        } finally {
          this.qrGenerating.set(false);
        }
      },
      error: (err: HttpErrorResponse) => {
        this.qrGenerating.set(false);
        this.qrError.set(errorMessage(err, 'Nie udało się zapisać kodu QR.'));
        this.conflict.emit(err);
      },
    });
  }

  downloadQr(): void {
    const dataUrl = this.qrDataUrl();
    if (!dataUrl) return;

    const car = this.rows().find((r) => r.id === this.qrCarId());
    const filename = qrDownloadFileName(
      car,
      this.qrKeyName().trim() || car?.qrCode || 'kod',
      this.qrKeyKind(),
    );

    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = filename;
    link.click();
  }

  // Generuje ZIP z etykietami QR w folderach „Klucze oryginalne” i „Klucze zapasowe”.
  async generateAllQrZip(): Promise<void> {
    if (this.qrBulkGenerating() || this.qrGenerating()) return;

    const cars = this.rows().filter((row) => !!row.qrCode?.trim());
    if (cars.length === 0) {
      this.qrError.set('Brak aut z kodem QR do wygenerowania.');
      return;
    }

    this.qrBulkGenerating.set(true);
    this.qrError.set('');

    try {
      const zip = new JSZip();
      const originalFolder = zip.folder('Klucze oryginalne');
      const spareFolder = zip.folder('Klucze zapasowe');
      if (!originalFolder || !spareFolder) {
        throw new Error('Nie udało się utworzyć folderów ZIP.');
      }

      const baseUrl = await firstValueFrom(this.appInfo.publicBaseUrl());
      const usedNames = {
        O: new Set<string>(),
        Z: new Set<string>(),
      };

      for (const car of cars) {
        const code = car.qrCode.trim();
        const label = await renderQrLabel(code, car, baseUrl);
        const kind = carKeyKind(car);
        const folder = kind === 'Z' ? spareFolder : originalFolder;
        const names = kind === 'Z' ? usedNames.Z : usedNames.O;
        const filename = uniqueZipFileName(qrDownloadFileName(car, code, kind), names);
        folder.file(filename, dataUrlToBlob(label));
      }

      const content = await zip.generateAsync({ type: 'blob' });
      downloadBlob(content, sanitizeFileName('Kody QR wszystkie auta.zip'));
      this.toast.emit(`Wygenerowano ZIP z ${cars.length} kodami QR.`);
    } catch {
      this.qrError.set('Nie udało się wygenerować ZIP z kodami QR.');
    } finally {
      this.qrBulkGenerating.set(false);
    }
  }
}
