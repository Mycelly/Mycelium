// In-memory expo-secure-store for node tests.
export const store = new Map();
export async function getItemAsync(k) { return store.has(k) ? store.get(k) : null; }
export async function setItemAsync(k, v) { if (typeof v !== 'string') throw new Error('string only'); store.set(k, v); }
export async function deleteItemAsync(k) { store.delete(k); }
export function getItem(k) { return store.has(k) ? store.get(k) : null; }
