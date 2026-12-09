// "Back" for a surface that has levels. The platform's close request (Escape, Android Back, a screen reader's
// escape) goes to the newest CloseWatcher first, so a level that holds one steps back before the surface under it
// closes. Feature-detected: where there is no CloseWatcher, Escape keys in the surface stay the only way.
//   const back = backStep(win, step);   // step(): leave the level
//   back.set(true | false);             // true while the level is open: holds a watcher; false lets it go
//   back.dispose();
// Each level takes its own watcher when it opens, so levels stack. `back.watcher` is the live one (tests request a close).
export function backStep(win, step) {
  let w = null;
  const drop = () => { const x = w; w = null; x?.destroy(); };
  return {
    get watcher() { return w; },
    set(on) {
      if (!on) return drop();
      if (w || !('CloseWatcher' in win)) return;
      const me = w = new win.CloseWatcher();
      me.onclose = () => { if (w === me) { w = null; step(); } };
    },
    dispose: drop,
  };
}
