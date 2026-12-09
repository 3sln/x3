// The tour's geometry (DOM-free) and its cost: an entry that never imports @3sln/ui/tour carries none of it.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdirSync, mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {curve, edgePoint, fitSpot, grow, head, holePath, mergeRects} from '../../src/compositions/tour/geometry.js';

const rect = (left, top, right, bottom, radius) => ({left, top, right, bottom, radius});

test('grow adds the same space on every side', () => {
  assert.deepEqual(grow(rect(10, 20, 30, 40), 5), {left: 5, top: 15, right: 35, bottom: 45});
});

test('mergeRects joins overlapping rects (also through a chain) and leaves separate ones', () => {
  assert.equal(mergeRects([rect(0, 0, 10, 10), rect(20, 0, 30, 10)]).length, 2);
  const m = mergeRects([rect(0, 0, 10, 10), rect(50, 0, 60, 10), rect(8, 0, 52, 10)]);
  assert.equal(m.length, 1);
  assert.deepEqual([m[0].left, m[0].right], [0, 60]);
});

test('holePath is the viewport with one rounded hole per rect', () => {
  const d = holePath(400, 300, [rect(10, 20, 110, 70, 8), rect(200, 20, 300, 70, 8)]);
  assert.ok(d.startsWith('M0 0H400V300H0Z'));
  assert.equal(d.match(/Z/g).length, 3);
  assert.equal(d.match(/A8 8 0 0 1/g).length, 8);
  assert.equal(holePath(400, 300, []), 'M0 0H400V300H0Z');
  assert.ok(holePath(100, 100, [rect(0, 0, 10, 10, 999)]).includes('A5 5'), 'a radius never exceeds half the box');
});

test('edgePoint leaves the rect toward the other end, with a gap', () => {
  const r = rect(100, 100, 200, 150);
  assert.deepEqual(edgePoint(r, {x: 400, y: 125}), {x: 200, y: 125});
  const p = edgePoint(r, {x: 400, y: 125}, 6);
  assert.ok(Math.abs(p.x - 206) < 1e-9 && Math.abs(p.y - 125) < 1e-9);
  assert.deepEqual(edgePoint(r, {x: 150, y: 0}), {x: 150, y: 100});
  assert.deepEqual(edgePoint(rect(5, 5, 5, 5), {x: 50, y: 5}, 6), {x: 5, y: 5}, 'a bare point stays put');
  assert.deepEqual(edgePoint(r, {x: 150, y: 125}), {x: 150, y: 125}, 'the centre answers itself');
});

test('a positive bend bulges left of travel and a negative one right; the end angle follows the tangent', () => {
  const east = curve({x: 0, y: 100}, {x: 200, y: 100}, 0.25);
  assert.ok(east.c.y < 100, 'travelling right, left of travel is up the screen');
  assert.ok(curve({x: 0, y: 100}, {x: 200, y: 100}, -0.25).c.y > 100);
  assert.deepEqual(east.normal, {x: 0, y: -1});
  assert.ok(east.angle > 0, 'it arrives heading back down toward the line');
  assert.equal(curve({x: 0, y: 0}, {x: 100, y: 0}, 0).c.y, 0);
  assert.equal(east.d, 'M0 100Q100 50 200 100');
});

test('head draws two wings behind the tip', () => {
  const d = head({x: 100, y: 0}, 0);
  assert.match(d, /^M[\d.-]+ [\d.-]+L100 0L[\d.-]+ [\d.-]+$/);
  const [wing1, , wing2] = d.split(/[ML]/).slice(1).map(s => s.split(' ').map(Number));
  assert.ok(wing1[0] < 100 && wing2[0] < 100, 'both wings trail the tip');
  assert.ok(wing1[1] * wing2[1] < 0, 'on opposite sides');
});

// ---- cost: bundle two entries with bun and look for the tour's own code
const here = fileURLToPath(new URL('.', import.meta.url));
const src = resolve(here, '../../src');
const bun = (() => { try { execFileSync('bun', ['--version'], {stdio: 'ignore'}); return true; } catch { return false; } })();

test('an entry that does not import the tour contains none of it', {skip: !bun && 'bun is not installed'}, () => {
  const scratch = resolve(here, '../../.scratch');
  mkdirSync(scratch, {recursive: true});
  const dir = mkdtempSync(join(scratch, 'tour-'));
  try {
    const bundle = body => {
      const entry = join(dir, 'entry.js');
      writeFileSync(entry, body);
      return execFileSync('bun', ['build', entry, '--target=browser', '--conditions=development', '--minify'], {encoding: 'utf8', maxBuffer: 1 << 26});
    };
    const spec = file => JSON.stringify(join(src, file));
    const without = bundle(`import {install} from ${spec('core/index.js')}; import {overlay} from ${spec('internal/overlay.js')}; globalThis.x = [install, overlay];`);
    assert.ok(!without.includes('x3tour'), 'no tour CSS');
    assert.ok(!without.includes(':tour:'), 'no tour storage key');
    const withTour = bundle(`import {tour} from ${spec('compositions/tour/index.js')}; globalThis.x = tour;`);
    assert.ok(withTour.includes('x3tour') && withTour.includes(':tour:'), 'the tour entry does carry it, so the check can fail');
  } finally { rmSync(dir, {recursive: true, force: true}); }
});

test('fitSpot: the biggest room between the obstacles, the card cut to it, clear of every one', () => {
  const vp = {x: 0, y: 0, w: 320, h: 640};
  const sheet = {left: 0, top: 150, right: 320, bottom: 640}; // a sheet on a phone leaves a strip above it
  const f = fitSpot({w: 288, h: 300, vp, obstacles: [sheet]});
  assert.ok(f, 'a room above the sheet');
  assert.ok(f.y + f.h <= 150 - 8 + 0.01 && f.y >= 8 && f.x >= 8 && f.x + f.w <= 312, `inside the strip, away from the sheet by the gap: ${JSON.stringify(f)}`);
  assert.equal(f.w, 288, 'the width it asked for fits');
  assert.ok(f.h < 300, 'the height is cut to the room');
  const big = fitSpot({w: 200, h: 100, vp, obstacles: [{left: 100, top: 100, right: 220, bottom: 200}]});
  assert.ok(big.w === 200 && big.h === 100, 'a card that fits keeps its size');
  assert.ok(!(big.x < 228 && big.x + big.w > 92 && big.y < 208 && big.y + big.h > 92), 'and clears the obstacle by its gap');
  assert.equal(fitSpot({w: 288, h: 300, vp, obstacles: [{left: 0, top: 20, right: 320, bottom: 640}]}), null, 'no room worth the name: null');
});
