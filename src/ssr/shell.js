// The classic shell from a server (@3sln/x3/ssr): pure strings, the same markup `<x3-shell>` renders, so navigation works
// with no script and the element takes the links over when it upgrades. Styled by the shell sheet (`head({shell: true})`).
import {navList, head, esc} from '../compositions/shell/markup.js';
import {iconSvg} from './icons.js';

const item = (a, i, id) => {
  if (a === '-') return '<hr>';
  const cls = a.danger ? ' class="x3-tone-danger"' : '';
  const n = `${id}-${i}`, label = a.description != null
    ? `<span><span id="${n}-l">${esc(a.label)}</span><small id="${n}-d">${esc(a.description)}</small></span>`
    : `<span>${esc(a.label)}</span>`;
  const named = a.description != null ? ` aria-labelledby="${n}-l" aria-describedby="${n}-d"` : '';
  if (a.href != null) return `<a role="menuitem" href="${esc(a.href)}"${cls}${named}>${label}</a>`;
  return `<button type="submit" role="menuitem" form="${esc(a.form)}"${a.name != null ? ` name="${esc(a.name)}"` : ''}${a.value != null ? ` value="${esc(a.value)}"` : ''}${cls}${named}>${label}</button>`;
};

/**
 * `<x3-shell>` with its navigation, the page's header, and `content` as `main`. `destinations`: `{href, label, icon, current}`
 * (icons are keys; `await loadIcons` first for keys outside the core set; `sets` as for `iconSvg`). `title`, `back` (an href),
 * `actions` (the page's "⋯": `{label, href}` links or `{label, form, name, value}` buttons that submit a form of the page,
 * with `description` and `danger`, and `'-'`), `brand` (HTML: a `.x3-shell-brand` element), `label` (the nav's name), `id` (main's, the skip link's target). The words
 * (`skip`, `back`, `more`, `moreActions`) default to English; pass the page's own.
 */
export function shell({destinations = [], title = '', back, actions = [], brand = '', label, content = '', id = 'main', sets,
  skip = 'Skip to content', backLabel = 'Back', more = 'More', moreActions = 'More actions', menu = 'x3-page-actions'} = {}) {
  const icon = k => iconSvg(k, {sets});
  const list = actions.length ? `<x3-menu id="${esc(menu)}" popover label="${esc(moreActions)}">${actions.map((a, i) => item(a, i, menu)).join('')}</x3-menu>` : '';
  const header = head({title, back, backLabel, icon, more: moreActions, menu: list ? menu : null, actions: !!list}).replace('</header>', `${list}</header>`);
  return `<x3-shell><a class="x3-shell-skip" href="#${esc(id)}">${esc(skip)}</a>${brand}`
    + `<nav class="x3-shell-nav"${label ? ` aria-label="${esc(label)}"` : ''}>${navList(destinations, {icon, more})}</nav>`
    + `${header}<main id="${esc(id)}" tabindex="-1">${content}</main></x3-shell>`;
}
