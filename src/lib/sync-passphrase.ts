const LEGACY_STORAGE_PREFIX = 'reparteix:sync-passphrase:'

/** One-way cleanup: the old group passwords are not used by invitation-based sync. */
export function clearLegacySyncPassphrases(): void {
  try {
    const storage = globalThis.localStorage
    if (!storage) return
    for (let index = storage.length - 1; index >= 0; index--) {
      const key = storage.key(index)
      if (key?.startsWith(LEGACY_STORAGE_PREFIX)) storage.removeItem(key)
    }
  } catch {
    // Storage can be disabled or inaccessible in some browser contexts.
  }
}
