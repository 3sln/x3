import {ssr} from '@3sln/x3/ssr';

// A server-rendered recovery ceremony, the whole document as a string: what a Worker would send. It works with no
// script; the page kit (`page(document)`) adds the menu's keyboard, the toast, the sheet and the Copy button.
export function ceremonyPage({dir = 'ltr', scheme = '', theme} = {}) {
  const css = `
    body{display:grid;gap:var(--x3-space-5);max-inline-size:34rem;margin-inline:auto;padding:var(--x3-space-4) var(--x3-space-4) var(--x3-space-7)}
    header{display:flex;align-items:center;justify-content:space-between;gap:var(--x3-space-3)}
    h1{font-size:var(--x3-text-2xl);font-weight:var(--x3-weight-strong)}
    form{display:grid;gap:var(--x3-space-5)}
    .actions{display:flex;flex-wrap:wrap;gap:var(--x3-space-2)}
    .x3-field>select,.x3-field>textarea,.x3-secret{inline-size:100%}
    dialog p{margin-block:var(--x3-space-2) var(--x3-space-4)}`;
  return `<!doctype html><html lang="en" dir="${dir}"${scheme ? ` style="color-scheme:${scheme}"` : ''}><head>
<meta name="viewport" content="width=device-width,initial-scale=1">${ssr.head({theme})}<style>${css}</style></head><body>
<header><strong>Notes</strong>
  <button class="x3-quiet" popovertarget="acct">Ana</button>
  <x3-menu id="acct" popover><a role="menuitem" href="#help">Help</a><button type="submit" form="out">Sign out</button></x3-menu>
</header>
${ssr.toast('We sent a code to a•••@example.com.', {action: {label: 'Resend', href: '#resend'}})}
<form id="out" method="post" action="#signed-out"></form>
<form method="post" action="#done">
  <h1>Recover your account</h1>
  ${ssr.secret('7KQ2-M9XD-44PL', {label: 'Your new recovery code', id: 'code', hint: 'Store it somewhere safe. It replaces the old one.'})}
  ${ssr.choices({name: 'via', legend: 'Send sign-in codes to', value: 'email', required: true,
    options: [{value: 'email', label: 'Email', description: 'a•••@example.com'}, {value: 'sms', label: 'Text message', description: '+1 ••• ••• 0142'}]})}
  ${ssr.choices({name: 'device', legend: 'This device', multiple: true, switch: true, options: [{value: 'remember', label: 'Remember this device for 30 days'}]})}
  ${ssr.select({name: 'lang', label: 'Language', value: 'en', options: [{value: 'en', label: 'English'}, {value: 'fr', label: 'Français'}, {value: 'ja', label: '日本語'}]})}
  ${ssr.stepper({name: 'spare', label: 'Spare codes', value: 2, min: 0, max: 10})}
  ${ssr.textarea({name: 'note', label: 'Note for support', rows: 3, hint: 'Optional.'})}
  <details><summary>Why a new code?</summary><p>Recovering an account retires its old code, so whoever had it cannot use it.</p></details>
  <label><input type="checkbox" name="stored" required> I have stored the code</label>
  <div class="actions"><button class="x3-primary">Continue</button>
    <button type="button" class="x3-ghost" commandfor="lost" command="show-modal">Lost access to your email?</button></div>
</form>
<dialog id="lost" aria-labelledby="lost-t"><h2 id="lost-t">Lost access to your email?</h2>
  <p>Choose Text message above, or contact support with the note field filled in.</p>
  <button class="x3-secondary" commandfor="lost" command="close">Done</button></dialog>
</body></html>`;
}
