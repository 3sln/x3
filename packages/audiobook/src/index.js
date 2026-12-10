// @3sln/audiobook: the DOM-free audiobook engine. Standard web APIs only (Blob, Response, fetch, Cache Storage,
// AbortController, URL), so it runs in a page, a worker and under node:test alike.
//
//   timeline(book)            a book's files end to end: chapters, book time <-> {file, time}
//   createPlayer(options)     the engine: a transport (cells + verbs) over a media port
//   audioPort(el)             the media port for an <audio>/<video> element
//   signedUrls(sign, o)       presigned URLs renewed before they expire
//   createDownloads(o)        books into Cache Storage, streamed to disk, resumable
//   offlineKey, MEDIA_CACHE   where a downloaded file lives in Cache Storage
export {timeline, chaptersOf} from './timeline.js';
export {createPlayer, FINISHED_AT} from './player.js';
export {audioPort} from './port.js';
export {signedUrls, renewAt} from './urls.js';
export {createDownloads, memoryRecords} from './downloads.js';
export {offlineKey, MEDIA_CACHE} from './keys.js';
