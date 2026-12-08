import { Component, ElementRef, HostListener, ViewChild, input, output, signal } from '@angular/core';

export interface FilterOption {
  value: string;
  label: string;
}

type MenuPosition = { top: number; right: number };

// Filtr w nagłówku tabeli rejestru: przycisk + rozwijana lista opcji.
// brand – filtr marki (z ikoną lejka); keyKind – rodzaj klucza (kolumna „Klucz / QR”).
@Component({
  selector: 'app-registry-filter',
  templateUrl: './registry-filter.component.html',
  styleUrl: './registry-filter.component.scss',
})
export class RegistryFilterComponent {
  readonly variant = input.required<'brand' | 'keyKind'>();
  readonly options = input.required<FilterOption[]>();
  readonly value = input.required<string>();
  readonly buttonLabel = input.required<string>();
  // Wybrano coś innego niż „wszystkie” – przycisk jest wyróżniony.
  readonly filtered = input(false);

  readonly selected = output<string>();
  // Kliknięto przycisk filtra – tabela zamyka pozostałe menu.
  readonly toggled = output<void>();

  @ViewChild('filterRef') filterRef?: ElementRef<HTMLElement>;

  readonly open = signal(false);
  readonly menuPos = signal<MenuPosition | null>(null);

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    if (this.open() && this.filterRef && !this.filterRef.nativeElement.contains(event.target as Node)) {
      this.open.set(false);
    }
  }

  @HostListener('window:resize')
  onWindowResize(): void {
    if (this.open()) {
      this.menuPos.set(this.computeMenuPos());
    }
  }

  toggle(): void {
    const opening = !this.open();
    this.open.set(opening);
    this.toggled.emit();
    if (opening) {
      this.menuPos.set(this.computeMenuPos());
    }
  }

  select(value: string): void {
    this.selected.emit(value);
    this.open.set(false);
  }

  close(): void {
    if (this.open()) this.open.set(false);
  }

  // Lista jest renderowana jako position:fixed, żeby nie była przycinana przez
  // przewijany poziomo kontener tabeli (.table-wrap), kiedy tabela ma mało wierszy
  // i jest niska. Pozycję liczymy względem przycisku, który ją otwiera.
  private computeMenuPos(): MenuPosition {
    const el = this.filterRef?.nativeElement;
    if (!el) return { top: 0, right: 0 };
    const rect = el.getBoundingClientRect();
    return {
      top: rect.bottom + 8,
      right: Math.max(8, window.innerWidth - rect.right),
    };
  }
}
