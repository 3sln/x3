import {expect} from 'chai';

describe('smoke', () => {
  it('runs in a real browser', () => {
    const el = document.createElement('div');
    el.attachShadow({mode: 'open'});
    expect(el.shadowRoot).to.exist;
  });
});
