// Focus moved by script: a ring only after a key. Left to the browser, script focus rings when the element that had
// focus did, or when a tabindex=-1 container takes it, so a menu a mouse opened could show one.
const keyed = new WeakMap(); // window -> the last input was a key (not a pointer)

/** Follow the window's last input (install does this for each document's window). Returns a disposer. */
export function trackKeys(win) {
  const ac = new win.AbortController(), on = e => keyed.set(win, e.type === 'keydown');
  for (const t of ['keydown', 'pointerdown']) win.addEventListener(t, on, {capture: true, signal: ac.signal});
  return () => ac.abort();
}

/**
 * Focus `el` with focus options `o`. It rings (`:focus-visible`) only when the last input was a key, and never with
 * `o.quiet`: a container or heading focused so it is read out. Engines without `focusVisible` ignore it.
 */
export const focusTo = (el, o = {}) => el?.focus({...o, focusVisible: !o.quiet && byKey(el.ownerDocument.defaultView)});
/** Was the window's last input a key? */
export const byKey = win => !!keyed.get(win);
