// P5.112: the classic shell (@3sln/x3/shell). Its layout by its own width (a 390 px, an 800 px and a 1,100 px shell in one
// window), destinations from `ui.commands`, page actions that move between the nook and the header's "⋯" as the frame's
// mode changes and go with the page, keys and focus return, right-to-left, the sheets a root adopts, in-page tabs, and the
// server's markup with no script. Pages are iframes at the window's top-left.
import {expect} from 'chai';
import {sendKeys} from '@web/test-runner-commands';
import {install} from '../../src/core/install.js';
import {install as installShell, tabs, shell as shellSheet} from '../../src/compositions/shell/index.js';
import {install as installNook} from '../../src/compositions/nook/index.js';
import {norm} from '../../src/core/sheets.js';
import {ssr} from '../../src/ssr/index.js';
import {cell} from '../../src/internal/cells.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (fn, ms = 2500) => { const t = performance.now(); while (!fn() && performance.now() - t < ms) await sleep(15); return !!fn(); };

const made = [];
afterEach(async () => { for (const f of made.splice(0).reverse()) { try { await f(); } catch { /* gone */ } } });

/** A page in an iframe (`width` px wide), installed unless `script` is false; `html` is its body. */
async function page({html = '', width = 1200, height = 700, dir, head = '', script = true, app = 'shell-test'} = {}) {
  const fr = document.createElement('iframe');
  fr.style.cssText = `position:fixed;left:0;top:0;border:0;inline-size:${width}px;block-size:${height}px;z-index:99999;background:#fff`;
  fr.srcdoc = `<!doctype html><html lang="en"${dir ? ` dir="${dir}"` : ''}><head>${head}</head><body style="margin:0">${html}`;
  const loaded = new Promise(r => fr.addEventListener('load', r, {once: true}));
  document.body.append(fr);
  await loaded;
  const doc = fr.contentDocument, win = fr.contentWindow;
  const ui = script ? install(doc, {app}) : null;
  win.focus(); // Firefox: keys and :focus reach a frame only once its window has focus
  made.push(() => { for (const k of Object.keys(win.localStorage)) win.localStorage.removeItem(k); ui?.dispose(); fr.remove(); });
  // a link the page leaves to the browser would navigate the frame, which the runner takes for a reload: the last
  // listener (the window's, bubbling) notes where it would go and stops it there
  const went = [];
  win.addEventListener('click', e => { const a = e.target.closest?.('a[href]'); if (a && !e.defaultPrevented) { went.push(a.getAttribute('href')); e.preventDefault(); } });
  const r = el => (typeof el === 'string' ? doc.querySelector(el) : el).getBoundingClientRect();
  return {fr, doc, win, ui, r, went, $: s => doc.querySelector(s), $$: s => [...doc.querySelectorAll(s)]};
}
const DESTS = (ui, current = 'inbox', more = []) => ui.commands.register(['inbox', 'today', 'projects', 'people', 'settings', ...more].map((id, i) => ({
  name: `go.${id}`, label: id[0].toUpperCase() + id.slice(1), icon: ['home', 'calendar', 'folder', 'users', 'settings', 'star', 'bell'][i], group: 'Go to',
  href: `#${id}`, current: id === current, run() {},
})));

describe('shell: badges', () => {
  it('a destination shows its command\'s count, changes in place, and says what is counted', async () => {
    const p = await page({html: '<x3-shell><main>x</main></x3-shell>', width: 390});
    const n = cell({count: 3, label: '3 to review'}), small = cell(120);
    installShell(p.ui);
    p.ui.commands.register([{name: 'go.review', label: 'Review', icon: 'check', href: '#r', badge: n, run() {}}, {name: 'go.all', label: 'All', icon: 'list', href: '#a', badge: small, run() {}}]);
    expect(await until(() => p.$('.x3-shell-badge'))).to.equal(true);
    const a = p.$('nav a[data-name="go.review"]'), badge = () => a.querySelector('.x3-shell-badge');
    expect(badge().textContent).to.equal('3');
    expect(badge().getAttribute('aria-hidden')).to.equal('true');
    expect(a.textContent).to.include(', 3 to review');
    expect(p.$('nav a[data-name="go.all"] .x3-shell-badge').textContent).to.equal('99+');
    const i = p.r(a.querySelector('x3-icon')), b = p.r(badge()), l = p.r(a.querySelector('span'));
    expect(b.left).to.be.within(i.left, i.right);
    expect(b.bottom, 'clear of the label').to.be.at.most(l.top + 2);
    n.setValue({count: 4, label: '4 to review'});
    expect(await until(() => badge()?.textContent === '4')).to.equal(true);
    expect(p.$('nav a[data-name="go.review"]'), 'the same link').to.equal(a);
    n.setValue(0);
    expect(await until(() => !badge())).to.equal(true);
    expect(a.textContent.trim()).to.equal('Review');
  });
});

describe('shell: the app\'s own controls in the header', () => {
  it('`header` draws beside "⋯", on every page, and cleans up', async () => {
    const p = await page({html: '<x3-shell><main>x</main></x3-shell>', width: 390});
    let gone = 0;
    const sh = installShell(p.ui, {header: el => { const b = p.doc.createElement('button'); b.id = 'sync'; b.className = 'x3-quiet'; b.textContent = 'S'; el.append(b); return () => { gone++; b.remove(); }; }});
    const one = sh.page({title: 'One', actions: [{label: 'A', run() {}}]});
    expect(await until(() => p.$('#sync') && p.$('.x3-shell-actions')?.checkVisibility())).to.equal(true);
    const s = p.$('#sync'), a = p.r(s), more = p.r('.x3-shell-actions');
    expect(s.closest('.x3-shell-end')).to.not.equal(null);
    expect(a.right).to.be.at.most(more.left + 1);
    expect(Math.abs((a.top + a.bottom) - (more.top + more.bottom)) / 2).to.be.at.most(1);
    one.dispose();
    sh.page({title: 'Two'});
    await sleep(60);
    expect(p.$('#sync'), 'the same one').to.equal(s);
    expect(s.checkVisibility()).to.equal(true);
    p.$('x3-shell').remove();
    await sleep(60);
    expect(gone).to.equal(1);
  });
});

