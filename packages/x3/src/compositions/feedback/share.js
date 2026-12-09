// @3sln/x3/feedback/share: the service-worker side of "share to the app". Runs in a ServiceWorkerGlobalScope: no DOM
// and no ui import. The manifest's `share_target` (see `shareTarget()`) makes the system share sheet POST the shared
// files to `action`; `handleShare` stores them in the app's inbox and redirects to the app, whose feedback driver moves
// them into the draft. See deck/feedback.md.
import {MARKER, inboxName, putShared} from './inbox.js';

export {putShared as storeShared} from './inbox.js';
export {inboxName};

/**
 * The manifest's `share_target` member: a POST of multipart form data with image files.
 * `{action = '/share', name = 'media', accept = ['image/*']}`.
 */
export function shareTarget({action = '/share', name = 'media', accept = ['image/*']} = {}) {
  return {action, method: 'POST', enctype: 'multipart/form-data', params: {files: [{name, accept}]}};
}

/**
 * For the service worker's `fetch` event: `if (handleShare(event, {action: '/share', app: 'notes'})) return;`.
 * When the request is a POST to `action`, the files in its form data are stored for `app` and the response is a 303
 * redirect to `redirect` (default: the service worker's scope) carrying `?x3ui-feedback=shared`. Returns true when it
 * took the event. Without IndexedDB, or when storing fails, the files are dropped and the redirect has no marker.
 * Options: `action`, `app`, `redirect`, `indexedDB` (default: the worker's own).
 */
export function handleShare(event, {action = '/share', app = 'app', redirect, indexedDB: idb = globalThis.indexedDB} = {}) {
  const {request} = event;
  if (request.method !== 'POST') return false;
  const url = new URL(request.url), target = new URL(action, url);
  if (url.origin !== target.origin || url.pathname !== target.pathname) return false;
  const home = new URL(redirect ?? globalThis.registration?.scope ?? '/', url);
  event.respondWith((async () => {
    try {
      const files = [...(await request.formData()).values()].filter(v => typeof v !== 'string' && v.size > 0);
      if (idb && files.length) { await putShared(idb, inboxName(app), files); home.searchParams.set(MARKER, 'shared'); }
    } catch { /* nothing stored: the app opens without the marker */ }
    return Response.redirect(home.href, 303);
  })());
  return true;
}
