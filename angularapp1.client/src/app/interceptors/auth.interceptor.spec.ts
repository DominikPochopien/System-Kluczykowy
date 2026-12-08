import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { AuthService, SESSION_EXPIRED_MESSAGE } from '../services/auth.service';
import { makeUser } from '../testing/test-users';
import { authInterceptor } from './auth.interceptor';

describe('authInterceptor', () => {
  let http: HttpClient;
  let httpMock: HttpTestingController;
  let auth: AuthService;
  let router: Router;

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(AuthService);
    router = TestBed.inject(Router);
  });

  afterEach(() => httpMock.verify());

  it('dodaje nagłówek Authorization do żądań /api/*', () => {
    const user = makeUser('Pracownik');
    auth.currentUser.set(user);

    http.get('/api/cars').subscribe();

    const req = httpMock.expectOne('/api/cars');
    expect(req.request.headers.get('Authorization')).toBe(`Bearer ${user.token}`);
    req.flush([]);
  });

  it('nie dodaje nagłówka do logowania ani do żądań spoza /api', () => {
    auth.currentUser.set(makeUser('Pracownik'));

    http.post('/api/auth/login', {}).subscribe();
    http.get('/assets/plik.json').subscribe();

    expect(httpMock.expectOne('/api/auth/login').request.headers.has('Authorization')).toBe(false);
    expect(httpMock.expectOne('/assets/plik.json').request.headers.has('Authorization')).toBe(
      false,
    );
  });

  it('bez tokena nie dodaje nagłówka', () => {
    http.get('/api/cars').subscribe();

    const req = httpMock.expectOne('/api/cars');
    expect(req.request.headers.has('Authorization')).toBe(false);
    req.flush([]);
  });

  it('401 z API wylogowuje i przekierowuje na /login, błąd idzie dalej', () => {
    auth.currentUser.set(makeUser('Pracownik'));
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    const errors: number[] = [];

    http.get('/api/cars').subscribe({ error: (err) => errors.push(err.status) });
    httpMock
      .expectOne('/api/cars')
      .flush({ message: 'Unauthorized' }, { status: 401, statusText: 'Unauthorized' });

    expect(errors).toEqual([401]);
    expect(auth.currentUser()).toBeNull();
    expect(auth.consumeLoginNotice()).toBe(SESSION_EXPIRED_MESSAGE);
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(navigate.mock.calls[0][0]).toEqual(['/login']);
  });

  it('kilka równoległych 401 przekierowuje tylko raz', () => {
    auth.currentUser.set(makeUser('Pracownik'));
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    http.get('/api/cars').subscribe({ error: () => undefined });
    http.get('/api/cars/1/history').subscribe({ error: () => undefined });
    for (const req of httpMock.match(() => true)) {
      req.flush(null, { status: 401, statusText: 'Unauthorized' });
    }

    expect(navigate).toHaveBeenCalledTimes(1);
  });

  it('401 przy logowaniu (złe hasło) nie wylogowuje i nie przekierowuje', () => {
    const navigate = vi.spyOn(router, 'navigate');

    http.post('/api/auth/login', {}).subscribe({ error: () => undefined });
    httpMock
      .expectOne('/api/auth/login')
      .flush(null, { status: 401, statusText: 'Unauthorized' });

    expect(navigate).not.toHaveBeenCalled();
    expect(auth.consumeLoginNotice()).toBe('');
  });

  it('inne błędy (np. 409) nie wylogowują', () => {
    auth.currentUser.set(makeUser('Pracownik'));

    http.post('/api/cars/take', {}).subscribe({ error: () => undefined });
    httpMock.expectOne('/api/cars/take').flush(null, { status: 409, statusText: 'Conflict' });

    expect(auth.currentUser()).not.toBeNull();
  });
});
