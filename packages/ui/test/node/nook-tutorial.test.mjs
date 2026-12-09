// The cost of the nook tour: the nook entry carries none of it (nor any of the tour module), so an app that does not import
// `@3sln/ui/nook/tutorial` pulls in zero tutorial bytes; the tutorial entry carries the tour and its own steps.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const src = resolve(here, '../../src');
const bun = (() => { try { execFileSync('bun', ['--version'], {stdio: 'ignore'}); return true; } catch { return false; } })();

test('the nook entry holds no tutorial and no tour code; the tutorial entry holds both', {skip: !bun && 'bun is not installed'}, () => {
  const scratch = resolve(here, '../../.scratch');
  mkdirSync(scratch, {recursive: true});
  const dir = mkdtempSync(join(scratch, 'nook-tutorial-'));
  try {
    const bundle = body => {
      const entry = join(dir, 'entry.js');
      writeFileSync(entry, body);
      // dynamic imports stay out of the bundle (the lazy parts of the nook are measured on their own), so the check is on what an app loads up front
      return execFileSync('bun', ['build', entry, '--target=browser', '--conditions=development', '--minify', '--splitting', '--outdir', join(dir, 'out')], {encoding: 'utf8', maxBuffer: 1 << 26});
    };
    const spec = file => JSON.stringify(join(src, file));
    // every chunk but the shipped catalogues (a locale loads on demand and holds every package string: it is not what an app ships
    // up front). A catalogue chunk is the one with scopes as object keys ("x3ui.nook":{…}); code only passes scopes as arguments.
    const catalogue = text => /"x3ui\.[\w.-]+":\{/.test(text);
    const all = () => readdirSync(join(dir, 'out')).filter(f => f.endsWith('.js')).map(f => readFileSync(join(dir, 'out', f), 'utf8')).filter(t => !catalogue(t)).join('\n');
    bundle(`import {install} from ${spec('core/index.js')}; import * as nook from ${spec('compositions/nook/index.js')}; globalThis.x = [install, nook];`);
    const without = all();
    for (const needle of ['x3tour', ':tour:', 'Want a quick tour of the nook?', 'x3ui.tutorial']) assert.ok(!without.includes(needle), `the nook entry carries no "${needle}"`);
    rmSync(join(dir, 'out'), {recursive: true, force: true});
    bundle(`import {tutorial} from ${spec('compositions/nook/tutorial.js')}; globalThis.x = tutorial;`);
    const withIt = all();
    assert.ok(withIt.includes('x3tour') && withIt.includes('Want a quick tour of the nook?'), 'the tutorial entry carries the tour and its steps, so the check can fail');
  } finally { rmSync(dir, {recursive: true, force: true}); }
});
