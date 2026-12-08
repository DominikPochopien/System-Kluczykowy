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
import { DatePipe } from '@angular/common';
import { Car, HistoryRecord } from '../../models/car.model';
import { CarService } from '../../services/car.service';
import {
  PanelRequest,
  carLabel,
  filterCarsByQuery,
  keyKindLabel,
  parseCarId,
  statusLabel,
} from '../admin-utils';

// Panel „Historia kluczy (ostatnie 30 dni)” dla wybranego klucza.
@Component({
  selector: 'app-history-panel',
  imports: [DatePipe],
  templateUrl: './history-panel.component.html',
  styleUrl: './history-panel.component.scss',
})
export class HistoryPanelComponent implements OnChanges {
  private readonly cars = inject(CarService);

  readonly rows = input.required<Car[]>();
  readonly request = input.required<PanelRequest>();

  readonly closed = output<void>();
  readonly noteOpened = output<HistoryRecord>();

  @ViewChild('historyDropdownRef') historyDropdownRef?: ElementRef<HTMLElement>;

  readonly selectedHistoryCarId = signal<number | null>(null);
  readonly historyRows = signal<HistoryRecord[]>([]);
  readonly historyLoading = signal(false);
  readonly historyDropdownOpen = signal(false);
  readonly historyQuery = signal('');

  readonly selectedHistoryCar = computed(
    () => this.rows().find((row) => row.id === this.selectedHistoryCarId()) ?? null,
  );

  readonly filteredHistoryCars = computed(() => {
    const selectedId = this.selectedHistoryCarId();
    const selected = selectedId != null ? this.selectedHistoryCar() : undefined;
    return filterCarsByQuery(this.rows(), this.historyQuery(), selected);
  });

  readonly keyKindLabel = keyKindLabel;
  readonly statusLabel = statusLabel;

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['request']) {
      this.historyDropdownOpen.set(false);
      const car = this.request().car;
      if (car) {
        this.onHistoryCarChange(car.id);
      } else {
        this.selectedHistoryCarId.set(null);
        this.historyRows.set([]);
        this.historyQuery.set('');
      }
    }
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    const target = event.target as Node;
    if (this.historyDropdownOpen() && this.historyDropdownRef && !this.historyDropdownRef.nativeElement.contains(target)) {
      this.historyDropdownOpen.set(false);
    }
  }

  close(): void {
    this.closed.emit();
  }

  // Ponowne wczytanie historii wybranego klucza (np. po konflikcie 409).
  reload(): void {
    const carId = this.selectedHistoryCarId();
    if (carId != null) {
      this.loadHistoryForCar(carId);
    }
  }

  onHistoryQueryInput(value: string): void {
    this.historyQuery.set(value);
    this.historyDropdownOpen.set(true);
    if (this.selectedHistoryCarId() != null) {
      this.selectedHistoryCarId.set(null);
      this.historyRows.set([]);
    }
  }

  onHistoryQueryFocus(): void {
    this.historyDropdownOpen.set(true);
  }

  onHistoryCarChange(carId: number | string | null): void {
    const parsedId = parseCarId(carId);
    this.selectedHistoryCarId.set(parsedId);

    if (parsedId) {
      const car = this.rows().find((row) => row.id === parsedId);
      this.historyQuery.set(car ? carLabel(car, true) : '');
      this.loadHistoryForCar(parsedId);
    } else {
      this.historyQuery.set('');
      this.historyRows.set([]);
    }
  }

  onHistoryQueryEnter(): void {
    const matches = this.filteredHistoryCars();
    if (matches.length === 1) {
      this.onHistoryCarChange(matches[0].id);
      this.historyDropdownOpen.set(false);
    }
  }

  private loadHistoryForCar(carId: number): void {
    this.historyLoading.set(true);
    this.cars.getHistory(carId).subscribe({
      next: (data) => {
        this.historyRows.set(data);
        this.historyLoading.set(false);
      },
      error: () => {
        this.historyRows.set([]);
        this.historyLoading.set(false);
      },
    });
  }

  // Wiersz historii będący sesją zabrania/zwrotu (a nie zdarzeniem LOST/FOUND).
  isSessionRecord(record: HistoryRecord): boolean {
    return record.eventType === 'SESSION';
  }

  // Sesja wciąż otwarta - klucz nadal jest u tej osoby.
  isOpenSession(record: HistoryRecord): boolean {
    return this.isSessionRecord(record) && !record.returnedAt;
  }

  // Wpis, w którym poprzedni posiadacz klucza nie zeskanował zwrotu - backend
  // zamknął sesję sam (wpis FORCE_RETURN), gdy ktoś inny przejął ten klucz.
  isUnscannedReturn(record: HistoryRecord): boolean {
    return this.isSessionRecord(record) && record.closedByTakeover;
  }

  // Krótsza, jednoznaczna etykieta statusu w historii - zamiast mylącego
  // "Zwrócony" (bo nikt faktycznie nic nie zeskanował).
  historyStatusLabel(record: HistoryRecord): string {
    if (record.eventType === 'LOST') return 'Zagubiony';
    if (record.eventType === 'FOUND') return 'Odnaleziony';
    if (this.isOpenSession(record)) return 'W użyciu';
    return this.isUnscannedReturn(record) ? 'Nie zeskanowano' : 'Zwrócony';
  }

  // Wpis, który przejął klucz odłożony/porzucony bez zeskanowania - czyli
  // poprzedni (starszy) wiersz dla tego samego klucza jest auto-zamknięty.
  // `index` to pozycja w aktualnie wyświetlanej, posortowanej od najnowszych
  // liście historyRows(). Przejęcie i zamknięcie poprzedniej sesji zapisują się
  // w jednej operacji, więc między nimi nie ma zdarzeń LOST/FOUND.
  isTakeoverRecord(index: number): boolean {
    const older = this.historyRows()[index + 1];
    return !!older && this.isUnscannedReturn(older);
  }

  // Kto realnie trzymał klucz przed przejęciem - do dymka/podpowiedzi.
  takeoverFromName(index: number): string {
    const older = this.historyRows()[index + 1];
    if (!older) return '';
    return older.userDisplayName || older.user || '';
  }

  formatDuration(totalMinutes: number | null): string {
    if (totalMinutes == null || totalMinutes < 0) {
      return '-';
    }

    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;

    if (hours === 0) {
      return `${minutes} min`;
    }

    if (minutes === 0) {
      return `${hours} godz.`;
    }

    return `${hours} godz. ${minutes} min`;
  }
}
