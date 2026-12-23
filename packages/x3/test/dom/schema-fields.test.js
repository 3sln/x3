// A form from JSON Schema (P5.114): the deck demo's two panels, edited through their controls; reasons on the right
// field, translated; right to left; phone and desktop widths. Chromium, Firefox.
import {expect} from 'chai';
import {install} from '../../src/core/install.js';
import {i18n} from '../../src/core/i18n.js';
import {shipped} from '../../src/i18n/index.js';
import {install as installFields, adaptiveFields} from '../../src/compositions/adaptive-fields/index.js';
import {fromJSONSchema, toValue} from '../../src/compositions/adaptive-fields/json-schema.js';
import demo from '../../../../deck/demos/schema-fields.js';

const ui = install(document);
const fl = installFields(ui);
document.adoptedStyleSheets = [...document.adoptedStyleSheets, adaptiveFields(document)];
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (fn, ms = 2000) => { const t = performance.now(); while (!fn() && performance.now() - t < ms) await sleep(15); return !!fn(); };
const hosts = [];
afterEach(() => { hosts.splice(0).forEach(h => { h.ac.abort(); h.remove(); }); });

/** The demo's panels in a host `width` px wide, with `lang` and `dir`. */
async function mount({width = 640, lang, dir} = {}) {
  const host = document.body.appendChild(document.createElement('div')), panels = [];
  host.ac = new AbortController();
  hosts.push(host);
  host.style.inlineSize = `${width}px`;
  if (lang) host.lang = lang;
  if (dir) host.dir = dir;
  demo({property: () => ({subscribe: fn => { fn(undefined); return {unsubscribe() {}}; }}), panel: (name, fn) => panels.push({name, fn})});
  const c = {};
  for (const p of panels) { c[p.name] = host.appendChild(document.createElement('div')); p.fn(c[p.name], host.ac.signal); }
  if (lang) { i18n.for(host, 'x3.pick')('needs a value'); await i18n.ready(); }
  await sleep(50);
  return c;
}
const rowOf = (c, label) => [...c.querySelectorAll('.sf-row')].find(r => r.firstElementChild.textContent === label);
const control = (c, label) => rowOf(c, label).querySelector('input, x3-select, [role=switch]');
const type = (input, text) => { input.focus(); input.value = text; input.dispatchEvent(new Event('input', {bubbles: true})); input.dispatchEvent(new Event('change', {bubbles: true})); };
const alertIn = row => row.querySelector('[role=alert]')?.textContent ?? '';
const send = c => c.querySelector('button.x3-primary').click();

