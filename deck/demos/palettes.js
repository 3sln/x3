import {DEFAULT_SEEDS} from '@3sln/x3/theme';

// Three accents taken from the 3sln logo's gradient, on the default slate grounds. Indigo is the default theme.
const on = (light, dark) => ({...DEFAULT_SEEDS, light: {...DEFAULT_SEEDS.light, accent: light}, dark: {...DEFAULT_SEEDS.dark, accent: dark}});
export const PALETTES = [
  ['Indigo', DEFAULT_SEEDS],
  ['Blue', on('oklch(54% 0.19 262)', 'oklch(72% 0.13 262)')],
  ['Violet', on('oklch(53% 0.21 293)', 'oklch(73% 0.13 293)')],
];
