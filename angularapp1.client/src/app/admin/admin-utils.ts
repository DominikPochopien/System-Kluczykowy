import { HttpErrorResponse } from '@angular/common/http';
import { Car } from '../models/car.model';

// Funkcje pomocnicze wspólne dla części panelu admina (tabela, formularz, QR, historia).

export type KeyKind = 'O' | 'Z' | 'B';
export type StatusConfirmKind = 'lost' | 'found' | 'take' | 'return' | 'delete';

// Otwarcie panelu z zewnątrz (np. z menu wiersza tabeli). Każde otwarcie to nowy obiekt,
// więc komponent panelu wie, że ma się ustawić od nowa – także dla tego samego auta.
export interface PanelRequest {
  car: Car | null;
}

export function carKeyKind(car: Car): 'O' | 'Z' {
  const key = car.keyNumber?.trim().toUpperCase() ?? '';
  if (key.includes('-Z-') || key.startsWith('K-Z')) return 'Z';
  return 'O';
}

export function keyKindLabel(car: Car): string {
  return carKeyKind(car) === 'Z' ? 'Klucz zapasowy' : 'Klucz oryginalny';
}

export function statusLabel(status: string): string {
  if (status === 'IN_USE') return 'W użyciu';
  if (status === 'LOST') return 'Zagubiony';
  return 'Wolne';
}

// „Marka Model - TABLICE” (opcjonalnie z rodzajem klucza) albo podpowiedź, gdy brak auta.
export function carLabel(car: Car | null | undefined, withKey = false): string {
  if (!car) return 'Wybierz auto...';
  const base = `${car.brand} ${car.model} - ${car.registration || 'brak tablic'}`;
  return withKey ? `${base} (Klucz: ${keyKindLabel(car)})` : base;
}

// Wartość z listy wyboru auta → id albo null.
export function parseCarId(value: number | string | null): number | null {
  const id = value === null || value === '' || value === 'null' ? null : Number(value);
  return id === null || Number.isNaN(id) ? null : id;
}

// Filtr listy aut po wpisanym tekście. Gdy pole zawiera etykietę wybranego auta,
// pokazujemy całą listę (użytkownik niczego jeszcze nie wpisał).
export function filterCarsByQuery(
  cars: Car[],
  rawQuery: string,
  selected: Car | null | undefined,
): Car[] {
  const query = rawQuery.trim().toLowerCase();
  const list = [...cars];
  if (selected !== undefined) {
    const selectedLabel = carLabel(selected, true).trim().toLowerCase();
    if (!query || query === selectedLabel) return list;
  }
  if (!query) return list;

  return list.filter((row) => {
    const haystack = [
      row.brand,
      row.model,
      row.registration,
      row.qrCode,
      row.keyNumber,
      keyKindLabel(row),
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(query);
  });
}

// Klucz do porównań marek - usuwa niewidoczne znaki (np. zero-width space
// wklejone przypadkiem), normalizuje formy Unicode, ujednolica spacje
// i wielkość liter. Dzięki temu porównanie jest odporne na "niewidzialne"
// różnice w danych, które same trim()+toLowerCase() by nie złapały.
export function brandKey(value: string | null | undefined): string {
  return (value ?? '')
    .normalize('NFKC')
    .replace(/[​-‍﻿]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

// Zamienia markę na spójny zapis: pierwsza litera każdego słowa duża,
// reszta mała - "ford", "FORD", "fORD" -> "Ford". Działa też dla marek
// wielowyrazowych, np. "land rover" -> "Land Rover".
export function normalizeBrand(value: string): string {
  return value
    .normalize('NFKC')
    .replace(/[​-‍﻿]/g, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word[0].toUpperCase() + word.slice(1).toLowerCase())
    .join(' ');
}

// Komunikat błędu z API (pole message) albo podany tekst zastępczy.
export function errorMessage(err: HttpErrorResponse, fallback: string): string {
  return err?.error?.message ?? (err?.status ? fallback : err?.message) ?? fallback;
}
