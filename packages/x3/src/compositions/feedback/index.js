// @3sln/x3/feedback: a feedback form for any app. `install(ui, {submit, ...})` returns the driver
// `{open({anchor}), close(), isOpen, dispose()}` and registers the command `feedback.open` (Alt+Shift+F; `command: false` for none).
// The composer (a popover at its anchor, or a bottom sheet on a phone), its attachments and the screenshot session load on
// first open (./view.js). The app owns delivery: `submit(report, {signal})` resolves on success, throws on failure.
import {DEV} from '#dev';
import {single} from '../../internal/driver.js';
import {i18n} from '../../core/i18n.js';
import {MARKER, inboxName, takeShared} from './inbox.js';

export const KEYS = ['Alt+Shift+F'];

/**
 * Options: `submit(report, {signal})` (required; report is `{type, message, attachments: [{kind, file}], context}`),
 * `attach(files, {signal}) -> files` (prepare or upload picked files), `capture` (`false` for none, or a
 * `{capture({signal, name}) -> File, stop?()}` session; default: a tab capture session where the browser offers one),
 * `accept` (file picker hint), `maxFiles` (5), `maxFileBytes` (10 MiB), `types` (`[{value, label, placeholder?, default?}]`),
 * `context` (object or function for `report.context`), `attachments: false`, `successMessage`,
 * `toast` (the toast driver: success is a toast instead of an in-form message), `account` (a Cell of the signed-in account's
 * id: one draft per account; null or unset: one for the app),
 * `command: false` (no `feedback.open` command: the app opens the composer with `open()`), `shortcuts` (the command's keys: default
 * Alt+Shift+F, `false` for none), `share: false` (do not watch for files shared from the system share sheet),
 * `notice` (`{text, title?, version?, accept?, decline?, record?, onDecide?, scope?}`: accepted once through `ui.acknowledge`
 * before the first send; the report's `context.notice` is then `{id, version, hash}`).
 */
export function install(ui, options = {}) {
  return single('feedback', ui, options, () => create(ui, options));
}

function create(ui, options) {
  const {shortcuts = KEYS, command = true} = options;
  if (DEV && typeof options.submit !== 'function') throw new TypeError('@3sln/x3/feedback: install(ui, {submit}) needs a submit function');
  const options0 = options;
  let view = null, gen = 0, opening = null;
  const api = {
    /** Open the composer (the draft is kept between openings), placed at `anchor` on desktop. Resolves once it is on screen. */
    open({anchor} = {}) {
      const g = gen;
      return (opening ??= import('./view.js').then(m => { if (g === gen) view ??= m.mount(ui, options, api); })).then(() => view?.open(anchor));
    },
    close() { view?.close(); },
    /**
     * Append files to the persisted draft and open the form: `{added, rejected}`. Files over the limits are left out
     * (the first ones that fit are kept) and the form says how many.
     */
    async addToDraft(files, options) {
      const g = gen;
      await (opening ??= import('./view.js').then(m => { if (g === gen) view ??= m.mount(ui, options0, api); }));
      return view ? view.addToDraft(files, options) : {added: 0, rejected: 0};
    },
    /**
     * Move the files a service worker stored from the share sheet (`@3sln/x3/feedback/share`) into the draft and open
     * the form: `{added, rejected}`. Each file is taken once, however many tabs ask. Runs by itself when the page is opened by a share.
     */
    async drainShared() {
      const g = gen, win = ui.win;
      let files = [];
      try { if (win.indexedDB) files = await takeShared(win.indexedDB, inboxName(ui.app)); } catch { /* no inbox: nothing was shared */ }
      return files.length && g === gen ? api.addToDraft(files, {kind: 'screenshot'}) : {added: 0, rejected: 0};
    },
    /** Whether the draft is kept in IndexedDB (false: in memory). */
    get persistent() { return view?.persistent ?? null; },
    get isOpen() { return !!view?.isOpen; },
    /** The composer's `<x3-popover>` once it has opened. */
    get surface() { return view?.surface ?? null; },
    get capturing() { return !!view?.capturing; },
    css: {},
    dispose() { gen++; off(); if (options.share !== false) win.launchQueue?.setConsumer?.(() => {}); view?.dispose(); view = opening = null; },
  };
  // a share opens the page (or, with launch_handler focus-existing, reaches the open window through launchQueue) with the marker
  const win = ui.win, marked = href => { try { return new URL(href, win.location.href).searchParams.get(MARKER) === 'shared'; } catch { return false; } };
  const drain = () => api.drainShared().finally(() => {
    const u = new URL(win.location.href);
    if (u.searchParams.has(MARKER)) { u.searchParams.delete(MARKER); win.history.replaceState(win.history.state, '', u); }
  });
  if (options.share !== false) {
    if (marked(win.location.href)) drain();
    win.launchQueue?.setConsumer?.(p => { if (p?.targetURL && marked(p.targetURL)) drain(); });
  }
  const off = command === false ? () => {} : ui.commands.register({
    name: 'feedback.open', label: i18n.cell(ui.doc.body, t => t('Send feedback'), 'x3.feedback'), icon: 'flag', group: i18n.cell(ui.doc.body, t => t('App'), 'x3'), keys: shortcuts || [],
    allowInEditable: true, run: (p, meta) => api.open({anchor: meta?.invoker}),
  });
  return api;
}
