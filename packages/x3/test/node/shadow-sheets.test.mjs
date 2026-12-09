// Every library shadow root adopts the reset with base (`ui.css.shadow`), so no UA button border or margin leaks in (P5.81).
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync, readFileSync, statSync} from 'node:fs';
import {join} from 'node:path';

const src = new URL('../../src/', import.meta.url).pathname;
const files = d => readdirSync(d).flatMap(f => { const p = join(d, f); return statSync(p).isDirectory() ? files(p) : p.endsWith('.js') ? [p] : []; });

test('no shadow root adopts base without the reset: only install.js names css.base or css.norm', () => {
  const bad = files(src).filter(p => !p.endsWith('core/install.js') && /css\??\.(base|norm)\b/.test(readFileSync(p, 'utf8')));
  assert.deepEqual(bad.map(p => p.slice(src.length)), []);
});