describe('shell: a page\'s stylesheet that states the layers', () => {
  it('install writes no <style> then, and one otherwise', async () => {
    const own = await page({head: '<style id="own">@layer x3.norm, x3.tokens, x3.base; b{color:red}</style>'}), not = await page();
    expect(own.$$('style').length).to.equal(1);
    expect(not.$$('style').length).to.be.at.least(1);
  });
});

describe('shell: what is there now', () => {
  it('"⋯" lists a named command only while its `when` holds, drops the separators beside it, and hides with nothing to list', async () => {
    const p = await page({html: '<x3-shell><main>x</main></x3-shell>', width: 390}), sh = installShell(p.ui), mine = cell(false);
    p.ui.commands.register([{name: 'deck.makeMine', label: 'Make mine', when: mine, run() {}}, {name: 'deck.off', label: 'Share', disabled: true, run() {}}]);
    const pg = sh.page({title: 'Deck', actions: ['deck.makeMine', '-', 'deck.off']});
    expect(sh.items().map(i => i.label)).to.deep.equal(['Share']);
    mine.setValue(true);
    expect(sh.items().map(i => i.label ?? i)).to.deep.equal(['Make mine', '-', 'Share']);
    mine.setValue(false);
    pg.update({actions: ['deck.makeMine']});
    const more = p.$('.x3-shell-actions');
    expect(await until(() => more.hidden)).to.equal(true);
    mine.setValue(true);
    expect(await until(() => !more.hidden)).to.equal(true);
  });

  it('the destinations stay while a dialog is open', async () => {
    const p = await page({html: '<x3-shell><main>x</main></x3-shell><dialog aria-label="d"><button>ok</button></dialog>'});
    installShell(p.ui);
    DESTS(p.ui);
    const names = () => new Set(p.$$('nav a[data-name]').map(a => a.dataset.name)).size;
    expect(await until(() => names() === 5)).to.equal(true);
    p.ui.dialog(p.$('dialog')).show();
    await sleep(80);
    expect([names(), p.$$('nav a[aria-disabled]').length]).to.deep.equal([5, 0]);
    p.$('dialog').close();
  });
});

describe('shell: badges on a narrow phone', () => {
  it('"99+" stays on one line with five destinations at 320 px', async () => {
    const p = await page({html: '<x3-shell><main>x</main></x3-shell>', width: 320});
    installShell(p.ui);
    p.ui.commands.register(['a', 'b', 'c', 'd', 'e'].map(id => ({name: `go.${id}`, label: id, icon: 'home', href: `#${id}`, badge: 120, run() {}})));
    expect(await until(() => p.$$('.x3-shell-badge').length >= 5)).to.equal(true);
    for (const b of p.$$('nav > ul > li > a .x3-shell-badge')) expect(p.r(b).height).to.be.below(20);
  });
});

describe('shell: the brand', () => {
  it('sits over the top of the rail (its mark) and the sidebar (its name), clear of the destinations; the bar has none', async () => {
    const p = await page({width: 1300, html: ['w390', 'w800', 'w1100'].map(id => `<div style="inline-size:${id.slice(1)}px;block-size:420px;overflow:auto"><x3-shell id="${id}" style="min-block-size:420px"><a class="x3-shell-brand" href="#home"><x3-icon key="star"></x3-icon><span>Acme</span></a><main>x</main></x3-shell></div>`).join('')});
    installShell(p.ui);
    made.push(DESTS(p.ui));
    await until(() => p.$$('#w1100 nav a').length === 5);
    expect(p.r('#w390 .x3-shell-brand').width, 'none in the bar').to.equal(0);
    for (const id of ['w800', 'w1100']) {
      const b = p.r(`#${id} > .x3-shell-brand`), nav = p.r(`#${id} > nav`);
      expect(p.$(`#${id} > .x3-shell-brand`), 'not moved into main').to.not.equal(null);
      expect([b.left >= nav.left, b.right <= nav.right + 1, b.top - nav.top], id).to.deep.equal([true, true, 0]);
      expect(p.r(`#${id} nav a`).top, 'the destinations start below it').to.be.at.least(b.bottom - 1);
    }
    expect(p.r('#w800 .x3-shell-brand span').width, 'the rail shows the mark').to.be.at.most(1);
    expect(p.r('#w1100 .x3-shell-brand span').width, 'the sidebar the name').to.be.above(20);
  });
});

describe('shell: a page that sets the navigation aside', () => {
  for (const width of [390, 1000]) {
    it(`nav: false hides it at ${width} px, undocks at once, moves lost focus, and comes back with the page`, async () => {
      const p = await page({html: '<x3-shell><main>x</main></x3-shell><x3-toasts style="position:fixed;padding-bottom:var(--x3-app-inset-bottom,0px)">t</x3-toasts>', width});
      const sh = installShell(p.ui), errs = [];
      p.win.addEventListener('error', e => errs.push(e.message));
      made.push(DESTS(p.ui));
      await until(() => p.$$('nav a').length === 5);
      await sleep(60);
      const inset = () => p.doc.documentElement.style.getPropertyValue('--x3-app-inset-bottom'), shown = () => p.r('x3-shell > nav').width > 0;
      expect([shown(), !!inset()]).to.deep.equal([true, width === 390]);
      p.$('nav a').focus();
      const s = sh.page({title: 'Study', back: '#x', nav: false});
      expect([shown(), inset()], 'at once').to.deep.equal([false, '']);
      expect(p.doc.activeElement).to.equal(p.$('.x3-shell-head h1'));
      expect(p.r('x3-shell > main').width, 'the page takes the room').to.equal(width);
      await sleep(80);
      s.update({nav: true});
      expect([shown(), !!inset()]).to.deep.equal([true, width === 390]);
      s.update({nav: false});
      s.dispose();
      expect(shown(), 'back when the page goes').to.equal(true);
      await sleep(80);
      expect(errs).to.deep.equal([]);
    });
  }
});

