import {test} from 'node:test';
import assert from 'node:assert/strict';
import {timeline, chaptersOf} from '../src/index.js';

const book = () => ({id: 'b', title: 'Book', files: [
  {url: 'a', duration: 100, title: 'Opening'},
  {url: 'b', duration: 200, chapters: [{title: 'Two', start: 0}, {title: 'Three', start: 120}]},
  {url: 'c', duration: 50},
]});

test('a file without chapters is one chapter; a file with chapters is split, in order', () => {
  assert.deepEqual(chaptersOf(book()).map(c => [c.index, c.title, c.file, c.start]), [
    [0, 'Opening', 0, 0], [1, 'Two', 1, 0], [2, 'Three', 1, 120], [3, 'Book', 2, 0],
  ]);
});

test('book time lays the files end to end', () => {
  const t = timeline(book());
  assert.equal(t.duration(), 350);
  assert.equal(t.at(1, 130), 230);
  assert.deepEqual(t.locate(230), {file: 1, time: 130});
  assert.deepEqual(t.locate(0), {file: 0, time: 0});
  assert.deepEqual(t.locate(-5), {file: 0, time: 0});
  assert.deepEqual(t.locate(1000), {file: 2, time: 50}, 'clamped to the end of the book');
  assert.deepEqual(t.locate(100), {file: 1, time: 0}, 'a file boundary belongs to the next file');
});

test('the chapter at a time, and how the player reports it', () => {
  const t = timeline(book());
  assert.equal(t.chapterAt(1, 119).title, 'Two');
  assert.equal(t.chapterAt(1, 120).title, 'Three');
  assert.deepEqual(t.describe(t.chapters[2]), {index: 2, title: 'Three', at: 220, duration: 80});
  assert.deepEqual(t.describe(t.chapters[1]), {index: 1, title: 'Two', at: 100, duration: 120});
});

test('a file of unknown length holds everything after it until measured', () => {
  const b = book();
  b.files[1].duration = 0;
  const t = timeline(b);
  assert.deepEqual(t.locate(5000), {file: 1, time: 4900});
  b.files[1].duration = 200;
  assert.equal(t.duration(), 350, 'the timeline reads durations live');
});
