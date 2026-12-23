import {expect} from 'chai';
import {createFlags, all, not, holds, compare} from '../../src/core/flags.js';

const tick = () => new Promise(r => setTimeout(r, 40));
// an IntersectionObserver reports in a later rendering step, which a loaded machine can hold back past any fixed wait
const until = async (fn, ms = 2000) => {
  const start = performance.now();
  while (!fn() && performance.now() - start < ms) await tick();
  return fn();
};
const mount = html => {
  const host = document.createElement('div');
  host.innerHTML = html;
  document.body.append(host);
  return host;
};

describe('context: focus', () => {
  let ctx, offs, hosts;
  beforeEach(() => { ctx = createFlags(); offs = []; hosts = []; });
  afterEach(() => { offs.forEach(o => o()); hosts.forEach(h => h.remove()); document.activeElement?.blur?.(); });
  const m = html => { const h = mount(html); hosts.push(h); return h; };

  it('is focused while focus is inside the tracked element, and not after', () => {
    const h = m('<div id="t"><button id="in">a</button></div><button id="out">b</button>');
    offs.push(ctx.track(h.querySelector('#t'), 'table'));
    expect(ctx.has('table.focused')).to.equal(false);
    h.querySelector('#in').focus();
    expect(ctx.has('table.focused')).to.equal(true);
    expect(holds(ctx.cell('table.focused'))).to.equal(true);
    expect(ctx.target('table')).to.equal(h.querySelector('#t'));
    h.querySelector('#out').focus();
    expect(ctx.has('table.focused')).to.equal(false);
    expect(ctx.target('table')).to.equal(null);
  });

  it('sees focus inside a shadow root (composedPath), open or closed', async () => {
    for (const mode of ['open', 'closed']) {
      const h = m('<div id="t"></div>');
      const t = h.querySelector('#t');
      const root = t.attachShadow({mode});
      root.innerHTML = '<input id="i">';
      const input = root.getElementById('i');
      const c = createFlags();
      const off = c.track(t, 'table');
      input.focus();
      expect(c.has('table.focused'), mode).to.equal(true);
      expect(c.target('table'), mode).to.equal(t);
      input.blur();
      await tick();
      expect(c.has('table.focused'), mode).to.equal(false);
      off();
    }
  });

  it('tracks an element nested in a shadow root of another tracked element', () => {
    const h = m('<div id="outer"></div>');
    const outer = h.querySelector('#outer');
    const root = outer.attachShadow({mode: 'open'});
    root.innerHTML = '<div id="inner"><button id="b">x</button></div>';
    offs.push(ctx.track(outer, 'outer'), ctx.track(root.getElementById('inner'), 'inner'));
    root.getElementById('b').focus();
    expect(ctx.has('outer.focused')).to.equal(true);
    expect(ctx.has('inner.focused')).to.equal(true);
  });

  it('follows focus moving between two elements of one shadow root', () => {
    const h = m('<div id="host"></div>');
    const root = h.querySelector('#host').attachShadow({mode: 'open'});
    root.innerHTML = '<div id="a"><button>a</button></div><div id="b"><button>b</button></div>';
    offs.push(ctx.track(root.getElementById('a'), 'left'), ctx.track(root.getElementById('b'), 'right'));
    root.querySelector('#a button').focus();
    expect(ctx.has('left.focused')).to.equal(true);
    // focusin/focusout from here on stay inside the root: they never reach the document
    root.querySelector('#b button').focus();
    expect(ctx.has('right.focused')).to.equal(true);
    expect(ctx.has('left.focused')).to.equal(false);
  });

  it('a disposer clears the flag and stops tracking; double dispose is safe', () => {
    const h = m('<div id="t"><button id="in">a</button></div>');
    const off = ctx.track(h.querySelector('#t'), 'table');
    h.querySelector('#in').focus();
    expect(ctx.has('table.focused')).to.equal(true);
    off(); off();
    expect(ctx.has('table.focused')).to.equal(false);
  });

  it('two elements share one name: focused while either holds focus', () => {
    const h = m('<div id="a"><button id="ba">a</button></div><div id="b"><button id="bb">b</button></div>');
    offs.push(ctx.track(h.querySelector('#a'), 'row'), ctx.track(h.querySelector('#b'), 'row'));
    h.querySelector('#bb').focus();
    expect(ctx.target('row')).to.equal(h.querySelector('#b'));
    h.querySelector('#ba').focus();
    expect(ctx.target('row')).to.equal(h.querySelector('#a'));
  });

  it('freeze holds the flags while a surface is open, and thaws to the real focus', () => {
    const h = m('<div id="t"><button id="in">a</button></div><input id="palette">');
    offs.push(ctx.track(h.querySelector('#t'), 'table'));
    h.querySelector('#in').focus();
    const release = ctx.freeze();
    h.querySelector('#palette').focus();
    expect(ctx.has('table.focused')).to.equal(true);
    expect(ctx.frozen).to.equal(true);
    release();
    expect(ctx.has('table.focused')).to.equal(false);
  });

  it('focus inside [data-x3-surface] is ignored without freezing', () => {
    const h = m('<div id="t"><button id="in">a</button></div><div data-x3-surface><input id="palette"></div>');
    offs.push(ctx.track(h.querySelector('#t'), 'table'));
    h.querySelector('#in').focus();
    h.querySelector('#palette').focus();
    expect(ctx.has('table.focused')).to.equal(true);
  });

  it('a focus flag cell notifies when focus enters and leaves, once each', async () => {
    const h = m('<div id="t"><button id="in">a</button><button id="in2">b</button></div><button id="out">c</button>');
    let n = 0;
    offs.push(ctx.track(h.querySelector('#t'), 'table'));
    await tick();
    offs.push(ctx.cell('table.focused').onDirty(() => n++));
    h.querySelector('#in').focus();
    h.querySelector('#in2').focus(); // still inside: no change
    await tick();
    expect(n).to.equal(1);
    expect(ctx.cell('table.focused').getValue()).to.equal(true);
    h.querySelector('#out').focus();
    await tick();
    expect(n).to.equal(2);
  });
});

