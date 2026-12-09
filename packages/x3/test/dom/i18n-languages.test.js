import {expect} from 'chai';
import {install} from '../../src/core/install.js';
import {i18n} from '../../src/core/i18n.js';
import {shipped} from '../../src/i18n/index.js';
import {install as installSelect} from '../../src/compositions/select/index.js';

// A component renders the shipped catalogue of its element's language, through the window chain and the locale index.
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (fn, ms = 2000) => { const t = performance.now(); while (!fn() && performance.now() - t < ms) await sleep(15); return !!fn(); };
const ui = install(document);
installSelect(ui);

const many = n => Array.from({length: n}, (_, i) => ({value: `v${i}`, label: `Item ${i + 1}`}));
const made = [];
afterEach(() => made.splice(0).forEach(e => e.remove()));

/** A select inside a wrapper with `lang` (and `dir`), its language's catalogue loaded. */
async function mk(lang, dir) {
  const box = document.createElement('div');
  box.lang = lang;
  if (dir) box.dir = dir;
  const el = document.createElement('x3ui-select');
  el.setAttribute('aria-label', 'Things');
  el.options = many(14);
  box.append(el);
  document.body.append(box);
  made.push(box);
  i18n.for(box, 'x3ui')('Close'); // the first lookup starts the catalogue load
  await i18n.ready();
  el.show();
  await until(() => el.open);
  return el;
}
const filter = el => el.shadowRoot.querySelector('input');
const count = el => el.shadowRoot.querySelector('.x3-sr-only[role=status]').textContent;
const type = async (el, q) => {
  filter(el).value = q;
  filter(el).dispatchEvent(new Event('input', {bubbles: true}));
  await until(() => count(el) !== '' || q === '');
  return count(el);
};
const catalogue = async tag => (await shipped[tag]()).default['x3ui.select'];
const plural = (lang, form, n) => form.replace('{#}', new Intl.NumberFormat(lang).format(n));

describe('i18n: components in the shipped languages', () => {
  it('ar: an RTL select shows Arabic text and the Arabic plural form', async () => {
    const el = await mk('ar', 'rtl');
    const c = await catalogue('ar');
    expect(filter(el).placeholder).to.equal(c['Search options']);
    expect(filter(el).getAttribute('aria-label')).to.equal(c['Filter options']);
    expect(getComputedStyle(filter(el)).direction).to.equal('rtl');
    expect(await type(el, 'Item 1')).to.equal(plural('ar', c['{#} matches'].few, 6)); // 1, 10–14: six is "few" in Arabic
    el.hide();
  });

  it('ja: Japanese text, and one plural form for every count', async () => {
    const el = await mk('ja');
    const c = await catalogue('ja');
    expect(filter(el).placeholder).to.equal(c['Search options']);
    expect(await type(el, 'Item 1')).to.equal(plural('ja', c['{#} matches'].other, 6));
    el.hide();
  });

  it('ru: one, few and many forms by count', async () => {
    const el = await mk('ru');
    const c = await catalogue('ru');
    expect(filter(el).placeholder).to.equal(c['Search options']);
    expect(await type(el, 'Item 2')).to.equal(plural('ru', c['{#} matches'].one, 1));
    expect(await type(el, 'Item 1')).to.equal(plural('ru', c['{#} matches'].many, 6));
    el.options = many(3).concat({value: 'x', label: 'Other'});
    await type(el, '');
    expect(await type(el, 'Item')).to.equal(plural('ru', c['{#} matches'].few, 3));
    el.hide();
  });

  it('zh-TW resolves to Traditional Chinese, zh-CN to Simplified', async () => {
    const [hant, hans] = [await catalogue('zh-Hant'), await catalogue('zh-Hans')];
    const tw = await mk('zh-TW');
    expect(filter(tw).placeholder).to.equal(hant['Search options']);
    tw.hide();
    const cn = await mk('zh-CN');
    expect(filter(cn).placeholder).to.equal(hans['Search options']);
    expect(hant['Search options']).to.not.equal(hans['Search options']);
    cn.hide();
  });
});
