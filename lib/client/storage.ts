// localStorage that never throws: Safari denies access when cookies are blocked, and a full disk refuses writes.
// Preferences of this device only. Progress lives on the server.

export function readStored(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
}

export function writeStored(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Still in effect until the page is closed.
  }
}
