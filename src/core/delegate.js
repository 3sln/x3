// Document-level delegation that also works inside shadow roots. An event with a relatedTarget
// (pointerover/out, focusin/out) never reaches the document when both ends sit in the same shadow
// root, so each root an event has come through gets the same listeners. Roots are learnt from
// composedPath() of any event that reaches a listener (an outer root's listener learns nested ones);
// pointerdown and keydown teach roots entered before the delegation started.

/** delegate(doc, {type: fn}, capture?) -> off. Each fn runs once per event. */
export function delegate(doc, on, capture = false) {
  const seen = new WeakSet(), done = new WeakSet(), roots = [];
  const each = (t, m) => { for (const k in on) t[m](k, handle, capture); };
  const learn = e => {
    for (const n of e.composedPath()) {
      if (n.nodeType === 11 && !seen.has(n)) { seen.add(n); roots.push(new WeakRef(n)); each(n, 'addEventListener'); }
    }
  };
  const handle = e => { learn(e); if (!done.has(e)) { done.add(e); on[e.type](e); } };
  each(doc, 'addEventListener');
  doc.addEventListener('pointerdown', learn, true);
  doc.addEventListener('keydown', learn, true);
  return () => {
    each(doc, 'removeEventListener');
    doc.removeEventListener('pointerdown', learn, true);
    doc.removeEventListener('keydown', learn, true);
    for (const r of roots.splice(0)) { const n = r.deref(); if (n) each(n, 'removeEventListener'); }
  };
}
