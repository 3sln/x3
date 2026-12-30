// Import lint (D044): core (the styling runtime and the registries: flags, key bindings, commands, preferences) never
// imports a composition, except its lazy preferences screen (core/preferences-view.js), which renders with the adaptive
// fields; the internal cells import nothing of ours; core and the compositions never import dodo: only the internal
// dodo seam (src/internal/dodo.js) loads it.
// Usage: node scripts/lint-imports.mjs [srcDir]
import {readdirSync, readFileSync, statSync} from 'node:fs';
import {dirname, join, relative, resolve, sep} from 'node:path';
import {fileURLToPath} from 'node:url';

const SPEC = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)(['"])([^'"]+)\1/g;
const COMPOSITION = /^@3sln\/x3\/(pick|command-palette|app-search|keymap|nook|toast|toolbar|adaptive-fields|capture|feedback|tour|select|table|status|chart|shell|install-app|device-link|qr|views|zoom)(\/|$)/;
const DODO = /^@3sln\/dodo(\/|$)/;
const NOWHERE = '\0'; // a bare-specifier-only rule: no relative path matches it

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) yield* walk(p);
    else if (/\.(m?js|ts)$/.test(name)) yield p;
  }
}

export function lintImports(src) {
  const compositions = resolve(src, 'compositions'), lazyView = resolve(src, 'core/preferences-view.js');
  const errors = [];
  const check = (dir, label, banned, skip = () => false) => {
    let files;
    try { const p = resolve(src, dir); files = statSync(p).isDirectory() ? [...walk(p)] : [p]; } catch { return; } // no such path
    for (const file of files.filter(f => !skip(f))) {
      const text = readFileSync(file, 'utf8');
      for (const m of text.matchAll(SPEC)) {
        const spec = m[2];
        for (const [what, root, bare, allowed] of banned) {
          const at = resolve(dirname(file), spec) + sep;
          const bad = spec.startsWith('.') ? at.startsWith(root + sep) && !(allowed && at.startsWith(allowed + sep)) : bare.test(spec) && !(allowed && /^@3sln\/x3\/adaptive-fields(\/|$)/.test(spec));
          if (bad) errors.push(`${relative(src, file)}: ${label} imports ${what} '${spec}'`);
        }
      }
    }
  };
  const dodo = ['dodo', NOWHERE, DODO];
  check('core', 'core', [['composition', compositions, COMPOSITION], dodo], f => f === lazyView);
  // the preferences screen core loads on demand renders the adaptive fields' controls, and nothing else of the compositions
  const fields = resolve(compositions, 'adaptive-fields');
  check('core/preferences-view.js', 'core/preferences-view.js', [['composition', compositions, COMPOSITION], dodo].map(b => (b[0] === 'composition' ? ['composition', compositions, COMPOSITION, fields] : b)));
  check('compositions', 'a composition', [dodo]); // through internal/dodo.js (the shared, lazy instance or the app's)
  // the internal cells are the protocol helpers alone: DOM-free and dependent on nothing
  check('internal/cells.js', 'internal/cells.js', [['composition', compositions, COMPOSITION], ['core', resolve(src, 'core'), /^@3sln\/x3$/], dodo]);
  return errors;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const src = resolve(process.argv[2] ?? join(dirname(fileURLToPath(import.meta.url)), '../src'));
  const errors = lintImports(src);
  for (const e of errors) console.error(e);
  if (errors.length) process.exit(1);
  console.log('import lint: ok');
}
