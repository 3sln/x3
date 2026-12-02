import {tokensCss, densityCss, registerProperties} from '@3sln/ui';

// Density, contrast and scheme are plain CSS properties: set them on any element and they
// reach every shadow root below it. The demo nests two shadow roots and flips each knob.
export default driver => {
  driver.panel('Demo', (container, signal) => {
    registerProperties();
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(`${tokensCss()}${densityCss()}`);

    container.innerHTML = `
      <style>
        .tk{font-size:var(--x3-text-sm);display:grid;gap:10px}
        .tk .knobs{display:flex;gap:14px;flex-wrap:wrap}
      </style>
      <div class="tk">
        <div class="knobs">
          <label>density <select id="d"><option value="-1">-1 compact</option><option value="0" selected>0 comfortable</option><option value="1">1 touch</option></select></label>
          <label>contrast <select id="c"><option value="0" selected>0 normal</option><option value="1">1 more</option></select></label>
          <label>scheme <select id="s"><option value="light dark" selected>system</option><option>light</option><option>dark</option></select></label>
        </div>
        <div id="outer"></div>
      </div>`;
    const q = s => container.querySelector(s);
    const outer = q('#outer');
    const body = `<div style="padding:12px;background:var(--x3-bg);color:var(--x3-fg);border-radius:8px;display:grid;gap:8px">`;
    const r1 = outer.attachShadow({mode: 'open'});
    r1.adoptedStyleSheets = [sheet];
    r1.innerHTML = `${body}<span>Shadow root 1</span><div id="inner"></div></div>`;
    const r2 = r1.querySelector('#inner').attachShadow({mode: 'open'});
    r2.adoptedStyleSheets = [sheet];
    r2.innerHTML = `${body}<span>Shadow root 2</span>
      <div style="block-size:var(--x3-control-h);padding-inline:var(--x3-control-px);display:flex;align-items:center;
        background:var(--x3-accent);color:var(--x3-accent-ink);border-radius:var(--x3-radius-control)">control</div>
      <div style="color:var(--x3-fg-subtle)">subtle text (raised by contrast)</div></div>`;

    const set = (p, v) => outer.style.setProperty(p, v);
    q('#d').addEventListener('change', e => set('--x3-density', e.target.value), {signal});
    q('#c').addEventListener('change', e => set('--x3-contrast', e.target.value), {signal});
    q('#s').addEventListener('change', e => { outer.style.colorScheme = e.target.value; }, {signal});
    // The document-level sheet supplies the tokens; adopt it for the demo's lifetime only.
    const doc = container.ownerDocument;
    doc.adoptedStyleSheets = [...doc.adoptedStyleSheets, sheet];
    signal.addEventListener('abort', () => { doc.adoptedStyleSheets = doc.adoptedStyleSheets.filter(s => s !== sheet); });
  });
};
