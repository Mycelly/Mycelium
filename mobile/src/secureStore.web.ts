// Web test mode only: expo-secure-store has no web version, so values go to this browser's localStorage.
// Not secure. Use demo mode or throwaway keys on web.
const ls = (): Storage | null => {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
};
const PREFIX = 'mycelium.';

/** Always null: the page is pre-rendered on the server, so the first render must not read the browser
 * (else "A tree hydrated but some attributes..."). Saved values arrive through getItemAsync after mount. */
export function getItem(_key: string): string | null {
  return null;
}
export async function getItemAsync(key: string): Promise<string | null> {
  return ls()?.getItem(PREFIX + key) ?? null;
}
export async function setItemAsync(key: string, value: string): Promise<void> {
  if (typeof value !== 'string') throw new Error('Only strings can be stored.');
  const s = ls();
  if (!s) throw new Error('This browser blocks local storage.');
  s.setItem(PREFIX + key, value);
}
export async function deleteItemAsync(key: string): Promise<void> {
  ls()?.removeItem(PREFIX + key);
}
