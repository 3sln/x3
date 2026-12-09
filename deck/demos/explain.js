// Demo-local helpers (not library API) that let a demo explain itself.
//
//   const {steps, narrate} = explain(container);
//   container.append(steps('Press <kbd>Alt+B</kbd> to toggle bold.', 'Open the palette with <kbd>Mod+K</kbd>.'));
//   const say = narrate();             // appends a one-line caption
//   say('Bold turned on from the keyboard: the toolbar button follows, because both are the same command.');
//
// `steps` is a short "Try this" list shown beside the demo; `narrate` is a caption that says, in
// plain words, what just happened and why. Use them instead of event logs and debug readouts.

const CSS = `
.demo-try{margin:0 0 var(--x3-space-3);padding:var(--x3-space-2) var(--x3-space-3);border-radius:var(--x3-radius-2);
  background:var(--x3-surface-2);font-size:var(--x3-text-sm);color:var(--x3-fg-muted)}
.demo-try b{color:var(--x3-fg);font-weight:600}
.demo-try ol{margin:var(--x3-space-1) 0 0;padding-inline-start:1.2rem;display:grid;gap:var(--x3-space-1)}
.demo-say{min-height:1.5em;margin-top:var(--x3-space-3);font-size:var(--x3-text-sm);color:var(--x3-fg-muted)}
.demo-say:not(:empty)::before{content:'→ ';color:var(--x3-fg-subtle)}
`;

export function explain(container) {
  const root = container.getRootNode?.() ?? document;
  const host = root instanceof ShadowRoot ? root : document.head;
  if (!host.querySelector?.(':scope > style[data-demo-explain]')) {
    const style = document.createElement('style');
    style.dataset.demoExplain = '';
    style.textContent = CSS;
    host.append(style);
  }
  const steps = (...items) => {
    const box = document.createElement('div');
    box.className = 'demo-try';
    box.innerHTML = `<b>Try this</b><ol>${items.map(i => `<li>${i}</li>`).join('')}</ol>`;
    return box;
  };
  const narrate = (parent = container) => {
    const line = document.createElement('p');
    line.className = 'demo-say';
    line.setAttribute('aria-live', 'polite');
    parent.append(line);
    return text => { line.textContent = text; };
  };
  return {steps, narrate};
}