describe('shell: layout by its own width', () => {
  it('a 390 px shell is a bottom bar, an 800 px one a rail, a 1,100 px one a sidebar, all in one window', async () => {
    const p = await page({width: 1300, html: ['w390', 'w800', 'w1100'].map(id => `<div style="inline-size:${id.slice(1)}px;block-size:420px;overflow:auto"><x3-shell id="${id}" style="min-block-size:420px"><main><p>Content</p></main></x3-shell></div>`).join('')});
    installShell(p.ui);
    made.push(DESTS(p.ui));
    await until(() => p.$$('#w390 nav a').length === 5);
    const nav = id => p.$(`#${id} > nav`), main = id => p.$(`#${id} > main`);
    // bar: under the page, as wide as the shell
    expect(p.r(nav('w390')).top, 'bar under main').to.be.at.least(p.r(main('w390')).bottom - 1);
    expect(Math.round(p.r(nav('w390')).width)).to.equal(390);
    // rail: beside the page, icons over their labels
    expect(p.r(nav('w800')).right, 'rail before main').to.be.at.most(p.r(main('w800')).left + 1);
    const railLink = p.$('#w800 nav a');
    expect(p.win.getComputedStyle(railLink).flexDirection).to.equal('column');
    expect(Math.round(p.r(nav('w800')).width)).to.equal(88);
    // sidebar: the labels beside the icons
    const side = p.$('#w1100 nav a');
    expect(p.win.getComputedStyle(side).flexDirection).to.equal('row');
    expect(p.r(nav('w1100')).width).to.be.at.least(200);
    // every destination is a 44 px target or more
    for (const a of p.$$('x3-shell nav > ul > li > a')) expect(p.r(a).height, a.textContent).to.be.at.least(44);
  });

  it('the bottom bar holds five; with more, four and a More disclosure of the rest', async () => {
    const p = await page({width: 390, html: '<x3-shell><main>Content</main></x3-shell>'});
    installShell(p.ui);
    made.push(DESTS(p.ui, 'inbox', ['starred', 'alerts']));
    await until(() => p.$$('x3-shell nav > ul > li > a').length === 7);
    const shown = p.$$('x3-shell nav > ul > li').filter(li => li.getBoundingClientRect().width > 0);
    expect(shown.map(li => li.querySelector('a,summary').textContent.trim())).to.deep.equal(['Inbox', 'Today', 'Projects', 'People', 'More']);
    const sum = p.$('.x3-shell-overflow summary');
    sum.click();
    expect(p.$$('.x3-shell-overflow ul a').filter(a => a.getBoundingClientRect().height >= 44).map(a => a.textContent)).to.deep.equal(['Settings', 'Starred', 'Alerts']);
    sum.focus();
    await sendKeys({press: 'Escape'});
    expect(p.$('.x3-shell-overflow details').open, 'Escape closes it').to.equal(false);
    expect(p.doc.activeElement).to.equal(sum);
  });

  it('sits inside the safe area: the bar pads with the bottom and side insets, the header with the top one', async () => {
    const p = await page({width: 390, html: '<x3-shell><main>Content</main></x3-shell>'});
    p.doc.documentElement.style.cssText = '--x3-inset-top:47px;--x3-inset-bottom:34px;--x3-inset-left:10px;--x3-inset-right:12px';
    installShell(p.ui);
    made.push(DESTS(p.ui));
    await until(() => p.$$('x3-shell nav a').length === 5);
    const cs = p.win.getComputedStyle(p.$('x3-shell > nav'));
    expect([cs.paddingBottom, cs.paddingLeft, cs.paddingRight]).to.deep.equal(['34px', '10px', '12px']);
    expect(p.r('.x3-shell-head h1').top, 'the title below the top inset').to.be.at.least(47);
    expect(p.r('.x3-shell-head h1').left).to.be.at.least(10);
  });
});

