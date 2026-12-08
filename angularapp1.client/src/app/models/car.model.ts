export interface Car {
  id: number;
  brand: string;
  model: string;
  registration: string;
  keyNumber: string;
  qrCode: string;
  status: 'FREE' | 'IN_USE' | 'LOST';
  heldBy?: string | null;
  takenAt?: string | null;
  returnedBy?: string | null;
  returnedAt?: string | null;
  lostAt?: string | null;
  lostBy?: string | null;
  note?: string | null;
}

export interface CarWritePayload {
  brand: string;
  model: string;
  registration: string;
  keyNumber: string;
  qrCode: string;
}

// Para kluczy jednego auta (oryginał + zapas) – POST /api/cars/pair, zapis w jednej transakcji.
export interface CarPairPayload {
  brand: string;
  model: string;
  registration: string;
  original: { keyNumber: string; qrCode: string };
  spare: { keyNumber: string; qrCode: string };
}

// SESSION – zabranie i zwrot klucza; LOST / FOUND – oznaczenie jako zagubiony / odnaleziony.
export type HistoryEventType = 'SESSION' | 'LOST' | 'FOUND';

export interface HistoryRecord {
  id: number;
  carId: number;
  eventType: HistoryEventType;
  // SESSION: kto zabrał; LOST/FOUND: kto oznaczył.
  user: string;
  userDisplayName: string;
  // SESSION: kiedy zabrano; LOST/FOUND: kiedy nastąpiło zdarzenie.
  takenAt: string;
  returnedAt: string | null;
  returnedBy: string | null;
  returnedByDisplayName: string | null;
  durationMinutes: number | null;
  // Sesja zamknięta automatycznie, bo klucz przejęła inna osoba (wpis FORCE_RETURN).
  closedByTakeover: boolean;
  // Etykieta z backendu – tylko do wyświetlenia, nie do logiki.
  status: string;
  note?: string | null;
}
