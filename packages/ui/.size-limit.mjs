// Size budgets (D044). Lazy icon shards are loaded through dynamic import(), so each entry counts only
// what it loads up front: dynamic imports are left external, and the shards and the pin catalogue are
// measured as entries of their own.
const lazy = {
  name: 'lazy-imports',
  setup(build) { build.onResolve({filter: /.*/}, args => (args.kind === 'dynamic-import' ? {path: args.path, external: true} : undefined)); },
};
// Compositions import core pieces the app already loads: those count against the core entry, not theirs.
const outsideCore = {
  name: 'core-external',
  setup(build) { build.onResolve({filter: /^\.\.?\/.*core\//}, args => (args.importer.includes('/compositions/') ? {path: args.path, external: true} : undefined)); },
};
const modifyEsbuildConfig = config => ({...config, plugins: [...(config.plugins ?? []), lazy, outsideCore]});
const entry = (name, path, limit) => ({name, path, limit: `${limit} KB`, gzip: true, modifyEsbuildConfig});

export default [
  entry('@3sln/ui (core)', 'src/core/index.js', 35), // D071 (was 30, D025)
  entry('@3sln/ui/ssr', 'src/ssr/index.js', 14),
  entry('@3sln/ui/theme', 'src/theme/index.js', 6),
  entry('@3sln/ui/icons/material (manifest)', 'src/icons/material/index.js', 4),
  entry('icons: lucide shard (media)', 'src/icons/lucide/media.js', 2),
  entry('icons: lucide pin index (semantic glyphs)', 'src/icons/lucide/catalogue.js', 3),
  entry('icons: lucide pin index (all 2,490)', 'src/icons/lucide/catalogue-all.js', 30),
  entry('icons: material shard (media)', 'src/icons/material/media.js', 4),
  entry('@3sln/ui/pick', 'src/compositions/pick/index.js', 7),
  entry('@3sln/ui/palette', 'src/compositions/palette/index.js', 2),
  entry('@3sln/ui/search', 'src/compositions/search/index.js', 6),
  entry('@3sln/ui/keymap', 'src/compositions/keymap/index.js', 6),
  entry('@3sln/ui/nook', 'src/compositions/nook/index.js', 10),
  entry('@3sln/ui/toast', 'src/compositions/toast/index.js', 2),
  entry('@3sln/ui/toolbar', 'src/compositions/toolbar/index.js', 2),
  entry('@3sln/ui/media', 'src/compositions/media/index.js', 4),
];
