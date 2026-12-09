// Import lint (D044): core must never import a composition or the command system (app-context-flags, key-bindings, commands: opt-in
// drivers); the command system must never import a composition; the internal cells import nothing of ours; core and the
// command system never import dodo, and only the internal dodo seam (src/internal/dodo.js) loads it; the player controls
// (all but their commands bridge) never import the command system.
// Usage: node scripts/lint-imports.mjs [srcDir]
import {readdirSync, readFileSync, statSync} from 'node:fs';
import {dirname, join, relative, resolve, sep} from 'node:path';
import {fileURLToPath} from 'node:url';

const SPEC = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)(['"])([^'"]+)\1/g;
const COMPOSITION = /^@3sln\/ui\/(pick|command-palette|app-search|keymap|nook|toast|toolbar|player-controls|adaptive-fields|preferences|capture|feedback|tour|select)(\/|$)/;
const COMMAND_SYSTEM = /^@3sln\/ui\/(app-context-flags|key-bindings|commands)(\/|$)/;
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
  const compositions = resolve(src, 'compositions'), commandSystem = resolve(src, 'command-system');
  const errors = [];
  const check = (dir, label, banned) => {
    let files;
    try { const p = resolve(src, dir); files = statSync(p).isDirectory() ? [...walk(p)] : [p]; } catch { return; } // no such path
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
  const dodo = ['dodo', NOWHERE, DODO];
  check('core', 'core', [['composition', compositions, COMPOSITION], ['command-system', commandSystem, COMMAND_SYSTEM], dodo]);
  check('command-system', 'command-system', [['composition', compositions, COMPOSITION], dodo]);
  check('compositions', 'a composition', [dodo]); // through internal/dodo.js (the shared, lazy instance or the app's)
  // player controls talk to a transport: only the opt-in bridge (player-controls/commands.js) knows the command system
  const player = resolve(compositions, 'player-controls'), bridge = resolve(player, 'commands.js');
  for (const f of ['index.js', 'scrubber.js', 'session.js', 'transport.js'])
    check(`compositions/player-controls/${f}`, 'player-controls', [['command-system', commandSystem, COMMAND_SYSTEM], ['the commands bridge', bridge, /^@3sln\/ui\/player-controls\/commands$/]]);
  // the internal cells are the protocol helpers alone: DOM-free and dependent on nothing
  check('internal/cells.js', 'internal/cells.js', [['composition', compositions, COMPOSITION], ['command-system', commandSystem, COMMAND_SYSTEM], ['core', resolve(src, 'core'), /^@3sln\/ui$/], dodo]);
  return errors;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const src = resolve(process.argv[2] ?? join(dirname(fileURLToPath(import.meta.url)), '../src'));
  const errors = lintImports(src);
  for (const e of errors) console.error(e);
  if (errors.length) process.exit(1);
  console.log('import lint: ok');
}
