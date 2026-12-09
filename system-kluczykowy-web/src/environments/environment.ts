// Konfiguracja produkcyjna (`ng build`, `dotnet publish`).
// W trybie deweloperskim (`ng serve`) Angular podmienia ten plik na environment.development.ts
// (fileReplacements w angular.json).
export const environment = {
  production: true,

  // Adres strony zapisywany w kodach QR na etykietach – zwykły aparat telefonu otworzy właśnie ten adres.
  // Pusty tekst (zalecane) = adres ustala się sam: App:PublicBaseUrl z appsettings.Production.json,
  // a gdy go nie ma – adres strony z „localhost” zamienionym na IP komputera w sieci (np. https://192.168.1.50:5001).
  // Wpisz adres tutaj tylko, jeśli ma być wbudowany na sztywno (np. 'https://kluczyki.onrender.com'). Bez ukośnika na końcu.
  publicBaseUrl: '',
};
