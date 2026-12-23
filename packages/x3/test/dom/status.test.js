// P5.107: status pieces. Badges, callouts, progress bars and spinners, meters (with a segmented usage bar) and the
// content state, styled by the status sheet: on a server-rendered page with no script, in a document that installed
// @3sln/x3/status, and in a shadow root there that adopts the status sheet itself (P5.111); then the page kit's dismiss, the
// accessible values, and a connection state's action through a command and a toast.
// P5.109: the status sheet is opt-in (core has none of it) and its colours are theme tokens; a meter near its limit is
// amber and red only at it.
import {expect} from 'chai';
import {executeServerCommand, sendKeys} from '@web/test-runner-commands';
import {ssr} from '../../src/ssr/index.js';
import {page} from '../../src/page/index.js';
import {install} from '../../src/core/install.js';
import {install as installToast} from '../../src/compositions/toast/index.js';
import {install as installStatus, status as statusSheet} from '../../src/compositions/status/index.js';
import statusDemo from '../../../../deck/demos/status.js';
import * as x3css from '../../src/core/sheets.js';

const frames = [], kits = [];
// where the pieces render: 'server' (ssr.head({status: true}), no script), 'installed' (install(document) and the status
// entry's install(ui)), 'shadow' (the same, the pieces in a shadow root that adopts the sheets it uses and statusSheet(root)); `head` overrides the head
let MODE = 'server';
const MODES = ['server', 'installed', 'shadow'];
/** A page in an iframe with `body`, rendered as MODE says. `root` is where the pieces are. */
async function frame(body = '', {width = 900, dir = 'ltr', mode = MODE, head, status = true} = {}) {
  const f = document.createElement('iframe');
  f.style.cssText = `position:fixed;left:0;top:0;width:${width}px;height:700px;border:0`;
  f.srcdoc = `<!doctype html><html lang="en" dir="${dir}"><head>${head ?? (mode === 'server' ? ssr.head({status}) : '')}</head>`
    + `<body>${mode === 'shadow' ? '<div id="host"></div>' : body}</body></html>`;
  const loaded = new Promise(r => f.addEventListener('load', r, {once: true}));
  document.body.append(f);
  frames.push(f);
  await loaded;
  const doc = f.contentDocument, win = f.contentWindow;
  let root = doc, ui = null;
  if (mode !== 'server') {
    ui = install(doc);
    const st = status ? installStatus(ui) : null;
    kits.push({dispose: () => { st?.dispose(); ui.dispose(); }});
    if (mode === 'shadow') {
      root = doc.getElementById('host').attachShadow({mode: 'open'});
      root.adoptedStyleSheets = [x3css.norm(root), x3css.buttons(root), x3css.icons(root), ...(st ? [statusSheet(root)] : [])]; // the pieces' actions and server icons
      root.innerHTML = body;
    }
  }
  return {f, doc, win, root, ui, $: s => root.querySelector(s), cs: (el, p) => win.getComputedStyle(typeof el === 'string' ? root.querySelector(el) : el).getPropertyValue(p)};
}
const media = o => executeServerCommand('media', o).then(() => true, () => false);
afterEach(async () => {
  while (kits.length) kits.pop().dispose();
  while (frames.length) frames.pop().remove();
  await media({forcedColors: 'none', reducedMotion: 'no-preference'});
});
const until = async (fn, ms = 1500) => { const t = performance.now(); while (performance.now() - t < ms) { if (fn()) return true; await new Promise(r => setTimeout(r, 20)); } return !!fn(); };
/** The computed colour a token resolves to in `doc`. */
const token = (doc, name) => { const p = doc.createElement('i'); p.style.color = `var(${name})`; doc.body.append(p); const c = doc.defaultView.getComputedStyle(p).color; p.remove(); return c; };
const box = el => el.getBoundingClientRect();
/** A colour as the screen shows it: [r, g, b] in sRGB, through a canvas in `doc`. */
const rgb = (doc, colour) => {
  const c = doc.createElement('canvas');
  c.width = c.height = 1;
  const x = c.getContext('2d');
  x.fillStyle = colour;
  x.fillRect(0, 0, 1, 1);
  return [...x.getImageData(0, 0, 1, 1).data.slice(0, 3)];
};
/** The [r, g, b] the page shows at `x` of `el`'s width, mid-height (in an iframe at the top left). */
const pixel = (el, at = 0.5) => { const b = box(el); return executeServerCommand('pixel', {x: Math.round(b.left + b.width * at), y: Math.round(b.top + b.height / 2)}); };
const near = (a, b, d = 4) => a.every((v, i) => Math.abs(v - b[i]) <= d);
/** Every style rule's selector in `sheets`, nested rules included. */
const selectors = sheets => {
  const out = [], walk = rules => { for (const r of rules) { if (r.selectorText) out.push(r.selectorText); if (r.cssRules) walk(r.cssRules); } };
  for (const s of sheets) walk(s.cssRules);
  return out;
};

