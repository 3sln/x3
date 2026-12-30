import {adopt} from './adopt.js';
import {explain} from './explain.js';
import {deviceGroup, joinLink, readJoin} from '@3sln/x3/device-link';
import {room} from '@3sln/x3/device-link/room';
import * as qr from '@3sln/x3/qr';

// Three devices in one page. The connections between them are real; the server that introduces them is the real room, run here too,
// with a stand-in for its sockets. Each keeps a shopping list: entries only get added, so merging is a union, safe to repeat.
function server() {
  const rooms = new Map();
  return (name, me) => {
    const list = rooms.get(name) ?? rooms.set(name, []).get(name), hall = room(() => [...list]), ws = {readyState: 0};
    let peer = null;
    ws.close = () => { if (ws.readyState === 3) return; ws.readyState = 3; const i = list.indexOf(peer); if (i >= 0) list.splice(i, 1); setTimeout(() => ws.onclose?.()); };
    ws.send = text => setTimeout(() => list.includes(peer) && hall.message(peer, text));
    setTimeout(() => {
      if (ws.readyState) return;
      const ok = hall.enter(me, () => {
        peer = {me, since: Date.now(), sent: 0, close: ws.close, note: v => Object.assign(peer, v), send: data => setTimeout(() => ws.onmessage?.({data}))};
        ws.readyState = 1;
        setTimeout(() => ws.onopen?.());
        list.push(peer);
        return peer;
      });
      if (!ok) ws.close();
    });
    return ws;
  };
}
const NAMES = [['Laptop', 'Bread'], ['Phone', 'Milk'], ['Tablet', 'Apples']];
const STATE = {connecting: 'connecting', connected: 'linked', reconnecting: 'looking for it', lost: 'not found', failed: 'put aside'};

