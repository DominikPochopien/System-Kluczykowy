import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { Car, CarPairPayload, CarWritePayload, HistoryRecord } from '../models/car.model';

// Klient HTTP do API rejestru kluczy.
@Injectable({ providedIn: 'root' })
export class CarService {
  private readonly apiUrl = '/api/cars';

  constructor(private readonly http: HttpClient) {}

  getAll(): Observable<Car[]> {
    return this.http.get<Car[]>(this.apiUrl);
  }

  getRegistry(): Observable<Car[]> {
    return this.http.get<Car[]>(`${this.apiUrl}/registry`);
  }

  getByQrCode(code: string): Observable<Car> {
    return this.http.get<Car>(`${this.apiUrl}/by-qr/${encodeURIComponent(code)}`);
  }

  createCar(payload: CarWritePayload): Observable<Car> {
    return this.http.post<Car>(this.apiUrl, payload);
  }

  // Oryginał + zapas naraz: zapisują się oba albo żaden.
  createPair(payload: CarPairPayload): Observable<Car[]> {
    return this.http.post<Car[]>(`${this.apiUrl}/pair`, payload);
  }

  updateCar(id: number, payload: CarWritePayload): Observable<Car> {
    return this.http.put<Car>(`${this.apiUrl}/${id}`, payload);
  }

  deleteCar(id: number): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/${id}`);
  }

  takeCar(qrCode: string, force = false, note?: string | null): Observable<Car> {
    const payload: { qrCode: string; force: boolean; note?: string } = { qrCode, force };
    const trimmed = note?.trim();
    if (trimmed) {
      payload.note = trimmed;
    }
    return this.http.post<Car>(`${this.apiUrl}/take`, payload);
  }

  returnCar(qrCode: string): Observable<Car> {
    return this.http.post<Car>(`${this.apiUrl}/return`, { qrCode });
  }

  // Kto oddaje / oznacza – backend bierze z tokena JWT.
  returnCarById(id: number): Observable<Car> {
    return this.http.post<Car>(`${this.apiUrl}/${id}/return`, {});
  }

  markLost(id: number): Observable<Car> {
    return this.http.post<Car>(`${this.apiUrl}/${id}/lost`, {});
  }

  markFound(id: number): Observable<Car> {
    return this.http.post<Car>(`${this.apiUrl}/${id}/found`, {});
  }

  updateNote(id: number, note: string): Observable<Car> {
    return this.http.post<Car>(`${this.apiUrl}/${id}/note`, { note });
  }

  getHistory(carId: number): Observable<HistoryRecord[]> {
    return this.http.get<HistoryRecord[]>(`${this.apiUrl}/${carId}/history`);
  }
}
