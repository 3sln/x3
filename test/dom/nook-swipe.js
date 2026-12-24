// The nook gesture's start, for the tests that swipe: a press held still in the nook's touch area. The quick row is open when it
// resolves with where the finger is (still down).
import {TH} from '../../src/compositions/nook/mobile.js';

const wait = ms => new Promise(r => setTimeout(r, ms));
/** Whether a nook's row is up, in `doc` or a page inside it. */
const up = doc => [...doc.querySelectorAll('x3-nook-frame')].some(f => f.root?.querySelector('.ml .s')) || [...doc.querySelectorAll('iframe')].some(f => f.contentDocument && up(f.contentDocument));

/**
 * `input(type, x, y)` is the test's real input; `c` the mark's centre; `i` the inward way on each axis, {x, y} of 1 or -1 (the
 * bottom right spot by default); `from` how far inward the press lands. It waits the hold out from when the press returned, and a
 * little more for a slow machine to show the row.
 */
export async function enter(input, c, i = {x: -1, y: -1}, from = {x: 0, y: 0}) {
  const at = {x: c.x + i.x * from.x, y: c.y + i.y * from.y};
  await input('down', at.x, at.y);
  await wait(TH.hold + 60);
  for (let t = 0; t < 300 && !up(document); t += 20) await wait(20);
  return at;
}
