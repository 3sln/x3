import {install} from '@3sln/ui';
import {ssr} from '@3sln/ui/ssr';

// install() into an iframe's own document (the deck page keeps its styles): the same markup
// once with only server-sent styles (ssr.head(), no JS) and once after install(), plus a
// shadow root that picks sheets explicitly.
const page = `<div style="display:grid;gap:12px;padding:12px">
  <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
    <button class="x3-primary">Primary</button><button class="x3-secondary">Secondary</button>
    <button class="x3-quiet">Quiet</button><button class="x3-danger">Danger</button>
    <a class="x3-secondary x3-round" href="#">Link as button</a><input placeholder="A field" value="">
  </div>
  <div class="x3-prose"><p>Prose styles its own <a href="#">links</a>; a plain <a href="#" style="outline:1px dashed">anchor</a> stays reset.</p></div>
  <div id="host"></div>
</div>`;

export default driver => {
  driver.panel('Demo', (container, signal) => {
    container.innerHTML = `
      <style>.in{display:grid;gap:8px;font-size:var(--x3-text-sm)}.in iframe{inline-size:100%;block-size:230px;border:1px solid var(--x3-line);border-radius:var(--x3-radius-2)}
        .in .bar{display:flex;gap:12px;align-items:center;flex-wrap:wrap}</style>
      <div class="in"><div class="bar"><button id="go">install(document)</button><span id="state">server styles only (no JS yet)</span></div>
      <iframe id="f"></iframe></div>`;
    const frame = container.querySelector('#f');
    frame.srcdoc = `<!doctype html><html><head>${ssr.head()}</head><body>${page}</body></html>`;
    const state = container.querySelector('#state');
    container.querySelector('#go').addEventListener('click', () => {
      const doc = frame.contentDocument;
      const ui = install(doc);
      const root = doc.getElementById('host').shadowRoot ?? doc.getElementById('host').attachShadow({mode: 'open'});
      root.adoptedStyleSheets = [ui.css.norm, ui.css.base, ui.sheet`.card{padding:var(--x3-space-3);border-radius:var(--x3-radius-card);background:var(--x3-surface-2)}`];
      root.innerHTML = '<div class="card">A shadow root: <button class="x3-primary">norm + base + app sheet</button></div>';
      state.textContent = `installed: ${doc.adoptedStyleSheets.length} adopted sheet (anim only; the server styles stayed)`;
    }, {signal});
  });
};
