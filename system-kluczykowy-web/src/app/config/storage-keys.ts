// Klucze w localStorage / sessionStorage. Wszystkie mają wspólny prefiks aplikacji.
export const STORAGE_PREFIX = 'system-kluczykowy.';

// Prefiks używany przed zmianą nazwy projektu – wartości są przenoszone jednorazowo.
export const LEGACY_STORAGE_PREFIX = 'klucz-zapas.';

export const StorageKeys = {
  sessionUser: `${STORAGE_PREFIX}currentUser`,
  persistUser: `${STORAGE_PREFIX}currentUser.persist`,
  rememberMe: `${STORAGE_PREFIX}rememberMe`,
  savedUsername: `${STORAGE_PREFIX}savedUsername`,
  theme: `${STORAGE_PREFIX}theme`,
} as const;

// Jednorazowe przeniesienie wartości ze starego prefiksu „klucz-zapas.” na „system-kluczykowy.”
// (zapamiętany login, sesja, motyw), żeby po aktualizacji nie trzeba było logować się ponownie.
// Istniejąca wartość pod nowym kluczem ma pierwszeństwo; stary klucz jest zawsze usuwany.
export function migrateLegacyStorageKeys(): void {
  for (const storage of availableStorages()) {
    try {
      const legacyKeys: string[] = [];
      for (let i = 0; i < storage.length; i++) {
        const key = storage.key(i);
        if (key?.startsWith(LEGACY_STORAGE_PREFIX)) {
          legacyKeys.push(key);
        }
      }

      for (const legacyKey of legacyKeys) {
        const newKey = STORAGE_PREFIX + legacyKey.slice(LEGACY_STORAGE_PREFIX.length);
        const value = storage.getItem(legacyKey);
        if (value !== null && storage.getItem(newKey) === null) {
          storage.setItem(newKey, value);
        }
        storage.removeItem(legacyKey);
      }
    } catch {
      // Pamięć przeglądarki niedostępna (np. tryb prywatny) – aplikacja działa bez przeniesienia.
    }
  }
}

function availableStorages(): Storage[] {
  const storages: Storage[] = [];
  try {
    storages.push(localStorage);
  } catch {
    // brak dostępu do localStorage
  }
  try {
    storages.push(sessionStorage);
  } catch {
    // brak dostępu do sessionStorage
  }
  return storages;
}
