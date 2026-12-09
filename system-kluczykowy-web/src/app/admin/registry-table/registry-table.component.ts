import { Component, HostListener, computed, input, output, signal, viewChild } from '@angular/core';
import { DatePipe } from '@angular/common';
import { Car } from '../../models/car.model';
import { brandKey, carKeyKind, keyKindLabel, normalizeBrand, statusLabel } from '../admin-utils';
import { FilterOption, RegistryFilterComponent } from '../registry-filter/registry-filter.component';

type KeyKindFilter = 'all' | 'O' | 'Z';
type MenuPosition = { top: number; right: number };

// Tabela rejestru kluczy z filtrami (marka, rodzaj klucza) i menu akcji wiersza.
// Sama nie wywołuje API – akcje przekazuje do panelu głównego.
@Component({
  selector: 'app-registry-table',
  imports: [DatePipe, RegistryFilterComponent],
  templateUrl: './registry-table.component.html',
  styleUrl: './registry-table.component.scss',
})
export class RegistryTableComponent {
  readonly rows = input.required<Car[]>();
  // Id kluczy, dla których trwa zapis (przycisk w wierszu pokazuje „…”).
  readonly takingId = input<number | null>(null);
  readonly returningId = input<number | null>(null);
  readonly lostActionId = input<number | null>(null);

  readonly take = output<Car>();
  readonly returnKey = output<Car>();
  readonly found = output<Car>();
  readonly lost = output<Car>();
  readonly remove = output<Car>();
  readonly history = output<Car>();
  readonly edit = output<Car>();
  readonly qr = output<Car>();
  readonly note = output<Car>();

  private readonly brandFilterCmp = viewChild<RegistryFilterComponent>('brandFilterCmp');
  private readonly keyKindFilterCmp = viewChild<RegistryFilterComponent>('keyKindFilterCmp');

  readonly brandFilter = signal<string | null>(null);
  readonly keyKindFilter = signal<KeyKindFilter>('all');
  readonly rowMenuOpenId = signal<number | null>(null);
  readonly rowMenuPos = signal<(MenuPosition & { direction: 'up' | 'down' }) | null>(null);

  readonly keyKindLabel = keyKindLabel;
  readonly statusLabel = statusLabel;

  readonly keyKindOptions: FilterOption[] = [
    { value: 'all', label: 'Wszystkie' },
    { value: 'O', label: 'Oryginalny' },
    { value: 'Z', label: 'Zapasowy' },
  ];

  // Pierwsza opcja (pusta wartość) = wszystkie marki.
  readonly brandOptions = computed<FilterOption[]>(() => [
    { value: '', label: 'Wszystkie marki' },
    ...this.brands().map((brand) => ({ value: brand, label: brand })),
  ]);

  // Otwarta lista filtra – kontener tabeli dostaje klasę, żeby nie przycinał menu.
  readonly filtersOpen = computed(
    () => !!this.brandFilterCmp()?.open() || !!this.keyKindFilterCmp()?.open(),
  );

  readonly brands = computed(() => {
    // Klucz mapy to znormalizowana (lowercase) nazwa marki - dzięki temu
    // "Ford" i "ford" trafiają do tej samej pozycji, a w filtrze widać
    // tylko jedną, ładnie sformatowaną nazwę (np. "Ford").
    const map = new Map<string, string>();
    for (const row of this.rows()) {
      const brand = row.brand?.trim();
      if (!brand) continue;
      const key = brandKey(brand);
      if (!map.has(key)) {
        map.set(key, normalizeBrand(brand));
      }
    }
    return [...map.values()].sort((a, b) => a.localeCompare(b, 'pl', { sensitivity: 'base' }));
  });

  readonly emptyTableMessage = computed(() => {
    if (this.brandFilter() && this.keyKindFilter() !== 'all') {
      return 'Brak aut dla wybranych filtrów.';
    }
    if (this.brandFilter()) return 'Brak aut dla wybranej marki.';
    if (this.keyKindFilter() !== 'all') return 'Brak kluczy tego rodzaju.';
    return 'Brak aut w rejestrze.';
  });

