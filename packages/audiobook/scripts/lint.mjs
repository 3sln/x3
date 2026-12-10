// The audiobook engine stays DOM-free and dependency-free: its modules import only each other (no packages, no
// `node:` builtins) and never reach for `document` or `window`. The service-worker module may read `self`'s
// location through globalThis. Usage: node scripts/lint.mjs
import {readdirSync, readFileSync} from 'node:fs';
import {join} from 'node:path';

const src = join(import.meta.dirname, '../src');
const SPEC = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)(['"])([^'"]+)\1/g;
const errors = [];
for (const name of readdirSync(src).filter(n => n.endsWith('.js'))) {
  const text = readFileSync(join(src, name), 'utf8').replace(/^\s*\/\/.*$/gm, '');
  for (const m of text.matchAll(SPEC)) if (!m[2].startsWith('./')) errors.push(`${name}: imports '${m[2]}' (only ./ modules of this package)`);
  for (const g of ['document', 'window', 'navigator.serviceWorker', 'localStorage', 'indexedDB', 'process', 'Buffer', 'require'])
    if (new RegExp(`(?<![\\w.])${g.replace('.', '\\.')}\\b`).test(text)) errors.push(`${name}: uses ${g}`);
}
for (const e of errors) console.error(e);
if (errors.length) process.exit(1);
console.log('audiobook lint: ok');
