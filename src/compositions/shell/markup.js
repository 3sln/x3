// The classic shell's markup, DOM-free: the same strings for `<x3-shell>` (which renders its navigation from `ui.commands`)
// and `ssr.shell()` (which renders it from a list), so a page the server wrote and one the client rendered are alike.
// `icon(key)` draws an icon: `<x3-icon key>` in a browser, an inline `<svg>` on a server.

export const esc = v => String(v ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const at = (name, v) => (v == null || v === false ? '' : v === true ? ` ${name}` : ` ${name}="${esc(v)}"`);

/**
 * A destination's count: `badge` is a number or a short text, or `{count, label}` (`label` says what is counted, for assistive
 * technology: "3 to review"). None, 0 and '' show nothing; above 99 it is "99+".
 */
export function badge(b) {
  const o = b && typeof b === 'object' ? b : {count: b}, n = o.count;
  if (!n) return '';
  return `<b class="x3-shell-badge"${o.label ? ' aria-hidden="true"' : ''}>${esc(n > 99 ? '99+' : n)}</b>${o.label ? `<i class="x3-sr-only">, ${esc(o.label)}</i>` : ''}`;
}

/** One destination link: `{href, label, icon, current, name, badge}` (`name`, the command's, is `data-command` for the client). */
const link = (d, icon, attrs = '') => `<a href="${esc(d.href)}"${at('aria-current', d.current ? 'page' : null)}${at('data-name', d.name)}${attrs}>`
  + `${d.icon ? icon(d.icon) : ''}<span>${esc(d.label)}</span>${badge(d.badge)}</a>`;

/**
 * The `<ul>` of destinations. Its last item is either `menu` (`{label}`: a More button that opens the nook's menu, for the
 * client) or, with no menu, a disclosure of the same links that the bottom bar shows when there are more than five.
 */
export function navList(dests, {icon, menu, more = 'More'}) {
  const items = dests.map(d => `<li>${link(d, icon)}</li>`).join('');
  const end = menu
    ? `<li class="x3-shell-menu"><button type="button" aria-haspopup="dialog">${icon('more')}<span>${esc(menu.label)}</span></button></li>`
    : `<li class="x3-shell-overflow"><details><summary>${icon('more')}<span>${esc(more)}</span></summary><ul>${dests.slice(4).map(d => `<li>${link(d, icon)}</li>`).join('')}</ul></details></li>`;
  return `<ul>${items}${end}</ul>`;
}

/**
 * The page header: Back (`back`: an href, or `true` for a button the client wires), the title as the page's `h1`, and
 * "⋯" for the page's actions (`more`: its label; `menu`: the id of a server-rendered `<x3-menu popover>` it opens).
 */
export function head({title = '', back, backLabel = 'Back', icon, more = 'More actions', menu, actions = false}) {
  const b = !back ? `<button type="button" class="x3-shell-back" aria-label="${esc(backLabel)}" hidden>${icon('back')}</button>`
    : typeof back === 'string' ? `<a class="x3-shell-back" href="${esc(back)}" aria-label="${esc(backLabel)}">${icon('back')}</a>`
      : `<button type="button" class="x3-shell-back" aria-label="${esc(backLabel)}">${icon('back')}</button>`;
  return `<header class="x3-shell-head">${b}<h1 tabindex="-1">${esc(title)}</h1>`
    + `<button type="button" class="x3-shell-actions" aria-label="${esc(more)}" aria-haspopup="menu"${at('popovertarget', menu)}${at('hidden', !actions)}>${icon('more')}</button></header>`;
}
