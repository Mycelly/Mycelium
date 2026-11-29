// Saved App checks: a JSON file in the app's documents folder on this phone. Never uploaded.
import { File, Paths } from 'expo-file-system';
import type { AppCheckResult } from './appCheck';

export const MAX_CHECKS = 20;
const FILE_NAME = 'app-checks.json';
const file = () => new File(Paths.document, FILE_NAME);

/** Newest first. A missing or broken file counts as empty. */
export async function loadAppChecks(): Promise<AppCheckResult[]> {
  try {
    const f = file();
    if (!f.exists) return [];
    const list: unknown = JSON.parse(await f.text());
    return Array.isArray(list) ? (list as AppCheckResult[]).filter((r) => r && typeof r.id === 'string' && Array.isArray(r.companies)) : [];
  } catch {
    return [];
  }
}

function write(list: AppCheckResult[]) {
  const f = file();
  if (!f.exists) f.create();
  f.write(JSON.stringify(list));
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
