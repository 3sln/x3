// P5.103: server-rendered pages. The no-script controls (the SSR stylesheet in a page with no x3 script), the page kit
// (@3sln/x3/page) on server-rendered menus, notices, dialogs, Copy and steppers, and island icons from the server's data.
import {expect} from 'chai';
import {executeServerCommand, sendKeys} from '@web/test-runner-commands';
import {ssr} from '../../src/ssr/index.js';
import {page} from '../../src/page/index.js';
import {install} from '../../src/core/install.js';
import {registerSet} from '../../src/core/icons-registry.js';

const frames = [];
/** A server-rendered page in an iframe: ssr.head() and `body`, with no x3 script unless a test adds it. */
async function frame(body = '', {width = 900, dir = 'ltr', scheme = '', theme} = {}) {
  const f = document.createElement('iframe');
  f.style.cssText = `position:fixed;left:0;top:0;width:${width}px;height:700px;border:0`;
  f.srcdoc = `<!doctype html><html lang="en" dir="${dir}"${scheme ? ` style="color-scheme:${scheme}"` : ''}><head>${ssr.head({theme})}</head><body>${body}</body></html>`;
  const loaded = new Promise(r => f.addEventListener('load', r, {once: true}));
  document.body.append(f);
  frames.push(f);
  await loaded;
  const doc = f.contentDocument, win = f.contentWindow;
  return {f, doc, win, cs: (el, p, pseudo) => win.getComputedStyle(typeof el === 'string' ? doc.querySelector(el) : el, pseudo).getPropertyValue(p)};
}
const kits = [];
const kit = (doc, o) => { const k = page(doc, o); kits.push(k); return k; };
afterEach(async () => {
  while (kits.length) kits.pop().dispose();
  while (frames.length) frames.pop().remove();
  try { await executeServerCommand('media', {forcedColors: 'none'}); } catch { /* not available */ }
});
const frameTick = win => new Promise(r => win.requestAnimationFrame(() => win.requestAnimationFrame(r)));
const until = async (fn, ms = 1500) => { const t = performance.now(); while (performance.now() - t < ms) { if (fn()) return true; await new Promise(r => setTimeout(r, 20)); } return !!fn(); };
/** The computed colour a token resolves to in `doc`. */
const token = (doc, name) => { const p = doc.createElement('i'); p.style.color = `var(${name})`; doc.body.append(p); const c = doc.defaultView.getComputedStyle(p).color; p.remove(); return c; };

const controls = () => ssr.choices({name: 'plan', legend: 'Plan', value: 'pro', options: ['free', 'pro']})
  + ssr.choices({name: 'notify', legend: 'Notify me', multiple: true, value: ['mail'], options: ['mail', 'sms'], error: 'Choose one'})
  + ssr.choices({name: 'sync', legend: 'Sync', multiple: true, switch: true, value: ['on'], options: [{value: 'on', label: 'Sync notes'}]})
  + ssr.select({name: 'size', label: 'Size', options: ['s', 'm'], value: 'm'})
  + ssr.select({name: 'off', label: 'Off', options: ['a'], disabled: true})
  + ssr.textarea({name: 'note', label: 'Note', error: 'Too long'})
  + ssr.stepper({name: 'seats', label: 'Seats', value: 2, min: 1, max: 3})
  + ssr.secret('RC-1234', {label: 'Recovery code', id: 'rc'})
  + '<details id="more"><summary>More</summary><p>Hidden part</p></details><details id="open" open><summary>Open</summary><p>Shown</p></details>';

