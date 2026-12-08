import {adopt} from './adopt.js';
import {explain} from './explain.js';
import {spine} from './spine.js';
import * as feedback from '@3sln/ui/feedback';

// A small notes app with "Report a problem": the form's submit hook receives the report and the demo prints it.
// Nothing is sent anywhere.
export default driver => {
  driver.panel('Notes', (container, signal) => {
    const ui = adopt(container), {commands} = spine(ui);
    const {steps, narrate} = explain(container);
    container.append(steps(
      'Press <b>Report a problem</b> (or <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>F</kbd>), choose a kind and write a message.',
      'Press <b>Capture app view</b> (desktop Chrome or Edge) and choose <i>this tab</i>. The form steps aside and a small toolbar stays over the app: press <b>Capture</b> for each shot, open the count to review or remove, then <b>Done</b>.',
      'Add an image with <b>Add screenshot</b> or a file with <b>Attach files</b>, then <b>Send</b>. The report appears below.',
      'Tick <b>Pretend the network is down</b> and send: the error appears and your draft stays.'));
    const app = document.createElement('div');
    app.innerHTML = `
      <style>
        .fb{display:grid;gap:var(--x3-space-3);max-inline-size:36rem}
        .fb ul{list-style:none;margin:0;padding:0;display:grid;gap:var(--x3-space-1)}
        .fb li{padding:var(--x3-space-2) var(--x3-space-3);border:1px solid var(--x3-line);border-radius:var(--x3-radius-2)}
        .fb .row{display:flex;gap:var(--x3-space-3);align-items:center;flex-wrap:wrap}
        .fb pre{margin:0;padding:var(--x3-space-3);background:var(--x3-surface-2);border-radius:var(--x3-radius-2);font-size:var(--x3-text-xs);white-space:pre-wrap;overflow-wrap:anywhere}
      </style>
      <div class="fb">
        <ul aria-label="Notes"><li>Buy oat milk and coffee filters</li><li>Call the plumber about the sink</li><li>Book train tickets for Friday</li></ul>
        <div class="row"><button class="x3-secondary" id="open">Report a problem</button>
          <label><input type="checkbox" id="down"> Pretend the network is down</label></div>
        <p id="got" hidden>The app received this report. Nothing was sent anywhere.</p>
        <pre id="report" hidden aria-label="The report that submit received"></pre>
      </div>`;
    container.append(app);
    const say = narrate(), $ = s => app.querySelector(s);
    const show = r => JSON.stringify(r, (k, v) => (v instanceof Blob ? {name: v.name, type: v.type, size: v.size} : v), 2);
    const fb = feedback.install(ui, {
      commands,
      submit: async (report, {signal: s}) => {
        await new Promise(r => setTimeout(r, 600));
        if (s.aborted) return;
        if ($('#down').checked) throw new Error('The network is down');
        $('#got').hidden = $('#report').hidden = false;
        $('#report').textContent = show(report);
        say(`submit received ${report.attachments.length} attachment${report.attachments.length === 1 ? '' : 's'}; the app decides where the report goes.`);
      },
    });
    $('#open').addEventListener('click', () => fb.open(), {signal});
    signal.addEventListener('abort', () => { fb.dispose(); container.replaceChildren(); });
  });
};
