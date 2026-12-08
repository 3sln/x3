import {expect} from 'chai';
import {install} from '../../src/core/install.js';
import {overlay} from '../../src/internal/overlay.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (fn, ms = 2000) => { const t = performance.now(); while (!fn() && performance.now() - t < ms) await sleep(15); return !!fn(); };
const ui = install(document);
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

describe('@3sln/ui/overlay: the shared top overlay', () => {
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
});
