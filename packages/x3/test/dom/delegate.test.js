import {expect} from 'chai';
import {delegate} from '../../src/core/delegate.js';
import {install} from '../../src/core/install.js';

// Synthetic events follow the same dispatch path as real ones: with a relatedTarget in the same
// shadow root, the document is never on it.
const fire = (el, type, relatedTarget = null) => el.dispatchEvent(new FocusEvent(type, {bubbles: true, composed: true, relatedTarget}));
const down = el => el.dispatchEvent(new PointerEvent('pointerdown', {bubbles: true, composed: true}));
const sleep = ms => new Promise(r => setTimeout(r, ms));

describe('delegate', () => {
  let host, root, a, b;
  beforeEach(() => {
    host = document.body.appendChild(document.createElement('div'));
    root = host.attachShadow({mode: 'open'});
    root.innerHTML = '<button>a</button><button>b</button>';
    [a, b] = root.querySelectorAll('button');
  });
  afterEach(() => host.remove());

  it('the platform: a focusin between two elements of one root never reaches the document', () => {
    let n = 0;
    const on = () => n++;
    document.addEventListener('focusin', on);
    fire(b, 'focusin', a);
    document.removeEventListener('focusin', on);
    expect(n).to.equal(0);
  });

  it('learns a root from an event that reaches the document, then sees moves inside it once each', () => {
    const seen = [];
    const off = delegate(document, {focusin: e => seen.push(e.target)});
    fire(b, 'focusin', a);
    expect(seen, 'not learnt yet').to.deep.equal([]);
    fire(a, 'focusin'); // from outside: reaches the document and teaches the root
    expect(seen.length).to.equal(1);
    fire(b, 'focusin', a);
    expect(seen.length, 'once per event, though root and document both listen').to.equal(2);
    fire(a, 'focusin');
    expect(seen.length, 'an event reaching root and document runs once').to.equal(3);
    off();
    fire(b, 'focusin', a);
    fire(a, 'focusin');
    expect(seen.length, 'off() removes the root and document listeners').to.equal(3);
  });

  it('learns from pointerdown, and nested roots through an outer root', () => {
    const innerHost = root.appendChild(document.createElement('div'));
    const inner = innerHost.attachShadow({mode: 'open'});
    inner.innerHTML = '<button>x</button><button>y</button>';
    const [x, y] = inner.querySelectorAll('button');
    let n = 0;
    const off = delegate(document, {focusin: () => n++}, true);
    down(a); // teaches the outer root only
    fire(x, 'focusin', a); // stops at the outer root, whose listener teaches the inner one
    expect(n).to.equal(1);
    fire(y, 'focusin', x); // inside the inner root only
    expect(n).to.equal(2);
    off();
  });

  it('ui.dispose() removes the tooltip listeners from learnt roots', async () => {
    const f = document.body.appendChild(document.createElement('iframe'));
    const d = f.contentDocument;
    const u = install(d);
    const h = d.body.appendChild(d.createElement('div'));
    const r = h.attachShadow({mode: 'open'});
    r.innerHTML = '<button aria-label="One"></button><button aria-label="Two"></button>';
    const [one, two] = r.querySelectorAll('button');
    const over = (el, rel = null) => el.dispatchEvent(new f.contentWindow.PointerEvent('pointerover', {bubbles: true, composed: true, pointerType: 'mouse', relatedTarget: rel}));
    const open = () => d.querySelector('x3ui-tooltip')?.matches(':popover-open') ?? false;
    over(one);
    for (let i = 0; i < 60 && !open(); i++) await sleep(15);
    expect(open(), 'learnt and shown').to.equal(true);
    const label = () => d.querySelector('x3ui-tooltip')?.shadowRoot.querySelector('.l').textContent;
    over(two, one); // stays inside the root
    for (let i = 0; i < 60 && label() !== 'Two'; i++) await sleep(15);
    expect(label()).to.equal('Two');
    u.dispose();
    over(one, two);
    await sleep(700);
    expect(d.querySelector('x3ui-tooltip'), 'nothing handles the event after dispose').to.equal(null);
    f.remove();
  });
});