describe('no script: server-rendered form controls', () => {
  it('checkboxes and radios take the control size in a label row of the hit height', async () => {
    const {doc, cs} = await frame(controls());
    const box = doc.querySelector('[name=notify]'), radio = doc.querySelector('[name=plan]');
    for (const el of [box, radio]) {
      expect(cs(el, 'inline-size'), el.type).to.equal('18px');
      expect(cs(el, 'block-size'), el.type).to.equal('18px');
      expect(cs(el.parentElement, 'display'), 'its label (a grid item in the fieldset)').to.match(/^(inline-)?flex$/);
      expect(parseFloat(cs(el.parentElement, 'min-block-size')), 'the hit height').to.be.at.least(24);
    }
    expect(cs(box, 'accent-color'), 'the accent').to.equal(token(doc, '--x3-accent-graphic'));
  });

  it('a switch is a track; an invalid box rings in the danger colour; a disabled select dims', async () => {
    const {doc, cs} = await frame(controls());
    const sw = doc.querySelector('[role=switch]');
    expect(cs(sw, 'inline-size')).to.equal('44px');
    expect(cs(sw, 'appearance')).to.equal('none');
    const bad = doc.querySelector('[name=notify]');
    bad.setAttribute('aria-invalid', 'true');
    expect(cs(bad, 'outline-style')).to.equal('solid');
    expect(cs(bad, 'outline-color')).to.equal(token(doc, '--x3-danger'));
    doc.querySelector('#note').setAttribute('aria-invalid', 'true');
    expect(cs('#note', 'border-top-color')).to.equal(token(doc, '--x3-danger'));
    expect(cs('#note-error', 'color'), 'the error line').to.equal(token(doc, '--x3-danger-text'));
    expect(cs('#off', 'opacity')).to.equal('0.45');
  });

  it('fieldsets lay out their rows, legends are labels, fields stack label, control and lines', async () => {
    const {doc, cs} = await frame(controls());
    expect(cs('fieldset', 'display')).to.equal('grid');
    expect(cs('legend', 'font-weight')).to.equal('600');
    expect(cs('.x3-field:has(#size)', 'display')).to.equal('grid');
    expect(cs('label[for=size]', 'font-weight')).to.equal('600');
    expect(cs(doc.querySelector('.x3-choices label'), 'font-weight'), 'a choice row').to.equal('400');
  });

  it('details: the summary row carries a chevron that turns when open, and mirrors in RTL', async () => {
    const {cs} = await frame(controls());
    expect(cs('#more>summary', 'display')).to.equal('flex');
    expect(cs('#more>summary', 'rotate', '::before')).to.equal('-45deg');
    expect(cs('#open>summary', 'rotate', '::before')).to.equal('45deg');
    const rtl = await frame(controls(), {dir: 'rtl'});
    expect(rtl.cs('#more>summary', 'rotate', '::before')).to.equal('135deg');
  });

  it('a select draws its own chevron, at the inline end in either direction, and is native in forced colours', async () => {
    const {cs} = await frame(controls());
    expect(cs('#size', 'appearance')).to.equal('none');
    expect(cs('#size', 'background-image')).to.match(/linear-gradient/);
    expect(cs('#size', 'background-position')).to.match(/^calc\(100% - 18px\).*, calc\(100% - 12px\)/);
    const rtl = await frame(controls(), {dir: 'rtl'});
    expect(rtl.cs('#size', 'background-position')).to.match(/^12px .*, 18px /);
    const on = await executeServerCommand('media', {forcedColors: 'active'}).then(() => matchMedia('(forced-colors:active)').matches, () => false);
    if (!on) return; // the engine cannot emulate forced colours
    const fc = await frame(controls());
    expect(fc.cs('#size', 'appearance')).to.equal('auto');
    expect(fc.cs('#size', 'background-image')).to.equal('none');
  });

  it('light and dark: the controls follow the scheme', async () => {
    const light = await frame(controls(), {scheme: 'light'}), dark = await frame(controls(), {scheme: 'dark'});
    expect(light.cs('#size', 'background-color')).to.not.equal(dark.cs('#size', 'background-color'));
    expect(light.cs('legend', 'color')).to.not.equal(dark.cs('legend', 'color'));
  });

  it('the keyboard focus ring shows on a checkbox and a summary', async () => {
    const {doc, cs, f} = await frame('<button id="a">a</button><label><input type="checkbox" id="c"> Remember</label><details><summary id="s">More</summary></details>');
    f.focus();
    doc.querySelector('#a').focus();
    await sendKeys({press: 'Tab'});
    expect(doc.activeElement.id).to.equal('c');
    expect(cs('#c', 'outline-style')).to.equal('solid');
    await sendKeys({press: 'Tab'});
    expect(doc.activeElement.id).to.equal('s');
    expect(cs('#s', 'outline-style')).to.equal('solid');
  });

  it('parts only script can drive stay hidden: the stepper buttons and Copy', async () => {
    const {doc, cs} = await frame(controls());
    for (const b of doc.querySelectorAll('[data-x3-step],[data-x3-copy]')) expect(cs(b, 'display'), b.outerHTML).to.equal('none');
    expect(cs('#rc', 'font-family')).to.match(/mono/i);
    expect(doc.querySelector('#rc').readOnly).to.equal(true);
  });

  it('a server-rendered <x3-menu popover> opens from its invoker as a native popover with the float surface', async () => {
    const {doc, cs, win} = await frame('<button popovertarget="m">Account</button><x3-menu id="m" popover><a href="#s">Settings</a><button>Sign out</button></x3-menu>');
    doc.querySelector('button').click();
    expect(doc.querySelector('#m').matches(':popover-open')).to.equal(true);
    expect(cs('#m', 'background-color')).to.equal(token(doc, '--x3-surface-float'));
    expect(parseFloat(cs('#m', 'border-top-left-radius'))).to.be.above(0);
    expect(cs(doc.querySelector('#m>button'), 'display'), 'an item row').to.equal('flex');
    expect(win.customElements.get('x3-menu'), 'no script ran').to.equal(undefined);
  });

  it('hover shows on a server-rendered button and an open menu row, with no script (every engine, style queries or not)', async () => {
    const {doc, cs, f} = await frame('<button class="x3-secondary" id="b" style="margin:40px">Save</button><button popovertarget="m" id="t">Menu</button>'
      + '<x3-menu id="m" popover><button id="row">Profile</button></x3-menu>');
    const mouse = (x, y) => executeServerCommand('mouse', {type: 'move', x, y});
    const at = el => { const r = el.getBoundingClientRect(), o = f.getBoundingClientRect(); return [o.left + r.left + r.width / 2, o.top + r.top + r.height / 2]; };
    const b = doc.querySelector('#b');
    await mouse(1, 690);
    const before = cs(b, 'background-image');
    await mouse(...at(b));
    await until(() => b.matches(':hover'));
    expect(b.matches(':hover'), 'the pointer is on it').to.equal(true);
    expect(cs(b, 'background-image'), 'the hover tint').to.not.equal(before);
    expect(cs(b, 'background-image')).to.match(/gradient/);
    doc.querySelector('#t').click();
    const row = doc.querySelector('#row'), idle = cs(row, 'background-color');
    await mouse(...at(row));
    await until(() => row.matches(':hover'));
    expect(cs(row, 'background-color'), 'the row hover').to.not.equal(idle);
  });

  it('touch mode on a served page (the root attribute install sets) turns the hover tint off', async () => {
    const {doc, cs, f} = await frame('<button class="x3-secondary" id="b" style="margin:40px">Save</button>');
    doc.documentElement.setAttribute('data-x3-input', 'touch');
    const b = doc.querySelector('#b'), r = b.getBoundingClientRect(), o = f.getBoundingClientRect();
    await executeServerCommand('mouse', {type: 'move', x: 1, y: 690});
    const before = cs(b, 'background-image');
    await executeServerCommand('mouse', {type: 'move', x: o.left + r.left + r.width / 2, y: o.top + r.top + r.height / 2});
    await until(() => b.matches(':hover'));
    expect(b.matches(':hover')).to.equal(true);
    expect(cs(b, 'background-image')).to.equal(before);
  });

  it('the theme travels in the same style: styleText({theme})', async () => {
    const {doc} = await frame('', {theme: {seeds: {bg: '#ffffff', accent: '#c8581f'}}});
    const plain = await frame('');
    expect(token(doc, '--x3-accent')).to.not.equal(token(plain.doc, '--x3-accent'));
  });
});

