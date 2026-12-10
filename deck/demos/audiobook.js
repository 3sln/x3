import {adopt} from './adopt.js';
import * as audiobook from '@3sln/x3/audiobook';
import {createDownloads} from '@3sln/audiobook';

// A short book of three generated tones (no files): the first file holds two chapters, the others one each.
// Download keeps it in this browser's Cache Storage; it is removed again when the demo closes.
const wav = (seconds, hz) => {
  const rate = 8000, n = seconds * rate, b = new DataView(new ArrayBuffer(44 + n));
  const put = (o, t) => [...t].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0)));
  put(0, 'RIFF'); b.setUint32(4, 36 + n, true); put(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true);
  b.setUint32(24, rate, true); b.setUint32(28, rate, true); b.setUint16(32, 1, true); b.setUint16(34, 8, true); put(36, 'data'); b.setUint32(40, n, true);
  for (let i = 0; i < n; i++) b.setUint8(44 + i, 128 + Math.round(6 * Math.sin((2 * Math.PI * hz * i) / rate)));
  return new Blob([b], {type: 'audio/wav'});
};

export default driver => {
  driver.panel('Player', (container, signal) => {
    const ui = adopt(container);
    audiobook.install(ui);
    const blobs = [wav(40, 220), wav(30, 330), wav(30, 440)], urls = blobs.map(b => URL.createObjectURL(b));
    const book = {
      id: 'x3-demo-three-tones', title: 'Three Tones', author: 'A generated book',
      files: [
        {url: urls[0], duration: 40, size: blobs[0].size, type: 'audio/wav', chapters: [{title: 'Low', start: 0}, {title: 'Low, held', start: 20}]},
        {url: urls[1], duration: 30, size: blobs[1].size, type: 'audio/wav', title: 'Middle'},
        {url: urls[2], duration: 30, size: blobs[2].size, type: 'audio/wav', title: 'High'},
      ],
    };
    const player = document.createElement('x3-audiobook');
    player.style.maxInlineSize = '30rem';
    player.mediaSession = true; // the only player on the page: it has the lock screen
    const downloads = createDownloads({cacheName: 'x3-demo-audiobook', storage: null});
    player.downloads = downloads;
    container.append(player);
    player.load(book);
    signal.addEventListener('abort', () => {
      player.player.pause();
      player.remove();
      if (downloads.supported) downloads.remove(book.id).catch(() => {});
      urls.forEach(u => URL.revokeObjectURL(u));
      container.replaceChildren();
    });
  });
};
