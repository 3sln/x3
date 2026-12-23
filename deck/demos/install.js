import {install, norm, buttons, sheet} from '@3sln/x3';

// the card's own sheet (one copy per document it is used in)
const UP = sheet`.up{display:flex;gap:8px;align-items:center;justify-content:space-between;color:var(--x3-fg)}`;
import {ssr} from '@3sln/x3/ssr';
import {adopt} from './adopt.js';
import {explain} from './explain.js';

// A server-rendered page in an iframe (its own document, so the deck page is untouched). Its
// <head> holds ssr.head(), so it is styled before any script runs; "Run install()" then does what
// the app's startup code does: install(document) and build a component with its own shadow root.
const page = () => `<!doctype html><html><head>${ssr.head()}<style>
  body{margin:0;padding:12px;display:grid;gap:12px;background:var(--x3-bg);color:var(--x3-fg)}
  .bar{display:flex;gap:8px;flex-wrap:wrap;align-items:center}.bar input{flex:1;min-inline-size:8rem}
  #card{color:var(--x3-fg-muted)}</style></head>
  <body><div class="bar"><button class="x3-primary">${ssr.iconSvg('play')} Listen</button><input placeholder="Search episodes">
    <button class="x3-quiet" aria-label="Share"><x3-icon key="share"></x3-icon></button><button class="x3-quiet" aria-label="More"><x3-icon key="more"></x3-icon></button></div>
  <div class="x3-prose"><p>Episode 12 is about designing for thumbs. <a href="#">Show notes</a></p></div>
  <div id="card">Up next (rendered by the app once its script runs)</div></body></html>`;

export default driver => {
  driver.panel('Page', (container, signal) => {
    adopt(container);
    container.innerHTML = `<style>.in iframe{display:block;inline-size:100%;border:1px solid var(--x3-line);border-radius:var(--x3-radius-2)}
      .in .bar{display:flex;gap:12px;align-items:center;margin-block-end:8px}</style>
      <div class="in"><div class="bar"><button class="x3-primary" id="go">Run install()</button></div><iframe title="A server-rendered page"></iframe></div>`;
    const {hint} = explain(container);
    container.prepend(hint('The page is styled by <code>ssr.head()</code> alone. Run <code>install()</code> and its icons, tooltips and the card appear without a flash.'));
    const frame = container.querySelector('iframe'), go = container.querySelector('#go');
    let ui = null, ro = null;
    const fit = () => { const d = frame.contentDocument; if (d?.body) frame.style.blockSize = `${d.documentElement.scrollHeight}px`; };
    frame.addEventListener('load', () => {
      ro = new frame.contentWindow.ResizeObserver(fit);
      ro.observe(frame.contentDocument.body);
    }, {signal, once: true});
    // A server awaits the non-core glyphs it inlines, then renders the page.
    ssr.loadIcons(['play']).then(() => { if (!signal.aborted) frame.srcdoc = page(); });
    go.addEventListener('click', () => {
      const doc = frame.contentDocument;
      if (!doc?.body || ui) return;
      ui = install(doc, {dev: true});
      const root = doc.getElementById('card').attachShadow({mode: 'open'});
      root.adoptedStyleSheets = [norm(root), buttons(root), UP(root)]; // the sheets this card renders
      root.innerHTML = '<div class="up"><span>Up next: Episode 13, Colour that works in the dark</span><button class="x3-secondary">Queue</button></div>';
      go.disabled = true;
    }, {signal});
    signal.addEventListener('abort', () => { ro?.disconnect(); ui?.dispose(); container.replaceChildren(); });
  });
};
