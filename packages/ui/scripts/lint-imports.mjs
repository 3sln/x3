// Import lint (D044): core must never import a composition.
// Usage: node scripts/lint-imports.mjs [srcDir]
import {readdirSync, readFileSync, statSync} from 'node:fs';
import {dirname, join, relative, resolve, sep} from 'node:path';
import {fileURLToPath} from 'node:url';

const SPEC = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)(['"])([^'"]+)\1/g;
const COMPOSITION = /^@3sln\/ui\/(pick|palette|search|keymap|nook|toast|toolbar|media|audiobook)(\/|$)/;

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) yield* walk(p);
    else if (/\.(m?js|ts)$/.test(name)) yield p;
  }
}

export function lintImports(src) {
  const compositions = resolve(src, 'compositions');
  const errors = [];
  for (const file of walk(resolve(src, 'core'))) {
    const text = readFileSync(file, 'utf8');
    for (const m of text.matchAll(SPEC)) {
      const spec = m[2];
      const bad = spec.startsWith('.')
        ? (resolve(dirname(file), spec) + sep).startsWith(compositions + sep)
        : COMPOSITION.test(spec);
      if (bad) errors.push(`${relative(src, file)}: core imports composition '${spec}'`);
    }
  }
  return errors;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const src = resolve(process.argv[2] ?? join(dirname(fileURLToPath(import.meta.url)), '../src'));
  const errors = lintImports(src);
  for (const e of errors) console.error(e);
  if (errors.length) process.exit(1);
  console.log('import lint: ok');
}