describe('the page kit', () => {
  it('server-rendered menus upgrade: keyboard, focus and light dismiss without the registries', async () => {
    const {doc, win, f} = await frame('<button id="t" popovertarget="m">Account</button><x3-menu id="m"><button>Profile</button><button>Sign out</button></x3-menu>');
    const {ui} = kit(doc);
    expect(ui.commands, 'no registries').to.equal(undefined);
    expect(win.customElements.get('x3-menu')).to.be.a('function');
    const m = doc.querySelector('#m'), t = doc.querySelector('#t');
    expect(m.shadowRoot.adoptedStyleSheets.length, 'the shadow root has sheets from the served style').to.be.at.least(3);
    expect([...m.shadowRoot.adoptedStyleSheets[1].cssRules].some(r => r.name === 'x3.base')).to.equal(true);
    f.focus();
    t.focus();
    t.click();
    await until(() => m.open && doc.activeElement === m.items[0]);
    expect(doc.activeElement.textContent).to.equal('Profile');
    m.dispatchEvent(new win.KeyboardEvent('keydown', {key: 'ArrowDown', bubbles: true}));
    expect(doc.activeElement.textContent).to.equal('Sign out');
    doc.activeElement.dispatchEvent(new win.KeyboardEvent('keydown', {key: 'Escape', bubbles: true, cancelable: true}));
    await until(() => !m.open && doc.activeElement === t);
    expect(m.open).to.equal(false);
    expect(doc.activeElement.id, 'focus back on the trigger').to.equal('t');
  });

  it('a server notice becomes a toast with its action; the line itself is hidden', async () => {
    const {doc} = await frame(ssr.toast('Signed out', {action: {label: 'Undo', href: '#undo'}}));
    let followed = 0;
    doc.querySelector('[data-x3-toast] a').addEventListener('click', e => { followed++; e.preventDefault(); });
    const {toast} = kit(doc);
    const line = doc.querySelector('[data-x3-toast]');
    expect(line.hidden).to.equal(true);
    await until(() => toast.region?.shadowRoot.querySelector('.t .msg')?.textContent);
    const t = toast.region.shadowRoot.querySelector('.t');
    expect(t.querySelector('.msg').textContent).to.equal('Signed out');
    const act = t.querySelector('button');
    expect(act.textContent).to.equal('Undo');
    act.click();
    expect(followed, 'the action follows the server\'s link').to.equal(1);
  });

  it('F6 reaches the toast action with no command registry', async () => {
    const {doc, f} = await frame(ssr.toast('Saved', {action: {label: 'View', href: '#v'}}) + '<button id="b">b</button>');
    const {toast} = kit(doc);
    await until(() => toast.region?.shadowRoot.querySelector('.t button'));
    f.focus();
    doc.querySelector('#b').focus();
    await sendKeys({press: 'F6'});
    expect(toast.region.shadowRoot.activeElement?.textContent).to.equal('View');
  });

  it('a dialog invoker opens a sheet on a phone, with its grip', async () => {
    const {doc} = await frame('<button id="o" commandfor="d" command="show-modal">Recover</button><dialog id="d"><h2>Recovery</h2><button commandfor="d" command="close" id="c">Done</button></dialog>', {width: 390});
    kit(doc);
    doc.querySelector('#o').click();
    const d = doc.querySelector('#d');
    expect(d.open).to.equal(true);
    expect(d.dataset.presentation).to.equal('sheet');
    expect(d.querySelector(':scope>.x3-grip')).to.not.equal(null);
    doc.querySelector('#c').click();
    expect(d.open).to.equal(false);
  });

  it('Copy appears where the clipboard can be written and copies the secret; it stays hidden where it cannot', async () => {
    const a = await frame(ssr.secret('RC-1234', {label: 'Recovery code', id: 'rc', copied: 'Code copied'}));
    let copied = null;
    Object.defineProperty(a.win.navigator, 'clipboard', {configurable: true, value: {writeText: async t => { copied = t; }}});
    const {toast} = kit(a.doc);
    const b = a.doc.querySelector('[data-x3-copy]');
    expect(b.hidden).to.equal(false);
    b.click();
    await until(() => copied && toast.region?.shadowRoot.querySelector('.t .msg')?.textContent);
    expect(copied).to.equal('RC-1234');
    expect(toast.region.shadowRoot.querySelector('.t .msg').textContent).to.equal('Code copied');
    const n = await frame(ssr.secret('x', {label: 'Code', id: 'rc'}));
    Object.defineProperty(n.win.navigator, 'clipboard', {configurable: true, value: undefined});
    kit(n.doc);
    expect(n.doc.querySelector('[data-x3-copy]').hidden).to.equal(true);
  });

  it('stepper buttons appear and step the number, firing input and change', async () => {
    const {doc, cs} = await frame(ssr.stepper({name: 'seats', label: 'Seats', value: 2, min: 1, max: 3}));
    kit(doc);
    const [dec, inc] = doc.querySelectorAll('[data-x3-step]'), input = doc.querySelector('#seats');
    expect(dec.hidden || inc.hidden).to.equal(false);
    expect(cs(input, 'appearance'), 'no native spinner beside the buttons').to.equal('textfield');
    const seen = [];
    for (const t of ['input', 'change']) input.addEventListener(t, () => seen.push(t));
    inc.click();
    expect(input.value).to.equal('3');
    inc.click();
    expect(input.value, 'clamped at max').to.equal('3');
    dec.click();
    expect(input.value).to.equal('2');
    expect(seen.slice(0, 2)).to.deep.equal(['input', 'change']);
  });

  it('a later install() adds the registries to the same ui; page() twice returns the same kit', async () => {
    const {doc} = await frame('');
    const k = kit(doc, {dev: true});
    expect(k.ui.dev, 'dev reaches the kit\'s ui').to.equal(true);
    expect(k.ui.gesture, 'install() adds gesture').to.equal(undefined);
    expect(page(doc)).to.equal(k);
    const ui = install(doc);
    expect(ui).to.equal(k.ui);
    expect(typeof ui.commands.register).to.equal('function');
    expect(typeof ui.flags.define).to.equal('function');
    expect(doc.defaultView.customElements.get('x3-command')).to.be.a('function');
    expect(doc.defaultView.customElements.get('x3-icon'), 'and the icons').to.be.a('function');
    expect(typeof ui.openMenu, 'and the menu services').to.equal('function');
    expect(ui.tooltips, 'and tooltips').to.exist;
    expect(ui.gesture).to.exist;
  });
});

