import {test} from 'node:test';
import assert from 'node:assert/strict';
import {solve, parsePlacement} from '../../src/core/place.js';

const vp = {x: 0, y: 0, w: 400, h: 600};
const rect = (left, top, w = 80, h = 30) => ({left, top, right: left + w, bottom: top + h});
const size = {w: 150, h: 200};

test('bottom-start sits below, aligned to the anchor start', () => {
  const r = solve({anchor: rect(100, 100), size, vp});
  assert.deepEqual([r.side, r.x, r.y, r.flipped], ['bottom', 100, 136, false]);
});

test('flips to top when there is no room below and more above', () => {
  const r = solve({anchor: rect(100, 500), size, vp});
  assert.equal(r.side, 'top');
  assert.equal(r.flipped, true);
  assert.equal(r.y, 500 - 6 - 200);
});

test('does not flip when the opposite side has less room, and caps instead', () => {
  const r = solve({anchor: rect(100, 20), size: {w: 150, h: 580}, vp});
  assert.equal(r.side, 'bottom');
  assert.ok(r.maxBlock < 580);
});

test('flip:false keeps the preferred side', () => {
  assert.equal(solve({anchor: rect(100, 500), size, vp, flip: false}).side, 'bottom');
});

test('shifts horizontally to stay inside the margin', () => {
  assert.equal(solve({anchor: rect(380, 100, 10), size, vp}).x, 400 - 8 - 150);
  assert.equal(solve({anchor: rect(-30, 100, 10), size, vp, placement: 'bottom-end'}).x, 8);
});

test('shift respects the visual viewport origin (pinch zoom)', () => {
  const zoomed = {x: 200, y: 300, w: 200, h: 300};
  const r = solve({anchor: rect(210, 310), size: {w: 150, h: 100}, vp: zoomed});
  assert.ok(r.x >= 208 && r.x + 150 <= 392, `x ${r.x} inside the visible rect`);
  assert.ok(r.y >= 308);
});

test('an anchor outside the visible rect is clamped to it, never placed off-screen', () => {
  const zoomed = {x: 200, y: 300, w: 200, h: 300};
  const r = solve({anchor: rect(10, 10), size: {w: 150, h: 100}, vp: zoomed});
  assert.ok(r.x >= 208 && r.y >= 308);
});

test('caps block size with a floor', () => {
  const small = {x: 0, y: 0, w: 400, h: 120};
  const r = solve({anchor: rect(100, 40), size: {w: 150, h: 500}, vp: small});
  assert.ok(r.maxBlock >= 96 && r.maxBlock <= 104, `maxBlock ${r.maxBlock}`);
});

test('side placement flips and caps inline size to the room beside the anchor', () => {
  const r = solve({anchor: rect(300, 100), size: {w: 300, h: 100}, vp, placement: 'right-start'});
  assert.equal(r.side, 'left');
  assert.ok(r.maxInline <= 300 - 6 - 8);
});

test('RTL mirrors logical start/end alignment', () => {
  assert.equal(solve({anchor: rect(100, 100), size, vp, placement: 'bottom-start', rtl: true}).x, 100 + 80 - 150);
  assert.equal(parsePlacement('bottom-start', false).align, 'start');
  assert.equal(parsePlacement('bottom-start', true).align, 'end');
  assert.equal(parsePlacement('bottom-end', true).align, 'start');
});

test('RTL: logical sides, and block-axis alignment is not mirrored', () => {
  assert.equal(parsePlacement('end-start', false).side, 'right');
  assert.equal(parsePlacement('end-start', true).side, 'left');
  assert.equal(parsePlacement('start', true).side, 'right');
  assert.equal(parsePlacement('right-start', true).align, 'start');
});

test('unknown placement falls back to bottom-center', () => {
  assert.deepEqual(parsePlacement('nonsense-weird', false), {side: 'bottom', align: 'center'});
});

test('an element larger than the viewport lands at the margin, never negative', () => {
  const r = solve({anchor: rect(100, 100), size: {w: 900, h: 900}, vp});
  assert.ok(r.x >= 8 && r.y >= 8);
  assert.ok(r.maxInline <= 384 && r.maxBlock <= 584);
});

test('property: the placed box stays inside the viewport for 2000 random cases', () => {
  let seed = 7;
  const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
  const sides = ['top', 'bottom', 'left', 'right', 'start', 'end'], aligns = ['start', 'center', 'end'];
  for (let i = 0; i < 2000; i++) {
    const v = {x: rnd() * 100, y: rnd() * 100, w: 150 + rnd() * 700, h: 150 + rnd() * 700};
    const a = rect(v.x + rnd() * v.w - 20, v.y + rnd() * v.h - 20, rnd() * 100, rnd() * 60);
    const s = {w: 20 + rnd() * 600, h: 20 + rnd() * 600};
    const r = solve({anchor: a, size: s, vp: v, placement: `${sides[i % 6]}-${aligns[i % 3]}`, rtl: i % 2 === 0});
    const w = Math.min(s.w, r.maxInline), h = Math.min(s.h, r.maxBlock);
    assert.ok(r.x >= v.x + 8 - 1e-6 && r.x + w <= v.x + v.w - 8 + 1e-6, `case ${i}: x`);
    assert.ok(r.y >= v.y + 8 - 1e-6 && r.y + h <= v.y + v.h - 8 + 1e-6, `case ${i}: y`);
  }
});
