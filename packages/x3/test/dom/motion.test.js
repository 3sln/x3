import {expect} from 'chai';
import {motion, createMotion, animSheet, animCss} from '../../src/core/motion.js';

const rules = sheet => [...sheet.cssRules];
const kfRule = (sheet, name) => rules(sheet).find(r => r instanceof CSSKeyframesRule && r.name === `x3-${name}`);
const mediaRule = sheet => rules(sheet).find(r => r instanceof CSSMediaRule);

// Resolved style of an animation parked at 50%, linear, so both outputs are comparable.
const midpoint = (el, via) => {
  if (via === 'waapi') {
    const a = el.animate(motion.enter, {duration: 1000, easing: 'linear', fill: 'both'});
    a.pause();
    a.currentTime = 500;
  } else {
    el.style.animation = 'x3-enter 1000s linear both paused';
    el.style.animationDelay = '-500s';
  }
  const cs = getComputedStyle(el);
  return {opacity: cs.opacity, translate: cs.translate, scale: cs.scale};
};

describe('motion: sheet and WAAPI agree', () => {
  let sheet;
  before(() => {
    sheet = animSheet(document);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  });
  after(() => {
    document.adoptedStyleSheets = document.adoptedStyleSheets.filter(s => s !== sheet);
  });

  it('shares one sheet per document and compiles every motion', () => {
    expect(animSheet(document)).to.equal(sheet);
    for (const name of motion.names) expect(kfRule(sheet, name), name).to.exist;
    expect(kfRule(sheet, 'enter').cssRules).to.have.length(2);
  });

  it('a keyframes rule holds the same declarations as the WAAPI frames', () => {
    const frames = motion.enter;
    const rule = kfRule(sheet, 'enter');
    expect(rule.cssRules[0].keyText).to.equal('0%');
    expect(rule.cssRules[1].keyText).to.equal('100%');
    const probe = document.createElement('div'); // engines serialise `0 6px` differently; normalise both sides
    [...rule.cssRules].forEach((k, i) => {
      expect(k.style.opacity).to.equal(String(frames[i].opacity));
      probe.style.translate = frames[i].translate;
      expect(k.style.getPropertyValue('translate')).to.equal(probe.style.translate);
    });
  });

  it('CSS animation and el.animate resolve to the same values mid-flight', () => {
    const a = document.createElement('div');
    const b = document.createElement('div');
    document.body.append(a, b);
    try {
      const css = midpoint(a, 'css');
      const waapi = midpoint(b, 'waapi');
      expect(css).to.deep.equal(waapi);
      expect(parseFloat(css.opacity)).to.be.closeTo(0.5, 0.01);
      expect(css.translate).to.match(/^0(px)? 3px$/);
    } finally {
      a.remove();
      b.remove();
    }
  });

  it('the reduced block redefines every keyframes with the reduced frames', () => {
    const media = mediaRule(sheet);
    expect(media.conditionText).to.match(/prefers-reduced-motion/);
    const reduced = [...media.cssRules].find(r => r.name === 'x3-sheet-up');
    expect(reduced.cssRules).to.have.length(2);
    expect(reduced.cssRules[0].style.opacity).to.equal('0');
    expect(reduced.cssRules[0].style.getPropertyValue('translate')).to.equal('');
    for (const name of motion.names) expect([...media.cssRules].some(r => r.name === `x3-${name}`), name).to.equal(true);
  });

  it('define() rewrites the live sheet, and a shadow root that adopted it animates', () => {
    const host = document.createElement('div');
    document.body.append(host);
    const root = host.attachShadow({mode: 'open'});
    const local = new CSSStyleSheet();
    local.replaceSync('.t{animation:x3-wiggle-dom 1000s linear paused}');
    root.adoptedStyleSheets = [local, sheet];
    root.innerHTML = '<div class="t"></div>';
    try {
      expect(kfRule(sheet, 'wiggle-dom')).to.equal(undefined);
      motion.define('wiggle-dom', [{rotate: '-3deg'}, {rotate: '3deg'}], {duration: '--x3-duration-1'});
      expect(kfRule(sheet, 'wiggle-dom')).to.exist;
      expect(motion['wiggle-dom']).to.have.length(2);
      expect(root.firstChild.getAnimations()).to.have.length(1);
      expect(animCss()).to.include('@keyframes x3-wiggle-dom');
    } finally {
      host.remove();
    }
  });
});

describe('motion: reduced motion swaps both outputs', () => {
  it('--x3-motion-scale: 0 reduces the WAAPI frames and play()', () => {
    const el = document.createElement('div');
    document.body.append(el);
    try {
      expect(motion.enter[0].translate).to.equal('0 6px');
      document.documentElement.style.setProperty('--x3-motion-scale', '0');
      expect(motion.reduced()).to.equal(true);
      expect(motion.enter).to.deep.equal([{opacity: 0}, {opacity: 1}]);
      expect(motion['sheet-up']).to.deep.equal([{opacity: 0}, {opacity: 1}]);
      const a = motion.play(el, 'enter');
      expect(a.effect.getKeyframes().some(f => f.translate && f.translate !== 'none')).to.equal(false);
      a.cancel();
    } finally {
      document.documentElement.style.removeProperty('--x3-motion-scale');
    }
    expect(motion.enter[0].translate).to.equal('0 6px');
  });

  it('prefers-reduced-motion (a window that matches it) swaps WAAPI to the sheet\'s reduced frames', () => {
    const m = createMotion({window: Object.create(window, {matchMedia: {value: () => ({matches: true})}})});
    const media = mediaRule(animSheet(document));
    const rule = [...media.cssRules].find(r => r.name === 'x3-enter');
    const frames = m.enter;
    expect(frames).to.have.length(rule.cssRules.length);
    frames.forEach((f, i) => expect(rule.cssRules[i].style.opacity).to.equal(String(f.opacity)));
    expect(frames.every(f => !('translate' in f))).to.equal(true);
  });
});

describe('motion: timing and dodo spec', () => {
  it('timing reads the token on the element, so scoped themes apply', () => {
    const el = document.createElement('div');
    el.style.setProperty('--x3-duration-3', '400ms');
    document.body.append(el);
    try {
      expect(motion.timing('enter', {}, el).duration).to.equal(400);
      expect(motion.timing('enter').duration).to.equal(220);
      expect(motion.play(el, 'enter').effect.getTiming().duration).to.equal(400);
    } finally {
      el.remove();
    }
  });

  it('spec() is what dodo hands to Element.animate', () => {
    const el = document.createElement('div');
    document.body.append(el);
    try {
      const {animation} = motion.spec('exit');
      const player = el.animate(animation.keyframes, animation.options);
      expect(player.effect.getTiming().fill).to.equal('forwards');
      player.cancel();
    } finally {
      el.remove();
    }
  });
});