// P5.117: `--x3-shell-page-max-inline-size` caps the page column (the header and main share it) and centres it; the
// navigation stays at the edge.
describe('shell: the page column and its cap', () => {
  /** The content box's inline edges of `el` (its rect less its padding). */
  const box = (p, el) => { const r = p.r(el), cs = p.win.getComputedStyle(el); return {s: r.left + parseFloat(cs.paddingLeft), e: r.right - parseFloat(cs.paddingRight)}; };
  /** Where the header's row lines up: the title's text start (Back hidden) and "⋯"'s end less the title's own inset. */
  const headEdges = p => {
    const h1 = p.$('.x3-shell-head h1'), pad = parseFloat(p.win.getComputedStyle(h1).paddingLeft);
    return {s: p.r(h1).left + pad, e: p.r('.x3-shell-actions').right - pad};
  };
  const shown = async ({width, cap, dir, css = ''}) => {
    const style = cap ? ` style="--x3-shell-page-max-inline-size:${cap}"` : '';
    const p = await page({width, dir, html: `<x3-shell${style}><main><div id="pg">The page</div></main></x3-shell>`});
    if (css) p.doc.documentElement.style.cssText = css;
    const sh = installShell(p.ui);
    made.push(DESTS(p.ui));
    const pg = sh.page({title: 'Inbox', actions: [{label: 'Mark all read', run() {}}]});
    made.push(() => pg.dispose());
    await until(() => p.$$('x3-shell nav > ul > li > a').length === 5 && !p.$('.x3-shell-actions').hidden);
    return p;
  };
  const near = (a, b, what) => expect(Math.abs(a - b), `${what}: ${a} vs ${b}`).to.be.below(0.6);

  for (const width of [1440, 1920]) {
    it(`capped at ${width} wide: the header and the page line up in one centred 48rem column; the sidebar stays at the edge`, async () => {
      const p = await shown({width, cap: '48rem'});
      const nav = p.r('x3-shell > nav'), main = p.r('x3-shell > main'), c = box(p, p.$('x3-shell > main')), h = headEdges(p), pg = p.r('#pg');
      near(nav.left, 0, 'the sidebar at the start edge');
      near(nav.width, 240, 'the sidebar keeps its width');
      near(c.e - c.s, 768, 'the column is the cap');
      near((c.s + c.e) / 2, (main.left + main.right) / 2, 'centred in the page area');
      near(h.s, c.s, 'the header starts with the page');
      near(h.e, c.e, 'and ends with it');
      near(pg.left, c.s, 'the app\'s content starts there');
      near(pg.right, c.e, 'and ends there');
      near(p.r('.x3-shell-head').left, main.left, 'the header spans the page area, not the sidebar');
    });
  }

  it('capped, right to left: the sidebar stays at the right edge and the column is centred and shared', async () => {
    const p = await shown({width: 1440, cap: '48rem', dir: 'rtl'});
    const nav = p.r('x3-shell > nav'), main = p.r('x3-shell > main'), c = box(p, p.$('x3-shell > main'));
    near(nav.right, 1440, 'the sidebar at the right edge');
    near(c.e - c.s, 768, 'the column is the cap');
    near((c.s + c.e) / 2, (main.left + main.right) / 2, 'centred');
    const h1 = p.$('.x3-shell-head h1'), pad = parseFloat(p.win.getComputedStyle(h1).paddingRight);
    near(p.r(h1).right - pad, c.e, 'the title starts (right) with the page');
    near(p.r('.x3-shell-actions').left + pad, c.s, '"⋯" ends (left) with it');
  });

  it('with no cap nothing changes: the page and the header fill the area less the shell\'s padding', async () => {
    const p = await shown({width: 1440});
    const nav = p.r('x3-shell > nav'), c = box(p, p.$('x3-shell > main')), h = headEdges(p);
    near(c.s, nav.right + 32, 'space-6 after the sidebar');
    near(c.e, 1440 - 32, 'space-6 before the end');
    near(h.s, c.s, 'the header starts with the page');
    near(h.e, c.e, 'and ends with it');
  });

  it('a cap keeps the safe area and the padding: each side is at least its inset and padding, else centred', async () => {
    const css = '--x3-inset-left:60px;--x3-inset-right:0px';
    const p = await shown({width: 600, cap: '30rem', css}); // a bottom bar: no rail takes the start inset
    const c = box(p, p.$('x3-shell > main')), h = headEdges(p);
    near(c.s, 76, 'the start: its inset and padding (more than the centring 60)');
    near(c.e, 600 - 60, 'the end: centred');
    near(h.s, c.s, 'the header starts with the page');
    near(h.e, c.e, 'and ends with it');
    const q = await shown({width: 600, css}); // no cap: the padding and the insets as before
    const d = box(q, q.$('x3-shell > main'));
    near(d.s, 76, 'start'); near(d.e, 600 - 16, 'end');
  });

  it('below 40rem the bottom bar is as wide as the shell, with or without a cap', async () => {
    for (const cap of ['20rem', null]) {
      const p = await shown({width: 390, cap});
      near(p.r('x3-shell > nav').width, 390, `the bar (cap ${cap})`);
      near(p.r('x3-shell > nav').left, 0, 'from the edge');
      const c = box(p, p.$('x3-shell > main'));
      near(c.e - c.s, cap ? 320 : 390 - 32, 'the page column');
    }
  });

  it('the header is the shell\'s, before main: an app that renders its page into main keeps the header', async () => {
    const p = await shown({width: 1000});
    const main = p.$('x3-shell > main');
    main.textContent = '';
    main.append(Object.assign(p.doc.createElement('p'), {textContent: 'New screen'}));
    expect(p.$$('x3-shell > .x3-shell-head').length).to.equal(1);
    expect(p.$('.x3-shell-head h1').textContent).to.equal('Inbox');
    expect(p.$('x3-shell > .x3-shell-head').nextElementSibling.localName).to.equal('main');
    expect(p.r('.x3-shell-head').bottom, 'above the page').to.be.at.most(p.r(main).top + 1);
  });
});

