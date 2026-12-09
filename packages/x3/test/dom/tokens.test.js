import {expect} from 'chai';
import {tokensCss, densityCss, registerProperties} from '../../src/core/tokens.js';

// A host nested two shadow roots deep, each root adopting the tokens and density sheets.
function nest(parent) {
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(densityCss());
  const mk = (into) => {
    const host = document.createElement('div');
    into.append(host);
    const root = host.attachShadow({mode: 'open'});
    root.adoptedStyleSheets = [sheet];
    return {host, root};
  };
  const a = mk(parent);
  const b = mk(a.root);
  const leaf = document.createElement('span');
  leaf.textContent = 'x';
  b.root.append(leaf);
  return {a, b, leaf};
}

describe('tokens: density and contrast reach two shadow roots deep', () => {
  let sheet, mount;
  before(() => {
    registerProperties();
    sheet = new CSSStyleSheet();
    sheet.replaceSync(tokensCss());
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  });
  after(() => { document.adoptedStyleSheets = document.adoptedStyleSheets.filter(s => s !== sheet); });
  beforeEach(() => { mount = document.createElement('div'); document.body.append(mount); });
  afterEach(() => { mount.remove(); document.documentElement.style.removeProperty('--x3-contrast'); });

  // Derived sizes are unregistered, so measure them through a real length.
  const px = (el, p) => { el.style.cssText += `;display:block;inline-size:var(${p})`; return el.getBoundingClientRect().width; };
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);

  it('registers the typed properties', () => {
    const {leaf} = nest(mount);
    expect(getComputedStyle(leaf).getPropertyValue('--x3-density').trim()).to.equal('0');
    expect(getComputedStyle(leaf).getPropertyValue('--x3-roundness').trim()).to.equal('1');
  });

  it('density set on an outer element drives derived sizes at depth', () => {
    const {a, leaf} = nest(mount);
    const h = () => px(leaf, '--x3-control-h') / rem;
    // The coarse-pointer default may already be 1 on touch devices; set it explicitly.
    for (const [d, want] of [[-1, 2], [0, 2.5], [1, 3]]) {
      a.host.style.setProperty('--x3-density', d);
      expect(h(), `density ${d}`).to.be.closeTo(want, 0.01);
    }
  });

  it('density set on the inner host affects only that subtree', () => {
    const {a, b, leaf} = nest(mount);
    a.host.style.setProperty('--x3-density', 0);
    b.host.style.setProperty('--x3-density', -1);
    expect(px(leaf, '--x3-control-h') / rem).to.be.closeTo(2, 0.01);
    expect(px(a.host, '--x3-control-h') / rem).to.be.closeTo(2.5, 0.01);
  });

  it('--x3-contrast on the root flips colours at depth; 0 and 1 are the two solves', () => {
    const {leaf} = nest(mount);
    leaf.style.color = 'var(--x3-fg-subtle)';
    const colour = () => getComputedStyle(leaf).color;
    document.documentElement.style.setProperty('--x3-contrast', '0');
    const normal = colour();
    document.documentElement.style.setProperty('--x3-contrast', '1');
    const more = colour();
    expect(more).to.not.equal(normal);
    document.documentElement.style.setProperty('--x3-contrast', '0');
    expect(colour()).to.equal(normal);
  });

  it('color-scheme on an outer element flips light-dark() two roots deep', () => {
    const {a, leaf} = nest(mount);
    leaf.style.color = 'var(--x3-fg)';
    a.host.style.colorScheme = 'light';
    const light = getComputedStyle(leaf).color;
    a.host.style.colorScheme = 'dark';
    expect(getComputedStyle(leaf).color).to.not.equal(light);
  });
});
