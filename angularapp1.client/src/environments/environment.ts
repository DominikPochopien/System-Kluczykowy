// Konfiguracja produkcyjna (`ng build`, `dotnet publish`).
// W trybie deweloperskim (`ng serve`) Angular podmienia ten plik na environment.development.ts
// (fileReplacements w angular.json).
export const environment = {
  production: true,

  // Adres strony zapisywany w kodach QR na etykietach. Zwykły aparat telefonu otworzy
  // właśnie ten adres, więc UZUPEŁNIJ go przed wydrukiem etykiet – np. adres usługi
  // w chmurze ('https://kluczyki.onrender.com') albo komputera w sieci firmy
  // ('https://192.168.1.50:5001'). Bez ukośnika na końcu.
  // Pusty tekst = adres, pod którym otwarto panel admina (window.location.origin).
  publicBaseUrl: 'https://TWOJA-USLUGA.onrender.com',
};
