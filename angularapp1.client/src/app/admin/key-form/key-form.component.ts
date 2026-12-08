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
import { FormsModule } from '@angular/forms';
import { Observable } from 'rxjs';
import { Car, CarWritePayload } from '../../models/car.model';
import { CarService } from '../../services/car.service';
import {
  KeyKind,
  carLabel,
  errorMessage,
  filterCarsByQuery,
  keyKindLabel,
  normalizeBrand,
  parseCarId,
} from '../admin-utils';

export type KeyFormMode = 'create' | 'edit';

// Otwarcie formularza: nowy klucz albo zmiana tablic (opcjonalnie od razu dla wybranego auta).
export interface KeyFormRequest {
  mode: KeyFormMode;
  car: Car | null;
}

// Zapisano nowy klucz / parę kluczy. keepOpen – „Zapisz i dodaj kolejne”.
export interface KeyFormCreated {
  toast: string;
  keepOpen: boolean;
}

// Formularz „Dodaj nowy klucz” / „Edytuj tablice”.
@Component({
  selector: 'app-key-form',
  imports: [FormsModule],
  templateUrl: './key-form.component.html',
  styleUrl: './key-form.component.scss',
})
export class KeyFormComponent implements OnChanges {
  private readonly cars = inject(CarService);

  readonly rows = input.required<Car[]>();
  readonly request = input.required<KeyFormRequest>();
  // Trwa usuwanie auta (okno potwierdzenia w panelu głównym).
  readonly deleting = input(false);

  readonly closed = output<void>();
  readonly created = output<KeyFormCreated>();
  readonly updated = output<void>();
  readonly deleteRequested = output<Car>();
  readonly conflict = output<HttpErrorResponse>();

  @ViewChild('editDropdownRef') editDropdownRef?: ElementRef<HTMLElement>;

  readonly saving = signal(false);
  readonly formError = signal('');
  readonly editingId = signal<number | null>(null);
  readonly editDropdownOpen = signal(false);
  readonly editQuery = signal('');
  readonly keyKind = signal<KeyKind>('O');

  form: CarWritePayload = this.emptyForm();

  readonly mode = computed(() => this.request().mode);

  readonly filteredEditCars = computed(() => {
    const selectedId = this.editingId();
    const selected =
      selectedId != null ? this.rows().find((row) => row.id === selectedId) ?? null : undefined;
    return filterCarsByQuery(this.rows(), this.editQuery(), selected);
  });

