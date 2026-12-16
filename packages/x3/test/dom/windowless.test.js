// A document that loses its window (an iframe removed while work for it is still pending: a lazy install, a
// popover's toggle event) must not throw. Firefox throws on upgrading elements in such a document and runs the
// popover's queued toggle event there with no window.
import {expect} from 'chai';
import {install} from '../../src/core/install.js';
import * as select from '../../src/compositions/select/index.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function caught(fn) {
  const errors = [],
    on = e => errors.push(e.message);
  addEventListener('error', on);
  try {
    await fn();
    await sleep(30);
  } finally {
    removeEventListener('error', on);
  }
  return errors;
}

describe('a document that has lost its window', () => {
  it('a lazy install that resolves after its iframe was removed defines nothing and throws nothing', async () => {
    const f = document.body.appendChild(document.createElement('iframe')),
      doc = f.contentDocument,
      ui = install(doc);
    doc.body.append(doc.createElement('x3-select'));
    f.remove();
    expect(
      await caught(() => {
        select.install(ui);
      }),
    ).to.deep.equal([]);
  });

  for (const late of ['open', 'close'])
    it(`a popover's ${late} in an iframe removed before its toggle event runs throws nothing`, async () => {
      const f = document.body.appendChild(document.createElement('iframe')),
        doc = f.contentDocument;
      install(doc);
      doc.body.innerHTML =
        '<button popovertarget="p">Open</button><x3-popover id="p">Hello</x3-popover>';
      const p = doc.getElementById('p');
      if (late === 'close') {
        p.showPopover();
        await sleep(30);
      }
      expect(
        await caught(() => {
          late === 'open' ? p.showPopover() : p.hidePopover();
          f.remove();
        }),
      ).to.deep.equal([]);
    });
});
