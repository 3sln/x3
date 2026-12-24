// One look per job (P5.86): key hints in menus are plain text, every draggable sheet draws its handle, and a
// sheet's title has the popover sheet's head style.
import {expect} from 'chai';
import {install} from '../../src/core/install.js';
import {fillMenu} from '../../src/core/menu.js';

const ui = install(document);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (fn, ms = 2000) => { const t = performance.now(); while (!fn() && performance.now() - t < ms) await sleep(15); return !!fn(); };
const made = [];
afterEach(() => { for (const el of made.splice(0)) { if (el.matches(':popover-open')) el.hidePopover(); if (el.localName === 'dialog' && el.open) el.close(); el.remove(); } });

describe('one look per job: key hints, sheet handles and sheet titles', () => {
  it('a menu item\'s shortcut is plain subtle text: no chip ground, border or shadow, tabular numbers', async () => {
    const m = document.createElement('x3-menu');
    document.body.append(m);
    made.push(m);
    fillMenu(m, [{label: 'Save', keys: 'Mod+S'}]);
    m.show({x: 20, y: 20});
    await until(() => m.open);
    const k = getComputedStyle(m.querySelector('kbd'));
    expect(k.backgroundColor).to.match(/rgba\(0, 0, 0, 0\)|transparent/);
    expect(k.boxShadow).to.equal('none');
    expect(k.paddingInlineStart).to.equal('0px');
    expect(k.fontVariantNumeric).to.equal('tabular-nums');
  });

  it('a popover sheet draws its handle inside its surface (not clipped above it)', async () => {
    const p = document.createElement('x3-popover');
    p.setAttribute('presentation', 'sheet');
    p.setAttribute('label', 'Filters');
    p.innerHTML = '<p>Body</p>';
    document.body.append(p);
    made.push(p);
    p.show({x: 20, y: 20});
    expect(await until(() => p.matches(':state(sheet)'))).to.equal(true);
    await sleep(400);
    const grip = p.shadowRoot.querySelector('.grip'), sf = p.shadowRoot.querySelector('.surface');
    const h = getComputedStyle(grip, '::before');
    expect(h.content).to.equal('""');
    expect(parseFloat(h.top || '0'), 'not pulled above the grip').to.be.at.least(0);
    expect(parseFloat(h.marginBlockStart), 'clear of the surface edge').to.be.above(0);
    expect(grip.getBoundingClientRect().top).to.be.at.least(sf.getBoundingClientRect().top - 0.5);
    const head = getComputedStyle(p.shadowRoot.querySelector('.head'));
    expect(head.display).to.equal('block');
  });

  it('a dialog sheet\'s title has the sheet head style; a centred dialog keeps its own heading', async () => {
    const d = document.createElement('dialog');
    d.innerHTML = '<form method="dialog"><h2>Edit note</h2><button>Done</button></form>';
    document.body.append(d);
    made.push(d);
    const pop = document.createElement('x3-popover');
    pop.setAttribute('presentation', 'sheet');
    pop.setAttribute('label', 'x');
    document.body.append(pop);
    made.push(pop);
    pop.show({x: 0, y: 0});
    await until(() => pop.matches(':state(sheet)'));
    const sheetHead = getComputedStyle(pop.shadowRoot.querySelector('.head'));
    const dlg = ui.dialog(d);
    dlg.show({presentation: 'sheet'});
    const h2 = getComputedStyle(d.querySelector('h2'));
    expect(h2.fontSize).to.equal(sheetHead.fontSize);
    expect(h2.fontWeight).to.equal(sheetHead.fontWeight);
    expect(h2.color).to.equal(sheetHead.color);
    d.close();
    dlg.show({presentation: 'dialog'});
    expect(getComputedStyle(d.querySelector('h2')).fontSize, 'a centred dialog: its own heading size').to.not.equal(sheetHead.fontSize);
    d.close();
  });
});
