// @3sln/x3/qr: the element. The squares themselves: test/node/qr.test.mjs.
import {expect} from 'chai';
import {install} from '../../src/core/install.js';
import {install as installQr, encode} from '../../src/compositions/qr/index.js';

const ui = install(document);
installQr(ui);
afterEach(() => document.querySelectorAll('x3-qr').forEach(e => e.remove()));

describe('<x3-qr>', () => {
  it('draws its value dark on white with a quiet edge, as one named picture, and follows a change', () => {
    document.documentElement.dataset.theme = 'dark';
    document.body.insertAdjacentHTML('beforeend', '<x3-qr value="https://app.example/a" label="Invitation"></x3-qr>');
    const el = document.querySelector('x3-qr'), svg = () => el.shadowRoot.querySelector('svg');
    expect([el.getAttribute('role'), el.getAttribute('aria-label')]).to.deep.equal(['img', 'Invitation']);
    expect(svg().getAttribute('viewBox')).to.equal(`0 0 ${encode(el.value).length + 8} ${encode(el.value).length + 8}`);
    expect([...svg().querySelectorAll('path')].map(p => getComputedStyle(p).fill)).to.deep.equal(['rgb(255, 255, 255)', 'rgb(0, 0, 0)']);
    const r = el.getBoundingClientRect(), was = svg().innerHTML;
    expect(Math.round(r.width)).to.equal(Math.round(r.height));
    el.value = 'https://app.example/b';
    expect(svg().innerHTML).to.not.equal(was);
    el.value = '';
    expect(svg()).to.equal(null);
    delete document.documentElement.dataset.theme;
  });
});
