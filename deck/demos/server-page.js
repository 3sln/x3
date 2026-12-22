import {adopt} from './adopt.js';
import {explain} from './explain.js';
import {page} from '@3sln/x3/page';
import {ceremonyPage} from './ceremony-page.js';

// A recovery ceremony exactly as a server sends it, in a frame of its own. With "Page kit" off the frame runs no
// script at all; on, `page(document)` enhances the same markup.
export default driver => {
  const kit$ = driver.property('Page kit', {type: 'checkbox', defaultValue: true});
  driver.panel('Demo', (container, signal) => {
    adopt(container);
    const {hint} = explain(container);
    container.append(hint('Turn the page kit off to see the page with no script.'));
    const f = document.createElement('iframe');
    f.title = 'Server-rendered page';
    f.style.cssText = 'display:block;inline-size:100%;border:1px solid var(--x3-line);border-radius:var(--x3-radius-3)';
    container.append(f);
    let kit = null, ro = null;
    const load = withKit => {
      kit?.dispose();
      ro?.disconnect();
      kit = null;
      const dark = matchMedia('(prefers-color-scheme: dark)').matches;
      f.srcdoc = ceremonyPage({scheme: document.documentElement.style.colorScheme || (dark ? 'dark' : 'light')});
      f.addEventListener('load', () => {
        if (signal.aborted) return;
        const doc = f.contentDocument;
        // links and forms stay inside the frame
        doc.addEventListener('click', e => { if (e.target.closest('a[href^="#"]')) e.preventDefault(); });
        doc.addEventListener('submit', e => e.preventDefault());
        if (withKit) kit = page(doc);
        ro = new ResizeObserver(() => { f.style.blockSize = `${doc.documentElement.scrollHeight}px`; });
        ro.observe(doc.body);
      }, {once: true});
    };
    const sub = kit$.subscribe(v => load(v !== false));
    signal.addEventListener('abort', () => { sub.unsubscribe(); ro?.disconnect(); kit?.dispose(); f.remove(); });
  });
};
