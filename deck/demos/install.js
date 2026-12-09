import {install} from '@3sln/x3';
import {ssr} from '@3sln/x3/ssr';
import {adopt} from './adopt.js';
import {explain} from './explain.js';

// A server-rendered page in an iframe (its own document, so the deck page is untouched). Its
// <head> holds ssr.head(), so it is styled before any script runs; "Run install()" then does what
// the app's startup code does: install(document) and build a component with its own shadow root.
const page = () => `<!doctype html><html><head>${ssr.head()}<style>
  body{margin:0;padding:12px;display:grid;gap:12px;background:var(--x3-bg);color:var(--x3-fg)}
  .bar{display:flex;gap:8px;flex-wrap:wrap;align-items:center}.bar input{flex:1;min-inline-size:8rem}
  #card{padding:12px;border:1px dashed var(--x3-line-strong);border-radius:var(--x3-radius-2);color:var(--x3-fg-muted)}</style></head>
  <body><div class="bar"><button class="x3-primary">${ssr.iconSvg('play')} Listen</button><input placeholder="Search episodes">
    <button class="x3-quiet" aria-label="Share"><x3ui-icon key="share"></x3ui-icon></button><button class="x3-quiet" aria-label="More"><x3ui-icon key="more"></x3ui-icon></button></div>
  <div class="x3-prose"><p>Episode 12 is about designing for thumbs. <a href="#">Show notes</a></p></div>
  <div id="card">Up next (rendered by the app once its script runs)</div></body></html>`;

export default driver => {
  driver.panel('Page', (container, signal) => {
    adopt(container);
    container.innerHTML = `<style>.in iframe{display:block;inline-size:100%;border:1px solid var(--x3-line);border-radius:var(--x3-radius-2)}
      .in .bar{display:flex;gap:12px;align-items:center;margin-block-end:8px}</style>
      <div class="in"><div class="bar"><button class="x3-primary" id="go">Run install()</button></div><iframe title="A server-rendered page"></iframe></div>`;
    const {steps, narrate} = explain(container);
    container.prepend(steps(
      'Look at the page below before running anything: buttons, the field, the play icon and the link are styled by ssr.head() alone, with no JavaScript.',
      'Hover the two icon buttons on the right: nothing yet. Their &lt;x3ui-icon&gt;s are empty and there are no tooltips.',
      'Press <b>Run install()</b>: the server styles stay (no flash), the icons draw, tooltips start, and the app\'s card renders in a shadow root that lists its own sheets.',
    ));
    const say = narrate();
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
      ui = install(doc);
      const root = doc.getElementById('card').attachShadow({mode: 'open'});
      root.adoptedStyleSheets = [ui.css.norm, ui.css.base, ui.sheet`.up{display:flex;gap:8px;align-items:center;justify-content:space-between;color:var(--x3-fg)}`];
      root.innerHTML = '<div class="up"><span>Up next: Episode 13, Colour that works in the dark</span><button class="x3-secondary">Queue</button></div>';
      go.disabled = true;
      say(`install() kept the server's styles and adopted only the anim sheet (${doc.adoptedStyleSheets.length} adopted). It defined <x3ui-icon>, so the icons drew, and started tooltips. The card's shadow root adopted ui.css.norm and ui.css.base itself, because shadow roots do not inherit document styles.`);
    }, {signal});
    signal.addEventListener('abort', () => { ro?.disconnect(); ui?.dispose(); container.replaceChildren(); });
  });
};