  readonly tableRows = computed(() => {
    const brand = this.brandFilter();
    const kind = this.keyKindFilter();
    let list = brand
      ? this.rows().filter((row) => brandKey(row.brand) === brandKey(brand))
      : [...this.rows()];

    if (kind !== 'all') {
      list = list.filter((row) => carKeyKind(row) === kind);
    }

    return list.sort((left, right) => {
      const leftRank = this.tableRowRank(left);
      const rightRank = this.tableRowRank(right);
      if (leftRank !== rightRank) return leftRank - rightRank;

      if (left.status === 'IN_USE' && right.status === 'IN_USE') {
        const leftTaken = left.takenAt ? Date.parse(left.takenAt) : 0;
        const rightTaken = right.takenAt ? Date.parse(right.takenAt) : 0;
        return rightTaken - leftTaken;
      }

      if (left.status === 'LOST' && right.status === 'LOST') {
        const leftLost = left.lostAt ? Date.parse(left.lostAt) : 0;
        const rightLost = right.lostAt ? Date.parse(right.lostAt) : 0;
        return rightLost - leftLost;
      }

      const byBrand = (left.brand || '').localeCompare(right.brand || '', 'pl', { sensitivity: 'base' });
      if (byBrand !== 0) return byBrand;
      const byModel = (left.model || '').localeCompare(right.model || '', 'pl', { sensitivity: 'base' });
      if (byModel !== 0) return byModel;
      return (left.registration || '').localeCompare(right.registration || '', 'pl', { sensitivity: 'base' });
    });
  });

  // Kolejność listy: w użyciu → oryginalne → zapasowe (zapasowe w użyciu zostają na górze).
  private tableRowRank(row: Car): number {
    if (row.status === 'IN_USE') return 0;
    if (carKeyKind(row) === 'Z') return 3;
    if (row.status === 'LOST') return 1;
    return 2;
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    const target = event.target as Node;
    if (this.rowMenuOpenId() !== null && !(target instanceof Element && target.closest('.row-menu'))) {
      this.rowMenuOpenId.set(null);
    }
  }

  setBrandFilter(brand: string | null): void {
    this.brandFilter.set(brand);
  }

  keyKindFilterLabel(): string {
    if (this.keyKindFilter() === 'O') return 'Oryginalny';
    if (this.keyKindFilter() === 'Z') return 'Zapasowy';
    return 'Wszystkie';
  }

  setKeyKindFilter(kind: KeyKindFilter): void {
    this.keyKindFilter.set(kind);
  }

  // Wywoływane też przez panel główny przy przewijaniu strony – menu z position:fixed
  // nie przesuwają się razem z treścią.
  closeFilterMenus(): void {
    this.brandFilterCmp()?.close();
    this.keyKindFilterCmp()?.close();
    if (this.rowMenuOpenId() !== null) this.rowMenuOpenId.set(null);
  }

  toggleRowMenu(row: Car, event: Event): void {
    event.stopPropagation();
    const opening = this.rowMenuOpenId() !== row.id;
    this.rowMenuOpenId.set(opening ? row.id : null);

    if (opening) {
      this.brandFilterCmp()?.close();
      this.keyKindFilterCmp()?.close();

      const target = (event.currentTarget || event.target) as HTMLElement;
      const btn = target.closest('.row-menu__trigger');
      if (btn) {
        const rect = btn.getBoundingClientRect();
        const spaceBelow = window.innerHeight - rect.bottom;
        const ESTIMATED_MENU_HEIGHT = 260;
        const right = Math.max(8, window.innerWidth - rect.right);

        this.rowMenuPos.set(
          spaceBelow < ESTIMATED_MENU_HEIGHT
            ? { top: rect.top - 8, right, direction: 'up' }
            : { top: rect.bottom + 8, right, direction: 'down' },
        );
      }
    }
  }

  closeRowMenu(): void {
    this.rowMenuOpenId.set(null);
  }
}
