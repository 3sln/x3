// Where a downloaded file lives in Cache Storage. Keyed by owner as well as book, so a download answers
// only for the person who made it (an app's own service worker may read the same cache).
export const MEDIA_CACHE = 'audiobook-media-v1';
export const offlineKey = (id, index, owner = null) => `/offline/${encodeURIComponent(owner || 'anon')}/${encodeURIComponent(id)}/${index}`;
