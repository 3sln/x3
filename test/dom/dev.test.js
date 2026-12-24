// install(doc, {dev: true}): the warnings are on and the reserved-chord tables load at once; a plain install says
// nothing and loads no tables until something asks for them (the keymap editor's loadReserved()).
import {expect} from 'chai';
import {install} from '../../src/core/index.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const fetched = () => performance.getEntriesByType('resource').some(e => e.name.includes('/reserved-tables.js'));

describe('install({dev})', () => {
  it('a plain install warns about nothing and loads no reserved tables; a dev install loads them and warns', async () => {
    const frame = document.createElement('iframe');
    document.body.append(frame);
    const warn = console.warn, seen = [];
    const quiet = install(document);
    console.warn = (...args) => seen.push(args.join(' '));
    try {
      expect(quiet.dev).to.equal(false);
      expect(() => { quiet.dev = true; }).to.throw(TypeError);
      quiet.bindings.bind({id: 'quiet', keys: ['Hyper+K', 'Mod+W'], run() {}});
      quiet.flags.cell('dev.test.typo');
      await sleep(20);
      expect(fetched(), 'no tables for a plain install').to.equal(false);
      expect(seen).to.deep.equal([]);

      const ui = install(frame.contentDocument, {dev: true});
      expect(ui.dev).to.equal(true);
      ui.bindings.bind({id: 'close', keys: ['Hyper+K', 'Mod+W'], run() {}});
      ui.flags.cell('dev.test.typo');
      await ui.bindings.loadReserved();
      await sleep(20);
      expect(fetched(), 'a dev install loads the tables').to.equal(true);
      const said = seen.join(' | ');
      expect(said).to.include('reserved');
      expect(said).to.include('Hyper+K');
      expect(said).to.include('dev.test.typo');
      expect(seen.filter(s => s.includes('quiet')), 'the plain install stays quiet').to.deep.equal([]);
      ui.dispose();
    } finally {
      console.warn = warn;
      quiet.dispose();
      frame.remove();
    }
  });

  it('checks for programming errors throw without dev, and prefs.set with a bad value resolves {ok: false}', async () => {
    const frame = document.createElement('iframe');
    document.body.append(frame);
    const ui = install(frame.contentDocument);
    try {
      expect(() => ui.commands.register({name: 'x', label: () => 'x', run() {}})).to.throw(TypeError, /label/);
      expect(() => ui.bindings.bind({id: 'x', keys: ['K']})).to.throw(TypeError, /run/);
      expect(() => ui.prefs.define({id: 'x', type: 'nope'})).to.throw(TypeError, /unknown type/);
      ui.prefs.define({id: 'dev.size', type: 'choice', options: [{value: 's'}, {value: 'm'}], default: 'm'});
      const bad = await ui.prefs.set('dev.size', 'xl');
      expect(bad.ok).to.equal(false);
      expect(await ui.prefs.set('dev.missing', 1)).to.deep.equal({ok: false, error: 'not defined'});
    } finally {
      ui.dispose();
      frame.remove();
    }
  });
});
