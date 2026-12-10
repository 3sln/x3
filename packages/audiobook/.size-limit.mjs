// Size budgets (gzipped), as for @3sln/x3 (D044): the engine an app imports, and the service-worker half.
export default [
  {name: '@3sln/audiobook', path: 'src/index.js', limit: '5.13 KB', gzip: true}, // 5.13 (5,119 B): timeline, player, port, signed URLs, downloads, ranges (P4.2, D-pending)
  {name: '@3sln/audiobook/sw', path: 'src/sw.js', limit: '1.19 KB', gzip: true}, // 1.19 (1,185 B): streamer, ranges, keys, renewAt (P4.2, D-pending)
];