  readonly keyKindLabel = keyKindLabel;

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['request']) {
      const { car } = this.request();
      this.form = this.emptyForm();
      this.keyKind.set('O');
      this.editingId.set(null);
      this.editQuery.set('');
      this.editDropdownOpen.set(false);
      this.formError.set('');
      if (car && this.mode() === 'edit') {
        this.fillFromCar(car);
      }
    }
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    const target = event.target as Node;
    if (this.editDropdownOpen() && this.editDropdownRef && !this.editDropdownRef.nativeElement.contains(target)) {
      this.editDropdownOpen.set(false);
    }
  }

  // Błąd z zewnątrz (np. nieudane usunięcie auta potwierdzone w oknie panelu głównego).
  showError(message: string): void {
    this.formError.set(message);
  }

  formTitle(): string {
    return this.mode() === 'edit' ? 'Edytuj tablice' : 'Dodaj nowy klucz';
  }

  close(): void {
    this.closed.emit();
  }

  onKeyKindChange(kind: KeyKind): void {
    this.keyKind.set(kind);
  }

  onEditCarSelect(carId: number | string | null): void {
    const parsedId = parseCarId(carId);
    this.editingId.set(parsedId);

    if (parsedId) {
      const row = this.rows().find((r) => r.id === parsedId);
      if (row) {
        this.fillFromCar(row);
      }
    } else {
      this.form = this.emptyForm();
      this.editQuery.set('');
    }
  }

  onEditQueryInput(value: string): void {
    this.editQuery.set(value);
    this.editDropdownOpen.set(true);
    if (this.editingId() != null) {
      this.editingId.set(null);
      this.form = this.emptyForm();
    }
  }

  onEditQueryFocus(): void {
    this.editDropdownOpen.set(true);
  }

  onEditQueryEnter(): void {
    const matches = this.filteredEditCars();
    if (matches.length === 1) {
      this.onEditCarSelect(matches[0].id);
      this.editDropdownOpen.set(false);
    }
  }

  saveForm(): void {
    if (this.saving()) return;

    if (this.mode() === 'edit') {
      this.saveEdit();
      return;
    }

    this.saveCreate(false);
  }

  saveAndAddAnother(): void {
    if (this.saving()) return;
    this.saveCreate(true);
  }

  deleteFromForm(): void {
    const id = this.editingId();
    if (id == null) return;
    const row = this.rows().find((r) => r.id === id);
    if (!row) return;

    if (row.status === 'IN_USE') {
      this.formError.set('Nie można usunąć auta, które jest aktualnie w użyciu.');
      return;
    }

    this.formError.set('');
    this.deleteRequested.emit(row);
  }

  private saveEdit(): void {
    const id = this.editingId();
    if (id == null) {
      this.formError.set('Wybierz auto, którego tablice chcesz zmienić.');
      return;
    }

    if (!this.form.registration.trim()) {
      this.formError.set('Podaj nowe tablice rejestracyjne.');
      return;
    }

    const selected = this.rows().find((row) => row.id === id);
    const rawBrand = selected?.brand?.trim() || this.form.brand.trim() || '-';
    const payload: CarWritePayload = {
      brand: normalizeBrand(rawBrand),
      model: selected?.model?.trim() || this.form.model.trim() || '-',
      registration: this.form.registration.trim(),
      keyNumber: selected?.keyNumber?.trim() || '',
      // Zmiana tablic nie zmienia kodu QR – wysyłamy obecny kod bez zmian.
      qrCode: selected?.qrCode ?? '',
    };

    this.saving.set(true);
    this.formError.set('');
    this.cars.updateCar(id, payload).subscribe({
      next: () => {
        this.saving.set(false);
        this.updated.emit();
      },
      error: (err: HttpErrorResponse) => {
        this.saving.set(false);
        this.formError.set(errorMessage(err, 'Nie udało się zapisać auta.'));
        this.conflict.emit(err);
      },
    });
  }

  // Jeden klucz – POST /api/cars; oba klucze – POST /api/cars/pair (jedna transakcja:
  // zapisują się oba albo żaden).
  private saveCreate(keepOpen: boolean): void {
    if (!this.form.brand.trim() || !this.form.registration.trim()) {
      this.formError.set('Uzupełnij markę i tablice rejestracyjne.');
      return;
    }

    this.saving.set(true);
    this.formError.set('');

    const both = this.keyKind() === 'B';
    const request: Observable<unknown> = both
      ? this.cars.createPair(this.buildPairPayload())
      : this.cars.createCar(this.buildSinglePayload());

    request.subscribe({
      next: () => {
        this.saving.set(false);
        if (keepOpen) {
          this.resetForm();
        }
        this.created.emit({ toast: both ? 'Dodano oba klucze.' : 'Dodano klucz.', keepOpen });
      },
      error: (err: HttpErrorResponse) => {
        this.saving.set(false);
        this.formError.set(
          err?.error?.message ?? err?.message ?? (keepOpen ? 'Nie udało się zapisać aut.' : 'Nie udało się zapisać auta.'),
        );
      },
    });
  }

  private resetForm(): void {
    this.form = {
      ...this.form,
      registration: '',
      keyNumber: '',
      qrCode: '',
    };
    this.formError.set('');
  }

  private fillFromCar(row: Car): void {
    this.form = {
      brand: row.brand ?? '',
      model: row.model ?? '',
      registration: row.registration ?? '',
      keyNumber: row.keyNumber ?? '',
      qrCode: row.qrCode ?? '',
    };
    this.editingId.set(row.id);
    this.editQuery.set(carLabel(row, true));
  }

  private baseFields(): Pick<CarWritePayload, 'brand' | 'model' | 'registration'> {
    const rawBrand = this.form.brand.trim();
    return {
      brand: rawBrand ? normalizeBrand(rawBrand) : '-',
      model: this.form.model.trim() || '-',
      registration: this.form.registration.trim(),
    };
  }

  private buildSinglePayload(): CarWritePayload {
    const base = this.baseFields();
    const gen = this.nextKeySlot(this.keyKind() === 'Z' ? 'Z' : 'O', base.registration);
    return { ...base, keyNumber: gen.keyNumber, qrCode: gen.qrCode };
  }

  private buildPairPayload() {
    const base = this.baseFields();
    const original = this.nextKeySlot('O', base.registration);
    const spare = this.nextKeySlot('Z', base.registration, {
      keys: [original.keyNumber],
      qrs: [original.qrCode],
    });
    return { ...base, original, spare };
  }

  // Następny wolny numer klucza (K-O-XX / K-Z-XX) i unikalny QR.
  // Parametr reserved chroni przed kolizją przy jednoczesnym tworzeniu obu kluczy.
  private nextKeySlot(
    kind: 'O' | 'Z',
    registration: string,
    reserved: { keys?: string[]; qrs?: string[] } = {},
  ): { keyNumber: string; qrCode: string } {
    const rows = this.rows();
    const takenKeys = new Set(rows.map((row) => row.keyNumber.trim().toUpperCase()));
    const takenQrs = new Set(rows.map((row) => row.qrCode.trim().toUpperCase()));
    for (const key of reserved.keys ?? []) takenKeys.add(key.trim().toUpperCase());
    for (const qr of reserved.qrs ?? []) takenQrs.add(qr.trim().toUpperCase());

    const usedGlobalSlots = new Set<number>();
    for (const row of rows) {
      const qrSlot = this.parseQrSlot(row.qrCode);
      if (qrSlot) usedGlobalSlots.add(qrSlot);
    }
    for (const qr of reserved.qrs ?? []) {
      const qrSlot = this.parseQrSlot(qr);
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
    let qrCode = this.buildQrCode(globalSlot, registration);
    while (takenQrs.has(qrCode.toUpperCase())) {
      globalSlot += 1;
      qrCode = this.buildQrCode(globalSlot, registration);
    }

    return { keyNumber, qrCode };
  }

  // Format QR: slot (01–99 / 100+) + 2 ostatnie litery lub cyfry z rejestracji.
  private buildQrCode(slot: number, registration: string): string {
    const xxx = slot >= 100 ? String(slot) : String(slot).padStart(2, '0');
    const chars = (registration || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
    const yy = chars.length >= 2 ? chars.slice(-2) : chars.padStart(2, '0');
    return `${xxx}${yy}`;
  }

  private parseQrSlot(qrCode: string): number | null {
    const legacy = qrCode?.trim().match(/^QR-[OZ]-(\d+)$/i);
    if (legacy) return Number(legacy[1]);
    const modern = qrCode?.trim().match(/^(\d{2,3})([A-Z0-9]{2})$/i);
    return modern ? Number(modern[1]) : null;
  }

  private emptyForm(): CarWritePayload {
    return {
      brand: '',
      model: '',
      registration: '',
      keyNumber: '',
      qrCode: '',
    };
  }
}
