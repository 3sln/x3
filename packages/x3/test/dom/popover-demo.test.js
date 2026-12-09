import {expect} from 'chai';
import popoverDemo from '../../../../deck/demos/popover.js';

describe('the popover demo', () => {
  it('applies the filters live: no apply button, and the trigger counts the matches', async () => {
    const ps = [], host = document.body.appendChild(document.createElement('div')), ac = new AbortController();
    popoverDemo({property: () => ({subscribe: fn => { fn(undefined); return {unsubscribe() {}}; }}), panel: (n, fn) => ps.push(fn)});
    const c = host.appendChild(document.createElement('div'));
    ps[0](c, ac.signal);
    try {
      const form = c.querySelector('#filters form');
      expect(form.querySelector('button'), 'a one-step surface needs no commit').to.equal(null);
      const box = form.elements.unread;
      box.checked = true;
      box.dispatchEvent(new Event('change', {bubbles: true}));
      expect([...c.querySelectorAll('.inbox li')].filter(li => !li.hidden)).to.have.length(2);
      expect(c.querySelector('#filter span').textContent).to.equal('Filters · 2');
    } finally { ac.abort(); host.remove(); }
  });
});