describe('shell: destinations from the registry', () => {
  it('lists each listed command with an href, marks the current one, follows the registry and runs the command', async () => {
    const p = await page({html: '<x3-shell label="Sections"><main><p>Content</p></main></x3-shell>'});
    installShell(p.ui);
    const at = cell('inbox'), ran = [];
    const def = id => ({name: `go.${id}`, label: id, icon: 'home', href: `#${id}`, current: {onDirty: f => at.onDirty(f), getValue: () => at.getValue() === id}, run: () => ran.push(id)});
    made.push(p.ui.commands.register([def('inbox'), def('today'), {name: 'mail.archive', label: 'Archive', run() {}}, {name: 'go.hidden', label: 'Hidden', href: '#h', listed: false}]));
    await until(() => p.$$('x3-shell nav a').length === 2);
    const links = () => p.$$('x3-shell nav > ul > li > a');
    expect(links().map(a => [a.textContent, a.getAttribute('href')])).to.deep.equal([['inbox', '#inbox'], ['today', '#today']]);
    expect(p.$('x3-shell nav').getAttribute('aria-label')).to.equal('Sections');
    expect(links()[0].getAttribute('aria-current')).to.equal('page');
    at.setValue('today');
    expect(await until(() => links()[1].getAttribute('aria-current') === 'page' && !links()[0].hasAttribute('aria-current'))).to.equal(true);
    const off = p.ui.commands.register({name: 'go.people', label: 'people', href: '#people', run: () => ran.push('people')});
    expect(await until(() => links().length === 3)).to.equal(true);
    links()[2].click();
    expect(await until(() => ran.join() === 'people'), 'the command ran').to.equal(true);
    expect(p.went, 'its run, not the link, navigated').to.deep.equal([]);
    off();
    expect(await until(() => links().length === 2)).to.equal(true);
  });

  it('a command with an href and no run navigates its own page (not the window above it)', async () => {
    const p = await page({html: '<x3-shell><main>Content</main></x3-shell>'});
    installShell(p.ui);
    made.push(p.ui.commands.register({name: 'go.help', label: 'Help', href: 'javascript:void(document.body.dataset.went="help")'}));
    await until(() => p.$('x3-shell nav a'));
    p.$('x3-shell nav a').click();
    expect(await until(() => p.doc.body.dataset.went === 'help'), 'the frame went there').to.equal(true);
    expect(document.body.dataset.went, 'not the window above it').to.equal(undefined);
    expect(p.went, 'once: the command, not the link as well').to.deep.equal([]);
  });

  it('with no destinations registered, the server\'s links stay', async () => {
    const p = await page({html: ssr.shell({destinations: [{href: '#a', label: 'Alpha'}, {href: '#b', label: 'Beta', current: true}], title: 'Alpha'})});
    installShell(p.ui);
    await sleep(50);
    expect(p.$$('x3-shell nav > ul > li > a').map(a => a.textContent)).to.deep.equal(['Alpha', 'Beta']);
  });
});

