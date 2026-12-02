import {adopt} from './adopt.js';

// One registry, several views: a toolbar bound with bindAll(), a <x3ui-command> element
// (x3ui-invoke), a JS command with keys, and a stack of duplicate registrations you can
// push and pop. Keys come from the registry, so remapping one moves it everywhere.
export default driver => {
  driver.panel('Demo', (container, signal) => {
    const ui = adopt(container);
    const {commands, context, keys} = ui;
    container.innerHTML = `
      <style>
        .cm{font:13px system-ui;display:grid;gap:10px}
        .cm .row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
        .cm button{font:inherit;padding:3px 10px}
        .cm button.x3-unavailable{opacity:.5}
        .cm button[aria-pressed=true]{background:#4a6fd833}
        .cm output{font-weight:600}
        .cm #log{margin:0;padding-left:1.1rem;max-height:7rem;overflow:auto}
      </style>
      <div class="cm">
        <x3ui-command name="demo.bold" kind="toggle" label="Bold" keys="Alt+Shift+B" group="Format"></x3ui-command>
        <x3ui-command name="demo.undo" label="Undo" keys="Alt+Shift+Z" when="demo.history" group="Edit"></x3ui-command>
        <div class="row" id="bar">
          <button class="x3-secondary" data-command="demo.bold"><b>B</b></button>
          <button class="x3-secondary" data-command="demo.undo">Undo</button>
          <button class="x3-secondary" data-command="demo.hello">Hello</button>
          <label><input type="checkbox" id="hist"> There is history (a context flag)</label>
        </div>
        <div class="row">
          <button class="x3-secondary" id="push">Push a duplicate of "Hello"</button>
          <button class="x3-secondary" id="pop">Pop it</button>
          <span>Stack depth: <output id="depth">1</output>; live label: <output id="live">none</output></span>
        </div>
        <div>Shortcuts: <output id="hints"></output>. Remap Bold: <button class="x3-secondary" id="remap">Alt+Shift+M</button></div>
        <ol id="log"></ol>
      </div>`;
    const q = s => container.querySelector(s);
    const log = text => { const li = document.createElement('li'); li.textContent = text; q('#log').prepend(li); };
    context.define('demo.history', {label: 'There is history'});
    const offs = [];
    const hello = n => ({name: 'demo.hello', label: n === 1 ? 'Hello' : `Hello (copy ${n})`, keys: ['Alt+Shift+H'], run: () => log(`run: hello #${n}`)});
    const stack = [commands.register(hello(1))];
    offs.push(() => stack.splice(0).forEach(f => f()));
    offs.push(commands.bindAll(container));
    const on = e => log(`x3ui-invoke ${e.detail.name} value=${e.detail.value} (${e.detail.source})`);
    container.addEventListener('x3ui-invoke', on, {signal});
    q('#hist').addEventListener('change', e => context.set('demo.history', e.target.checked), {signal});
    q('#push').addEventListener('click', () => stack.push(commands.register(hello(stack.length + 1))), {signal});
    q('#pop').addEventListener('click', () => { if (stack.length > 1) stack.pop()(); }, {signal});
    q('#remap').addEventListener('click', () => { keys.remap('demo.bold', ['Alt+Shift+M']); paint(); }, {signal});
    const paint = () => {
      q('#depth').textContent = commands.depth('demo.hello');
      q('#live').textContent = commands.get('demo.hello')?.label ?? 'none';
      q('#hints').textContent = ['demo.bold', 'demo.undo', 'demo.hello'].map(n => `${commands.get(n)?.label} ${commands.get(n)?.display.join('/')}`).join(', ');
    };
    commands.addEventListener('change', paint, {signal});
    commands.addEventListener('registry', paint, {signal});
    paint();
    signal.addEventListener('abort', () => {
      offs.forEach(o => o());
      keys.remap('demo.bold', null);
      context.set('demo.history', false);
      container.replaceChildren();
    });
  });
};
