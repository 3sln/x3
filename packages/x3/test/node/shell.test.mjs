// P5.112: the classic shell from a server (ssr.shell, styleText({shell})), DOM-free.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ssr, styleText} from '../../src/ssr/index.js';
import {shellCss} from '../../src/compositions/shell/css.js';

test('ssr.shell: links, the current one marked, the skip link, the header and a native popover menu for "⋯"', () => {
  const html = ssr.shell({destinations: [{href: '/inbox', label: 'Inbox', icon: 'search', current: true}, {href: '/a&b', label: 'A <b>'}],
    title: 'Inbox', back: '/home', label: 'Sections', content: '<p>x</p>',
    actions: [{label: 'Read all', form: 'read', name: 'op', value: 'read'}, '-', {label: 'Empty', description: 'To Trash', danger: true, href: '/empty'}]});
  assert.ok(html.startsWith('<x3-shell><a class="x3-shell-skip" href="#main">Skip to content</a><nav class="x3-shell-nav" aria-label="Sections">'));
  assert.ok(html.includes('<a href="/inbox" aria-current="page"><svg'), 'the current link, with its icon');
  assert.ok(html.includes('<a href="/a&#38;b"><span>A &#60;b&#62;</span></a>'), 'escaped');
  assert.ok(html.includes('</nav><header class="x3-shell-head"><a class="x3-shell-back" href="/home" aria-label="Back">'), 'the header after the nav');
  assert.ok(html.includes('</header><main id="main" tabindex="-1"><p>x</p></main>'), 'main holds the content only');
  assert.ok(html.includes('<h1 tabindex="-1">Inbox</h1>'));
  assert.ok(html.includes('aria-label="More actions" aria-haspopup="menu" popovertarget="x3-page-actions">'));
  assert.ok(html.includes('<x3-menu id="x3-page-actions" popover label="More actions"><button type="submit" role="menuitem" form="read" name="op" value="read"><span>Read all</span></button><hr>'));
  assert.ok(html.includes('<a role="menuitem" href="/empty" class="x3-tone-danger" aria-labelledby="x3-page-actions-2-l" aria-describedby="x3-page-actions-2-d">'));
  assert.ok(html.endsWith('<p>x</p></main></x3-shell>'));
  assert.ok(!ssr.shell({title: 'x'}).includes('popovertarget'), 'no actions: no menu');
  assert.ok(/class="x3-shell-actions"[^>]* hidden/.test(ssr.shell({title: 'x'})), 'and "⋯" hidden');
});

test('the shell sheet is in the server text only when asked; one x3.base block, no color-mix', () => {
  assert.equal(styleText({shell: true}), styleText() + shellCss(null));
  assert.ok(!styleText().includes('x3-shell'));
  assert.ok(ssr.head({shell: true}).includes('container:x3-shell/inline-size'));
  const t = shellCss(null);
  assert.ok(t.startsWith('@layer x3.norm, x3.tokens, x3.base;@layer x3.base{') && t.endsWith('}'));
  assert.equal(t.split('@layer x3.base{').length, 2);
  assert.ok(!/color-mix/.test(t));
  assert.ok(!/!important/.test(t), 'nothing an app layer cannot override');
});