describe('shell: page actions', () => {
  /** A shell inside an optional nook frame, with the nook on or off. */
  async function nooked({on = true, width = 1200} = {}) {
    const p = await page({width, html: '<x3-nook-frame app="shell-test"><x3-shell><main><p>Inbox content</p></main></x3-shell></x3-nook-frame>'});
    const nook = installNook(p.ui), sh = installShell(p.ui, {nook});
    const f = p.$('x3-nook-frame');
    await f.setPref({hinted: true, enabled: on});
    made.push(DESTS(p.ui));
    return {...p, f, sh, nook};
  }
  const ran = [];
  const ACTIONS = () => [
    {label: 'Mark all read', icon: 'check', run: () => ran.push('read')},
    {label: 'Empty folder', description: 'Its mail goes to Trash', danger: true, run: () => ran.push('empty')},
    'mail.compose',
  ];
  const pageNames = ui => ui.commands.list().map(s => s.name).filter(n => n.startsWith('x3.page.'));

  it('nook on: the actions are the nook\'s contextual items (a group of their own that comes first) and there is no "⋯"', async () => {
    const p = await nooked({on: true});
    made.push(p.ui.commands.register({name: 'mail.compose', label: 'Compose', run: () => ran.push('compose')}));
    const pg = p.sh.page({title: 'Inbox', actions: ACTIONS()});
    made.push(() => pg.dispose());
    expect(await until(() => pageNames(p.ui).length === 2)).to.equal(true);
    const s = p.ui.commands.get(pageNames(p.ui)[1]);
    expect([s.label, s.description, s.group, s.enabled]).to.deep.equal(['Empty folder', 'Its mail goes to Trash', 'Inbox', true]);
    const {menuGroups} = await import('../../src/compositions/nook/model.js');
    expect(menuGroups(p.f.items())[0].label, 'the page\'s group comes first').to.equal('Inbox');
    expect(p.$('x3-shell').getAttribute('data-nook')).to.equal('on');
    expect(p.$('.x3-shell-actions').hidden).to.equal(true);
    expect(p.win.getComputedStyle(p.$('x3-shell > nav')).display, 'the nook holds the navigation').to.equal('none');
    await p.ui.commands.invoke(pageNames(p.ui)[0]);
    expect(ran.at(-1)).to.equal('read');
  });

  it('they move live: off shows them in "⋯" (with the command, its description and danger), on takes them back', async () => {
    const p = await nooked({on: true});
    made.push(p.ui.commands.register({name: 'mail.compose', label: 'Compose', icon: 'edit', run: () => ran.push('compose')}));
    const pg = p.sh.page({title: 'Inbox', actions: ACTIONS()});
    made.push(() => pg.dispose());
    await until(() => pageNames(p.ui).length === 2);
    await p.f.setPref({enabled: false});
    expect(await until(() => !p.$('.x3-shell-actions').hidden), '"⋯" shows').to.equal(true);
    expect(pageNames(p.ui), 'no page commands while the page shows them').to.deep.equal([]);
    expect(p.$('x3-shell').hasAttribute('data-nook')).to.equal(false);
    expect(p.win.getComputedStyle(p.$('x3-shell > nav')).display).to.not.equal('none');
    p.$('.x3-shell-actions').click();
    const menu = () => p.$$('x3-menu').find(m => m.open);
    expect(await until(() => menu())).to.equal(true);
    const items = [...menu().querySelectorAll(':scope > button')];
    expect(items.map(b => b.querySelector('span').firstChild.textContent)).to.deep.equal(['Mark all read', 'Empty folder', 'Compose']);
    expect(items[1].classList.contains('x3-tone-danger')).to.equal(true);
    expect(p.doc.getElementById(items[1].getAttribute('aria-describedby')).textContent).to.equal('Its mail goes to Trash');
    expect(p.$('.x3-shell-actions').getAttribute('aria-expanded')).to.equal('true');
    items[2].click();
    expect(await until(() => ran.at(-1) === 'compose'), 'a named command runs').to.equal(true);
    // on again while nothing is open: back in the nook
    await p.f.setPref({enabled: true});
    expect(await until(() => pageNames(p.ui).length === 2 && p.$('.x3-shell-actions').hidden)).to.equal(true);
  });

  it('nook off: a command with params named by the page is asked for them from "⋯"', async () => {
    const p = await nooked({on: false}), asked = [], got = [];
    made.push(p.ui.commands.configure?.({ask: (name, meta) => asked.push([name, meta.source])}) ?? (() => {}));
    made.push(p.ui.commands.register({name: 'deck.new', label: 'New deck', params: [{id: 'name', label: 'Name', type: 'text'}], run: v => got.push(v)}));
    const pg = p.sh.page({title: 'Decks', actions: ['deck.new']});
    made.push(() => pg.dispose());
    p.$('.x3-shell-actions').click();
    const item = () => p.$$('x3-menu [role=menuitem]').find(b => b.textContent.includes('New deck'));
    expect(await until(item)).to.equal(true);
    item().click();
    expect(await until(() => asked.length)).to.equal(true);
    expect(asked).to.deep.equal([['deck.new', 'control']]);
    expect(got).to.deep.equal([]);
  });

  it('the nook\'s menu opened from "More" while the nook is off has no quick items', async () => {
    const p = await nooked({on: false});
    made.push(p.ui.commands.register({name: 'deck.quick', label: 'Quick one', icon: 'add', quick: 1, run() {}}));
    await until(() => p.$('.x3-shell-menu button'));
    await p.f.openMenu({anchor: p.$('.x3-shell-menu button')});
    const menu = () => p.f.root.querySelector('x3-popover.menu');
    expect(await until(() => menu()?.open && menu().querySelector('.groups .tile'))).to.equal(true);
    expect(menu().querySelector('.qs').hidden).to.equal(true);
  });

  it('turning the nook on with "⋯" open closes the menu, and focus goes to the page\'s heading', async () => {
    const p = await nooked({on: false});
    const pg = p.sh.page({title: 'Inbox', actions: ACTIONS().slice(0, 2)});
    made.push(() => pg.dispose());
    await until(() => !p.$('.x3-shell-actions').hidden);
    p.$('.x3-shell-actions').focus();
    await sendKeys({press: 'Enter'});
    expect(await until(() => p.$$('x3-menu').some(m => m.open))).to.equal(true);
    await p.f.setPref({enabled: true});
    expect(await until(() => !p.$$('x3-menu').some(m => m.open))).to.equal(true);
    expect(await until(() => p.doc.activeElement === p.$('.x3-shell-head h1'))).to.equal(true);
  });

  it('disposing the page takes its actions away in either mode; the one before comes back', async () => {
    const p = await nooked({on: true});
    const first = p.sh.page({title: 'Inbox', actions: [{label: 'Mark all read', run() {}}]});
    made.push(() => first.dispose());
    const second = p.sh.page({title: 'Message', back: '#inbox', actions: [{label: 'Reply', run() {}}, {label: 'Forward', run() {}}]});
    expect(await until(() => pageNames(p.ui).length === 2 && p.$('.x3-shell-head h1').textContent === 'Message')).to.equal(true);
    expect(p.$('.x3-shell-back').getAttribute('href')).to.equal('#inbox');
    second.dispose();
    expect(await until(() => pageNames(p.ui).length === 1 && p.ui.commands.get(pageNames(p.ui)[0]).label === 'Mark all read')).to.equal(true);
    expect(p.$('.x3-shell-head h1').textContent).to.equal('Inbox');
    expect(p.$('.x3-shell-back').hidden).to.equal(true);
    await p.f.setPref({enabled: false});
    expect(await until(() => !p.$('.x3-shell-actions').hidden)).to.equal(true);
    first.dispose();
    expect(await until(() => p.$('.x3-shell-actions').hidden)).to.equal(true);
    expect(pageNames(p.ui)).to.deep.equal([]);
  });

  it('with no shell, the app reads the actions itself: `current`, `inNook` and `items()`', async () => {
    const p = await page({html: '<main><button id="mine">⋯</button></main>'});
    const sh = installShell(p.ui);
    const pg = sh.page({title: 'Inbox', actions: [{label: 'Mark all read', run() {}}, '-', {label: 'Settings', items: [{label: 'Rules'}]}]});
    made.push(() => pg.dispose());
    expect(sh.inNook.getValue()).to.equal(false);
    expect(sh.current.getValue().title).to.equal('Inbox');
    expect(sh.items().map(i => i.label ?? i)).to.deep.equal(['Mark all read', '-', 'Settings']);
    const m = sh.open(p.$('#mine'));
    expect(m.open).to.equal(true);
    expect(m.querySelector('[aria-haspopup=menu]').textContent).to.equal('Settings');
    m.hide();
  });
});

