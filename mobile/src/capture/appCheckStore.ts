// Saved App checks: a JSON file in the app's documents folder on this phone. Never uploaded.
import { readChecksText, writeChecksText } from './appCheckFile';
import type { AppCheckResult } from './appCheck';

export const MAX_CHECKS = 20;

/** Newest first. A missing or broken file counts as empty. */
export async function loadAppChecks(): Promise<AppCheckResult[]> {
  try {
    const text = await readChecksText();
    if (text === null) return [];
    const list: unknown = JSON.parse(text);
    return Array.isArray(list) ? (list as AppCheckResult[]).filter((r) => r && typeof r.id === 'string' && Array.isArray(r.companies)) : [];
  } catch {
    return [];
  }
}

function write(list: AppCheckResult[]) {
  writeChecksText(JSON.stringify(list));
}

/** Adds (or replaces, same id) and keeps the newest MAX_CHECKS. Returns the new list. */
export async function saveAppCheck(r: AppCheckResult): Promise<AppCheckResult[]> {
  const list = [r, ...(await loadAppChecks()).filter((x) => x.id !== r.id)].slice(0, MAX_CHECKS);
  write(list);
  return list;
}

export async function deleteAppCheck(id: string): Promise<AppCheckResult[]> {
  const list = (await loadAppChecks()).filter((x) => x.id !== id);
  write(list);
  return list;
}
