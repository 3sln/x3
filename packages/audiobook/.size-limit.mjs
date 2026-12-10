// Size budgets (gzipped), as for @3sln/x3 (D044): the engine an app imports.
export default [
  {name: '@3sln/audiobook', path: 'src/index.js', limit: '4.9 KB', gzip: true}, // 4.9: timeline, player, port, signed URLs, downloads (P4.2; service-worker half removed, maintainer 2026-12-10)
];
