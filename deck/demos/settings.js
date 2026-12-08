import {install} from '@3sln/ui';
import {explain} from './explain.js';
import {spine} from './spine.js';
import * as appSearch from '@3sln/ui/search';
import {cell} from '@3sln/dodo/reactive';

// A reader app's settings, as its own page (an iframe) so its stores are its own. Text size follows the person to
// every device (a synced store over a pretend server that answers later, or refuses while offline); theme and
// tint stay on this device (localStorage). The header search finds settings; a row operates its setting, and the
// trailing arrow icon (the only part that navigates) opens the app's own settings page.
export default driver => {
  driver.panel('Demo', (container, signal) => {
    const page = container.ownerDocument.createElement('iframe');
    page.title = 'A reader app’s settings';
    page.style.cssText = 'display:block;inline-size:100%;min-block-size:26rem;border:1px solid var(--x3-line);border-radius:var(--x3-radius-3)'; // room for a select's list inside the frame
    const {steps, narrate} = explain(container);
    container.append(steps(
      'Change <b>Text size</b>: the page follows at once and the row says “Saving…” until the (pretend) server answers.',
      'Tick <b>Work offline</b> and change it again: the server refuses, the size goes back and the row says why.',
      'Change any setting: its row gets a <b>Changed</b> mark and <b>Reset</b>. <b>Reset all</b> at the foot asks first, then offers <b>Undo</b>. Reload the page: <b>Text size</b> and <b>Justify text</b> (all your devices) keep their values.',
      'Click or tap the words <b>Justify text</b>, here or in the search: anywhere on the row flips it.',
      `Type <code>font</code> in the search: Enter changes Text size in the field; the arrow icon (or ${/Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl'}+Enter, or → at the end of the text) opens it on the app’s own settings page. Page tint has no link, so no icon.`,
    ), page);
    const say = narrate(), doc = page.contentDocument;
    doc.documentElement.style.colorScheme = 'light dark';

    // The synced store: the Cell protocol over a pretend server (700 ms per write; refuses while offline). The
    // server's memory is localStorage under its own key, so a synced value survives a reload like a real one would.
    const cells = new Map(), offline = () => doc.querySelector('.off')?.checked, KEY = 'x3ui-demo:pretend-server:';
    const store = page.contentWindow.localStorage;
    const kept = id => { try { const raw = store.getItem(KEY + id); return raw == null ? undefined : JSON.parse(raw); } catch { return undefined; } };
    const synced = {
      cell: id => cells.get(id) ?? cells.set(id, cell(kept(id))).get(id),
      set: (id, v) => new Promise((ok, no) => setTimeout(() => {
        if (offline()) return no(new Error('you are offline'));
        try { v === undefined ? store.removeItem(KEY + id) : store.setItem(KEY + id, JSON.stringify(v)); } catch { /* blocked: this page only */ }
        synced.cell(id).setValue(v); ok();
      }, 700)),
    };
    // another tab's write arrives as a storage event: the cell follows, like any change from elsewhere (a removed key too)
    const stored = e => { for (const id of e.key == null ? [...cells.keys()] : e.key.startsWith(KEY) ? [e.key.slice(KEY.length)] : []) cells.get(id)?.setValue(kept(id)); };
    page.contentWindow.addEventListener('storage', stored);
    const ui = install(doc, {app: 'reader-demo'});
    const {commands, settings} = spine(ui, {stores: {synced}, link: d => `#settings/${d.id}`});
    const search = appSearch.install(ui, {commands});
    doc.body.innerHTML = `<style>
        body{margin:0;padding:16px;background:var(--x3-bg);color:var(--x3-fg)}
        header{display:flex;gap:8px;flex-wrap:wrap;align-items:start;margin-block-end:12px}
        header label{display:flex;gap:8px;align-items:center;min-block-size:max(2.75rem,var(--x3-hit,0px))}
        header input{inline-size:1.5rem;block-size:1.5rem;margin:0}
        x3ui-search{flex:1 1 14rem}
        article{margin-block-start:12px;padding:12px;border-radius:var(--x3-radius-3)}
      </style>
      <header><x3ui-search placeholder="Search settings"></x3ui-search><label><input type="checkbox" class="off"> Work offline</label></header>
      <x3ui-settings></x3ui-settings>
      <article>It was the best of times, it was the worst of times… <small class="by"></small></article>`;
    const SIZES = [['s', 'Small', '.9rem'], ['m', 'Medium', '1rem'], ['l', 'Large', '1.25rem']];
    settings.define([
      {id: 'size', label: 'Text size', group: 'Reading', type: 'choice', default: 'm', persist: 'synced', keywords: ['font'], description: 'How large the text reads.', options: SIZES.map(([value, label]) => ({value, label}))},
      {id: 'justify', label: 'Justify text', group: 'Reading', type: 'toggle', default: false, persist: 'synced', description: 'Align both edges of every paragraph.'},
      {id: 'zoom', label: 'Line spacing', group: 'Reading', type: 'range', min: 1, max: 2, step: 0.1, default: 1.5, format: v => `${v}×`, description: 'Space between lines.'},
      {id: 'name', label: 'Reader name', group: 'Appearance', type: 'text', default: 'Reader', maxLength: 20, description: 'Signs the sample page.'},
      {id: 'margin', label: 'Page margin', group: 'Appearance', type: 'number', min: 0, max: 8, step: 1, default: 1, description: 'In rem.'},
      {id: 'theme', label: 'Theme', group: 'Appearance', type: 'choice', default: 'system', description: 'Light, dark, or whatever the device uses.', options: [{value: 'system', label: 'Match the system'}, {value: 'light', label: 'Light'}, {value: 'dark', label: 'Dark'}]},
      {id: 'tint', label: 'Page tint', group: 'Appearance', type: 'color', default: '#fffdf7', link: null, description: 'The page behind the text.'},
    ]);
    search.provide(settings.source());

    // The page follows the settings' cells: no repaint calls.
    const article = doc.querySelector('article'), by = doc.querySelector('.by'), v = id => settings.cell(id).getValue();
    // the sample follows Theme too: dark (chosen, or the device's under "Match the system") darkens the page and keeps the tint in it
    const system = container.ownerDocument.defaultView.matchMedia('(prefers-color-scheme: dark)');
    const dark = () => v('theme') === 'dark' || (v('theme') === 'system' && system.matches);
    const paint = () => {
      by.textContent = `— ${v('name')}`;
      Object.assign(article.style, {lineHeight: v('zoom'), padding: `${v('margin')}rem`, fontSize: SIZES.find(s => s[0] === v('size'))[2], textAlign: v('justify') ? 'justify' : 'start',
        color: dark() ? '#eee' : '#222', background: dark() ? `color-mix(in oklab, ${v('tint')} 14%, #111)` : v('tint')});
    };
    system.addEventListener('change', paint);
    const scheme = () => { doc.documentElement.style.colorScheme = v('theme') === 'system' ? 'light dark' : v('theme'); };
    for (const id of ['size', 'justify', 'tint', 'zoom', 'margin', 'name', 'theme']) settings.cell(id).onDirty(paint);
    settings.cell('theme').onDirty(scheme);
    settings.cell('justify').onDirty(() => say(`Justify text is ${v('justify') ? 'on' : 'off'}: the whole row operates the setting; only its arrow icon leaves for the settings page.`));
    paint(); scheme();
    settings.status('size').onDirty(() => {
      const s = settings.status('size').getValue();
      say(s.state === 'pending' ? 'Shown at once; the synced store has not answered, so the row says “Saving…”.'
        : s.state === 'error' ? `The write failed (${s.reason}): the size went back to what the server has, and the row says why.`
          : 'Saved: every device that reads this store now gets the new size.');
    });
    // the app answers its own link: open the setting's group, bring the row into view and flash it
    const screen = doc.querySelector('x3ui-settings');
    page.contentWindow.addEventListener('hashchange', async () => {
      const hash = page.contentWindow.location.hash, def = settings.field(hash.replace('#settings/', ''));
      say(`The link went to ${hash}: the app’s own settings page would open there; here the demo opens the setting and flashes its row.`);
      if (!def) return;
      if (screen.group !== def.group) screen.group = def.group;
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      const row = [...screen.shadowRoot.querySelectorAll('.row')].find(r => r.dataset.id === def.id);
      row?.scrollIntoView({block: 'center'});
      row?.animate([{outline: '3px solid var(--x3-accent)', outlineOffset: '-3px'}, {outline: '3px solid transparent', outlineOffset: '-3px'}], {duration: 1600, easing: 'ease-out'});
    });
    // a sheet (the search's, or the Reset all confirmation) anchors to the bottom of this frame, which is taller than the
    // screen: while one is open on a touch screen the frame leaves the panel and fills the visual viewport, so the sheet (and
    // the keyboard above which it sits) has the whole screen
    let escaped = null;
    const win = container.ownerDocument.defaultView;
    const fill = () => { page.style.blockSize = `${win.visualViewport.height}px`; };
    // `via` is the select whose list was just opened (a sheet there anchors to the frame too): its popup is the sheet, and 'toggle' ends it
    const escape = (tries = 12, via = null) => requestAnimationFrame(() => {
      const pop = via?.shadowRoot?.querySelector('x3ui-popover'), up = pop?.open && pop.presentation === 'sheet' ? pop : null;
      const sheet = doc.querySelector('x3ui-search')?.sheet?.()?.dialog, dlg = up ?? (sheet?.open ? sheet : doc.querySelector('dialog[open]'));
      if (escaped || !(up || win.matchMedia('(pointer:coarse)').matches)) return;
      if (!dlg) return tries > 0 && escape(tries - 1, via);
      const spacer = Object.assign(container.ownerDocument.createElement('div'), {}), saved = page.style.cssText;
      spacer.style.blockSize = `${page.offsetHeight}px`;
      page.before(spacer);
      page.style.cssText += ';position:fixed;inset:0 auto auto 0;inline-size:100vw;border-radius:0;z-index:10';
      fill();
      win.visualViewport.addEventListener('resize', fill);
      escaped = () => { win.visualViewport.removeEventListener('resize', fill); spacer.remove(); page.style.cssText = saved; escaped = null; page.style.blockSize = `${doc.documentElement.scrollHeight}px`; };
      dlg.addEventListener(up ? 'toggle' : 'close', e => { if (!up || e.newState === 'closed') escaped?.(); }, {once: !up});
    });
    doc.addEventListener('click', e => {
      const path = e.composedPath();
      if (path.some(n => n.localName === 'x3ui-search')) page.scrollIntoView({block: 'nearest'});
      const sel = path.find(n => n.localName === 'x3ui-select');
      if (path.some(n => n.localName === 'x3ui-search' || n.dataset?.f === 'all') || sel) escape(12, sel);
    }, true);
    // as tall as its content
    let raf = 0; // resize after the observer's turn, so the iframe's own size change never loops it
    const fit = new ResizeObserver(() => { raf ||= requestAnimationFrame(() => { raf = 0; if (!escaped) page.style.blockSize = `${doc.documentElement.scrollHeight}px`; }); });
    fit.observe(doc.body);
    signal.addEventListener('abort', () => { escaped?.(); fit.disconnect(); cancelAnimationFrame(raf); ui.dispose(); container.replaceChildren(); });
  });
};
