// Sheet header space and nook spacing (P5.58): the sheet grip stays 44 px high but takes no band of its own,
// the nook menu's rows and groups are spaced by the theme's tokens, and the preferences screen's position choices leave out
// the spots the app blocks. Chromium and Firefox.
import {expect} from 'chai';
import {executeServerCommand} from '@web/test-runner-commands';
import {phone} from './nook-phone.js';
import {install} from '../../src/core/install.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const frames = (n = 3) => new Promise(r => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); });
const until = async (fn, ms = 2500) => { const t = performance.now(); while (!fn() && performance.now() - t < ms) await sleep(15); return !!fn(); };
const px = (win, doc, v) => { const e = doc.createElement('i'); e.style.cssText = `position:absolute;visibility:hidden;inline-size:${v}`; doc.body.append(e); const n = e.getBoundingClientRect().width; e.remove(); return n; };

let p;
afterEach(async () => { try { p?.f.close(); } catch { /* gone */ } await frames(4); await p?.dispose(); p = null; for (const d of document.querySelectorAll('dialog[open]')) d.close(); });

function register(p) {
  const mk = (group, labels, quick) => labels.map((l, i) => ({name: `${group}.${l}`, label: l, icon: 'star', group, quick: quick ? 90 - i : undefined, run() {}}));
  p.ui.commands.register([...mk('Alpha', ['a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'a7'], true), ...mk('Beta', ['b1', 'b2', 'b3', 'b4', 'b5', 'b6', 'b7', 'b8', 'b9']), ...mk('Gamma', ['g1', 'g2'])]);
}

describe('the sheet grip takes no band of its own', () => {
  it('a dialog sheet: 44 px to press, for fingers only, and the content starts within 28 px of the sheet top', async () => {
    const ui = install(document);
    const d = document.createElement('dialog');
    d.innerHTML = '<h2 style="margin:0;font-size:16px;line-height:20px">Title</h2><p>x</p>';
    document.body.append(d);
    const shown = ui.dialog(d).show({presentation: 'sheet'});
    await frames(8);
    const g = d.querySelector('.x3-grip'), h = d.querySelector('h2'), top = d.getBoundingClientRect().top;
    expect([g.localName, g.getAttribute('aria-hidden'), g.tabIndex]).to.deep.equal(['div', 'true', -1]);
    expect(g.getBoundingClientRect().height).to.be.at.least(44);
    expect(h.getBoundingClientRect().top - top, 'content starts right under a compact header').to.be.at.most(28);
    expect(getComputedStyle(g).backgroundColor, 'no ground of its own').to.equal('rgba(0, 0, 0, 0)');
    // the content above the lower part of the grip's box takes the press: a header control stays reachable
    const r = h.getBoundingClientRect(), hit = d.ownerDocument.elementFromPoint(r.left + 4, r.top + 4);
    expect(hit === h || h.contains(hit), 'the heading is not covered by the grip').to.equal(true);
    d.close();
    await shown;
    d.remove();
  });

  it('the nook menu sheet: the header row starts within 28 px of the sheet top, grip 44 px, and its controls are reachable', async function () {
    this.retries(2); // real mouse input
    p = await phone(390, 844);
    register(p);
    await p.f.open('menu');
    await frames(10);
    const pop = p.f.root.querySelector('x3-popover.menu'), grip = pop.shadowRoot.querySelector('.grip');
    const top = pop.shadowRoot.querySelector('.surface').getBoundingClientRect().top, hd = pop.querySelector('.pk');
    expect(grip.getBoundingClientRect().height).to.be.at.least(44);
    expect(hd.getBoundingClientRect().top - top).to.be.at.most(28);
    const opt = pop.querySelector('.pk > div').shadowRoot.querySelector('.opt');
    // the sheet slides in: measure where to press only once it has stopped moving (under load it can still be moving here)
    for (let last = NaN, i = 0; i < 120; i++) { await new Promise(r => requestAnimationFrame(r)); const t = opt.getBoundingClientRect().top; if (t === last) break; last = t; }
    const b = opt.getBoundingClientRect();
    expect(b.height).to.be.at.least(44);
    let hits = 0, gripHits = 0;
    opt.addEventListener('click', () => hits++);
    grip.addEventListener('click', e => { if (e.target === grip) gripHits++; });
    // a real press on the top of the button, which the grip's 44 px box reaches over
    const x = b.left + b.width / 2, y = b.top + 3;
    await executeServerCommand('mouse', {type: 'move', x, y});
    await executeServerCommand('mouse', {type: 'down', x, y});
    await executeServerCommand('mouse', {type: 'up', x, y});
    expect(await until(() => hits > 0 || gripHits > 0)).to.equal(true);
    expect(hits, 'the options button took the press').to.equal(1);
    expect(gripHits).to.equal(0);
  });
});

describe('the nook menu is spaced by tokens', () => {
  it('rows and tiles are one gap (space-2) apart; groups are space-6 apart; a heading sits space-2 above its tiles; every edge is at space-4', async () => {
    p = await phone(390, 844);
    register(p);
    await p.f.setPref({view: 'grid'}); // the grid's gaps (the list's rows are space-1 apart)
    await p.f.open('menu');
    await frames(10);
    const pop = p.f.root.querySelector('x3-popover.menu'), body = pop.querySelector('.body');
    const s2 = px(p.win, p.doc, 'var(--x3-space-2)'), s4 = px(p.win, p.doc, 'var(--x3-space-4)'), s6 = px(p.win, p.doc, 'var(--x3-space-6)');
    const secs = [...pop.querySelectorAll('.body .gs:not([hidden])')];
    expect(secs.length, 'quick items and the groups').to.be.at.least(4);
    const R = e => e.getBoundingClientRect();
    for (let i = 1; i < secs.length; i++) expect(R(secs[i]).top - R(secs[i - 1]).bottom, 'group gap').to.be.closeTo(s6, 0.6);
    for (const s of secs) {
      const h = s.querySelector('.gh'), g = s.querySelector('.gg'), t = [...s.querySelectorAll('.tile')];
      expect(R(g).top - R(h).bottom, 'heading to tiles').to.be.closeTo(s2, 0.6);
      expect(R(t[0]).left - R(body).left, 'left edge').to.be.closeTo(s4, 0.6);
      expect(R(h).left, 'the heading shares the tiles\' edge').to.be.closeTo(R(t[0]).left, 0.6);
      for (let i = 1; i < t.length; i++) {
        const a = R(t[i - 1]), b = R(t[i]);
        if (Math.abs(a.top - b.top) < 1) expect(b.left - a.right, 'column gap').to.be.closeTo(s2, 0.6);
        else expect(b.top - a.bottom, 'row gap').to.be.closeTo(s2, 0.6);
        expect(b.height).to.be.at.least(44);
      }
    }
    // a phone's five quick items sit on one row
    const q = [...pop.querySelectorAll('.qr .tile')];
    expect(q.length).to.be.at.least(5);
    expect(new Set(q.slice(0, 5).map(t => Math.round(R(t).top))).size, 'five quick items on one row').to.equal(1);
  });
});

describe('the preferences screen lists only the spots the app allows', () => {
  it('blocked spots are absent from the portrait and landscape choices, and return when the block lifts', async () => {
    p = await phone(390, 844);
    const opts = o => p.ui.prefs.field(`nook.${o}`).options.getValue().map(x => x.value);
    expect(opts('portrait'), 'every spot, then Automatic first').to.include('bottom-right');
    expect(opts('portrait')[0]).to.equal('auto');
    p.f.blockedPositions = {portrait: ['bottom-right', 'left-center'], landscape: ['top-left']};
    await until(() => !opts('portrait').includes('bottom-right'));
    expect(opts('portrait')).to.not.include.members(['bottom-right']);
    expect(opts('portrait')).to.not.include('left-center');
    expect(opts('portrait')).to.include('bottom-left');
    expect(opts('landscape')).to.not.include('top-left');
    expect(opts('landscape')).to.include('bottom-right');
    p.f.setAttribute('blocked-landscape', 'bottom-right');
    p.f.blockedPositions = null;
    await until(() => opts('portrait').includes('bottom-right'));
    expect(opts('portrait')).to.include('left-center');
    expect(opts('landscape')).to.not.include('bottom-right');
    expect(opts('landscape')).to.include('top-left');
  });
});
