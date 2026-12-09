import {
  Component,
  ElementRef,
  HostListener,
  OnDestroy,
  OnInit,
  ViewChild,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { Router, RouterLink } from '@angular/router';
import { Observable } from 'rxjs';
import { Car, HistoryRecord } from '../models/car.model';
import { AuthService } from '../services/auth.service';
import { CarService } from '../services/car.service';
import { ThemeService } from '../theme';
import { PanelRequest, StatusConfirmKind, errorMessage } from './admin-utils';
import { ConfirmDialogComponent } from './confirm-dialog/confirm-dialog.component';
import { HistoryPanelComponent } from './history-panel/history-panel.component';
import {
  KeyFormComponent,
  KeyFormCreated,
  KeyFormMode,
  KeyFormRequest,
} from './key-form/key-form.component';
import { NotePanelComponent, NotePanelState } from './note-panel/note-panel.component';
import { QrPanelComponent } from './qr-panel/qr-panel.component';
import { RegistryTableComponent } from './registry-table/registry-table.component';

// Panel administratora: rejestr kluczy (odświeżany co kilka sekund), statystyki
// i koordynacja paneli (formularz, QR, historia, notatka) oraz okna potwierdzenia.
// Naraz otwarty jest jeden panel – otwarcie kolejnego zamyka poprzedni.
@Component({
  selector: 'app-admin',
  imports: [
    RouterLink,
    RegistryTableComponent,
    KeyFormComponent,
    QrPanelComponent,
    HistoryPanelComponent,
    NotePanelComponent,
    ConfirmDialogComponent,
  ],
  templateUrl: './admin.component.html',
  styleUrl: './admin.component.scss',
})
export class AdminComponent implements OnInit, OnDestroy {
  private static readonly AUTO_REFRESH_MS = 3000;

  private readonly cars = inject(CarService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly themeService = inject(ThemeService);

  @ViewChild('settingsDropdown') settingsDropdownRef?: ElementRef<HTMLElement>;
  private readonly table = viewChild(RegistryTableComponent);
  private readonly keyForm = viewChild(KeyFormComponent);
  private readonly historyPanel = viewChild(HistoryPanelComponent);

  private refreshTimer?: ReturnType<typeof setInterval>;
  private toastTimer?: ReturnType<typeof setTimeout>;

  readonly rows = signal<Car[]>([]);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly toastMessage = signal('');
  readonly settingsMenuOpen = signal(false);

  // Otwarte panele (null = zamknięty).
  readonly formRequest = signal<KeyFormRequest | null>(null);
  readonly qrRequest = signal<PanelRequest | null>(null);
  readonly historyRequest = signal<PanelRequest | null>(null);
  readonly noteState = signal<NotePanelState | null>(null);

  // Okno potwierdzenia i trwające operacje na kluczach.
  readonly confirmRow = signal<Car | null>(null);
  readonly confirmKind = signal<StatusConfirmKind | null>(null);
  readonly returningId = signal<number | null>(null);
  readonly takingId = signal<number | null>(null);
  readonly lostActionId = signal<number | null>(null);
  readonly deletingId = signal<number | null>(null);

  readonly freeCarsCount = computed(
    () => this.rows().filter((row) => row.status === 'FREE').length,
  );
  readonly inUseCarsCount = computed(
    () => this.rows().filter((row) => row.status === 'IN_USE').length,
  );
  readonly lostCarsCount = computed(
    () => this.rows().filter((row) => row.status === 'LOST').length,
  );

  ngOnInit(): void {
    this.loadRegistry();
    this.refreshTimer = setInterval(() => this.loadRegistry(true), AdminComponent.AUTO_REFRESH_MS);
  }

  ngOnDestroy(): void {
    this.stopAutoRefresh();
    if (this.toastTimer) {
      clearTimeout(this.toastTimer);
    }
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    const target = event.target as Node;
    if (this.settingsMenuOpen() && this.settingsDropdownRef && !this.settingsDropdownRef.nativeElement.contains(target)) {
      this.settingsMenuOpen.set(false);
    }
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.confirmRow() && !this.isConfirmBusy()) {
      this.closeStatusConfirm();
    }
  }

  // Panel przewija się w całości (host ma overflow-y: auto) – menu tabeli z position:fixed zamykamy.
  @HostListener('scroll')
  onHostScroll(): void {
    this.table()?.closeFilterMenus();
  }

  toggleSettingsMenu(): void {
    this.settingsMenuOpen.set(!this.settingsMenuOpen());
  }

  isDarkMode(): boolean {
    return this.themeService.isDarkTheme;
  }

  toggleDarkMode(): void {
    this.themeService.toggleTheme();
  }

  logout(): void {
    this.auth.logout();
    this.router.navigate(['/login']);
  }

  // force: odśwież mimo otwartej notatki / potwierdzenia (np. po konflikcie 409).
  loadRegistry(silent = false, force = false): void {
    if (silent && !force && (this.noteState()?.kind === 'edit' || this.confirmRow() != null)) {
      return;
    }
    if (!silent) {
      this.loading.set(true);
      this.error.set('');
    }

    this.cars.getRegistry().subscribe({
      next: (data) => {
        this.rows.set(data);
        this.loading.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this.loading.set(false);
        // 401 nigdy nie jest „cichy”: sesja wygasła – zatrzymujemy odświeżanie i pokazujemy
        // komunikat (interceptor i tak wyloguje i przeniesie na ekran logowania).
        if (err?.status === 401) {
          this.stopAutoRefresh();
          this.error.set('Sesja wygasła – zaloguj się ponownie');
          return;
        }
        if (!silent) {
          this.error.set(
            err?.error?.message ?? err?.message ?? 'Nie udało się pobrać rejestru.',
          );
        }
      },
    });
  }

  private stopAutoRefresh(): void {
    if (this.refreshTimer) {
      clearInterval(this.refreshTimer);
      this.refreshTimer = undefined;
    }
  }

  // ---------------------------------------------------------------- panele

  openCreate(): void {
    this.openFormMode('create');
  }

  openEditMode(): void {
    this.openFormMode('edit');
  }

  // Ponowne kliknięcie tej samej pozycji menu zamyka formularz.
  private openFormMode(mode: KeyFormMode): void {
    if (this.formRequest()?.mode === mode) {
      this.closeForm();
      return;
    }
    this.openForm({ mode, car: null });
  }

  openEdit(row: Car): void {
    this.openForm({ mode: 'edit', car: row });
  }

  private openForm(request: KeyFormRequest): void {
    this.formRequest.set(request);
    this.qrRequest.set(null);
    this.historyRequest.set(null);
    this.closeNotePanel();
    this.closeStatusConfirm();
  }

  closeForm(): void {
    this.formRequest.set(null);
  }

  onKeyCreated(event: KeyFormCreated): void {
    if (event.keepOpen) {
      this.showToast(event.toast);
      this.loadRegistry(true);
      return;
    }
    this.closeForm();
    this.loadRegistry();
    this.showToast(event.toast);
  }

  onKeyUpdated(): void {
    this.closeForm();
    this.loadRegistry();
  }

  openQrPanel(): void {
    if (this.qrRequest()) {
      this.qrRequest.set(null);
      return;
    }
    this.openQrForCar(null);
  }

  openQrForCar(row: Car | null): void {
    this.formRequest.set(null);
    this.historyRequest.set(null);
    this.closeNotePanel();
    this.closeStatusConfirm();
    this.qrRequest.set({ car: row });
  }

  closeQrPanel(): void {
    this.qrRequest.set(null);
  }

  openHistoryPanel(): void {
    if (this.historyRequest()) {
      this.historyRequest.set(null);
      return;
    }
    this.openHistoryForCar(null);
  }

  openHistoryForCar(row: Car | null): void {
    this.formRequest.set(null);
    this.qrRequest.set(null);
    this.closeNotePanel();
    this.closeStatusConfirm();
    this.historyRequest.set({ car: row });
  }

  closeHistoryPanel(): void {
    this.historyRequest.set(null);
    if (this.noteState()?.kind === 'history') {
      this.noteState.set(null);
    }
  }

  openNote(row: Car): void {
    this.formRequest.set(null);
    this.qrRequest.set(null);
    this.historyRequest.set(null);
    this.closeStatusConfirm();
    this.noteState.set({ kind: 'edit', car: row });
  }

  // Notatka z wpisu historii – tylko do odczytu; panel historii zostaje otwarty.
  openHistoryNote(record: HistoryRecord): void {
    this.formRequest.set(null);
    this.qrRequest.set(null);
    this.noteState.set({
      kind: 'history',
      text: record.note ?? '',
      car: this.rows().find((row) => row.id === record.carId) ?? null,
    });
  }

  closeNotePanel(): void {
    this.noteState.set(null);
  }

  onNoteSaved(): void {
    this.closeNotePanel();
    this.loadRegistry(true);
  }

  // ---------------------------------------------------------------- akcje na kluczach

  takeCar(row: Car): void {
    if (row.status !== 'FREE' || this.isConfirmBusy()) return;

    if (!row.qrCode?.trim()) {
      this.error.set('To auto nie ma przypisanego kodu QR - edytuj auto i uzupełnij kod.');
      return;
    }

    this.openStatusConfirm(row, 'take');
  }

  returnCar(row: Car): void {
    if (row.status !== 'IN_USE' || this.isConfirmBusy()) return;
    if (!this.hasLoggedInUser()) return;
    this.openStatusConfirm(row, 'return');
  }

  markLost(row: Car): void {
    if (this.isConfirmBusy()) return;
    if (!this.hasLoggedInUser()) return;
    this.openStatusConfirm(row, 'lost');
  }

  markFound(row: Car): void {
    if (row.status !== 'LOST' || this.isConfirmBusy()) return;
    this.openStatusConfirm(row, 'found');
  }

  deleteCar(row: Car): void {
    if (this.isConfirmBusy()) return;

    if (row.status === 'IN_USE') {
      this.error.set('Nie można usunąć auta, które jest aktualnie w użyciu.');
      return;
    }

    this.openStatusConfirm(row, 'delete');
  }

  // Usunięcie z formularza „Edytuj tablice” – formularz zostaje otwarty pod oknem potwierdzenia.
  onDeleteRequested(row: Car): void {
    if (this.isConfirmBusy()) return;
    this.openStatusConfirm(row, 'delete');
  }

  private hasLoggedInUser(): boolean {
    if (this.auth.currentUser()?.username?.trim()) return true;
    this.error.set('Brak zalogowanego użytkownika.');
    return false;
  }

  private openStatusConfirm(row: Car, kind: StatusConfirmKind): void {
    if (kind !== 'delete') {
      this.formRequest.set(null);
      this.qrRequest.set(null);
      this.historyRequest.set(null);
      this.closeNotePanel();
    }
    this.confirmKind.set(kind);
    this.confirmRow.set(row);
  }

  closeStatusConfirm(): void {
    if (this.isConfirmBusy()) return;
    this.confirmRow.set(null);
    this.confirmKind.set(null);
  }

  isConfirmSaving(id: number): boolean {
    return (
      this.lostActionId() === id ||
      this.takingId() === id ||
      this.returningId() === id ||
      this.deletingId() === id
    );
  }

  confirmStatusChange(note: string): void {
    const row = this.confirmRow();
    const kind = this.confirmKind();
    if (!row || !kind || this.isConfirmBusy()) return;

    this.error.set('');

    switch (kind) {
      case 'take': {
        const qrCode = row.qrCode?.trim();
        if (!qrCode) {
          this.error.set('To auto nie ma przypisanego kodu QR - edytuj auto i uzupełnij kod.');
          return;
        }
        // Notatka idzie razem z zabraniem - backend zapisuje ją w kluczu i w historii.
        this.takingId.set(row.id);
        this.runStatusAction(
          this.cars.takeCar(qrCode, false, note),
          'Kluczyk został zabrany.',
          'Nie udało się zabrać auta.',
        );
        return;
      }
      case 'return':
        this.returningId.set(row.id);
        this.runStatusAction(
          this.cars.returnCarById(row.id),
          'Kluczyk został zwrócony.',
          'Nie udało się zwrócić auta.',
          () => {
            const note = this.noteState();
            if (note?.kind === 'edit' && note.car.id === row.id) {
              this.closeNotePanel();
            }
          },
        );
        return;
      case 'lost':
        this.lostActionId.set(row.id);
        this.runStatusAction(
          this.cars.markLost(row.id),
          'Kluczyk został oznaczony jako zagubiony.',
          'Nie udało się oznaczyć kluczyka jako zagubiony.',
        );
        return;
      case 'delete':
        this.deletingId.set(row.id);
        this.keyForm()?.showError('');
        this.runStatusAction(
          this.cars.deleteCar(row.id),
          'Auto zostało usunięte.',
          'Nie udało się usunąć auta.',
          () => this.closeForm(),
          (err) => this.keyForm()?.showError(errorMessage(err, 'Nie udało się usunąć auta.')),
        );
        return;
      case 'found':
        this.lostActionId.set(row.id);
        this.runStatusAction(
          this.cars.markFound(row.id),
          'Kluczyk został oznaczony jako znaleziony.',
          'Nie udało się oznaczyć kluczyka jako znaleziony.',
        );
        return;
    }
  }

  private runStatusAction(
    request: Observable<unknown>,
    successToast: string,
    failureMessage: string,
    onSuccess?: () => void,
    onError?: (err: HttpErrorResponse) => void,
  ): void {
    request.subscribe({
      next: () => {
        onSuccess?.();
        this.finishStatusAction(successToast);
      },
      error: (err: HttpErrorResponse) => {
        onError?.(err);
        this.failStatusAction(err, failureMessage);
      },
    });
  }

  // 409 = ktoś w międzyczasie zmienił ten klucz (albo jest w użyciu) - dane na ekranie
  // są nieaktualne, więc odświeżamy rejestr i otwartą historię.
  refreshAfterConflict(err: HttpErrorResponse): void {
    if (err?.status !== 409) return;
    this.loadRegistry(true, true);
    this.historyPanel()?.reload();
  }

  private isConfirmBusy(): boolean {
    return (
      this.lostActionId() != null ||
      this.takingId() != null ||
      this.returningId() != null ||
      this.deletingId() != null
    );
  }

  private clearBusy(): void {
    this.lostActionId.set(null);
    this.takingId.set(null);
    this.returningId.set(null);
    this.deletingId.set(null);
  }

  private finishStatusAction(toast: string): void {
    this.clearBusy();
    this.closeStatusConfirm();
    this.showToast(toast);
    this.loadRegistry(true);
  }

  private failStatusAction(err: HttpErrorResponse, fallback: string): void {
    this.clearBusy();
    this.error.set(errorMessage(err, fallback));

    if (err?.status === 409) {
      // Okno potwierdzenia dotyczy już nieaktualnego stanu - zamykamy je,
      // żeby odświeżenie rejestru nie było blokowane.
      this.closeStatusConfirm();
      this.refreshAfterConflict(err);
    }
  }

  showToast(message: string): void {
    this.toastMessage.set(message);
    if (this.toastTimer) {
      clearTimeout(this.toastTimer);
    }
    this.toastTimer = setTimeout(() => {
      if (this.toastMessage() === message) {
        this.toastMessage.set('');
      }
    }, 3500);
  }
}
