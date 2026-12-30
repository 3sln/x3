import {explain} from './explain.js';
import {deviceFrame, installOnDevice} from './device.js';
import {install} from '@3sln/x3';
import {cell, derive} from '@3sln/dodo/reactive';
import * as nook from '@3sln/x3/nook';
import * as toast from '@3sln/x3/toast';
import * as shell from '@3sln/x3/shell';

// A small work app with five destinations. Each page declares its actions once: with the nook on they are its first group,
// with it off they are the header's "⋯". The navigation is the same commands either way. "Use the nook" in Settings (or
// the nook's own options) switches; nothing in the page changes. The page is capped at 40rem: on a wide window the header
// and the page share one centred column while the navigation stays at the edge. Each panel is its own page (an iframe) with its own app id.
const PAGES = [
  ['inbox', 'Inbox', 'home', ['Mark all read', 'Sort by sender'], ['Ada: Launch notes', 'Ben: Invoice for May', 'Cleo: Lunch on Friday?']],
  ['today', 'Today', 'calendar', ['New event', 'Jump to a date'], ['9:30 Stand-up', '13:00 Design review', '16:00 One-to-one']],
  ['projects', 'Projects', 'folder', ['New project'], ['Launch site', 'Mobile app', 'Quarterly report']],
  ['people', 'People', 'users', ['Invite someone', 'Export contacts'], ['Ada Lovelace', 'Ben Okri', 'Cleo Hart']],
  ['settings', 'Settings', 'settings', [], []],
];
const CSS = `html,body{margin:0;background:var(--x3-bg);color:var(--x3-fg);font-family:var(--x3-font-ui)}
x3-nook-frame{display:block}x3-shell{--x3-shell-page-max-inline-size:40rem}
.rows{list-style:none;margin:0;padding:0;display:grid;gap:1px;background:var(--x3-line);border-radius:var(--x3-radius-2);overflow:hidden}
.rows li{padding:var(--x3-space-3);background:var(--x3-bg)}.set{display:flex;align-items:center;gap:var(--x3-space-3);min-block-size:var(--x3-hit)}`;

function app(doc, ui, signal, id) {
  doc.documentElement.style.colorScheme = 'light dark';
  const toaster = toast.install(ui), n = nook.install(ui, {toast: toaster}), sh = shell.install(ui, {nook: n});
  doc.body.innerHTML = `<style>${CSS}</style><x3-nook-frame app="${id}"><x3-shell label="Sections"><a class="x3-shell-brand" href="#inbox"><x3-icon key="mail"></x3-icon><span>Postbox</span></a><main><div class="pg"></div></main></x3-shell></x3-nook-frame>`;
  const at = cell('inbox'), body = doc.querySelector('.pg');
  let page = null;
  const go = name => {
    const [, label, , acts, rows] = PAGES.find(p => p[0] === name);
    at.setValue(name);
    page?.dispose();
    const actions = acts.map(a => ({label: a, run: () => toaster.show(a)}));
    if (name === 'inbox') actions.push('-', {label: 'Empty folder', description: 'Its mail goes to Trash', danger: true, run: () => toaster.show('Folder emptied', {undo: () => {}})});
    page = sh.page({title: label, actions});
    body.innerHTML = name === 'settings' ? '<label class="set"><input type="checkbox" role="switch"> Use the nook</label>' : '<ul class="rows"></ul>';
    for (const r of rows) body.firstChild.append(Object.assign(doc.createElement('li'), {textContent: r}));
    const sw = body.querySelector('input');
    if (sw) {
      sw.checked = ui.prefs.cell('nook.enabled').getValue() !== false;
      sw.addEventListener('change', () => ui.prefs.set('nook.enabled', sw.checked));
    }
  };
  const off = ui.commands.register(PAGES.map(([name, label, icon]) => ({
    name: `go.${name}`, label, icon, group: 'Go to', href: `#${name}`, current: derive([at], v => v === name), run: () => go(name),
  })));
  go('inbox');
  signal.addEventListener('abort', () => { off(); page?.dispose(); doc.body.replaceChildren(); for (const d of [sh, n, toaster]) d.dispose(); ui.dispose(); });
}

export default driver => {
  driver.panel('Phone', (container, signal) => {
    const {frame, stage, bar} = deviceFrame(container, signal, {title: 'A work app with the classic shell'});
    container.append(explain(container).hint('Turn <b>Use the nook</b> on in Settings: the tabs give way to the nook, and each page’s ⋯ becomes its first group.'), bar, stage);
    stage.layout();
    app(frame.contentDocument, installOnDevice(frame.contentDocument, {app: 'shell-demo-phone'}), signal, 'shell-demo-phone');
    signal.addEventListener('abort', () => container.replaceChildren());
  });
  driver.panel('Desktop', (container, signal) => {
    const frame = Object.assign(document.createElement('iframe'), {title: 'A work app with the classic shell, desktop width'});
    frame.style.cssText = 'display:block;inline-size:100%;block-size:36rem;border:1px solid var(--x3-line);border-radius:var(--x3-radius-3)';
    container.append(frame);
    app(frame.contentDocument, install(frame.contentDocument, {app: 'shell-demo-desktop', dev: true}), signal, 'shell-demo-desktop');
    signal.addEventListener('abort', () => container.replaceChildren());
  });
};