describe('context: visibility', () => {
  it('follows an IntersectionObserver per element and disconnects on dispose', async () => {
    const ctx = createFlags();
    const host = mount('<div style="height:3000px"></div><div id="p" style="height:100px">player</div><div style="height:3000px"></div>');
    const p = host.querySelector('#p');
    const off = ctx.track(p, 'player', {focus: false, visible: true});
    await tick();
    expect(ctx.has('player.visible')).to.equal(false);
    p.scrollIntoView();
    expect(await until(() => ctx.has('player.visible'))).to.equal(true);
    expect(ctx.active().map(a => a.id)).to.include('player.visible');
    expect(ctx.label('player.visible')).to.equal('Player visible');
    off();
    expect(ctx.has('player.visible')).to.equal(false);
    host.remove();
  });
});

describe('context: resolution with live sources', () => {
  it('focus (4) beats manual (2) beats visible (1) on one key', async () => {
    const ctx = createFlags();
    const host = mount('<div id="t"><button id="in">a</button></div><div id="p">player</div>');
    const offs = [
      ctx.track(host.querySelector('#t'), 'table'),
      ctx.track(host.querySelector('#p'), 'player', {focus: false, visible: true}),
    ];
    host.querySelector('#p').scrollIntoView();
    expect(await until(() => ctx.has('player.visible'))).to.equal(true);
    ctx.set('card.revealed', false);
    const bindings = [
      {id: 'audio.toggle', when: ctx.cell('player.visible')},
      {id: 'study.reveal', when: all(not(ctx.cell('card.revealed')))},
      {id: 'table.next', when: ctx.cell('table.focused')},
    ];
    const win = () => bindings.filter(b => holds(b.when)).sort((a, b) => compare(a.when, b.when))[0].id;
    expect(ctx.has('player.visible')).to.equal(true);
    expect(win()).to.equal('study.reveal');
    host.querySelector('#in').focus();
    expect(win()).to.equal('table.next');
    host.querySelector('#in').blur();
    await tick();
    ctx.set('card.revealed', true);
    expect(win()).to.equal('audio.toggle');
    offs.forEach(o => o());
    host.remove();
  });
});
