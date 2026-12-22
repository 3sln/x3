import {install} from '@3sln/x3';
import lab from '../demos/nook-lab.js';

// Dev-only page: mounts the lab demo with a minimal stand-in for the deck-demo driver
// (panel and property). Not part of the deck: no card, no search entry, not in the build.
const ui = install(document, {dev: true});
document.adoptedStyleSheets = [ui.css.norm, ui.css.base, ui.css.anim].filter(Boolean);

const driver = {
  panel(_name, render) {
    render(document.getElementById('lab'), new AbortController().signal);
  },
  property(name, {defaultValue, value} = {}) {
    const input = Object.assign(document.createElement('input'), {value: defaultValue ?? value ?? ''});
    const label = document.createElement('label');
    label.append(`${name} `, input);
    document.getElementById('props').append(label);
    return {
      get value() { return input.value; },
      subscribe(fn) {
        fn(input.value);
        const h = () => fn(input.value);
        input.addEventListener('input', h);
        return {unsubscribe: () => input.removeEventListener('input', h)};
      },
    };
  },
};

lab(driver);
