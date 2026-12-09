import { platformBrowser } from '@angular/platform-browser';
import { AppModule } from './app/app-module';
import { migrateLegacyStorageKeys } from './app/config/storage-keys';

// Przed startem Angulara: stare klucze „klucz-zapas.*” → „system-kluczykowy.*”
// (serwisy odczytują sesję i motyw już przy tworzeniu).
migrateLegacyStorageKeys();

platformBrowser().bootstrapModule(AppModule, {
  
})
  .catch(err => console.error(err));