describe('island icons from the server', () => {
  let loads = 0;
  before(() => {
    registerSet('t-island', {glyphs: {}, shards: {s: {keys: ['wave', 'tide'], load: () => { loads++; return {wave: 'M9 9', tide: 'M8 8'}; }}},
      catalogue: {ripple: () => { loads++; return 'M7 7'; }}});
  });

  it('an island\'s <x3-icon> draws the glyph the server sent, with no shard load', async () => {
    const data = '<script type="application/json" data-x3-icons>{"t-island":{"glyphs":{"wave":{"nodes":[["path",{"d":"M1 1"}]]}},"pins":{"ripple":{"nodes":[["path",{"d":"M2 2"}]]}}}}</script>';
    const {doc, win} = await frame(`${data}<div style="--x3-icons:t-island"><x3-icon key="wave"></x3-icon><x3-icon key="t-island:ripple"></x3-icon></div>`);
    kit(doc);
    install(doc); // the island's script: it takes over the kit's ui and defines <x3-icon>
    const [wave, ripple] = doc.querySelectorAll('x3-icon');
    await until(() => wave.shadowRoot?.querySelector('path') && ripple.shadowRoot?.querySelector('path'));
    await frameTick(win);
    expect(wave.shadowRoot.querySelector('path').getAttribute('d')).to.equal('M1 1');
    expect(ripple.shadowRoot.querySelector('path').getAttribute('d')).to.equal('M2 2');
    expect(loads, 'no shard or pin loaded').to.equal(0);
  });

  it('a set registered after the data arrived takes it too', async () => {
    const data = '<script type="application/json" data-x3-icons>{"t-late":{"glyphs":{"gust":{"nodes":[["path",{"d":"M3 3"}]]}}}}</script>';
    const {doc} = await frame(`${data}<div style="--x3-icons:t-late"><x3-icon key="gust"></x3-icon></div>`);
    install(doc);
    let late = 0;
    registerSet('t-late', {shards: {s: {keys: ['gust'], load: () => { late++; return {gust: 'M4 4'}; }}}});
    const el = doc.querySelector('x3-icon');
    await until(() => el.shadowRoot?.querySelector('path'));
    expect(el.shadowRoot.querySelector('path').getAttribute('d')).to.equal('M3 3');
    expect(late).to.equal(0);
  });
});
