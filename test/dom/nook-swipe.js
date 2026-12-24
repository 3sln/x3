// The nook gesture's start, for the tests that swipe: down diagonally inward of the handle's mark, toward it, then straight
// away from it. The quick row is open when it resolves with where the finger is (still down).

/**
 * `input(type, x, y)` is the test's real input; `c` the mark's centre; `i` the inward way on each axis, {x, y} of 1 or -1 (the
 * bottom right spot by default); `from` how far inward the press lands.
 */
export async function enter(input, c, i = {x: -1, y: -1}, from = {x: 50, y: 60}) {
  const at = {x: c.x + i.x * from.x, y: c.y + i.y * from.y};
  await input('down', at.x, at.y);
  for (let k = 0; k < 3; k++) { at.x -= i.x * 12; at.y -= i.y * 12; await input('move', at.x, at.y); }
  for (let k = 0; k < 2; k++) { at.y += i.y * 10; await input('move', at.x, at.y); }
  return at;
}
