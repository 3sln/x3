import {expect} from 'chai';
import {install} from '../../src/core/install.js';
import {install as installSelect} from '../../src/compositions/select/index.js';
import {overlay} from '../../src/internal/overlay.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (fn, ms = 2000) => { const t = performance.now(); while (!fn() && performance.now() - t < ms) await sleep(15); return !!fn(); };
const ui = install(document);
installSelect(ui);
const frames = async n => { for (let i = 0; i < n; i++) await new Promise(r => requestAnimationFrame(r)); };

const cleanup = [];
afterEach(() => { for (const f of cleanup.splice(0).reverse()) try { f(); } catch { /* gone */ } });
const mk = html => { const t = document.createElement('div'); t.innerHTML = html; const e = t.firstElementChild; document.body.append(e); cleanup.push(() => e.remove()); return e; };
const lease = (o, text = 'lease') => {
  const l = overlay(ui).lease(o);
  const b = document.createElement('button');
  b.textContent = text; b.style.cssText = 'position:fixed;inset-block-end:1rem;inset-inline-start:1rem;inline-size:12rem;block-size:3rem';
  l.root.append(b); b.clicks = 0; b.addEventListener('click', () => b.clicks++);
  cleanup.push(() => l.release());
  return {l, b};
};
const topmost = b => { const r = b.getBoundingClientRect(), e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return e === b; };
const popover = (mode = 'auto') => { const p = mk(`<div popover="${mode}" style="inset:0;margin:0;inline-size:100vw;block-size:100vh;border:0;background:#ccc">app popover</div>`); cleanup.push(() => { try { p.hidePopover(); } catch { /* closed */ } }); return p; };
const modal = (inner = '') => { const m = mk(`<dialog style="inline-size:90vw;block-size:80vh"><p>app dialog</p>${inner}</dialog>`); m.showModal(); cleanup.push(() => m.close()); return m; };

