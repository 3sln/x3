// The install offer's browser detection: which steps each user agent gets, and none where it is not clear.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {platformOf, STEPS} from '../../src/compositions/install-app/platform.js';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)';
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko)';
const CASES = [
  ['Safari 26, iPhone', `${IPHONE} Version/26.0 Mobile/15E148 Safari/604.1`, 5, 'ios-safari'],
  ['Safari 18, iPhone', `${IPHONE} Version/18.6 Mobile/15E148 Safari/604.1`, 5, 'ios-safari-18'],
  ['Safari, iPad saying Mac', `${MAC} Version/26.0 Safari/605.1.15`, 5, 'ipad-safari'],
  ['Safari 17, Mac', `${MAC} Version/17.4.1 Safari/605.1.15`, 0, 'mac-safari'],
  ['Safari 16, Mac', `${MAC} Version/16.6 Safari/605.1.15`, 0, null],
  ['Chrome, iPhone', `${IPHONE} CriOS/140.0.7339.39 Mobile/15E148 Safari/604.1`, 5, 'ios-chrome'],
  ['Chrome, iOS 16.3', `${IPHONE.replace('18_6', '16_3')} CriOS/120.0.0.0 Mobile/15E148 Safari/604.1`, 5, null],
  ['Edge, iPhone', `${IPHONE} Version/18.0 EdgiOS/140.0.0.0 Mobile/15E148 Safari/605.1.15`, 5, 'ios-edge'],
  ['Firefox, iPhone', `${IPHONE} FxiOS/142.0 Mobile/15E148 Safari/605.1.15`, 5, 'ios-firefox'],
  ['an app\'s web view, iPhone', `${IPHONE} Mobile/15E148`, 5, null],
  ['Instagram, iPhone', `${IPHONE} Mobile/22G86 Instagram 390.0.0.0`, 5, null],
  ['Google app, iPhone', `${IPHONE} GSA/380.0 Mobile/15E148 Safari/604.1`, 5, null],
  ['Firefox, Android', 'Mozilla/5.0 (Android 15; Mobile; rv:142.0) Gecko/142.0 Firefox/142.0', 5, 'android-firefox'],
  ['Chrome, Android', 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36', 5, null],
  ['Chrome, Mac', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36', 0, null],
  ['Firefox, Windows', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:142.0) Gecko/20100101 Firefox/142.0', 0, null],
];
for (const [name, ua, touch, want] of CASES) test(`install steps: ${name} -> ${want}`, () => {
  assert.equal(platformOf({ua, touch}), want);
  if (want) assert.ok(STEPS[want].length >= 3);
});
