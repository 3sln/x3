// Demo-local helpers (not library API) that let a demo explain itself, quietly.
//
//   const {hint, narrate} = explain(container);
//   container.append(hint('Press <kbd>Alt+B</kbd> to toggle bold.'));   // one quiet line, or none
//   const say = narrate();             // a caption, only where the screen cannot show what happened
//   say('Saved to this tab only: reload and it is gone.');
//
// `hint` is the demo's one line of instruction, for what the UI cannot explain itself (a gesture, a
// key). `narrate` is a caption for something the screen does not show; never restate what just
// happened on screen.

const CSS = `
.demo-hint{margin:0 0 var(--x3-space-3);font-size:var(--x3-text-sm);color:var(--x3-fg-muted)}
.demo-say{min-height:1.5em;margin-top:var(--x3-space-3);font-size:var(--x3-text-sm);color:var(--x3-fg-muted)}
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
  const hint = html => {
    const line = document.createElement('p');
    line.className = 'demo-hint';
    line.innerHTML = html;
    return line;
  };
  const narrate = (parent = container) => {
    const line = document.createElement('p');
    line.className = 'demo-say';
    line.setAttribute('aria-live', 'polite');
    parent.append(line);
    return text => { line.textContent = text; };
  };
  return {hint, narrate};
}