describe('a schema form', () => {
  it('renders the contract: nested client in a fieldset, read-only id, kinds as inputs', async () => {
    const {Contract: c} = await mount();
    const legend = c.querySelector('fieldset > legend');
    expect(legend.textContent).to.equal('Client');
    expect(legend.parentElement.querySelectorAll('.sf-row').length).to.equal(2);
    expect(control(c, 'Email').type).to.equal('email');
    expect(control(c, 'Starts').type).to.equal('date');
    expect(control(c, 'Contract').readOnly).to.equal(true);
    expect(control(c, 'Contract').value).to.equal('C-2026-014');
    expect(control(c, 'Name').value).to.equal('Ada Lovelace', 'starts from fromValue');
    expect(control(c, 'Hours a week').type, 'a bounded integer with 59 steps is a slider').to.equal('range');
    expect(control(c, 'Hourly rate').type).to.equal('number');
    expect(rowOf(c, 'PO number').querySelector('small').textContent).to.equal('Such as PO-1042');
  });

  it('edits values and shows each reason on its own field; a good form sends the nested value', async () => {
    const {Contract: c} = await mount();
    type(control(c, 'PO number'), 'PO-x');
    expect(alertIn(rowOf(c, 'PO number')), 'the control checks the pattern as it commits').to.equal('Not in the expected format');
    send(c);
    expect(alertIn(rowOf(c, 'Email'))).to.equal('Needs a value');
    expect(alertIn(rowOf(c, 'Starts'))).to.equal('Needs a value');
    expect(alertIn(rowOf(c, 'PO number')), 'a draft the control refused stays marked').to.equal('Not in the expected format');
    expect(alertIn(rowOf(c, 'Name'))).to.equal('');
    expect(control(c, 'Email').getAttribute('aria-invalid')).to.equal('true');
    expect(document.getElementById(control(c, 'Email').getAttribute('aria-errormessage')).textContent).to.equal('Needs a value');
    expect(c.querySelector('pre').textContent).to.equal('');
    type(control(c, 'Email'), 'ada@example.com');
    expect(alertIn(rowOf(c, 'Email')), 'a good value clears its reason').to.equal('');
    type(control(c, 'Starts'), '2026-12-31');
    type(control(c, 'PO number'), 'PO-1042');
    type(control(c, 'Hourly rate'), '85.555');
    expect(alertIn(rowOf(c, 'Hourly rate'))).to.equal('Use a multiple of 0.01');
    type(control(c, 'Hourly rate'), '90.5');
    send(c);
    expect(c.querySelectorAll('[aria-invalid=true]').length).to.equal(0);
    const sent = JSON.parse(c.querySelector('pre').textContent.replace(/^Sent /, ''));
    expect(sent).to.deep.equal({client: {name: 'Ada Lovelace', email: 'ada@example.com'}, starts: '2026-12-31', rate: 90.5, hours: 40, po: 'PO-1042'});
  });

  it('the preferences panel applies each change: sections from the nested objects', async () => {
    const {Preferences: c} = await mount();
    expect([...c.querySelectorAll('legend')].map(l => l.textContent)).to.deep.equal(['Reading', 'Appearance']);
    const page = c.querySelector('.sf-page'), sw = control(c, 'Justify text');
    expect(getComputedStyle(page).textAlign).to.not.equal('justify');
    sw.click();
    expect(sw.getAttribute('aria-checked')).to.equal('true');
    expect(getComputedStyle(page).textAlign).to.equal('justify');
    const spacing = control(c, 'Line spacing');
    expect([spacing.min, spacing.max, spacing.step]).to.deep.equal(['1', '2', '0.1']);
    spacing.value = '1.8';
    spacing.dispatchEvent(new Event('change', {bubbles: true}));
    expect(page.style.lineHeight).to.equal('1.8');
  });

  it('reasons are translated in the form\'s language, and the form lays out right to left', async () => {
    const {Contract: c} = await mount({lang: 'he', dir: 'rtl'});
    const he = (await shipped.he()).default['x3.pick'];
    send(c);
    const email = rowOf(c, 'Email');
    expect(alertIn(email)).to.equal(he['needs a value']);
    const [label, ctl] = email.children, r = el => el.getBoundingClientRect();
    expect(getComputedStyle(email).direction).to.equal('rtl');
    expect(r(label).left, 'the label is on the right').to.be.greaterThan(r(ctl).left);
    const why = email.querySelector('[role=alert]').getBoundingClientRect();
    expect(why.right).to.be.closeTo(r(email).right, 1, 'the reason starts at the row\'s start edge');
  });

  it('phone width: every row stacks its control under its label', async () => {
    const {Contract: c} = await mount({width: 340});
    for (const row of c.querySelectorAll('.sf-row')) {
      const [label, ctl] = row.children;
      expect(ctl.getBoundingClientRect().top, label.textContent).to.be.at.least(label.getBoundingClientRect().bottom - 1);
    }
    const wide = (await mount({width: 760})).Contract;
    for (const row of wide.querySelectorAll('.sf-row')) {
      const [label, ctl] = row.children;
      expect(ctl.getBoundingClientRect().top, label.textContent).to.be.below(label.getBoundingClientRect().bottom - 1);
    }
  });

  it('server-rendered: the same schema as native controls posts nested names that toValue reads back', async () => {
    const schema = {type: 'object', required: ['client', 'rate'], properties: {
      id: {type: 'string', readOnly: true, default: 'C-1'},
      client: {type: 'object', title: 'Client', required: ['email'], properties: {email: {type: 'string', title: 'Email', format: 'email'}, vip: {type: 'boolean', title: 'VIP'}}},
      rate: {type: 'number', title: 'Rate', minimum: 0, multipleOf: 0.5},
      plan: {type: 'string', title: 'Plan', enum: ['free', 'pro']},
    }};
    const params = fromJSONSchema(schema), form = document.body.appendChild(document.createElement('form'));
    hosts.push(Object.assign(form, {ac: new AbortController()}));
    form.innerHTML = (await import('../../src/ssr/index.js')).ssr.controls(params, {values: {'client/email': 'a@b.co', rate: 2}});
    expect(form.querySelector('fieldset > legend').textContent).to.equal('Client');
    expect(form.querySelector('fieldset').contains(form.elements['client/email'])).to.equal(true);
    expect(form.elements['client/email'].type).to.equal('email');
    expect(form.elements['client/email'].required).to.equal(true);
    expect(form.checkValidity(), 'the browser checks the native constraints with no script').to.equal(true);
    form.elements['client/vip'].click();
    form.elements.plan.value = 'pro';
    expect(toValue(params, new FormData(form))).to.deep.equal({value: {client: {email: 'a@b.co', vip: true}, rate: 2, plan: 'pro'}, errors: {}});
    form.elements.rate.value = '2.25';
    expect(form.elements.rate.validity.stepMismatch, 'a step the server also refuses').to.equal(true);
    expect(String(toValue(params, new FormData(form)).errors.rate)).to.equal('use a multiple of 0.5');
  });

  it('fl.message translates a toValue reason, with its count or bound', async () => {
    const box = document.body.appendChild(document.createElement('div'));
    box.lang = 'de';
    hosts.push(Object.assign(box, {ac: new AbortController()}));
    i18n.for(box, 'x3.pick')('needs a value');
    await i18n.ready();
    const de = (await shipped.de()).default['x3.pick'];
    const {errors} = toValue(fromJSONSchema({type: 'object', required: ['a'], properties: {a: {type: 'string'}, b: {type: 'string', minLength: 2}, n: {type: 'number', multipleOf: 0.5}}}), {b: 'x', n: 0.7});
    const cap = s => s[0].toLocaleUpperCase('de') + s.slice(1);
    expect(fl.message(errors.a, box)).to.equal(cap(de['needs a value']));
    expect(fl.message(errors.b, box)).to.equal(cap(de['use at least {#} characters'].other.replace('{#}', '2')));
    expect(fl.message(errors.n, box)).to.equal(cap(de['use a multiple of {step}'].replace('{step}', '0.5')));
    expect(fl.message(errors.a)).to.equal('Needs a value', 'the page\'s language by default');
  });
});
