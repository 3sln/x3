// The deck's cards: every card link and demo points at a file that exists, and every card has the
// front matter the deck lists it by, with one tag from the deck's set.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync, readFileSync, existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';

const DECK = fileURLToPath(new URL('../../../../deck/', import.meta.url));
const TAGS = new Set(['guide', 'core', 'composition', 'command-system', 'design', 'theming', 'reference']);
const cards = readdirSync(DECK).filter(f => f.endsWith('.md')).sort();
const read = f => readFileSync(join(DECK, f), 'utf8');

test('the deck has cards', () => {
  assert.ok(cards.length > 10, `found ${cards.length}`);
});

test('every card link points at a card that exists', () => {
  const broken = [];
  for (const f of cards) {
    for (const m of read(f).matchAll(/\]\(([^)\s]*\?c=([^)#\s]*))/g)) {
      const target = decodeURIComponent(m[2]).replace(/^\//, '');
      if (!target.endsWith('.md') || !existsSync(join(DECK, target))) broken.push(`${f}: ${m[1]}`);
    }
    for (const m of read(f).matchAll(/\]\((\.\/)?([\w-]+\.md)(#[^)]*)?\)/g)) {
      if (!existsSync(join(DECK, m[2]))) broken.push(`${f}: ${m[0]}`);
    }
  }
  assert.deepEqual(broken, []);
});

test('every demo a card embeds exists', () => {
  const missing = [];
  for (const f of cards) {
    for (const m of read(f).matchAll(/<deck-demo\b[^>]*\bsrc="\/([^"]+)"/g)) {
      if (!existsSync(join(DECK, m[1]))) missing.push(`${f}: ${m[1]}`);
    }
  }
  assert.deepEqual(missing, []);
});

test('every card has a title, a summary, one tag from the set and its file name as slug', () => {
  const bad = [];
  for (const f of cards) {
    const fm = /^---\n([\s\S]*?)\n---\n/.exec(read(f))?.[1] ?? '';
    const field = k => new RegExp(`^${k}:\\s*(.+)$`, 'm').exec(fm)?.[1].trim();
    const tags = (field('tags') ?? '').replace(/^\[|\]$/g, '').split(',').map(t => t.trim()).filter(Boolean);
    if (!field('title')) bad.push(`${f}: no title`);
    if (!field('summary')) bad.push(`${f}: no summary`);
    if (field('slug') !== f.replace(/\.md$/, '')) bad.push(`${f}: slug ${field('slug')}`);
    if (tags.length !== 1 || !TAGS.has(tags[0])) bad.push(`${f}: tags [${tags}]`);
  }
  assert.deepEqual(bad, []);
});
