// P5.107: status pieces. Badges, callouts, progress bars and spinners, meters (with a segmented usage bar) and the
// content state, as server-rendered markup styled by the base sheet with no script; then the page kit's dismiss, the
// accessible values, and a connection state's action through a command and a toast.
import {expect} from 'chai';
import {executeServerCommand, sendKeys} from '@web/test-runner-commands';
import {ssr} from '../../src/ssr/index.js';
import {page} from '../../src/page/index.js';
import {install} from '../../src/core/install.js';
import {install as installToast} from '../../src/compositions/toast/index.js';

const frames = [];
/** A server-rendered page in an iframe: ssr.head() and `body`, with no x3 script. */
async function frame(body = '', {width = 900, dir = 'ltr'} = {}) {
  const f = document.createElement('iframe');
  f.style.cssText = `position:fixed;left:0;top:0;width:${width}px;height:700px;border:0`;
  f.srcdoc = `<!doctype html><html lang="en" dir="${dir}"><head>${ssr.head()}</head><body>${body}</body></html>`;
  const loaded = new Promise(r => f.addEventListener('load', r, {once: true}));
  document.body.append(f);
  frames.push(f);
  await loaded;
  const doc = f.contentDocument, win = f.contentWindow;
  return {f, doc, win, $: s => doc.querySelector(s), cs: (el, p) => win.getComputedStyle(typeof el === 'string' ? doc.querySelector(el) : el).getPropertyValue(p)};
}
const kits = [];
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

const TONES = {info: 'info', success: 'success', warning: 'warning', attention: 'danger'};

describe('no script: badges', () => {
  it('every tone is a soft ground with its own text colour; neutral is the quiet grey', async () => {
    const {doc, $, cs} = await frame(ssr.badge('Trial', {}) + Object.keys(TONES).map(t => ssr.badge(t, {tone: t})).join(''));
    expect(doc.querySelectorAll('script').length, 'no script on the page').to.equal(0);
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

describe('no script: callouts', () => {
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

describe('no script: progress, spinners and meters', () => {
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
    for (const s of ltr.doc.querySelectorAll('.x3-spinner')) {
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
    const {doc, $, cs} = await frame(`<div style="width:400px">${html}</div>`);
    const bar = $('.x3-segments'), segs = [...bar.children];
    expect(bar.getAttribute('aria-hidden')).to.equal('true');
    expect(segs.map(s => Math.round(box(s).width))).to.deep.equal([180, 80, 40]);
    expect(box(segs[1]).left - box(segs[0]).right).to.be.closeTo(2, 0.5);
    expect(segs.map(s => cs(s, 'background-color'))).to.deep.equal(['--x3-accent-progress', '--x3-fg-subtle', '--x3-fg'].map(t => token(doc, t)));
    const items = [...doc.querySelectorAll('.x3-legend li')];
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

describe('no script: forced colours', () => {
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

describe('no script: content states', () => {
  it('a centred column: icon or spinner, title, text and actions', async () => {
    const {doc, $, cs} = await frame(ssr.state({busy: true, title: 'Connecting…', role: 'status'})
      + ssr.state({icon: 'warning', title: 'Open in another tab', text: 'Use it here instead?', actions: [{label: 'Use here', primary: true}]}));
    const [busy, away] = doc.querySelectorAll('.x3-state');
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

  it('a badge and a meter in a shadow root that adopts ui.css.shadow', async () => {
    const ui = install(document), host = document.createElement('div'), root = host.attachShadow({mode: 'open'});
    root.adoptedStyleSheets = ui.css.shadow;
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
