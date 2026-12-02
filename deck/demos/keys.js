import {adopt} from './adopt.js';
import {createKeys, createContext} from '@3sln/ui';

// A recorder (press any chord: see what it identifies as and how it displays), a few bindings
// with a sequence (g h / g d) and a context flag, and a platform switch that rebuilds the
// registry so you can see Mac glyphs against PC words.
export default driver => {
  driver.panel('Demo', (container, signal) => {
    adopt(container);
    container.innerHTML = `
      <style>
        .k{font-size:var(--x3-text-sm);display:grid;gap:10px}
        .k kbd{font:var(--x3-text-xs) var(--x3-font-mono,ui-monospace,monospace);padding:1px 6px;border:1px solid var(--x3-line);border-radius:var(--x3-radius-1);background:var(--x3-surface-1)}
        .k .row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
        .k output{font-weight:600}
        .k #rec{width:16rem;padding:6px;border:1px dashed var(--x3-line-strong);border-radius:var(--x3-radius-2)}
        .k #log{margin:0;padding-left:1.1rem;max-height:7rem;overflow:auto}
      </style>
      <div class="k">
        <div class="row">Platform
          <label><input type="radio" name="plat" value="auto" checked> this device</label>
          <label><input type="radio" name="plat" value="mac"> Mac</label>
          <label><input type="radio" name="plat" value="pc"> PC</label>
          <label>Sequence timeout <select id="to"><option value="1500">1.5 s</option><option value="Infinity">wait (Esc, click or blur ends it)</option></select></label>
        </div>
        <input id="rec" placeholder="Click here, press any chord" readonly>
        <div>Identified as <output id="ident">nothing yet</output> shown as <output id="shown">nothing yet</output></div>
        <div class="row"><label><input type="checkbox" id="edit"> Edit mode (a manual flag)</label></div>
        <div>Try <kbd id="k-help"></kbd> <kbd id="k-h"></kbd> <kbd id="k-d"></kbd> (a sequence) and <kbd id="k-e"></kbd> (only in edit mode).
          Focus the box above and the sequences never complete there.</div>
        <div>Pending: <output id="pend">none</output></div>
        <ol id="log"></ol>
      </div>`;
    const q = s => container.querySelector(s);
    const log = text => { const li = document.createElement('li'); li.textContent = text; q('#log').prepend(li); };
    let keys, context, cleanups = [];
    function build(platform) {
      cleanups.forEach(f => f());
      cleanups = [];
      context = createContext();
      keys = createKeys({platform: platform === 'auto' ? undefined : platform === 'mac', context});
      keys.configure({sequenceTimeout: q('#to').value === 'Infinity' ? Infinity : Number(q('#to').value)});
      const bind = (id, k, label, extra) => keys.bind({id, keys: k, label, run: () => log(`${label} (${keys.format(k)})`), ...extra});
      bind('help', '?', 'Help');
      bind('go.home', 'g h', 'Go home');
      bind('go.docs', 'g d', 'Go to docs');
      bind('edit.open', 'e', 'Edit (edit mode)', {when: 'edit'});
      bind('palette', 'Mod+Shift+p', 'Palette', {allowInEditable: true});
      for (const [id, k] of [['k-help', '?'], ['k-h', 'g h'], ['k-d', 'g d'], ['k-e', 'e']]) q(`#${id}`).textContent = keys.format(k);
      keys.addEventListener('pending', e => {
        const d = e.detail;
        q('#pend').textContent = !d ? 'none' : d.deadEnd ? `dead end after ${d.prefix}` : `${d.prefix}: ${d.candidates.map(c => `${c.next} ${c.label}`).join(', ')}`;
      });
      cleanups.push(() => keys.dispose());
    }
    build('auto');
    const rec = q('#rec');
    rec.addEventListener('keydown', e => {
      if (['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) return;
      e.preventDefault();
      const id = keys.identify(e);
      q('#ident').textContent = id;
      q('#shown').textContent = keys.format(id);
    }, {signal});
    container.querySelectorAll('input[name=plat]').forEach(r => r.addEventListener('change', () => build(r.value), {signal}));
    q('#to').addEventListener('change', () => keys.configure({sequenceTimeout: q('#to').value === 'Infinity' ? Infinity : Number(q('#to').value)}), {signal});
    q('#edit').addEventListener('change', e => context.set('edit', e.target.checked), {signal});
    signal.addEventListener('abort', () => { cleanups.forEach(f => f()); container.replaceChildren(); });
  });
};
