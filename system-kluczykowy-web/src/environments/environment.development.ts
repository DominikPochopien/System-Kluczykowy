// Konfiguracja deweloperska (`ng serve`) – podmienia environment.ts (fileReplacements w angular.json).
export const environment = {
  production: false,

  // Pusty tekst = kody QR prowadzą pod adres panelu admina z „localhost” zamienionym na IP komputera
  // w sieci (np. https://192.168.1.50:4200), więc telefon w tym samym Wi-Fi otworzy kod.
  publicBaseUrl: '',
};
