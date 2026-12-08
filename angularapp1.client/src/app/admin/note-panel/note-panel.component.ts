import { Component, OnChanges, SimpleChanges, inject, input, output, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { Car } from '../../models/car.model';
import { CarService } from '../../services/car.service';
import { carLabel, errorMessage } from '../admin-utils';

// edit – notatka przy kluczu w użyciu (można zmienić); history – notatka z wpisu historii (tylko odczyt).
export type NotePanelState =
  | { kind: 'edit'; car: Car }
  | { kind: 'history'; car: Car | null; text: string };

// Panel „Notatka”.
@Component({
  selector: 'app-note-panel',
  imports: [FormsModule],
  templateUrl: './note-panel.component.html',
  styleUrl: './note-panel.component.scss',
})
export class NotePanelComponent implements OnChanges {
  private readonly cars = inject(CarService);

  readonly state = input.required<NotePanelState>();

  readonly closed = output<void>();
  readonly saved = output<void>();
  readonly conflict = output<HttpErrorResponse>();

  readonly noteSaving = signal(false);
  readonly noteError = signal('');
  noteDraft = '';

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['state']) {
      const state = this.state();
      this.noteDraft = state.kind === 'edit' ? state.car.note ?? '' : '';
      this.noteError.set('');
      this.noteSaving.set(false);
    }
  }

  carLabel(): string {
    const state = this.state();
    return state.kind === 'edit' ? carLabel(state.car) : state.car ? carLabel(state.car) : '';
  }

  close(): void {
    this.closed.emit();
  }

  saveNote(): void {
    const state = this.state();
    if (state.kind !== 'edit' || this.noteSaving()) return;

    this.noteSaving.set(true);
    this.noteError.set('');

    this.cars.updateNote(state.car.id, this.noteDraft.trim()).subscribe({
      next: () => {
        this.noteSaving.set(false);
        this.saved.emit();
      },
      error: (err: HttpErrorResponse) => {
        this.noteSaving.set(false);
        this.noteError.set(errorMessage(err, 'Nie udało się zapisać notatki.'));
        this.conflict.emit(err);
      },
    });
  }
}
