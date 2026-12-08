// Konfiguracja deweloperska (`ng serve`) – podmienia environment.ts (fileReplacements w angular.json).
export const environment = {
  production: false,

  // Pusty tekst = kody QR prowadzą pod adres, pod którym otwarto panel admina
  // (window.location.origin), np. https://localhost:4200.
  publicBaseUrl: '',
};
