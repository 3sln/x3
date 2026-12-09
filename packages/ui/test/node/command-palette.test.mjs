import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createCommands} from '../../src/command-system/commands.js';
import {createFlags} from '../../src/command-system/app-context-flags.js';
import {commandsSource} from '../../src/compositions/command-palette/index.js';
import {cell, derive} from '../../src/internal/cells.js';

// The commands source needs no DOM: a registry, a flags driver and a stand-in translator.
function make() {
  const flags = createFlags({window: {}});
  const keys = Object.assign(new EventTarget(), {isMac: false, bind: () => () => {}, keysOf: () => [], format: k => k});
  const commands = createCommands({flags, bindings: keys, i18n: null});
  const ui = {commands, flags, doc: {body: {}}, i18n: {text: (el, f) => (typeof f === 'function' ? f(s => s) : f)}};
  return {ui, commands, flags};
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

test('groups become sections and groups live because of the flags come first, with the flags as chips', () => {
  const {ui, commands, flags} = make();
  flags.define('mode', {label: 'In mode'});
  commands.register([
    {name: 'a', label: 'Plain', group: 'Aaa', run() {}},
    {name: 'b', label: 'Special', group: 'Zzz', when: flags.cell('mode'), run() {}},
  ]);
  const src = commandsSource(ui, ui.commands);
  assert.deepEqual(titles(src.run('')), ['Plain']); // not live yet
  flags.set('mode', true);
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

test('a command row never shows a switch or a value: a command holds none (its label cell may change)', () => {
  const {ui, commands} = make();
  const playing = cell(true);
  commands.register([
    {name: 't', label: derive([playing], p => (p ? 'Pause' : 'Play')), run() {}},
    {name: 'r', label: 'Volume', params: [{id: 'v', type: 'range', min: 0, max: 100, default: 40}], run() {}},
  ]);
  const rows = commandsSource(ui, ui.commands).run('');
  for (const r of rows) assert.deepEqual([r.state, r.value, r.ctl], [undefined, undefined, undefined], r.title);
  assert.deepEqual(rows.map(r => r.title).sort(), ['Pause', 'Volume']);
  playing.setValue(false);
  assert.ok(commandsSource(ui, ui.commands).run('').some(r => r.title === 'Play'));
});
