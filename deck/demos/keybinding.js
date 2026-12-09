import {adopt} from './adopt.js';
import {explain} from './explain.js';
import {commandSystem} from './command-system.js';
import * as km from '@3sln/ui/keymap';

// A notes app's empty state and help tip, written as prose. The shortcuts in the text are
// <x3ui-command-keybinding> elements: they show the user's current keys for this platform, follow
// changes at once, and render nothing when a command has no shortcut, so the tip around it can hide.
export default driver => {
  driver.panel('Demo', (container, signal) => {
    const ui = adopt(container), {commands} = commandSystem(ui), keymap = km.install(ui, {commands});
    const {steps, narrate} = explain(container);
    container.append(steps(
      'Read the text: the shortcuts are written for your platform (⌘ on a Mac, Ctrl elsewhere).',
      'Press <b>Change search shortcut</b>: the sentence follows at once, with nothing re-rendered by the app.',
      'Press <b>Remove archive shortcut</b>: the archive tip disappears, because an unbound command shows nothing.',
    ));
    const app = document.createElement('div');
    app.innerHTML = `<style>
        .empty{max-inline-size:32rem;display:grid;gap:var(--x3-space-2)}
        .empty p{margin:0}
        .tip:has(x3ui-command-keybinding:state(unbound)){display:none}
        x3ui-command-keybinding::part(key){font-size:.9em}
        .bar{display:flex;flex-wrap:wrap;gap:var(--x3-space-2)}
      </style>
      <div class="empty">
        <p><b>No notes yet.</b> Press <x3ui-command-keybinding command="kb.new"></x3ui-command-keybinding> to write your first one.</p>
        <p>Looking for something? <x3ui-command-keybinding command="kb.search" show="all"></x3ui-command-keybinding> searches every notebook.</p>
        <p class="tip">Tip: <x3ui-command-keybinding command="kb.archive"></x3ui-command-keybinding> archives the open note.</p>
        <div class="bar">
          <button class="x3-secondary" id="search">Change search shortcut</button>
          <button class="x3-secondary" id="archive">Remove archive shortcut</button>
          <button class="x3-quiet" id="reset">Reset</button>
        </div>
      </div>`;
    container.append(app);
    const say = narrate();
    keymap.load('deck-keybinding-demo');
    const off = commands.register([
      {name: 'kb.new', label: 'New note', keys: ['Mod+Alt+N'], run() {}},
      {name: 'kb.search', label: 'Search notes', keys: ['g s', 'Mod+Shift+F'], run() {}},
      {name: 'kb.archive', label: 'Archive note', keys: ['Alt+A'], run() {}},
    ]);
    const $ = id => app.querySelector(`#${id}`);
    $('search').addEventListener('click', () => {
      keymap.remap('kb.search', ['g f']);
      say('The search shortcut is now G then F: the sentence read the change from the keymap, the same as a menu or tooltip would.');
    });
    $('archive').addEventListener('click', () => {
      keymap.remove('kb.archive');
      say('Archive has no shortcut now: its element renders nothing and matches :state(unbound), so the CSS hides the tip.');
    });
    $('reset').addEventListener('click', () => { keymap.reset('kb.search'); keymap.reset('kb.archive'); say('Back to the app\'s defaults.'); });

    signal.addEventListener('abort', () => {
      off();
      container.replaceChildren();
    });
  });
};