export default driver => {
  driver.panel('Three devices', (container, signal) => {
    const ui = adopt(container), q = qr.install(ui), {hint} = explain(container), signaling = server(), devices = [];
    const code = {host: null, secret: null}; // the code on show, which the others "scan"
    container.innerHTML = `<style>.dl{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(14rem,100%),1fr));gap:var(--x3-space-4);padding:var(--x3-space-3);align-items:start}
      .dl section{display:grid;gap:var(--x3-space-3);padding:var(--x3-space-4);border-radius:var(--x3-radius-card);background:var(--x3-surface-1);min-inline-size:0}.dl h3{margin:0;font-weight:var(--x3-weight-strong)}
      .dl ul{margin:0;padding:0;list-style:none}.dl .who{color:var(--x3-fg-muted);font-size:var(--x3-text-sm);min-block-size:3em}.dl x3-qr{inline-size:10rem}.dl form{display:flex;gap:var(--x3-space-2)}.dl input{flex:1;min-inline-size:0}.dl .act{display:flex;align-items:center;flex-wrap:wrap;gap:var(--x3-space-2)}</style><div class="dl"></div>`;
    container.prepend(hint('Press “Add a device” on one, “Scan it” on another, and agree. Then add the third from either. What you add to one list comes to all; “Reload” shows a device that goes and finds the others again.'));
    const grid = container.querySelector('.dl'), el = (tag, props = {}, ...kids) => { const n = Object.assign(container.ownerDocument.createElement(tag), props); n.append(...kids.filter(Boolean)); return n; };
    const button = (className, text, onclick) => el('button', {type: 'button', className, textContent: text, onclick});
    const paint = () => { for (const d of devices) d.paint(); };

    NAMES.forEach(([name, first]) => {
      const d = {name, items: new Set([first]), has: new Map(), guest: null, busy: false}, box = el('section', {ariaLabel: name});
      // what another lacks, from what it is known to have
      const share = id => {
        const has = d.has.get(id) ?? d.has.set(id, new Set()).get(id), lacks = [...d.items].filter(x => !has.has(x));
        if (!lacks.length) return;
        for (const x of lacks) has.add(x);
        d.group.send(id, {add: lacks}).catch(() => { d.has.delete(id); });
      };
      const spread = () => { for (const m of d.group.members.getValue()) if (m.state === 'connected') share(m.id); };
      const start = saved => {
        d.group = deviceGroup({signaling, info: {name}, saved,
          connected(id, {fresh}) { if (fresh) d.has.delete(id); share(id); },
          receive(from, {add}) {
            const has = d.has.get(from) ?? d.has.set(from, new Set()).get(from);
            for (const x of add) { has.add(x); d.items.add(x); }
            spread(); // others may only reach it through this one
            paint();
          }});
        const g = d.group;
        g.members.onDirty(paint);
        g.closed.then(() => { if (d.group === g && !signal.aborted) { d.has.clear(); start(); paint(); } });
      };
      const add = async () => {
        const i = d.group.invite();
        Object.assign(code, {host: d, secret: null, cancel: i.cancel});
        paint();
        try { await i.ready; code.secret = i.secret; paint(); d.guest = await i.guest; } catch { /* cancelled */ }
        if (code.host === d) Object.assign(code, {host: null, secret: null});
        paint();
      };
      const scan = async () => { d.busy = true; paint(); try { await d.group.join(readJoin(joinLink(code.secret)).secret); } catch { /* refused */ } d.busy = false; paint(); };
      const agree = yes => { yes ? d.guest.admit() : d.guest.refuse(); d.guest = null; paint(); };
      const input = el('input', {ariaLabel: `Add to the list on the ${name}`, placeholder: 'Add to the list', maxLength: 30});
      const form = el('form', {onsubmit: e => { e.preventDefault(); const v = input.value.trim(); input.value = ''; if (v) { d.items.add(v); spread(); paint(); } }}, input, button('x3-secondary', 'Add', null));
      form.lastChild.type = 'submit';
      const who = el('ul', {className: 'who'}), list = el('ul'), pair = el('div', {className: 'act'});
      box.append(el('h3', {textContent: name}), list, form, who, pair);
      let was = '';
      d.paint = () => {
        const linked = d.group.members.getValue();
        list.replaceChildren(...[...d.items].sort().map(x => el('li', {textContent: x})));
        who.replaceChildren(...(linked.length ? linked.map(m => el('li', {textContent: `${m.info.name ?? 'A device'}: ${STATE[m.state]}`})) : [el('li', {textContent: 'On its own'})]));
        const now = JSON.stringify([d.guest?.id, code.host === d, code.secret, !!code.host, linked.length, d.busy]);
        if (now === was) return; // a button that has the focus stays
        was = now;
        pair.replaceChildren(...(d.guest ? [el('span', {textContent: `Add the ${d.guest.info.name}?`}), button('x3-primary', 'Add it', () => agree(true)), button('x3-secondary', 'No', () => agree(false))]
          : code.host === d ? [code.secret && el('x3-qr', {value: joinLink(code.secret, {at: 'https://app.example/'})}), button('x3-secondary', 'Cancel', () => code.cancel())]
            : d.busy ? [el('span', {textContent: 'Waiting for the other device…'})]
              : [code.secret && !linked.length && button('x3-primary', 'Scan it', scan), !code.host && button('x3-secondary', 'Add a device', add),
                linked.length > 0 && button('x3-quiet', 'Reload', () => { const {saved} = d.group; const g = d.group; d.group = null; g.close(); d.has.clear(); start(saved); paint(); }),
                linked.length > 0 && button('x3-quiet', 'Leave', () => d.group.leave())]).filter(Boolean));
        pair.querySelector('x3-qr')?.setAttribute('label', 'Code for another device');
      };
      start();
      devices.push(d);
      grid.append(box);
    });
    paint();
    signal.addEventListener('abort', () => { code.cancel?.(); for (const d of devices) d.group.close(); q.dispose(); container.replaceChildren(); });
  });
};
