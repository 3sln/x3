// @3sln/x3/command-palette/check: for an app's tests. `uncovered(ui)` lists the controls on the page that the command palette does
// not find by their name, so a button can be moved out of sight only once its command is known.
import {commandsSource} from './index.js';

const CONTROLS = 'a[href],button,summary,[role=button],[role=menuitem],[role=link],[role=switch]';
const SKIP = '[data-x3-no-command],[aria-hidden=true],x3-toasts,x3-nook-frame > [slot]';

const words = s => String(s ?? '').replace(/\s+/g, ' ').trim();
/** A control's name as a person reads it: its label, else its text, else its picture's or its title. */
function nameOf(el) {
  const root = el.getRootNode(), by = el.getAttribute('aria-labelledby')?.split(/\s+/).map(id => root.getElementById?.(id)?.textContent).join(' ');
  return words(by) || words(el.getAttribute('aria-label')) || words(el.innerText ?? el.textContent) || words(el.querySelector('img[alt]')?.alt) || words(el.title);
}
/** Every element under `root`, shadow roots included. */
function* walk(root) {
  for (const el of root.children) {
    if (el.matches(SKIP)) continue;
    yield el;
    if (el.shadowRoot) yield* walk(el.shadowRoot);
    yield* walk(el);
  }
}

/**
 * The visible controls under `root` (default the page) with no command behind them: `[{el, name}]`. A control is covered when it
 * runs a listed command (`data-command`), links where one goes, or when the palette, asked for its name, lists a command (also one
 * that is unavailable now). Left out: a form's submit and reset buttons, tabs, what `ignore(el, name)` accepts, and anything in
 * `[data-x3-no-command]`. Put that on what belongs to the content and not to the app, such as a list of the person's own things.
 */
export function uncovered(ui, {root = ui.doc.body, ignore = () => false} = {}) {
  const src = commandsSource(ui, {showUnavailable: true}), listed = src.list();
  const names = new Set(listed.map(s => s.name)), hrefs = new Set(listed.map(s => s.href).filter(Boolean).map(h => new URL(h, ui.doc.baseURI).href));
  const out = [];
  for (const el of walk(root)) {
    if (!el.matches(CONTROLS) || !el.checkVisibility({visibilityProperty: true}) || (el.form && /submit|reset/.test(el.type))) continue;
    const cmd = el.closest('[data-command]')?.dataset.command, name = nameOf(el);
    if ((cmd && names.has(cmd)) || (el.href && hrefs.has(el.href)) || ignore(el, name)) continue;
    if (!name || !src.run(name).length) out.push({el, name});
  }
  return out;
}
