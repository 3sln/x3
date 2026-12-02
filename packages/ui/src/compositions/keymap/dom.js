// h(doc, tag, props, ...kids): a string `props` is the class; otherwise attributes, with
// `on*` as listeners. null and false kids are skipped.
export function h(doc, tag, props, ...kids) {
  const el = doc.createElement(tag);
  if (typeof props === 'string') { if (props) el.className = props; }
  else for (const [k, v] of Object.entries(props ?? {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.filter(k => k != null && k !== false));
  return el;
}
