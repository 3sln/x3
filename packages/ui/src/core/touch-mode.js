// `install(doc, {input: 'touch'})`, the half that is not the input queries (lazy: loaded only in touch mode). The document behaves as
// touch whatever pointer it really has: every pointer event says `touch` (a mouse is a finger, a press-hold is a long-press, a
// hover is nothing).
export function fingers(doc) {
  const win = doc.defaultView, ac = new AbortController(), o = {capture: true, signal: ac.signal};
  const finger = e => { if (e.pointerType && e.pointerType !== 'touch') Object.defineProperty(e, 'pointerType', {value: 'touch'}); };
  for (const k of ['down', 'move', 'up', 'cancel', 'over', 'out', 'enter', 'leave']) win.addEventListener('pointer' + k, finger, o);
  win.addEventListener('click', finger, o);
  return () => ac.abort();
}