const TONES = {info: 'info', success: 'success', warning: 'warning', attention: 'danger'};

for (const mode of MODES) {
  describe(`${mode}: badges`, () => {
    before(() => { MODE = mode; });
    after(() => { MODE = 'server'; });
    it('every tone is a soft ground with its own text colour; neutral is the quiet grey', async () => {
      const {doc, $, cs} = await frame(ssr.badge('Trial', {}) + Object.keys(TONES).map(t => ssr.badge(t, {tone: t})).join(''));
      if (mode === 'server') expect(doc.querySelectorAll('script').length, 'no script on the page').to.equal(0);
      expect(cs('.x3-badge', 'background-color')).to.equal(token(doc, '--x3-surface-2'));
      expect(cs('.x3-badge', 'color')).to.equal(token(doc, '--x3-fg-muted'));
      for (const [t, tok] of Object.entries(TONES)) {
        const b = $(`.x3-tone-${t}`);
        expect(cs(b, 'background-color'), t).to.equal(token(doc, `--x3-${tok}-soft`));
        expect(cs(b, 'color'), t).to.equal(token(doc, `--x3-${tok}-text`));
        expect(cs(b, 'display'), t).to.equal('inline-flex');
      }
    });

    it('a badge inside a toned callout keeps its own tone; its size follows the font size the author sets', async () => {
      const {doc, $, cs} = await frame('<div class="x3-callout x3-tone-attention"><div><p>Plan <span class="x3-badge" id="b">Trial</span></p></div></div>'
        + '<span class="x3-badge" id="big" style="font-size:20px">Big</span>');
      expect(cs('#b', 'background-color'), 'neutral, not the callout\'s red').to.equal(token(doc, '--x3-surface-2'));
      expect(parseFloat(cs('#big', 'padding-left'))).to.be.closeTo(12, 0.5);
      expect(box($('#big')).height).to.be.closeTo(32, 1);
    });

    it('an icon sits before the words, mirrored to the right in right-to-left text', async () => {
      const {$} = await frame(ssr.badge('Past due', {tone: 'warning', icon: 'warning'}), {dir: 'rtl'});
      const b = $('.x3-badge'), icon = b.querySelector('svg.x3-icon');
      expect(icon).to.not.equal(null);
      expect(box(icon).left, 'the icon is at the inline start (right)').to.be.greaterThan(box(b).left + box(b).width / 2);
    });
  });

  describe(`${mode}: callouts`, () => {
    before(() => { MODE = mode; });
    after(() => { MODE = 'server'; });
    const storage = (o = {}) => ssr.callout({tone: 'warning', title: 'Storage almost full', text: 'You have used 9.1 GB of your 10 GB.',
      actions: [{label: 'Manage storage', href: '#storage'}], id: 'c', ...o});

    it('a tone tints the ground and colours the icon; the text stays the body colour', async () => {
      const {doc, $, cs} = await frame(storage() + ssr.callout({text: 'Exports are kept for 7 days.', id: 'n'}));
      expect(cs('#c', 'background-color')).to.equal(token(doc, '--x3-warning-soft'));
      expect(cs('#c', 'color')).to.equal(token(doc, '--x3-fg'));
      expect(cs($('#c > svg.x3-icon'), 'color')).to.equal(token(doc, '--x3-warning-text'));
      expect(cs('#n', 'background-color'), 'neutral').to.equal(token(doc, '--x3-surface-2'));
      expect($('#n > svg.x3-icon'), 'neutral has an icon too').to.not.equal(null);
      expect($('#c').getAttribute('role'), 'no live role for a callout rendered with the page').to.equal(null);
    });

    it('the action sits beside the text when there is room, and under it when narrow', async () => {
      const wide = await frame(storage());
      const text = wide.$('#c strong').parentElement, act = wide.$('#c a');
      expect(box(act).top, 'beside').to.be.lessThan(box(text).bottom);
      expect(box(act).left).to.be.greaterThan(box(text).left);
      const narrow = await frame(storage(), {width: 390});
      const t2 = narrow.$('#c strong').parentElement, a2 = narrow.$('#c a');
      expect(box(a2).top, 'below').to.be.at.least(box(t2).bottom - 0.5);
      expect(Math.abs(box(a2).left - box(t2).left), 'aligned with the text, not the icon').to.be.lessThan(1);
    });

    it('dismiss: a form that posts works without script; the script-only button stays hidden', async () => {
      const {$, cs} = await frame(storage({dismiss: {action: '/dismiss', name: 'notice', value: 'storage'}}) + storage({id: 'd', dismiss: {}}));
      const posted = $('#c > form');
      expect(posted.method).to.equal('post');
      const b = posted.querySelector('button');
      expect(b.getAttribute('aria-label')).to.equal('Dismiss');
      expect([b.name, b.value, b.type]).to.deep.equal(['notice', 'storage', 'submit']);
      expect(cs(b, 'display')).to.not.equal('none');
      expect(box(b).right, 'at the end').to.be.greaterThan(box($('#c a')).right);
      expect($('#d > [data-x3-dismiss]').hidden, 'needs the page kit').to.equal(true);
    });

    it('right to left: the icon on the right, the dismiss on the left', async () => {
      const {$} = await frame(storage({dismiss: {action: '/x'}}), {dir: 'rtl'});
      const c = box($('#c')), icon = box($('#c > svg.x3-icon')), close = box($('#c > form'));
      expect(icon.right).to.be.closeTo(c.right - 16, 1);
      expect(close.left).to.be.lessThan(c.left + 16);
    });
  });

  describe(`${mode}: progress, spinners and meters`, () => {
    before(() => { MODE = mode; });
    after(() => { MODE = 'server'; });
    it('a progress bar is a track with the accent fill; a tone class recolours the fill', async () => {
      const {doc, $, cs} = await frame(ssr.progress({label: 'Uploading', value: 3, max: 8, text: '3 of 8 files', id: 'p'})
        + ssr.progress({label: 'Failed', value: 1, max: 2, id: 'q', tone: 'attention'}));
      const p = $('#p');
      expect(cs(p, 'appearance')).to.equal('none');
      expect(cs(p, 'block-size')).to.equal('8px');
      expect(cs(p, 'background-color')).to.equal(token(doc, '--x3-surface-3'));
      expect(cs(p, 'color'), 'the fill is currentColor').to.equal(token(doc, '--x3-accent-progress'));
      expect(cs('#q', 'color')).to.equal(token(doc, '--x3-danger-text'));
      expect(p.position).to.equal(3 / 8);
      expect(cs(p, 'animation-name')).to.equal('none');
    });

    it('indeterminate: a sweep, reversed in right-to-left text; a spinner turns', async () => {
      const ltr = await frame(ssr.progress({label: 'Preparing export', id: 'p'}) + ssr.spinner({label: 'Saving'}) + ssr.spinner());
      expect(ltr.$('#p').position, 'indeterminate').to.equal(-1);
      expect(ltr.cs('#p', 'animation-name')).to.equal('x3-sweep');
      expect(ltr.cs('#p', 'animation-direction')).to.equal('normal');
      for (const s of ltr.root.querySelectorAll('.x3-spinner')) {
        expect(ltr.cs(s, 'animation-name'), s.localName).to.equal('x3-spin');
        expect(box(s).width, s.localName).to.be.closeTo(16, 0.5);
        expect(ltr.cs(s, 'border-top-color'), 'the arc is the text colour').to.equal(ltr.cs(s, 'color'));
      }
      const rtl = await frame(ssr.progress({label: 'Preparing export', id: 'p'}), {dir: 'rtl'});
      expect(rtl.cs('#p', 'animation-direction')).to.equal('reverse');
    });

    it('reduced motion: nothing sweeps or turns; the bar is striped and both pulse', async () => {
      if (!await media({reducedMotion: 'reduce'})) return;
      const {$, cs, win} = await frame(ssr.progress({label: 'Preparing export', id: 'p'}) + ssr.spinner({label: 'Saving'}));
      expect(win.matchMedia('(prefers-reduced-motion:reduce)').matches).to.equal(true);
      expect(cs('#p', 'animation-name')).to.equal('x3-pulse');
      expect(cs('#p', 'background-image')).to.match(/^repeating-linear-gradient/);
      expect(cs($('.x3-spinner'), 'animation-name')).to.equal('x3-pulse');
      expect(cs($('.x3-spinner'), 'background-image'), 'the spinner stays a ring').to.equal('none');
    });

    it('a meter: native values, its fills from the tokens for each region, the label and value line beside it', async () => {
      const {doc, $, cs} = await frame(ssr.meter({label: 'Storage', value: 9.1, max: 10, low: 7, high: 9, optimum: 0, text: '9.1 GB of 10 GB', id: 'm'}));
      const m = $('#m');
      expect([m.value, m.max, m.low, m.high, m.optimum]).to.deep.equal([9.1, 10, 7, 9, 0]);
      expect(cs(m, 'appearance')).to.equal('none');
      expect(cs(m, 'block-size')).to.equal('8px');
      const prop = (el, p) => doc.defaultView.getComputedStyle(el).getPropertyValue(p).trim();
      for (const [v, t] of [['ok', '--x3-accent-progress'], ['high', '--x3-warning-text'], ['over', '--x3-danger-text']]) {
        expect(prop(m, `--x3-meter-${v}`), `the fill below low, between, above high (${v})`).to.equal(prop(doc.documentElement, t));
      }
      const label = $('.x3-meter > label'), value = $('#m-value');
      expect(label.textContent).to.equal('Storage');
      expect(value.textContent).to.equal('9.1 GB of 10 GB');
      expect(box(value).top, 'label and value share a line').to.be.closeTo(box(label).top, 2);
      expect(box(m).top).to.be.greaterThan(box(label).bottom - 1);
    });

    it('a segmented bar: each part its share of the total, separated, in order; the legend is its text and mirrors in RTL', async () => {
      const parts = [{label: 'Mail', value: 4.5, text: '4.5 GB'}, {label: 'Files', value: 2, text: '2 GB'}, {label: 'Photos', value: 1, text: '1 GB'}];
      const html = ssr.meter({label: 'Storage', max: 10, text: '7.5 GB of 10 GB', id: 's', parts});
      const {doc, root, $, cs} = await frame(`<div style="width:400px">${html}</div>`);
      const bar = $('.x3-segments'), segs = [...bar.children];
      expect(bar.getAttribute('aria-hidden')).to.equal('true');
      expect(segs.map(s => Math.round(box(s).width))).to.deep.equal([180, 80, 40]);
      expect(box(segs[1]).left - box(segs[0]).right).to.be.closeTo(2, 0.5);
      expect(segs.map(s => cs(s, 'background-color'))).to.deep.equal(['--x3-accent-progress', '--x3-fg-subtle', '--x3-fg'].map(t => token(doc, t)));
      const items = [...root.querySelectorAll('.x3-legend li')];
      expect(items.map(li => li.textContent)).to.deep.equal(['Mail 4.5 GB', 'Files 2 GB', 'Photos 1 GB']);
      expect(doc.defaultView.getComputedStyle(items[2], '::before').backgroundColor, 'the swatch matches its part').to.equal(cs(segs[2], 'background-color'));
      expect($('.x3-meter').getAttribute('aria-labelledby')).to.equal('s-label');
      const rtl = await frame(`<div style="width:400px">${html}</div>`, {dir: 'rtl'});
      const [first] = rtl.$('.x3-segments').children;
      expect(box(first).right, 'the first part starts at the right').to.be.closeTo(box(rtl.$('.x3-segments')).right, 0.5);
    });

    it('a value line in right-to-left text keeps its own direction ("9.1 GB" starts with the number)', async () => {
      const {$} = await frame(ssr.meter({label: 'Storage', value: 9.1, max: 10, text: '9.1 GB of 10 GB', id: 'm'}), {dir: 'rtl'});
      const line = $('#m-value'), range = line.ownerDocument.createRange();
      range.setStart(line.firstChild, 0);
      range.setEnd(line.firstChild, 1);
      expect(box(range).left - box(line).left, '"9" is at the left of its line').to.be.lessThan(2);
    });
  });

  describe(`${mode}: forced colours`, () => {
    before(() => { MODE = mode; });
    after(() => { MODE = 'server'; });
    it('badges and callouts are outlined; bars, fills, parts and the spinner use system colours', async () => {
      if (!await media({forcedColors: 'active'})) return;
      const {doc, $, cs, win} = await frame(ssr.badge('Suspended', {tone: 'attention'}) + ssr.callout({tone: 'warning', text: 'Low', id: 'c'})
        + ssr.progress({label: 'Up', value: 1, max: 2, id: 'p'}) + ssr.meter({label: 'S', value: 1, max: 2, id: 'm'})
        + ssr.meter({label: 'S', max: 2, id: 's', parts: [{label: 'a', value: 1}]}) + ssr.spinner());
      if (!win.matchMedia('(forced-colors:active)').matches) return;
      const canvasText = token(doc, '--no-such-token, CanvasText');
      expect(cs('.x3-badge', 'border-top-style')).to.equal('solid');
      expect(cs('#c', 'border-top-style')).to.equal('solid');
      for (const s of ['#p', '#m', '.x3-segments']) {
        expect(cs(s, 'forced-color-adjust'), s).to.equal('none');
        expect(cs(s, 'outline-style'), s).to.equal('solid');
        expect(cs(s, 'color'), s).to.equal(canvasText);
      }
      expect(cs($('.x3-segments > span'), 'background-color')).to.equal(canvasText);
      expect(cs('.x3-spinner', 'border-top-color')).to.equal(canvasText);
      expect(cs('.x3-spinner', 'border-right-color'), 'the track differs from the arc').to.not.equal(canvasText);
    });
  });

  describe(`${mode}: content states`, () => {
    before(() => { MODE = mode; });
    after(() => { MODE = 'server'; });
    it('a centred column: icon or spinner, title, text and actions', async () => {
      const {doc, root, $, cs} = await frame(ssr.state({busy: true, title: 'Connecting…', role: 'status'})
        + ssr.state({icon: 'warning', title: 'Open in another tab', text: 'Use it here instead?', actions: [{label: 'Use here', primary: true}]}));
      const [busy, away] = root.querySelectorAll('.x3-state');
      expect(busy.getAttribute('role')).to.equal('status');
      expect(busy.querySelector('.x3-spinner').getAttribute('aria-hidden'), 'the words say it').to.equal('true');
      expect(cs(busy, 'text-align')).to.equal('center');
      const btn = away.querySelector('button.x3-primary');
      expect(btn.textContent).to.equal('Use here');
      const mid = el => box(el).left + box(el).width / 2;
      expect(mid(btn)).to.be.closeTo(mid(away), 1);
      expect(cs($('.x3-state > strong'), 'color')).to.equal(token(doc, '--x3-fg'));
    });
  });
}

