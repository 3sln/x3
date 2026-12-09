import {expect} from 'chai';
import {createI18n} from '../../src/core/i18n.js';
import es from '../../src/i18n/es.js';

describe('i18n: locale from the DOM', () => {
  let host;
  afterEach(() => host?.remove());

  it('uses the nearest [lang], through a shadow root, else <html lang>', () => {
    const i = createI18n({shipped: tag => (tag === 'es' ? Promise.resolve({default: es}) : undefined)});
    host = document.createElement('div');
    host.lang = 'es';
    document.body.append(host);
    const root = host.attachShadow({mode: 'open'});
    const inner = document.createElement('span');
    root.append(inner);
    expect(i.locale(inner)).to.equal('es');
    const other = document.createElement('span');
    other.lang = 'fr';
    root.append(other);
    expect(i.locale(other)).to.equal('fr');
    expect(i.locale(document.body)).to.equal(document.documentElement.lang || 'en');
  });

  it('refresh(root) re-renders watchers in a shadow root once the shipped catalogue lands', async () => {
    const i = createI18n({shipped: tag => (tag === 'es' ? Promise.resolve({default: es}) : undefined)});
    host = document.createElement('div');
    host.lang = 'es';
    document.body.append(host);
    const root = host.attachShadow({mode: 'open'});
    const btn = document.createElement('button');
    root.append(btn);
    const render = () => (btn.textContent = i.text(btn, tr => tr('Close'), 'x3ui'));
    i.watch(btn, render);
    render();
    expect(btn.textContent).to.equal('Close');
    await i.ready();
    await new Promise(r => setTimeout(r, 0));
    expect(btn.textContent).to.equal('Cerrar');
    expect(i.refresh(document.body)).to.equal(1);
  });

  it('adding or disposing an override re-renders watchers', () => {
    const i = createI18n();
    host = document.createElement('div');
    host.lang = 'es';
    document.body.append(host);
    const root = host.attachShadow({mode: 'open'});
    const btn = document.createElement('button');
    root.append(btn);
    const stop = i.watch(btn, () => (btn.textContent = i.text(btn, tr => tr('Close'), 'x3ui')));
    i.add('es', {x3ui: {Close: 'Base'}});
    expect(btn.textContent).to.equal('Base');
    const off = i.add('es', {x3ui: {Close: 'Override'}});
    expect(btn.textContent).to.equal('Override');
    off();
    expect(btn.textContent).to.equal('Base');
    stop();
  });
});
