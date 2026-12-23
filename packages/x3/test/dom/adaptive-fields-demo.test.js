// The adaptive fields demo's layout: the duration stepper and one control column. Chromium, Firefox.
import {expect} from 'chai';
import {setViewport} from '@web/test-runner-commands';
import {install} from '../../src/core/install.js';
import fieldsDemo from '../../../../deck/demos/adaptive-fields.js';

import {install as installFields} from '../../src/compositions/adaptive-fields/index.js';
import {adaptiveFields} from '../../src/compositions/adaptive-fields/index.js';

const ui = install(document);
installFields(ui);
document.adoptedStyleSheets = [...document.adoptedStyleSheets, adaptiveFields(document)]; // the demo adopts it in its shadow root
const sleep = ms => new Promise(r => setTimeout(r, ms));
const hosts = [];
afterEach(async () => { hosts.splice(0).forEach(h => h.remove()); await setViewport({width: 800, height: 600}); });
const run = async width => {
  const ps = [], host = document.body.appendChild(document.createElement('div'));
  hosts.push(host);
  host.style.inlineSize = `${width}px`;
  fieldsDemo({property: () => ({subscribe: fn => { fn(undefined); return {unsubscribe() {}}; }}), panel: (n, fn) => ps.push(fn)});
  const c = host.appendChild(document.createElement('div'));
  ps[0](c, new AbortController().signal);
  await sleep(200);
  return c;
};
const rect = el => el.getBoundingClientRect();

describe('adaptive fields demo layout', () => {
  it('the duration steppers are quiet round icon buttons beside the field, named by minutes', async () => {
    const c = await run(600), box = c.querySelector('.af-duration'), [less, more] = box.querySelectorAll('button');
    expect(less.getAttribute('aria-label')).to.equal('5 minutes less');
    expect(more.getAttribute('aria-label')).to.equal('5 minutes more');
    for (const b of [less, more]) {
      expect(b.classList.contains('x3-quiet') && b.classList.contains('x3-round')).to.equal(true);
      expect(b.textContent.trim(), 'an icon, not text').to.equal('');
      expect(b.querySelector('x3-icon')).to.not.equal(null);
    }
    const input = box.querySelector('input'), mid = r => r.top + r.height / 2;
    expect(mid(rect(less))).to.be.closeTo(mid(rect(input)), 2);
    expect(rect(input).width, 'the field carries the weight').to.be.greaterThan(rect(less).width * 2);
    more.click();
    expect(input.value).to.equal('35:00');
    input.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true, cancelable: true}));
  });

  it('every inline control shares one column width, and the rows stack together or not at all', async () => {
    let c = await run(600);
    const controls = () => [...c.querySelectorAll('.af-row')].map(r => r.lastElementChild);
    const widths = controls().filter(e => !e.matches('.x3f-switch')).map(e => Math.round(rect(e).width));
    expect(new Set(widths).size, `one width: ${widths}`).to.equal(1);
    const rows = [...c.querySelectorAll('.af-row')], side = rows.map(r => rect(r.lastElementChild).top < rect(r.firstElementChild).bottom - 1);
    expect(side.every(Boolean), 'wide: all inline').to.equal(true);
    hosts.pop().remove();
    c = await run(320);
    const stacked = [...c.querySelectorAll('.af-row')].map(r => rect(r.lastElementChild).top >= rect(r.firstElementChild).bottom - 1);
    expect(stacked.every(Boolean), `narrow: all stack together ${stacked}`).to.equal(true);
  });
});
