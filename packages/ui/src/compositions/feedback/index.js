// @3sln/ui/feedback: a feedback form for any app. `install(ui, {submit, ...})` returns the driver
// `{open(), close(), isOpen, dispose()}` and, with the commands driver, registers `feedback.open` (Alt+Shift+F).
// The form (a dialog, or a bottom sheet on small screens), its attachments and the screenshot session load on
// first open (./view.js). The app owns delivery: `submit(report, {signal})` resolves on success, throws on failure.
import {DEV} from '#dev';
import {single} from '../../internal/driver.js';
import {i18n} from '../../core/i18n.js';

export const KEYS = ['Alt+Shift+F'];

/**
 * Options: `submit(report, {signal})` (required; report is `{type, message, attachments: [{kind, file}], context}`),
 * `attach(files, {signal}) -> files` (prepare or upload picked files), `capture` (`false` for none, or a
 * `{capture({signal, name}) -> File, stop?()}` session; default: a tab capture session where the browser offers one),
 * `accept` (file picker hint), `maxFiles` (5), `maxFileBytes` (10 MiB), `types` (`[{value, label}]`),
 * `context` (object or function for `report.context`), `attachments: false`, `successMessage`,
 * `commands` (the commands driver), `toast` (the toast driver: success is a toast instead of an in-form message),
 * `shortcuts` (default Alt+Shift+F, `false` for none).
 */
export function install(ui, options = {}) {
  return single('feedback', ui, options, () => create(ui, options));
}

function create(ui, options) {
  const {commands = null, shortcuts = KEYS} = options;
  if (DEV && typeof options.submit !== 'function') throw new TypeError('@3sln/ui/feedback: install(ui, {submit}) needs a submit function');
  const options0 = options;
  let view = null, gen = 0, opening = null;
  const api = {
    /** Open the form (the draft is kept between openings). Resolves once it is on screen. */
    open() {
      const g = gen;
      return (opening ??= import('./view.js').then(m => { if (g === gen) view ??= m.mount(ui, options, api); })).then(() => view?.open());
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
    /** Whether the draft is kept in IndexedDB (false: in memory). */
    get persistent() { return view?.persistent ?? null; },
    get isOpen() { return !!view?.isOpen; },
    /** The `<dialog>` once the form has opened. */
    get dialog() { return view?.dialog ?? null; },
    get capturing() { return !!view?.capturing; },
    css: {},
    dispose() { gen++; off(); view?.dispose(); view = opening = null; },
  };
  const off = !commands?.register || shortcuts === false ? () => {} : commands.register({
    name: 'feedback.open', label: i18n.cell(ui.doc.body, t => t('Send feedback'), 'x3ui.feedback'), icon: 'flag', group: 'App', keys: shortcuts,
    allowInEditable: true, run: () => api.open(),
  });
  return api;
}
