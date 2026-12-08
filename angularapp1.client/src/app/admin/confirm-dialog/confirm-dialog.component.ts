import { Component, ElementRef, ViewChild, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Car } from '../../models/car.model';
import { StatusConfirmKind, keyKindLabel } from '../admin-utils';

// Okno potwierdzenia zmiany stanu klucza (zabranie, zwrot, zagubiony/znaleziony, usunięcie).
@Component({
  selector: 'app-confirm-dialog',
  imports: [FormsModule],
  templateUrl: './confirm-dialog.component.html',
  styleUrl: './confirm-dialog.component.scss',
})
export class ConfirmDialogComponent {
  readonly car = input.required<Car>();
  readonly kind = input.required<StatusConfirmKind>();
  // Trwa zapis – przyciski i notatka zablokowane.
  readonly busy = input(false);

  // Potwierdzenie; przy zabraniu z notatką (pusty tekst = bez notatki).
  readonly confirmed = output<string>();
  readonly cancelled = output<void>();

  @ViewChild('confirmNoteArea') confirmNoteArea?: ElementRef<HTMLTextAreaElement>;

  confirmNoteDraft = '';
  readonly keyKindLabel = keyKindLabel;

  confirm(): void {
    if (this.busy()) return;
    // Wartość prosto z pola – działa także, gdy model nie zdążył się zaktualizować.
    const typed = this.confirmNoteArea?.nativeElement.value ?? this.confirmNoteDraft;
    this.confirmed.emit(this.kind() === 'take' ? typed.trim() : '');
  }

  cancel(): void {
    this.cancelled.emit();
  }

  confirmTitle(): string {
    switch (this.kind()) {
      case 'take':
        return 'Zabrać kluczyk?';
      case 'return':
        return 'Zwrócić kluczyk?';
      case 'found':
        return 'Oznaczyć jako znaleziony?';
      case 'delete':
        return 'Usunąć auto?';
      default:
        return 'Oznaczyć jako zagubiony?';
    }
  }

  confirmCopy(): string {
    switch (this.kind()) {
      case 'take':
        return 'Kluczyk zostanie oznaczony jako w użyciu.';
      case 'return':
        return 'Kluczyk wróci do stanu wolny i będzie dostępny do wydania.';
      case 'found':
        return 'Ten kluczyk wróci do stanu wolny i będzie dostępny do wydania.';
      case 'delete':
        return 'Auto i jego kluczyk zostaną trwale usunięte z rejestru.';
      default:
        return 'Ten kluczyk zostanie zablokowany i nie będzie dostępny do wydania.';
    }
  }

  confirmHint(): string {
    switch (this.kind()) {
      case 'take':
        return 'Opcjonalnie dodaj notatkę - będzie widoczna przy tym kluczyku do momentu zwrotu.';
      case 'return':
        return 'Notatka przy tym kluczyku zostanie zapisana w historii i wyczyszczona.';
      case 'found':
        return 'Auto pojawi się ponownie na liście jako wolne.';
      case 'delete':
        return 'Tej operacji nie można cofnąć.';
      default:
        return 'Stan możesz później zmienić przyciskiem „Znaleziony”.';
    }
  }
}
