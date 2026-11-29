// Native: app-checks.json in the app's documents folder. Web test mode uses appCheckFile.web.ts.
import { File, Paths } from 'expo-file-system';

const file = () => new File(Paths.document, 'app-checks.json');

export async function readChecksText(): Promise<string | null> {
  const f = file();
  return f.exists ? f.text() : null;
}

export function writeChecksText(text: string) {
  const f = file();
  if (!f.exists) f.create();
  f.write(text);
}
