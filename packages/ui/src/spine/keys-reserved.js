// Chords the browser or OS takes before the page sees them, with the reason. Loaded lazily by
// the default build (`keys.loadReserved()`); the `development` build bundles it.
export const RESERVED = {
  shared: {
    'Mod+W': 'closes the tab', 'Mod+T': 'opens a new tab', 'Mod+N': 'opens a new window',
    'Mod+Q': 'quits the browser (Mac, Linux)', 'Mod+L': 'focuses the address bar', 'Mod+R': 'reloads the page',
    'Mod+Shift+T': 'reopens the closed tab', 'Mod+Shift+N': 'opens a private window',
    'Mod+Shift+W': 'closes the window', 'Mod+Shift+Q': 'quits the browser',
    'Ctrl+Tab': 'switches tabs', 'Ctrl+Shift+Tab': 'switches tabs', F5: 'reloads the page', F11: 'toggles full screen',
    F12: 'opens developer tools', Tab: 'moves keyboard focus', 'Shift+Tab': 'moves keyboard focus',
    Escape: 'closes what is open and stops loading',
    'Ctrl+PageUp': 'switches tabs', 'Ctrl+PageDown': 'switches tabs', 'Ctrl+Shift+PageUp': 'moves the tab', 'Ctrl+Shift+PageDown': 'moves the tab',
  },
  mac: {
    'Mod+Tab': 'switches applications', 'Mod+H': 'hides the application', 'Mod+M': 'minimises the window', 'Mod+Space': 'opens system search',
    'Mod+{': 'switches tabs', 'Mod+}': 'switches tabs', 'Mod+[': 'goes back', 'Mod+]': 'goes forward', 'Mod+Alt+I': 'opens developer tools', 'Mod+`': 'switches windows', 'Mod+Alt+Escape': 'opens Force Quit',
  },
  pc: {'Alt+Tab': 'switches applications', 'Alt+F4': 'closes the window', 'Ctrl+Shift+I': 'opens developer tools'},
};
