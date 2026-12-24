import {expect} from 'chai';
import {trackViewport, setOverlayInset} from '../../src/core/viewport.js';

const root = document.documentElement;
const prop = name => root.style.getPropertyValue(name);
const cleanups = [];
afterEach(() => { while (cleanups.length) cleanups.pop()(); root.removeAttribute('style'); });
const fake = init => Object.assign(new EventTarget(), {offsetLeft: 0, offsetTop: 0, width: innerWidth, height: innerHeight, scale: 1}, init);

describe('viewport insets', () => {
  it('writes the keyboard inset when the visual viewport shrinks at scale 1', () => {
    const vv = fake();
    cleanups.push(trackViewport(document, {vv}));
    expect(prop('--x3-keyboard-inset')).to.equal('0px');
    vv.height = innerHeight - 320;
    vv.dispatchEvent(new Event('resize'));
    expect(prop('--x3-keyboard-inset')).to.equal('320px');
    expect(prop('--x3-vv-height')).to.equal(`${innerHeight - 320}px`);
    vv.height = innerHeight;
    vv.dispatchEvent(new Event('resize'));
    expect(prop('--x3-keyboard-inset')).to.equal('0px');
  });

  it('pinch zoom is not a keyboard: the inset does not jump at scale 2 (B9)', () => {
    const vv = fake({scale: 2, width: innerWidth / 2, height: innerHeight / 2});
    cleanups.push(trackViewport(document, {vv}));
    expect(prop('--x3-keyboard-inset')).to.equal('0px');
    vv.offsetTop = 100;
    vv.dispatchEvent(new Event('scroll'));
    expect(prop('--x3-keyboard-inset')).to.equal('0px');
  });

  it('keeps the last keyboard inset while zoomed instead of resetting it', () => {
    const vv = fake();
    cleanups.push(trackViewport(document, {vv}));
    vv.height = innerHeight - 300;
    vv.dispatchEvent(new Event('resize'));
    vv.scale = 2;
    vv.height = innerHeight / 2;
    vv.dispatchEvent(new Event('resize'));
    expect(prop('--x3-keyboard-inset')).to.equal('300px');
  });

  it('accounts for the visual viewport scrolled within the layout viewport', () => {
    const vv = fake({height: innerHeight - 400, offsetTop: 100});
    cleanups.push(trackViewport(document, {vv}));
    expect(prop('--x3-keyboard-inset')).to.equal('300px');
  });

  it('the disposer stops updates; no visualViewport is a no-op', () => {
    const vv = fake();
    const stop = trackViewport(document, {vv});
    stop();
    vv.height = 100;
    vv.dispatchEvent(new Event('resize'));
    expect(prop('--x3-keyboard-inset')).to.equal('0px');
    expect(trackViewport(document, {vv: null})).to.be.a('function');
  });

  it('works against the real visual viewport', () => {
    cleanups.push(trackViewport(document));
    expect(prop('--x3-keyboard-inset')).to.match(/^\d+px$/);
  });

  it('the overlay inset has its own writer that does not touch the app inset', () => {
    root.style.setProperty('--x3-app-inset-bottom', '40px');
    setOverlayInset(document, 56.4);
    expect(prop('--x3-overlay-inset-bottom')).to.equal('56px');
    expect(prop('--x3-app-inset-bottom')).to.equal('40px');
    setOverlayInset(document, -5);
    expect(prop('--x3-overlay-inset-bottom')).to.equal('0px');
    setOverlayInset(document, null);
    expect(prop('--x3-overlay-inset-bottom')).to.equal('');
  });
});
