import {derive} from '@3sln/dodo/reactive';
import {stateOf} from './data.js';

// Every action is registered once as a command. The toolbar, the selection bar, the clip menu and
// the keyboard all read it, so they always agree on the label and what is available. Whether the target
// tracks are muted or soloed is the view's own state (`app.muted`, `app.soloed`): it presses its own buttons.
export function installCommands(app) {
  const {ui: {commands: cmd, flags}, doc, sel, playing, history, sec, cursorTrack, zoomRatio} = app;
  // keys work wherever focus is in the view (grid, toolbars); Space stays the grid's, since on a toolbar button it presses the button
  const inView = flags.cell('timeline.focused'), inGrid = flags.cell('timeline-grid.focused');
  const key = (keys, when = inView) => ({keys, when});
  const clips = (d, s) => d.flatMap(t => t.clips).filter(c => s.includes(c.id));
  const needs = 'Select a clip first';
  const flag = (k) => derive([doc, sel, cursorTrack], (d, s, ct) => { const ts = app.targetTracks(d, s, ct).map(i => d.find(t => t.id === i)); return ts.length > 0 && ts.every(t => t[k]); });
  const muted = app.muted = flag('muted'), soloed = app.soloed = flag('solo');
  return cmd.register([
    {name: 'timeline.play', label: derive([playing], p => (p ? 'Pause' : 'Play')), icon: derive([playing], p => (p ? 'pause' : 'play')), group: 'Timeline',
      keys: [key('Space', inGrid)], run: () => app.togglePlay()},
    {name: 'timeline.split', label: 'Split at playhead', icon: 'chapters', group: 'Timeline', keys: [key('S')],
      disabled: derive([doc, sel, sec], (d, s, at) => (!s.length ? needs : app.splitTargets(s, at, d).length ? false : 'Move the playhead into a selected clip')), run: () => app.split()},
    {name: 'timeline.mute', label: 'Mute', icon: 'mute', group: 'Timeline', keys: [key('M')],
      run: () => app.setFlag(app.targetTracks(), 'muted', !muted.getValue())},
    {name: 'timeline.solo', label: 'Solo', icon: 'headphones', group: 'Timeline', keys: [key('O')],
      run: () => app.setFlag(app.targetTracks(), 'solo', !soloed.getValue())},
    {name: 'timeline.retry', label: 'Retry', icon: 'refresh', group: 'Timeline', keys: [key('R')],
      disabled: derive([doc, sel], (d, s) => (!s.length ? needs : clips(d, s).some(c => stateOf(c) === 'error') ? false : 'None of the selected clips failed')), run: () => app.retry(sel.getValue())},
    {name: 'timeline.inspect', label: 'Inspect', icon: 'inspector', group: 'Timeline', keys: [key('Mod+Enter')],
      disabled: derive([sel], s => (s.length !== 1 ? 'Select one clip' : false)),
      run: () => { const id = sel.getValue()[0]; app.openDetail({track: app.trackOf(id).id, clip: id}); }},
    {name: 'timeline.delete', label: 'Delete', icon: 'delete', group: 'Timeline', keys: [key('Delete'), key('Backspace')],
      disabled: derive([sel], s => (s.length ? false : needs)), run: () => app.remove(sel.getValue())},
    {name: 'timeline.undo', label: 'Undo', icon: 'undo', group: 'Timeline', keys: [key('Mod+Z')],
      disabled: derive([history], h => (h.length ? false : 'Nothing to undo')), run: () => app.undo()},
    {name: 'timeline.select', label: 'Select or deselect the focused clip', group: 'Timeline', keys: [key('X')], listed: false,
      run: () => { const c = app.cellFor(app.active); if (c?.matches('[role=gridcell]')) { const ids = app.ids(c), s = new Set(sel.getValue()), all = ids.every(i => s.has(i)); ids.forEach(i => (all ? s.delete(i) : s.add(i))); app.setSel([...s], ids[0]); } }},
    {name: 'timeline.select-all', label: 'Select all clips', group: 'Timeline', keys: [key('Mod+A')], listed: false, run: () => app.setSel(app.flat())},
    {name: 'timeline.zoom-in', label: 'Zoom in', icon: 'add', group: 'Timeline', keys: [key('Mod+=')],
      disabled: derive([zoomRatio], r => (r >= app.max / app.fit - 0.001 ? 'Already at the closest zoom' : false)), run: () => app.zoomBy(1.4)},
    {name: 'timeline.zoom-out', label: 'Zoom out', icon: 'remove', group: 'Timeline', keys: [key('Mod+-')],
      disabled: derive([zoomRatio], r => (r <= 1.001 ? 'The whole piece is showing' : false)), run: () => app.zoomBy(1 / 1.4)},
    {name: 'timeline.fit', label: 'Show the whole piece', icon: 'expand', group: 'Timeline', keys: [key('Mod+0')],
      disabled: derive([zoomRatio], r => (r <= 1.001 ? 'The whole piece is showing' : false)), run: () => { app.zoomFit(); app.say('Fit: the whole piece in view. Nearby short clips merge into one mark with a count.'); }},
  ]);
}
