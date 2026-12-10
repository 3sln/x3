// Where a downloaded file lives in Cache Storage. Keyed by owner as well as book: a service worker serves these
// without asking the server, so a download answers only for the person who made it.
export const MEDIA_CACHE = 'audiobook-media-v1';
export const offlineKey = (id, index, owner = null) => `/offline/${encodeURIComponent(owner || 'anon')}/${encodeURIComponent(id)}/${index}`;
