// Which install steps a browser needs, DOM-free. A browser with the `beforeinstallprompt` event needs none (the event is the
// answer); the others get one of the ids below, and a browser that cannot install, or that is not clearly one of these, gets null:
// showing nothing beats showing the wrong steps.

/** `{ua, touch}` (`navigator.userAgent` and `maxTouchPoints`) -> a key of `STEPS`, or null. */
export function platformOf({ua = '', touch = 0} = {}) {
  const v = re => { const m = re.exec(ua); return m ? Number(m[1]) + Number(m[2] ?? 0) / 100 : 0; };
  const pad = /iPad/.test(ua) || (/Macintosh/.test(ua) && touch > 1); // an iPad says it is a Mac
  if (pad || /iPhone|iPod/.test(ua)) {
    // iOS names itself except on an iPad that says it is a Mac; browsers other than Safari can install from iOS 16.4
    const ios = v(/ OS (\d+)_(\d+)/), other = !ios || ios >= 16.04;
    if (/EdgiOS\//.test(ua)) return other ? 'ios-edge' : null;
    if (/FxiOS\//.test(ua)) return other ? 'ios-firefox' : null;
    if (/CriOS\//.test(ua)) return other ? 'ios-chrome' : null;
    // Safari alone has Version/ and Safari/ and nothing after; an app's own web view lacks one or adds its name
    const s = v(/\) Version\/(\d+)(?:\.(\d+))?\S* (?:Mobile\/\S+ )?Safari\/[\d.]+$/);
    return !s ? null : pad ? 'ipad-safari' : s >= 26 ? 'ios-safari' : 'ios-safari-18';
  }
  if (/Macintosh/.test(ua)) return v(/\) Version\/(\d+)(?:\.(\d+))?\S* Safari\/[\d.]+$/) >= 17 ? 'mac-safari' : null;
  if (/Android/.test(ua) && /Firefox\/\d/.test(ua) && !/Focus|Klar/.test(ua)) return 'android-firefox';
  return null;
}

/** Whether the installed app of a platform has storage of its own, so that it starts empty (iPhone, iPad, a Mac's Dock). */
export const apart = platform => /^(ios|ipad|mac)-/.test(platform ?? '');

const IOS = ['home', 'add'];
/** The steps of each platform, in order: `menu`, `share`, `home`, `install`, `add`, `file`, `dock` (see view.js for words and pictures). */
export const STEPS = {
  'ios-safari': ['menu', 'share', ...IOS], // from 26: Share is in the menu beside the address
  'ios-safari-18': ['share', ...IOS],
  'ipad-safari': ['share', ...IOS],
  'ios-chrome': ['share', ...IOS],
  'ios-edge': ['menu', 'share', ...IOS],
  'ios-firefox': ['menu', 'share', ...IOS],
  'android-firefox': ['menu', 'install', 'add'],
  'mac-safari': ['file', 'dock', 'add'],
};