describe('shell: keys and focus', () => {
  it('"⋯" by keyboard: Enter opens, the arrows move, Escape closes one level and focus returns to "⋯"', async () => {
    const p = await page({html: '<x3-shell><main>Content</main></x3-shell>'});
    const sh = installShell(p.ui);
    const pg = sh.page({title: 'Inbox', actions: [{label: 'One', run() {}}, {label: 'Two', run() {}}]});
    made.push(() => pg.dispose());
    let page$ = 0;
    p.doc.addEventListener('keydown', e => { if (e.key === 'Escape' && !e.defaultPrevented) page$++; });
    const more = p.$('.x3-shell-actions');
    await until(() => !more.hidden);
    more.focus();
    await sendKeys({press: 'Enter'});
    const menu = () => p.$$('x3-menu').find(m => m.open);
    expect(await until(() => menu())).to.equal(true);
    expect(await until(() => p.doc.activeElement?.textContent === 'One')).to.equal(true);
    await sendKeys({press: 'ArrowDown'});
    expect(p.doc.activeElement.textContent).to.equal('Two');
    await sendKeys({press: 'Escape'});
    expect(await until(() => !menu())).to.equal(true);
    expect(await until(() => p.doc.activeElement === more), 'focus back on "⋯"').to.equal(true);
    expect(page$, 'the menu took that Escape').to.equal(0);
  });

  it('the skip link comes first and moves focus to main; Tab then reaches the destinations', async () => {
    const p = await page({html: '<x3-shell><main><p>Content</p></main></x3-shell>'});
    installShell(p.ui);
    made.push(DESTS(p.ui));
    await until(() => p.$$('x3-shell nav a').length === 5);
    const skip = p.$('.x3-shell-skip');
    expect(skip.textContent).to.equal('Skip to content');
    expect(p.$('x3-shell').firstElementChild).to.equal(skip);
    expect(p.r(skip).width, 'hidden until focused').to.be.at.most(1);
    skip.focus();
    expect(p.r(skip).width).to.be.greaterThan(40);
    skip.click();
    expect(p.went).to.deep.equal([`#${p.$('x3-shell > main').id}`]);
    expect(p.$('x3-shell > main').getAttribute('tabindex')).to.equal('-1');
  });
});

describe('shell: right to left', () => {
  it('the rail sits on the right, the bar pads its own sides, Back points the other way', async () => {
    const p = await page({dir: 'rtl', width: 900, html: '<x3-shell><main>Content</main></x3-shell>'});
    p.doc.documentElement.style.cssText = '--x3-inset-left:0px;--x3-inset-right:20px';
    const sh = installShell(p.ui);
    made.push(DESTS(p.ui));
    const pg = sh.page({title: 'Message', back: '#inbox'});
    made.push(() => pg.dispose());
    await until(() => p.$$('x3-shell nav a').length === 5);
    expect(p.r('x3-shell > nav').left, 'rail at the right').to.be.at.least(p.r('x3-shell > main').right - 1);
    expect(p.win.getComputedStyle(p.$('x3-shell > nav')).paddingRight, 'the start side takes the right inset').to.equal('28px');
    expect(p.win.getComputedStyle(p.$('.x3-shell-back > *')).scale).to.equal('-1 1');
    expect(p.r('.x3-shell-back').left, 'Back at the start (right) of the header').to.be.greaterThan(p.r('.x3-shell-head h1').left);
  });

  it('tabs: the arrows follow the reading direction; Home and End; the selected tab is the one stop', async () => {
    const p = await page({dir: 'rtl', html: '<div role="tablist" class="x3-tabs" aria-label="Views"><button role="tab" id="t1" aria-controls="p1" aria-selected="true">A</button><button role="tab" id="t2" aria-controls="p2">B</button><button role="tab" id="t3" aria-controls="p3">C</button></div><div role="tabpanel" id="p1">a</div><div role="tabpanel" id="p2" hidden>b</div><div role="tabpanel" id="p3" hidden>c</div>'});
    const t = tabs(p.$('[role=tablist]'));
    made.push(() => t.dispose());
    const sel = () => p.$$('[role=tab]').filter(x => x.getAttribute('aria-selected') === 'true').map(x => x.id).join();
    const shown = () => p.$$('[role=tabpanel]').filter(x => !x.hidden).map(x => x.id).join();
    expect(p.$$('[role=tab]').map(x => x.tabIndex)).to.deep.equal([0, -1, -1]);
    p.$('#t1').focus();
    await sendKeys({press: 'ArrowLeft'}); // forward in right-to-left text
    expect([sel(), shown(), p.doc.activeElement.id]).to.deep.equal(['t2', 'p2', 't2']);
    await sendKeys({press: 'ArrowRight'});
    expect(sel()).to.equal('t1');
    await sendKeys({press: 'End'});
    expect([sel(), shown()]).to.deep.equal(['t3', 'p3']);
    await sendKeys({press: 'Home'});
    expect(sel()).to.equal('t1');
    expect(p.$$('[role=tab]').map(x => x.tabIndex)).to.deep.equal([0, -1, -1]);
  });
});

describe('shell: the page around it', () => {
  it('a bottom bar at the window\'s bottom is the app\'s dock: toasts keep above it (--x3-app-inset-bottom), and it lets go', async () => {
    const p = await page({width: 390, html: '<x3-shell><main>Content</main></x3-shell>'});
    p.doc.documentElement.style.setProperty('--x3-inset-bottom', '34px');
    installShell(p.ui);
    made.push(DESTS(p.ui));
    const root = () => p.doc.documentElement.style.getPropertyValue('--x3-app-inset-bottom');
    await until(() => p.$$('x3-shell nav a').length === 5);
    expect(await until(() => parseFloat(root()) > 40), root()).to.equal(true);
    expect(parseFloat(root())).to.be.closeTo(p.r('x3-shell > nav').height - 34, 1);
    p.fr.style.inlineSize = '900px'; // a rail now: no dock
    expect(await until(() => root() === '')).to.equal(true);
    p.fr.style.inlineSize = '390px';
    expect(await until(() => root() !== '')).to.equal(true);
    p.$('x3-shell').remove();
    expect(root()).to.equal('');
  });

  it('forced colours: the current destination is drawn in the system highlight', async function () {
    const {executeServerCommand} = await import('@web/test-runner-commands');
    const on = await executeServerCommand('media', {forcedColors: 'active'}).then(() => matchMedia('(forced-colors:active)').matches, () => false);
    if (!on) this.skip();
    try {
      const p = await page({width: 390, html: '<x3-shell><main>Content</main></x3-shell>'});
      installShell(p.ui);
      made.push(DESTS(p.ui));
      await until(() => p.$('x3-shell nav a[aria-current] x3-icon'));
      const cur = p.win.getComputedStyle(p.$('x3-shell nav a[aria-current] x3-icon')), other = p.win.getComputedStyle(p.$('x3-shell nav a:not([aria-current]) x3-icon'));
      expect(cur.backgroundColor, 'filled').to.not.equal(other.backgroundColor);
      expect(cur.forcedColorAdjust).to.equal('none');
    } finally { await executeServerCommand('media', {forcedColors: 'none'}).catch(() => {}); }
  });

  it('a nook frame whose page went loads no layer into the dead document', async () => {
    const errors = [];
    const onErr = e => errors.push(String(e.reason ?? e.message));
    addEventListener('unhandledrejection', onErr);
    addEventListener('error', onErr);
    try {
      const p = await page({html: '<x3-nook-frame app="shell-gone" always><main>App</main></x3-nook-frame>'});
      installNook(p.ui);
      p.fr.remove(); // before the frame's lazy layers have loaded
      await sleep(300);
      expect(errors.filter(e => /no window/.test(e))).to.deep.equal([]);
    } finally { removeEventListener('unhandledrejection', onErr); removeEventListener('error', onErr); }
  });
});

