import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createCommands} from '../../src/spine/commands.js';
import {createContext} from '../../src/spine/context.js';
import {commandsSource} from '../../src/compositions/palette/index.js';
import {cell} from '../../src/cell/index.js';

// The commands source needs no DOM: a registry, a context and a stand-in translator.
function make() {
  const context = createContext({window: {}});
  const keys = Object.assign(new EventTarget(), {isMac: false, bind: () => () => {}, keysOf: () => [], format: k => k});
  const commands = createCommands({context, keys, i18n: null});
  const ui = {commands, context, doc: {body: {}}, i18n: {text: (el, f) => (typeof f === 'function' ? f(s => s) : f)}};
  return {ui, commands, context};
}
const titles = rows => rows.map(r => r.title);

test('unavailable and unlisted commands are hidden by default, shown dimmed with the reason on request', () => {
  const {ui, commands} = make();
  commands.register([
    {name: 'a', label: 'Alpha', run() {}},
    {name: 'b', label: 'Off', disabled: 'no way', run() {}},
    {name: 'c', label: 'Hidden', listed: false, run() {}},
  ]);
  assert.deepEqual(titles(commandsSource(ui, ui.commands).run('')), ['Alpha']);
  const shown = commandsSource(ui, ui.commands, {showUnavailable: true}).run('');
  assert.deepEqual(titles(shown), ['Alpha', 'Off']);
  assert.equal(shown[1].disabled, true);
  assert.equal(shown[1].why, 'no way');
});

test('groups become sections and groups live because of the context come first, with the context as chips', () => {
  const {ui, commands, context} = make();
  context.define('mode', {label: 'In mode'});
  commands.register([
    {name: 'a', label: 'Plain', group: 'Aaa', run() {}},
    {name: 'b', label: 'Special', group: 'Zzz', when: context.cell('mode'), run() {}},
  ]);
  const src = commandsSource(ui, ui.commands);
  assert.deepEqual(titles(src.run('')), ['Plain']); // not live yet
  context.set('mode', true);
  const rows = src.run('');
  const sec = Object.fromEntries(rows.map(r => [r.title, r.section]));
  assert.ok(sec.Special.order > sec.Plain.order);
  assert.equal(sec.Special.label, 'Zzz');
  assert.deepEqual(rows.find(r => r.title === 'Special').chips, ['In mode']);
  assert.deepEqual(rows.find(r => r.title === 'Plain').chips, []);
});

test('filtering matches label, group, description and aliases, accent-blind; label hits rank first; a leading > is ignored', () => {
  const {ui, commands} = make();
  commands.register([
    {name: 'a', label: 'Open file', group: 'File', run() {}},
    {name: 'b', label: 'Reveal', group: 'Misc', aliases: ['open folder'], run() {}},
    {name: 'c', label: 'Café', group: 'Misc', run() {}},
  ]);
  const src = commandsSource(ui, ui.commands);
  assert.deepEqual(titles(src.run('open')), ['Open file', 'Reveal']);
  assert.deepEqual(titles(src.run('> open')), ['Open file', 'Reveal']);
  assert.deepEqual(titles(src.run('cafe')), ['Café']);
  assert.deepEqual(src.run('open')[0].matches, [[0, 4]]);
  assert.deepEqual(src.run('zzz'), []);
  assert.deepEqual(titles(src.run('file open')), ['Open file']); // every word must hit somewhere
});

test('row state: toggles carry on/off, choices their current label, ranges their formatted value', () => {
  const {ui, commands} = make();
  const on = cell(true);
  commands.register([
    {name: 't', label: 'Tog', kind: 'toggle', value: on, run() {}},
    {name: 'c', label: 'Pick', kind: 'choice', options: [{value: 1, label: 'One'}, {value: 2, label: 'Two'}], value: cell(2), run() {}},
    {name: 'r', label: 'Vol', kind: 'range', value: 40, format: v => `${v}%`, run() {}},
  ]);
  const by = Object.fromEntries(commandsSource(ui, ui.commands).run('').map(r => [r.title, r]));
  assert.equal(by.Tog.state, 'on');
  assert.equal(by.Pick.value, 'Two');
  assert.equal(by.Vol.value, '40%');
  on.setValue(false);
  assert.equal(commandsSource(ui, ui.commands).run('').find(r => r.title === 'Tog').state, 'off');
});