describe('status pieces with script', () => {
  it('the page kit shows a script-only dismiss; it removes the callout and fires x3-dismiss with its id', async () => {
    const {doc, win, $} = await frame(ssr.callout({tone: 'info', text: 'New: export to PDF', id: 'news', dismiss: {}}));
    const k = page(doc);
    kits.push(k);
    const b = $('[data-x3-dismiss]');
    expect(b.hidden).to.equal(false);
    let got = null;
    doc.addEventListener('x3-dismiss', e => { got = e.detail; });
    b.click();
    expect(got).to.deep.equal({id: 'news'});
    expect($('#news')).to.equal(null);
    expect(win.document).to.equal(doc);
  });

  it('a badge and a meter in a shadow root that adopts statusSheet(root)', async () => {
    const ui = install(document), st = installStatus(ui), host = document.createElement('div'), root = host.attachShadow({mode: 'open'});
    kits.push(st);
    root.adoptedStyleSheets = [statusSheet(root)];
    root.innerHTML = ssr.badge('Active', {tone: 'success'}) + ssr.meter({label: 'Seats', value: 3, max: 10, id: 'm'});
    document.body.append(host);
    try {
      const cs = (s, p) => getComputedStyle(root.querySelector(s)).getPropertyValue(p);
      expect(cs('.x3-badge', 'background-color')).to.equal(token(document, '--x3-success-soft'));
      expect(cs('meter', 'appearance')).to.equal('none');
      expect(cs('.x3-meter', 'display')).to.equal('grid');
    } finally { host.remove(); }
  });

  it('progress and meter values are announced: named by the label, the value line as the description', async () => {
    const host = document.createElement('div');
    host.innerHTML = ssr.meter({label: 'Storage', value: 9.1, max: 10, text: '9.1 GB of 10 GB', id: 'ax-m'})
      + ssr.progress({label: 'Uploading', value: 3, max: 8, text: '3 of 8 files', id: 'ax-p'}) + ssr.spinner({label: 'Saving'});
    host.querySelector('.x3-spinner').id = 'ax-s';
    document.body.append(host);
    try {
      const m = document.getElementById('ax-m'), p = document.getElementById('ax-p');
      expect(m.labels[0].textContent).to.equal('Storage');
      expect(document.getElementById(m.getAttribute('aria-describedby')).textContent).to.equal('9.1 GB of 10 GB');
      expect(p.labels[0].textContent).to.equal('Uploading');
      expect(document.getElementById(p.getAttribute('aria-describedby')).textContent).to.equal('3 of 8 files');
      const ax = await executeServerCommand('ax', {selector: '#ax-m'});
      if (!ax) return; // the accessibility tree is read in Chromium only
      expect(ax).to.include({role: 'meter', name: 'Storage', description: '9.1 GB of 10 GB', min: 0, max: 10});
      expect(ax.value).to.be.closeTo(9.1, 1e-6);
      expect(await executeServerCommand('ax', {selector: '#ax-p'})).to.include({role: 'progressbar', name: 'Uploading', description: '3 of 8 files', value: 3, max: 8});
      expect(await executeServerCommand('ax', {selector: '#ax-s'})).to.include({role: 'progressbar', name: 'Saving'});
    } finally { host.remove(); }
  });

  it('a connection state\'s action runs its command; the same action as a toast runs from the keyboard', async () => {
    const ui = install(document);
    let took = 0;
    const off = ui.commands.register({name: 'st.useHere', label: 'Use here', run: () => { took++; }});
    const host = document.createElement('div');
    host.innerHTML = ssr.state({icon: 'warning', title: 'Open in another tab', actions: [{label: 'Use here', primary: true, attrs: {'data-command': 'st.useHere'}}]});
    document.body.append(host);
    const toaster = installToast(ui);
    try {
      host.querySelector('button').click();
      expect(took, 'through the command').to.equal(1);
      const before = document.createElement('button');
      document.body.append(before);
      before.focus();
      toaster.show('Playing in another tab', {timeout: 0, action: {label: 'Use here', run: () => ui.commands.invoke('st.useHere')}});
      await until(() => toaster.region?.shadowRoot.querySelector('.t button'));
      await sendKeys({press: 'F6'});
      expect(await until(() => toaster.region.shadowRoot.activeElement?.textContent === 'Use here'), 'F6 reaches the action').to.equal(true);
      await sendKeys({press: 'Enter'});
      expect(await until(() => took === 2), 'the toast action ran it').to.equal(true);
      expect(await until(() => document.activeElement === before), 'focus goes back').to.equal(true);
      before.remove();
    } finally { toaster.clear(); host.remove(); off(); }
  });
});

