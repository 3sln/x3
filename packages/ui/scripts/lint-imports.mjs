// Import lint (D044): core must never import a composition or the spine (context, keys, commands: opt-in
// drivers); the spine must never import a composition; the cell helpers import none of them.
// Usage: node scripts/lint-imports.mjs [srcDir]
import {readdirSync, readFileSync, statSync} from 'node:fs';
import {dirname, join, relative, resolve, sep} from 'node:path';
import {fileURLToPath} from 'node:url';

const SPEC = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)(['"])([^'"]+)\1/g;
const COMPOSITION = /^@3sln\/ui\/(pick|palette|search|keymap|nook|toast|toolbar|media|audiobook|fields|settings)(\/|$)/;
const SPINE = /^@3sln\/ui\/(context|keys|commands)(\/|$)/;

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) yield* walk(p);
    else if (/\.(m?js|ts)$/.test(name)) yield p;
  }
}

export function lintImports(src) {
  const compositions = resolve(src, 'compositions'), spine = resolve(src, 'spine');
  const errors = [];
  const check = (dir, label, banned) => {
    let files;
    try { files = [...walk(resolve(src, dir))]; } catch { return; } // no such directory
    for (const file of files) {
      const text = readFileSync(file, 'utf8');
      for (const m of text.matchAll(SPEC)) {
        const spec = m[2];
        for (const [what, root, bare] of banned) {
          const bad = spec.startsWith('.') ? (resolve(dirname(file), spec) + sep).startsWith(root + sep) : bare.test(spec);
          if (bad) errors.push(`${relative(src, file)}: ${label} imports ${what} '${spec}'`);
        }
      }
    }
  };
  check('core', 'core', [['composition', compositions, COMPOSITION], ['spine', spine, SPINE]]);
  check('spine', 'spine', [['composition', compositions, COMPOSITION]]);
  // @3sln/ui/cell is the protocol helpers alone: DOM-free and dependent on nothing
  check('cell', 'cell', [['composition', compositions, COMPOSITION], ['spine', spine, SPINE], ['core', resolve(src, 'core'), /^@3sln\/ui$/]]);
  return errors;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const src = resolve(process.argv[2] ?? join(dirname(fileURLToPath(import.meta.url)), '../src'));
  const errors = lintImports(src);
  for (const e of errors) console.error(e);
  if (errors.length) process.exit(1);
  console.log('import lint: ok');
}
