import {adopt} from './adopt.js';
import * as qr from '@3sln/x3/qr';

// A field and the code for what is in it.
export default driver => {
  driver.panel('QR code', (container, signal) => {
    const ui = adopt(container), q = qr.install(ui);
    container.innerHTML = `<style>.qd{display:grid;gap:var(--x3-space-4);justify-items:start;padding:var(--x3-space-3)}.qd input{inline-size:min(24rem,100%)}</style>
      <div class="qd"><div class="x3-field"><label for="qv">Link</label><input id="qv" value="https://app.example/invite/4821" maxlength="300"></div><x3-qr label="QR code for the link"></x3-qr></div>`;
    const el = container.querySelector('x3-qr'), f = container.querySelector('input');
    el.value = f.value;
    f.addEventListener('input', () => { el.value = f.value; }, {signal});
    signal.addEventListener('abort', () => { q.dispose(); container.replaceChildren(); });
  });
};
