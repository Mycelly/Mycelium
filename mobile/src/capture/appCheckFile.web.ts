// Web test mode only: expo-file-system has no web version, so saved checks go to localStorage.
const KEY = 'mycelium.app-checks';

export async function readChecksText(): Promise<string | null> {
  return globalThis.localStorage?.getItem(KEY) ?? null;
}

export function writeChecksText(text: string) {
  globalThis.localStorage?.setItem(KEY, text);
}
