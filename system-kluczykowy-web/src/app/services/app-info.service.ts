import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, of, shareReplay } from 'rxjs';
import { PublicUrlInfo, resolvePublicBaseUrl } from '../config/public-url';

// Adres do kodów QR ustalany z pomocą serwera (tylko serwer zna IP komputera w sieci).
@Injectable({ providedIn: 'root' })
export class AppInfoService {
  private readonly http = inject(HttpClient);
  private publicBaseUrl$?: Observable<string>;

  // Pobierane raz na sesję strony. Błąd serwera = bieżący adres strony.
  publicBaseUrl(): Observable<string> {
    this.publicBaseUrl$ ??= this.http.get<PublicUrlInfo>('/api/app/public-url').pipe(
      map((info) => resolvePublicBaseUrl(info)),
      catchError(() => of(resolvePublicBaseUrl(null))),
      shareReplay(1),
    );
    return this.publicBaseUrl$;
  }
}
