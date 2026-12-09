// The preferences screen's minimal pass (P5.86): switches trail on the label row at every width, Reset trails on the
// label line, one finder per screen, chevrons only when stacked, no echoed colour value, rows without a bottom line.
import {expect} from 'chai';
import {install} from '../../src/core/install.js';
import {install as installSearch} from '../../src/compositions/app-search/index.js';

const until = async (fn, ms = 2000) => { const t = Date.now(); while (!fn()) { if (Date.now() - t > ms) return false; await new Promise(r => setTimeout(r, 20)); } return true; };
const ui = install(document), prefs = ui.prefs, boxes = [];
let undefine;
before(() => {
  undefine = prefs.define([
    {id: 'mn.sw', label: 'Justify text', group: 'Look', type: 'toggle', default: false, description: 'Both edges.'},
    {id: 'mn.size', label: 'Size', group: 'Look', type: 'choice', default: 'm', options: [{value: 'm', label: 'Medium'}, {value: 'l', label: 'Large'}]},
    {id: 'mn.tint', label: 'Page tint', group: 'Look', type: 'color', default: '#ffffff'},
    {id: 'mn.name', label: 'Name', group: 'Look', type: 'text', default: 'Reader'},
    {id: 'mn.other', label: 'Other', group: 'More', type: 'toggle', default: false},
  ]);
});
after(() => { undefine(); boxes.splice(0).forEach(b => b.remove()); });

const mount = async width => {
  const box = document.body.appendChild(document.createElement('div'));
  boxes.push(box);
  box.style.inlineSize = `${width}px`;
  box.innerHTML = '<x3-preferences group="Look"></x3-preferences>';
  const el = box.firstChild;
  await el.ready;
  return {el, box, $: s => el.shadowRoot.querySelector(s), $$: s => [...el.shadowRoot.querySelectorAll(s)], row: id => el.shadowRoot.querySelector(`.row[data-id="${id}"]`)};
};
const rect = e => e.getBoundingClientRect();

describe('preferences screen: minimal pass', () => {
  it('S1: a switch and a colour swatch stay trailing on the label row on a phone; a select and a text field go full width below', async () => {
    const v = await mount(360);
    for (const id of ['mn.sw', 'mn.tint']) {
      const row = v.row(id), c = rect(row.querySelector('udom-special > *')), t = rect(row.querySelector('.lab'));
      expect(c.top, `${id} shares the label row`).to.be.below(t.bottom);
      expect(c.right, `${id} trails`).to.be.above(rect(row).right - 24);
    }
    for (const id of ['mn.size', 'mn.name']) {
      const row = v.row(id), c = rect(row.querySelector('udom-special > *'));
      expect(c.top, `${id} below the label`).to.be.above(rect(row.querySelector('.lab')).bottom - 1);
      expect(c.width, `${id} full width`).to.be.above(rect(row).width - 40);
    }
  });

  it('S2: Reset is a plain text button on the label line, shown only once changed, named "Reset <label>"', async () => {
    const v = await mount(360), row = v.row('mn.name'), reset = row.querySelector('.reset');
    expect(reset.classList.contains('x3-plain')).to.equal(true);
    expect(reset.getAttribute('aria-label')).to.equal('Reset Name');
    expect(row.querySelector('.meta').classList.contains('on'), 'hidden while unchanged').to.equal(false);
    expect(getComputedStyle(row.querySelector('.meta')).visibility).to.equal('hidden');
    await prefs.set('mn.name', 'Zed');
    await until(() => row.querySelector('.meta.on'));
    const r = rect(reset), l = rect(row.querySelector('.lab'));
    expect(Math.abs((r.top + r.bottom) / 2 - (l.top + l.bottom) / 2), 'on the label line').to.be.below(14);
    expect(r.left, 'trailing').to.be.above(rect(row).right / 2);
    await prefs.set('mn.name', undefined);
  });

  it('S3: the screen shows its filter, and hides it while app search is installed', async () => {
    const a = await mount(700);
    expect(a.$('.filter'), 'no app search: the filter').to.not.equal(null);
    const search = installSearch(ui);
    try {
      const b = await mount(700);
      expect(b.$('.filter'), 'app search is the finder').to.equal(null);
      expect(b.$('.row'), 'rows still show').to.not.equal(null);
    } finally { search.dispose(); }
  });

  it('S4: group chevrons show only in the stacked layout', async () => {
    const n = await mount(360), w = await mount(900);
    const shown = v => v.$$('.grp[data-g] .chev').map(i => getComputedStyle(i).display);
    expect(shown(n).length > 0 && shown(n).every(d => d !== 'none'), 'stacked: chevrons').to.equal(true);
    expect(shown(w).length > 0 && shown(w).every(d => d === 'none'), 'wide: none').to.equal(true);
    expect(w.$('.grp[aria-current=true]'), 'the current group is still marked').to.not.equal(null);
  });

  it('S5: the colour row echoes no value under the label; the hex is the swatch\'s description', async () => {
    const v = await mount(360), row = v.row('mn.tint');
    const sr = row.querySelector('.x3-sr-only');
    expect(sr.textContent).to.equal('#ffffff');
    expect(Math.round(rect(sr).width), 'not drawn').to.be.at.most(1);
    expect(row.querySelector('input[type=color]').getAttribute('aria-describedby').split(' ')).to.include(sr.id);
  });

  it('X6: rows draw no bottom line and have the roomier block padding', async () => {
    const v = await mount(700), cs = getComputedStyle(v.row('mn.sw'));
    expect(cs.borderBlockEndWidth).to.equal('0px');
    const space3 = parseFloat(getComputedStyle(v.el).getPropertyValue('--x3-space-3')) || 12;
    expect(parseFloat(cs.paddingBlockStart)).to.be.above(space3);
  });
});
