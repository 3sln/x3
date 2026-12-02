// Size budgets (D044). Lazy icon shards are loaded through dynamic import(), so each entry counts only
// what it loads up front: dynamic imports are left external, and the shards and the pin catalogue are
// measured as entries of their own.
const lazy = {
  name: 'lazy-imports',
  setup(build) { build.onResolve({filter: /.*/}, args => (args.kind === 'dynamic-import' ? {path: args.path, external: true} : undefined)); },
};
const modifyEsbuildConfig = config => ({...config, plugins: [...(config.plugins ?? []), lazy]});
const entry = (name, path, limit) => ({name, path, limit: `${limit} KB`, gzip: true, modifyEsbuildConfig});
// A composition runs on top of an installed core, which has its own entry: count only the composition's own
// bytes, leaving imports of `core/` external (registry.js alone drags the token tables in, ~3.8 KB).
const own = {
  name: 'own-bytes',
  setup(build) { build.onResolve({filter: /\/core\//}, args => (args.importer && !args.importer.includes('/src/core/') ? {path: args.path, external: true} : undefined)); },
};
const composition = (name, path, limit) => ({...entry(name, path, limit), modifyEsbuildConfig: config => ({...modifyEsbuildConfig(config), plugins: [...(config.plugins ?? []), lazy, own]})});

export default [
  entry('@3sln/ui (core)', 'src/core/index.js', 35), // D071 (was 30, D025)
  entry('@3sln/ui/ssr', 'src/ssr/index.js', 14),
  entry('@3sln/ui/theme', 'src/theme/index.js', 6),
  entry('@3sln/ui/icons/material (manifest)', 'src/icons/material/index.js', 4),
  entry('icons: lucide shard (media)', 'src/icons/lucide/media.js', 2),
  entry('icons: lucide pin index (semantic glyphs)', 'src/icons/lucide/catalogue.js', 3),
  entry('icons: lucide pin index (all 2,490)', 'src/icons/lucide/catalogue-all.js', 30),
  entry('icons: material shard (media)', 'src/icons/material/media.js', 4),
  composition('@3sln/ui/pick', 'src/compositions/pick/index.js', 7),
  composition('@3sln/ui/palette', 'src/compositions/palette/index.js', 2),
  composition('@3sln/ui/search', 'src/compositions/search/index.js', 6),
  composition('@3sln/ui/keymap', 'src/compositions/keymap/index.js', 6),
  composition('@3sln/ui/nook', 'src/compositions/nook/index.js', 10),
  composition('@3sln/ui/toast', 'src/compositions/toast/index.js', 2),
  composition('@3sln/ui/toolbar', 'src/compositions/toolbar/index.js', 2),
  composition('@3sln/ui/media', 'src/compositions/media/index.js', 4),
];
