import {adopt} from './adopt.js';
import {install as installStatus, status} from '@3sln/x3/status';

// A workspace's plan and usage page: badges on the plan, a storage warning that can be dismissed, storage by kind
// as a segmented bar, seats and monthly sends as meters (sends near the limit: amber), and an export that shows a
// spinner, then a progress bar, then a callout.
let dismissed = false; // the app remembers the dismiss (here, until reload)
export default driver => {
  driver.panel('Plan and usage', (container, signal) => {
    installStatus(adopt(container));
    adopt(container, status); // the panel is a shadow root: it adopts the status sheet itself
    const app = document.createElement('div');
    app.innerHTML = `
      <style>
        .pu{display:grid;gap:var(--x3-space-4);max-inline-size:34rem}
        .pu header{display:flex;flex-wrap:wrap;align-items:center;gap:var(--x3-space-2)}
        .pu h3{font-size:var(--x3-text-lg);font-weight:var(--x3-weight-strong);margin-inline-end:auto}
        .pu .export{display:grid;gap:var(--x3-space-2);justify-items:start}
      </style>
      <div class="pu">
        <header><h3>Ana’s team</h3><span class="x3-badge x3-tone-info">Pro</span><span class="x3-badge x3-tone-success">Active</span></header>
        <div class="x3-callout x3-tone-warning" id="full"><x3-icon key="warning"></x3-icon>
          <div><div><strong>Storage almost full</strong><p>Uploads stop at 10 GB.</p></div><a class="x3-secondary" href="#storage">Manage storage</a></div>
          <button class="x3-quiet" aria-label="Dismiss"><x3-icon key="close"></x3-icon></button></div>
        <div class="x3-meter" role="group" aria-labelledby="st-l"><span id="st-l">Storage</span><span>9.2 GB of 10 GB</span>
          <div class="x3-segments" aria-hidden="true"><span style="--x3-share:58%"></span><span style="--x3-share:24%"></span><span style="--x3-share:10%"></span></div>
          <ul class="x3-legend"><li>Mail 5.8 GB</li><li>Files 2.4 GB</li><li>Photos 1 GB</li></ul></div>
        <div class="x3-meter"><label for="seats">Seats</label><span id="seats-v">7 of 10</span>
          <meter id="seats" min="0" max="10" low="8" high="9" optimum="0" value="7" aria-describedby="seats-v"></meter></div>
        <div class="x3-meter"><label for="sends">Monthly sends</label><span id="sends-v">9,600 of 10,000</span>
          <meter id="sends" min="0" max="10000" low="8000" high="9999" optimum="0" value="9600" aria-describedby="sends-v"></meter></div>
        <div class="export"><div hidden class="x3-meter" style="inline-size:100%"><label for="ex">Exporting</label><span id="ex-v"></span>
          <progress id="ex" max="8" aria-describedby="ex-v"></progress></div><div role="status" style="inline-size:100%"></div>
          <button class="x3-secondary" id="go">Export workspace</button></div>
      </div>`;
    container.append(app);
    const $ = s => app.querySelector(s), go = $('#go'), bar = $('.export .x3-meter'), done = $('[role=status]');
    const full = $('#full');
    if (dismissed) full.remove();
    full.querySelector('button').addEventListener('click', () => { dismissed = true; full.remove(); go.focus(); }, {signal});
    let timer = 0, n = 0;
    const step = () => {
      bar.hidden = false;
      $('#ex').value = n;
      $('#ex-v').textContent = `${n} of 8 files`;
      if (n++ < 8) { timer = setTimeout(step, 350); return; }
      bar.hidden = true;
      go.removeAttribute('aria-busy');
      go.textContent = 'Export workspace';
      done.innerHTML = `<div class="x3-callout x3-tone-success"><x3-icon key="check"></x3-icon>
        <div><div><strong>Export ready</strong><p>8 files, 9.2 GB. The link works for 7 days.</p></div><a class="x3-primary" href="#download">Download</a></div></div>`;
    };
    go.addEventListener('click', () => {
      if (go.getAttribute('aria-busy')) return;
      go.setAttribute('aria-busy', 'true');
      go.innerHTML = '<span class="x3-spinner" aria-hidden="true"></span> Preparing…';
      done.replaceChildren();
      n = 0;
      timer = setTimeout(step, 900);
    }, {signal});
    signal.addEventListener('abort', () => { clearTimeout(timer); container.replaceChildren(); });
  });
};
