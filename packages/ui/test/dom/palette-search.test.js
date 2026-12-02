import {expect} from 'chai';
import {install} from '../../src/core/install.js';
import {createPalette} from '../../src/compositions/palette/index.js';
import '../../src/compositions/search/index.js';

// Both compositions default to Mod+K. Binding priority, not import or registration order, decides:
// with both loaded Mod+K opens search; the palette keeps Mod+Shift+P.
const ui = install(document);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const press = init => document.body.dispatchEvent(new KeyboardEvent('keydown', {bubbles: true, composed: true, cancelable: true, ...init}));
const MOD = () => (ui.keys.isMac ? {metaKey: true} : {ctrlKey: true});
const cleanup = [];
afterEach(() => { cleanup.splice(0).forEach(f => f()); localStorage.clear(); });

function mountSearch() {
  const el = document.createElement('x3ui-search');
  el.setAttribute('presentation', 'dialog');
  document.body.append(el);
  cleanup.push(() => { el.pick?.close(); el.remove(); });
  return el;
}

for (const order of ['search registered after the palette', 'search registered before the palette']) {
  describe(`Mod+K with both loaded (${order})`, () => {
    let search, palette;
    beforeEach(() => {
      ui.palette.dispose(); // the service's palette: rebuild so the order is ours
      if (order.includes('before')) { search = mountSearch(); palette = createPalette(ui); } else { palette = createPalette(ui); search = mountSearch(); }
      cleanup.push(() => { palette.close(); palette.dispose(); });
    });

    it('Mod+K opens search, not the palette', async () => {
      press({key: 'k', code: 'KeyK', ...MOD()});
      await sleep(60);
      expect(search.pick.isOpen).to.equal(true);
      expect(palette.pick.isOpen).to.equal(false);
    });

    it('Mod+Shift+P still opens the palette', async () => {
      press({key: 'P', code: 'KeyP', shiftKey: true, ...MOD()});
      await sleep(60);
      expect(palette.pick.isOpen).to.equal(true);
      expect(search.pick.isOpen).to.equal(false);
    });
  });
}

describe('Mod+K with only the palette', () => {
  it('the palette owns it when no search is present', async () => {
    ui.palette.dispose();
    const palette = createPalette(ui);
    cleanup.push(() => { palette.close(); palette.dispose(); });
    press({key: 'k', code: 'KeyK', ...MOD()});
    await sleep(60);
    expect(palette.pick.isOpen).to.equal(true);
  });
});