describe('@3sln/x3/overlay: the shared top overlay', () => {
  it('is one element per document, shown while a lease is held and hidden with the last one', async () => {
    expect(overlay(ui)).to.equal(overlay(ui));
    expect(overlay(ui).element).to.equal(null);
    const a = lease(), b = lease();
    const el = overlay(ui).element;
    expect(el.matches(':popover-open')).to.equal(true);
    a.l.release();
    expect(el.matches(':popover-open')).to.equal(true);
    a.l.release(); // twice is harmless
    b.l.release();
    expect(el.isConnected).to.equal(false);
    expect(overlay(ui).element).to.equal(null);
  });

  it('leases stack by order, then by time taken; the overlay ignores the pointer outside them', async () => {
    const late = lease({order: 5}, 'late'), early = lease({order: 0}, 'early'), later = lease({order: 5}, 'later');
    const kids = [...overlay(ui).element.children].map(c => c.textContent);
    expect(kids).to.deep.equal(['early', 'late', 'later']);
    expect(getComputedStyle(overlay(ui).element).pointerEvents).to.equal('none');
    expect(document.elementFromPoint(innerWidth / 2, 20)).to.not.equal(overlay(ui).element);
    expect(topmost(later.b)).to.equal(true); // same spot: the last one is on top
    later.b.click();
    expect(later.b.clicks).to.equal(1);
  });

  for (const first of [true, false]) {
    it(`is topmost and clickable over popovers and a modal, opened ${first ? 'before' : 'after'} the lease`, async () => {
      let p, q, m;
      const open = () => { p = popover('manual'); p.showPopover(); q = popover('auto'); q.showPopover(); };
      if (first) open();
      const {b} = lease();
      if (!first) open();
      expect(await until(() => topmost(b))).to.equal(true);
      m = modal('<button>app</button>');
      const host = overlay(ui).element;
      expect(await until(() => host.parentNode === m && topmost(b))).to.equal(true);
      b.click();
      expect(b.clicks).to.equal(1);
      m.close();
      expect(await until(() => host.parentNode === document.body && topmost(b))).to.equal(true);
    });
  }

  it('follows nested modals and a ui sheet, in and out', async () => {
    const {b} = lease();
    const host = overlay(ui).element;
    const a = modal();
    expect(await until(() => host.parentNode === a && topmost(b))).to.equal(true);
    const n = modal();
    expect(await until(() => host.parentNode === n && topmost(b))).to.equal(true);
    const sheet = mk('<dialog><p>sheet</p></dialog>');
    ui.dialog(sheet).show({presentation: 'sheet', modal: true});
    cleanup.push(() => sheet.close());
    expect(await until(() => sheet.open && host.parentNode === sheet && topmost(b))).to.equal(true);
    sheet.close();
    expect(await until(() => host.parentNode === n && topmost(b))).to.equal(true);
    n.close();
    expect(await until(() => host.parentNode === a && topmost(b))).to.equal(true);
    a.remove(); // removed from the page with the overlay inside it
    expect(await until(() => host.parentNode === document.body && host.matches(':popover-open'))).to.equal(true);
  });

  it('two stay-on-top elements never ping-pong: it settles within a few frames', async () => {
    const {b} = lease();
    const other = mk('<div popover="manual" data-x3-top style="position:fixed;inset:auto 1rem 1rem auto;margin:0">other</div>');
    const ac = new AbortController(); cleanup.push(() => { ac.abort(); try { other.hidePopover(); } catch { /* closed */ } });
    document.addEventListener('toggle', e => { if (e.newState === 'open' && !e.target.closest('[data-x3-top]')) { other.hidePopover(); other.showPopover(); } }, {capture: true, signal: ac.signal});
    other.showPopover();
    let toggles = 0; document.addEventListener('toggle', () => toggles++, {capture: true, signal: ac.signal});
    popover().showPopover();
    await sleep(300);
    const settled = toggles; await sleep(300);
    expect(toggles, 'no more toggles').to.equal(settled);
    expect(settled).to.be.below(12);
    void b;
  });

  it('an element that re-opens itself on every toggle is outlasted by the cap', async () => {
    lease();
    const bad = mk('<div popover="manual" style="position:fixed;inset:auto 1rem 1rem auto;margin:0">bad</div>');
    const ac = new AbortController(); cleanup.push(() => { ac.abort(); try { bad.hidePopover(); } catch { /* closed */ } });
    let toggles = 0;
    document.addEventListener('toggle', e => { toggles++; if (e.newState === 'open' && e.target !== bad) { bad.hidePopover(); bad.showPopover(); } }, {capture: true, signal: ac.signal});
    bad.showPopover();
    await sleep(500);
    const settled = toggles; await sleep(400);
    expect(toggles, 'it stopped').to.equal(settled);
    expect(settled).to.be.below(80);
    await frames(2);
  });

  describe('answers ui surfaces that open during a session, in shadow roots too', () => {
    const shadowHost = () => { const h = mk('<div></div>'); return h.attachShadow({mode: 'open'}); };
    const covers = () => ({style: 'position:fixed;inset:auto 0 0 0;block-size:6rem'});
    const check = async (b, open) => {
      expect(topmost(b)).to.equal(true);
      open();
      await frames(3);
      expect(await until(() => topmost(b)), 'the toolbar is topmost').to.equal(true);
      b.click();
      expect(b.clicks).to.equal(1);
    };
    // the lease button sits bottom-left; the surfaces are anchored to cover that spot
    const over = el => { el.style.cssText += ';--x3ui-popover-max-inline-size:100vw;max-inline-size:100vw;max-block-size:100vh;inline-size:100vw;block-size:100vh'; return el; };

    for (const where of ['light', 'shadow']) {
      for (const tag of ['x3ui-popover', 'x3ui-menu']) {
        it(`${tag} opened in ${where === 'light' ? 'the page' : 'a shadow root'} stays under the toolbar`, async () => {
          const {b} = lease();
          const host = where === 'light' ? document.body : shadowHost();
          const el = document.createElement(tag);
          el.setAttribute('presentation', 'popover');
          el.innerHTML = '<p>content</p><button>x</button>';
          host.append(el); cleanup.push(() => el.remove());
          over(el);
          await check(b, () => el.show({x: 0, y: 0}));
          expect(el.matches(':popover-open')).to.equal(true);
        });
      }
    }

    it('the select popup (in the select\'s shadow root) stays under the toolbar', async () => {
      const {b} = lease();
      b.style.cssText = 'position:fixed;inset:5rem auto auto 1rem;inline-size:12rem;block-size:3rem'; // right under the select: its popup opens over it
      const sel = document.createElement('x3ui-select');
      sel.options = [{value: 'a', label: 'Apple'}, {value: 'b', label: 'Banana'}];
      sel.style.cssText = 'position:fixed;inset:1rem auto auto 1rem;inline-size:12rem';
      document.body.append(sel); cleanup.push(() => sel.remove());
      await frames(2);
      await check(b, () => sel.show());
      const pop = sel.shadowRoot.querySelector('x3ui-popover');
      expect(pop.matches(':popover-open')).to.equal(true);
    });

    it('a tooltip stays under the toolbar', async () => {
      const {b} = lease();
      b.style.cssText = 'position:fixed;inset:2rem auto auto 1rem;inline-size:12rem;block-size:6rem'; // its bottom edge is where the tooltip above the target sits
      const t = mk('<button data-tip="Tip text" style="position:fixed;inset:8rem auto auto 1rem;inline-size:12rem;block-size:2rem">target</button>');
      t.dispatchEvent(new PointerEvent('pointerover', {bubbles: true, composed: true, pointerType: 'mouse'}));
      expect(await until(() => document.querySelector('x3ui-tooltip:popover-open'), 3000)).to.be.ok;
      const low = () => { const r = b.getBoundingClientRect(); return document.elementFromPoint(r.left + r.width / 2, r.bottom - 6) === b; };
      expect(await until(low)).to.equal(true);
      b.click();
      expect(b.clicks).to.equal(1);
    });

    it('a layer inside the overlay\'s own content does not make it re-raise', async () => {
      const {b} = lease();
      await frames(3); // the lease's own open toggle has been delivered
      const el = document.createElement('x3ui-popover');
      el.setAttribute('presentation', 'popover');
      el.innerHTML = '<p>inside</p>';
      overlay(ui).element.append(el);
      let toggles = 0;
      const ac = new AbortController(); cleanup.push(() => ac.abort());
      document.addEventListener('toggle', e => { if (e.target !== el) toggles++; }, {capture: true, signal: ac.signal});
      over(el).show({x: 0, y: 0});
      await sleep(300);
      expect(toggles, 'no re-raise cycle').to.equal(0);
      el.hide(); el.remove();
      void b;
    });

    it('a shadow-root popover storm is held by the cap', async () => {
      lease();
      const root = shadowHost();
      const els = [];
      for (let i = 0; i < 30; i++) { const e = document.createElement('x3ui-popover'); e.setAttribute('presentation', 'popover'); e.innerHTML = 'p'; root.append(e); els.push(e); }
      let toggles = 0;
      const ac = new AbortController(); cleanup.push(() => ac.abort());
      document.addEventListener('toggle', () => toggles++, {capture: true, signal: ac.signal});
      for (const e of els) { e.show({x: 10, y: 10}); await frames(1); }
      await sleep(200);
      const settled = toggles; await sleep(300);
      expect(toggles, 'settled').to.equal(settled);
      expect(settled, 'at most the 6 a second re-raises (a hide+show each)').to.be.below(30 + 2 * 8);
    });
  });
});