describe('P5.109: the status sheet is opt-in; its colours are the theme\'s', () => {
  const PIECES = ssr.badge('Past due', {tone: 'warning'}) + ssr.meter({label: 'Seats', value: 3, max: 10, id: 'm'}) + ssr.spinner();
  const tokensResolve = doc => {
    const root = doc.defaultView.getComputedStyle(doc.documentElement);
    for (const t of ['info', 'success', 'warning', 'danger'].flatMap(n => [`--x3-${n}-soft`, `--x3-${n}-text`]).concat(['--x3-meter-ok', '--x3-meter-high', '--x3-meter-over'])) {
      expect(root.getPropertyValue(t).trim(), t).to.not.equal('');
    }
    expect(token(doc, '--x3-meter-high'), 'near the limit: the warning text colour').to.equal(token(doc, '--x3-warning-text'));
    expect(token(doc, '--x3-meter-over'), 'at the limit: the attention (danger) text colour').to.equal(token(doc, '--x3-danger-text'));
    expect(token(doc, '--x3-meter-ok')).to.equal(token(doc, '--x3-accent-progress'));
    expect(token(doc, '--x3-warning-soft')).to.not.equal(token(doc, '--x3-surface-2'));
  };

  it('with no status entry installed, core has no .x3-badge rule, but the tokens resolve', async () => {
    const {doc, ui, $, cs} = await frame(PIECES, {mode: 'installed', status: false});
    expect(selectors(doc.adoptedStyleSheets).filter(s => /x3-(badge|callout|meter|spinner|tone-warning)|meter|progress/.test(s)), 'no status rule in the document').to.deep.equal([]);
    expect(selectors(x3css.SHEETS.map(s => s(doc))).filter(s => /x3-badge/.test(s)), 'nor in any of core\'s sheets').to.deep.equal([]);
    expect(cs('.x3-badge', 'display'), 'an unstyled span').to.equal('inline');
    expect(cs('.x3-meter', 'display')).to.equal('block');
    tokensResolve(doc);
    const server = await frame(PIECES, {mode: 'server', status: false});
    expect(server.cs('.x3-badge', 'display'), 'ssr.head() alone has no status sheet').to.equal('inline');
    tokensResolve(server.doc);
  });

  it('install(ui) adopts the sheet into the document only (no shared list grows); dispose takes it out', async () => {
    const {doc, ui, cs, $} = await frame(PIECES, {mode: 'installed', status: false});
    const st = installStatus(ui);
    expect(installStatus(ui), 'one per ui').to.equal(st);
    expect(doc.adoptedStyleSheets).to.include(statusSheet(doc));
    expect(st, 'no css field').to.not.have.property('css');
    expect(cs('.x3-badge', 'display')).to.equal('inline-flex');
    expect(cs('.x3-badge', 'background-color')).to.equal(token(doc, '--x3-warning-soft'));
    expect(cs('meter', 'appearance')).to.equal('none');
    // a shadow root has none of it until it adopts the sheet itself
    const host = doc.createElement('div'), root = host.attachShadow({mode: 'open'});
    root.adoptedStyleSheets = [x3css.norm(root)];
    root.innerHTML = PIECES;
    doc.body.append(host);
    expect(doc.defaultView.getComputedStyle(root.querySelector('.x3-badge')).display, 'not adopted').to.equal('inline');
    root.adoptedStyleSheets = [x3css.norm(root), statusSheet(root)];
    expect(doc.defaultView.getComputedStyle(root.querySelector('.x3-badge')).display).to.equal('inline-flex');
    st.dispose();
    expect(doc.adoptedStyleSheets).to.not.include(statusSheet(doc));
    expect(cs($('.x3-badge'), 'display')).to.equal('inline');
    expect(installStatus(ui), 'a new one after dispose').to.not.equal(st);
  });

  it('a server-rendered page with the status sheet works with no script; a shadow root on it adopts statusSheet(root)', async () => {
    const {doc, win, cs} = await frame(PIECES + ssr.callout({tone: 'info', text: 'New', id: 'n', dismiss: {}}));
    expect(doc.querySelectorAll('script').length).to.equal(0);
    expect(doc.querySelectorAll('style[data-x3]').length, 'one x3 style').to.equal(1);
    expect(cs('.x3-badge', 'display')).to.equal('inline-flex');
    expect(cs('.x3-spinner', 'animation-name')).to.equal('x3-spin');
    const k = page(doc);
    kits.push(k);
    // a shadow root there adopts the status sheet itself
    const host = doc.createElement('div'), root = host.attachShadow({mode: 'open'});
    root.adoptedStyleSheets = [x3css.norm(root), statusSheet(root)];
    root.innerHTML = PIECES;
    doc.body.append(host);
    expect(win.getComputedStyle(root.querySelector('.x3-badge')).backgroundColor, 'in the shadow root').to.equal(token(doc, '--x3-warning-soft'));
    expect(win.getComputedStyle(root.querySelector('.x3-spinner')).animationName, 'its keyframes too').to.equal('x3-spin');
  });

  // a quota: optimum 0, low where it is worth a look, high just under the limit (the card's recipe)
  const quota = value => ssr.meter({label: 'Monthly sends', value, max: 10000, low: 8000, high: 9999, optimum: 0, id: `q${value}`,
    text: value >= 10000 ? 'Limit reached: 10,000 of 10,000' : `${value.toLocaleString('en')} of 10,000`});
  const QUOTA = `<div style="width:400px;padding:8px">${quota(5000)}${quota(9600)}${quota(10000)}</div>`;

  for (const mode of MODES) {
    it(`${mode}: a meter at 96% of its limit is amber, at 100% red, below low the accent`, async () => {
      const {doc, $} = await frame(QUOTA, {mode});
      const [ok, high, over] = ['#q5000', '#q9600', '#q10000'].map(s => $(s));
      expect([ok.value, high.value, over.value]).to.deep.equal([5000, 9600, 10000]);
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      const want = t => rgb(doc, token(doc, t));
      const at = async (el, t, x = 0.25) => { const got = await pixel(el, x); expect(near(got, want(t)), `${el.id}: ${got} is ${t} ${want(t)}`).to.equal(true); };
      await at(ok, '--x3-accent-progress');
      await at(high, '--x3-warning-text');
      await at(over, '--x3-danger-text');
      await at(over, '--x3-danger-text', 0.98);
      expect(near(want('--x3-warning-text'), want('--x3-danger-text'), 20), 'amber and red differ').to.equal(false);
    });
  }

  it('forced colours: both draw in the system text colour and stay distinguishable by their words', async () => {
    if (!await media({forcedColors: 'active'})) return;
    const {doc, win, $, cs} = await frame(QUOTA + ssr.progress({label: 'Preparing archive', id: 'arc'}));
    if (!win.matchMedia('(forced-colors:active)').matches) return;
    expect(cs('#arc', 'background-image'), 'an indeterminate bar keeps its drawn fill').to.match(/gradient/);
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    const text = rgb(doc, token(doc, '--no-such-token, CanvasText'));
    for (const s of ['#q9600', '#q10000']) expect(near(await pixel($(s), 0.25), text), s).to.equal(true);
    const words = s => doc.getElementById($(s).getAttribute('aria-describedby')).textContent;
    expect(words('#q9600')).to.equal('9,600 of 10,000');
    expect(words('#q10000')).to.equal('Limit reached: 10,000 of 10,000');
    for (const t of ['--x3-meter-high', '--x3-meter-over', '--x3-warning-text', '--x3-danger-soft']) {
      expect(win.getComputedStyle(doc.documentElement).getPropertyValue(t).trim(), `${t} is a system colour`).to.match(/^Canvas(Text)?$/);
    }
  });

  it('the plan-and-usage demo: Monthly sends, 9,600 of 10,000, is amber; Seats, 7 of 10, the accent', async () => {
    const host = document.createElement('div'), ac = new AbortController();
    host.style.cssText = 'position:fixed;left:0;top:0;width:600px;background:Canvas';
    document.body.append(host);
    const panels = [];
    statusDemo({panel: (name, fn) => panels.push(fn)});
    panels[0](host, ac.signal);
    try {
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      const sends = host.querySelector('#sends'), seats = host.querySelector('#seats');
      expect(sends.labels[0].textContent).to.equal('Monthly sends');
      expect(document.getElementById(sends.getAttribute('aria-describedby')).textContent).to.equal('9,600 of 10,000');
      const want = t => rgb(document, token(document, t));
      expect(near(await pixel(sends, 0.25), want('--x3-warning-text')), 'sends: amber').to.equal(true);
      expect(near(await pixel(seats, 0.25), want('--x3-accent-progress')), 'seats: the accent').to.equal(true);
    } finally { ac.abort(); host.remove(); }
  });
});
