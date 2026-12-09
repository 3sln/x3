import {expect} from 'chai';
import {createLayers} from '../../src/core/layers.js';

const tick = () => new Promise(r => setTimeout(r, 30));
const cleanups = [];
let layers, changes;
beforeEach(() => {
  layers = createLayers(document);
  changes = 0;
  layers.addEventListener('change', () => changes++);
  cleanups.push(() => layers.dispose());
});
afterEach(() => { while (cleanups.length) cleanups.pop()(); });

function dialog(parent = document.body) {
  const d = document.createElement('dialog');
  d.innerHTML = '<p>hi</p><button>ok</button>';
  parent.append(d);
  cleanups.push(() => { try { d.close(); } catch {} d.remove(); });
  return d;
}
function popover(kind = 'auto', parent = document.body) {
  const p = document.createElement('div');
  p.setAttribute('popover', kind);
  p.textContent = 'pop';
  parent.append(p);
  cleanups.push(() => { try { p.hidePopover(); } catch {} p.remove(); });
  return p;
}

describe('ui.layers', () => {
  it('is empty with nothing open', () => {
    expect(layers.depth).to.equal(0);
    expect(layers.top).to.equal(null);
    expect(layers.all).to.deep.equal([]);
    expect(layers.modal).to.equal(false);
    expect(layers.blocking).to.equal(false);
    expect(layers.topModal).to.equal(null);
  });

  it('depth, top, all and modal are live after a push, not frozen copies (B1)', () => {
    const d = dialog();
    d.showModal();
    const el = document.createElement('div');
    document.body.append(el);
    cleanups.push(() => el.remove());
    const p0 = layers.depth;
    layers.push(el, {modal: false});
    expect(layers.depth).to.equal(p0 + 1);
    expect(layers.top).to.equal(el);
    expect(layers.all.at(-1).el).to.equal(el);
    layers.remove(el);
    expect(layers.depth).to.equal(p0);
    expect(layers.top).to.equal(d);
  });

  it('a pushed layer emits change once, and a no-op push or remove does not', () => {
    const el = document.createElement('div');
    document.body.append(el);
    cleanups.push(() => el.remove());
    layers.push(el);
    expect(changes).to.equal(1);
    layers.push(el);
    expect(changes).to.equal(1);
    layers.remove(el);
    expect(changes).to.equal(2);
    layers.remove(el);
    expect(changes).to.equal(2);
  });

  it('sees a plain dialog.showModal() that x3 never opened, and emits change (DS B1, components 18)', async () => {
    const d = dialog();
    d.showModal();
    expect(layers.depth).to.equal(1);
    expect(layers.modal).to.equal(true);
    expect(layers.blocking).to.equal(true);
    expect(layers.topModal.el).to.equal(d);
    expect(layers.all[0].native).to.equal(true);
    await tick();
    expect(changes).to.equal(1);
    d.close();
    expect(layers.depth).to.equal(0);
    expect(layers.modal).to.equal(false);
    await tick();
    expect(changes).to.equal(2);
  });

  it('plain showModal() emits change without any focus movement (no focusin dependence)', async () => {
    const d = dialog();
    d.innerHTML = '<p>no focusable content</p>';
    d.showModal();
    await tick();
    expect(changes).to.equal(1);
  });

  it('nested modals: depth is 2 and the topmost modal is the inner one, until it closes', async () => {
    const outer = dialog(), inner = dialog();
    outer.showModal();
    inner.showModal();
    expect(layers.depth).to.equal(2);
    expect(layers.topModal.el).to.equal(inner);
    expect(layers.top).to.equal(inner);
    await tick();
    inner.close();
    expect(layers.depth).to.equal(1);
    expect(layers.topModal.el).to.equal(outer);
    outer.close();
    expect(layers.depth).to.equal(0);
  });

  it('orders by open order, not by DOM order', async () => {
    const first = dialog(), second = dialog();
    second.showModal();
    await tick(); // observers stamp the open order
    first.showModal(); // first is earlier in the DOM, later in the top layer
    expect(layers.all.map(e => e.el)).to.deep.equal([second, first]);
    expect(layers.top).to.equal(first);
  });

  it('a native popover opened over a modal is on top, blocking and not passive', async () => {
    const d = dialog();
    d.showModal();
    const p = popover('auto', d);
    p.showPopover();
    expect(layers.depth).to.equal(2);
    expect(layers.top).to.equal(p);
    expect(layers.all[1].modal).to.equal(false);
    expect(layers.all[1].passive).to.equal(false);
    await tick();
    expect(changes).to.be.greaterThan(0);
    p.hidePopover();
    expect(layers.depth).to.equal(1);
  });

  it('popover=manual is passive: it counts as a layer but is not blocking', async () => {
    const p = popover('manual');
    p.showPopover();
    expect(layers.depth).to.equal(1);
    expect(layers.all[0].passive).to.equal(true);
    expect(layers.blocking).to.equal(false);
    expect(layers.modal).to.equal(false);
    await tick();
    expect(changes).to.equal(1);
  });

  it('a closed popover and a non-modal dialog.show() are not layers', () => {
    const p = popover('auto');
    const d = dialog();
    d.show();
    expect(layers.depth).to.equal(0);
    p.showPopover();
    expect(layers.depth).to.equal(1);
  });

  it('ignores tooltips, toasts and data-x3-layer=none', () => {
    const none = popover('manual');
    none.dataset.x3Layer = 'none';
    none.showPopover();
    const tip = document.createElement('x3ui-tooltip');
    tip.setAttribute('popover', 'manual');
    document.body.append(tip);
    cleanups.push(() => { try { tip.hidePopover(); } catch {} tip.remove(); });
    tip.showPopover();
    expect(layers.depth).to.equal(0);
  });

  it('does not count an element twice when it is both pushed and natively open', () => {
    const p = popover('auto');
    p.showPopover();
    layers.push(p, {passive: false});
    expect(layers.depth).to.equal(1);
    layers.remove(p);
    expect(layers.depth).to.equal(1); // still natively open
  });

  it('a pushed popover counts only while it is open; a pushed plain element while connected', () => {
    const p = popover('auto');
    layers.push(p);
    expect(layers.depth).to.equal(0);
    p.showPopover();
    expect(layers.depth).to.equal(1);
    p.hidePopover();
    expect(layers.depth).to.equal(0);
    const el = document.createElement('div');
    layers.push(el);
    expect(layers.depth).to.equal(0); // not connected
    document.body.append(el);
    expect(layers.depth).to.equal(1);
    el.remove();
    expect(layers.depth).to.equal(0);
  });

  it('pushed flags: modal, passive, surface; isSurface and contains follow the container', () => {
    const host = document.createElement('div');
    const inner = document.createElement('button');
    host.append(inner);
    document.body.append(host);
    cleanups.push(() => host.remove());
    layers.push(host, {modal: true, surface: true});
    expect(layers.modal).to.equal(true);
    expect(layers.all[0].surface).to.equal(true);
    expect(layers.isSurface(inner)).to.equal(true);
    expect(layers.isSurface(document.body)).to.equal(false);
    expect(layers.contains(inner)).to.equal(true);
    expect(layers.contains(document.body)).to.equal(false);
    layers.remove(host);
    expect(layers.isSurface(inner)).to.equal(false);
  });

  it('a pushed element nested in its container: container is what counts for open state', () => {
    const dlg = dialog();
    const layer = document.createElement('div');
    dlg.append(layer);
    layers.push(layer, {modal: true, container: dlg});
    expect(layers.depth).to.equal(0); // dialog closed
    dlg.showModal();
    expect(layers.depth).to.equal(1);
    expect(layers.topModal.container).to.equal(dlg);
    expect(layers.contains(layer)).to.equal(true);
  });

  it('contains() crosses shadow boundaries', () => {
    const d = dialog();
    const host = document.createElement('div');
    d.append(host);
    const root = host.attachShadow({mode: 'open'});
    root.innerHTML = '<button>in</button>';
    d.showModal();
    expect(layers.contains(root.querySelector('button'))).to.equal(true);
  });

  it('observe(root) sees a modal dialog inside a shadow root, and the disposer stops it', async () => {
    const host = document.createElement('div');
    document.body.append(host);
    cleanups.push(() => host.remove());
    const root = host.attachShadow({mode: 'open'});
    const d = document.createElement('dialog');
    d.textContent = 'shadowed';
    root.append(d);
    const stop = layers.observe(root);
    d.showModal();
    expect(layers.depth).to.equal(1);
    expect(layers.topModal.el).to.equal(d);
    await tick();
    expect(changes).to.be.greaterThan(0);
    d.close();
    stop();
    d.showModal();
    expect(layers.depth).to.equal(0);
    d.close();
  });

  it('an open dialog removed from the DOM drops out and emits change', async () => {
    const d = dialog();
    d.showModal();
    await tick();
    const n = changes;
    d.remove();
    expect(layers.depth).to.equal(0);
    await tick();
    expect(changes).to.be.greaterThan(n);
  });

  it('dispose() stops events and clears pushes', async () => {
    const d = dialog();
    layers.dispose();
    d.showModal();
    await tick();
    expect(changes).to.equal(0);
  });

  it('two instances over one document agree and do not interfere', () => {
    const other = createLayers(document);
    cleanups.push(() => other.dispose());
    const d = dialog();
    d.showModal();
    expect(other.depth).to.equal(layers.depth);
    other.dispose();
    expect(layers.depth).to.equal(1);
  });
});
