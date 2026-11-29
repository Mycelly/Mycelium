// Lets `node --test` load the app's TS the way Metro does: extensionless imports and JSON imports.
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';

registerHooks({
  resolve(specifier, context, next) {
    // Native modules are replaced by in-memory stubs in tests.
    if (specifier === 'expo-secure-store' || specifier === 'react-native' || specifier === 'expo-file-system') {
      return { url: new URL(`./stubs/${specifier}.mjs`, import.meta.url).href, shortCircuit: true };
    }
    if (!specifier.startsWith('.') || /\.\w+$/.test(specifier)) return next(specifier, context);
    for (const ext of ['.ts', '.tsx', '/index.ts']) {
      try { return next(specifier + ext, context); } catch {}
    }
    return next(specifier, context);
  },
  load(url, context, next) {
    // `with { type: 'json' }` (server code): Node loads it natively.
    if (url.endsWith('.json') && context.importAttributes?.type === 'json') return next(url, context);
    if (url.endsWith('.json')) return { format: 'module', source: `export default ${readFileSync(new URL(url), 'utf8')};`, shortCircuit: true };
    if (url.endsWith('.ts')) return next(url, { ...context, format: 'module-typescript' });
    return next(url, context);
  },
});