describe('shell: the sheets a root adopts', () => {
  it('a shell adds only the shell sheet to its root (a shadow root keeps its own list), and tabs share it', async () => {
    const p = await page({html: '<div id="host"></div>'});
    installShell(p.ui);
    const root = p.$('#host').attachShadow({mode: 'open'});
    root.adoptedStyleSheets = [norm(root)];
    root.innerHTML = '<x3-shell><main>Content</main></x3-shell><div role="tablist" class="x3-tabs"><button role="tab" aria-selected="true">A</button></div>';
    await sleep(0);
    expect(root.adoptedStyleSheets).to.deep.equal([norm(root), shellSheet(root)]);
    tabs(root.querySelector('[role=tablist]')).dispose();
    expect(root.adoptedStyleSheets.length, 'once').to.equal(2);
    const before = p.doc.adoptedStyleSheets.length;
    p.doc.body.insertAdjacentHTML('beforeend', '<x3-shell><main>Two</main></x3-shell>');
    expect(p.doc.adoptedStyleSheets.length).to.equal(before + 1);
    expect(p.doc.adoptedStyleSheets.at(-1)).to.equal(shellSheet(p.doc));
  });
});

describe('shell: from the server, with no script', () => {
  const SERVER = (extra = []) => ssr.shell({
    destinations: [{href: '#inbox', label: 'Inbox', icon: 'home', current: true}, {href: '#today', label: 'Today', icon: 'search'},
      {href: '#projects', label: 'Projects'}, {href: '#people', label: 'People'}, {href: '#settings', label: 'Settings'}, ...extra],
    title: 'Inbox', back: '#home', label: 'Sections', content: '<p>Server content</p>',
    actions: [{label: 'Mark all read', form: 'read'}, '-', {label: 'Empty folder', description: 'Its mail goes to Trash', danger: true, form: 'empty'}],
  });

  it('the links navigate, the bar is laid out by the server sheet, and the current link is marked', async () => {
    const p = await page({script: false, width: 390, head: ssr.head({shell: true}), html: SERVER()});
    expect(p.$$('script').length).to.equal(0);
    const links = p.$$('x3-shell nav > ul > li > a');
    expect(links.map(a => a.textContent)).to.deep.equal(['Inbox', 'Today', 'Projects', 'People', 'Settings']);
    expect(links[0].getAttribute('aria-current')).to.equal('page');
    expect(p.r('x3-shell > nav').top).to.be.at.least(p.r('x3-shell > main').bottom - 1);
    expect(p.$('nav').getAttribute('aria-label')).to.equal('Sections');
    links[1].click();
    expect(p.went, 'nothing on the page stops the link').to.deep.equal(['#today']);
    expect(p.$('.x3-shell-head h1').textContent).to.equal('Inbox');
  });

  it('"⋯" is a native popover menu whose items submit the page\'s forms; six destinations overflow into a disclosure', async () => {
    const p = await page({script: false, width: 390, head: ssr.head({shell: true}), html: SERVER([{href: '#starred', label: 'Starred'}])});
    const more = p.$('.x3-shell-actions');
    expect(more.hidden).to.equal(false);
    expect(more.getAttribute('popovertarget')).to.equal('x3-page-actions');
    const items = p.$$('#x3-page-actions > [role=menuitem]');
    expect(items.map(b => [b.getAttribute('form'), b.classList.contains('x3-tone-danger')])).to.deep.equal([['read', false], ['empty', true]]);
    more.click();
    expect(p.$('#x3-page-actions').matches(':popover-open')).to.equal(true);
    p.$('#x3-page-actions').hidePopover();
    const sum = p.$('.x3-shell-overflow summary');
    expect(p.r(sum).width).to.be.greaterThan(0);
    sum.click();
    expect(p.$$('.x3-shell-overflow ul a').map(a => a.textContent)).to.deep.equal(['Settings', 'Starred']);
    p.$('.x3-shell-overflow ul a').click();
    expect(p.went).to.deep.equal(['#settings']);
  });

  it('install() over the server markup takes the links over once destinations are registered, keeping the header', async () => {
    const p = await page({head: ssr.head({shell: true}), html: SERVER()});
    installShell(p.ui);
    made.push(DESTS(p.ui, 'today'));
    expect(await until(() => p.$('x3-shell nav a[aria-current]')?.textContent === 'Today')).to.equal(true);
    expect(p.$$('x3-shell > .x3-shell-head').length).to.equal(1);
    expect(p.$('x3-shell > .x3-shell-head + main').querySelector('.x3-shell-head'), 'main is the page only').to.equal(null);
    expect(p.$$('x3-shell > nav').length).to.equal(1);
  });
});
