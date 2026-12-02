// @3sln/ui/icons/material: the optional Material Symbols Rounded set (Apache-2.0, see LICENSES/).
// Importing it registers the set as "material" (manifests only: nothing loads until a key resolves
// to it); then select it with `--x3-icons: material` or ssr's `sets: ['material']`.
import {registerSet} from '../../core/icons-registry.js';
import set from './set.js';

/** Register the set under another name (two copies, tests). Returns the name. */
export function registerMaterial(name = 'material') {
  registerSet(name, set);
  return name;
}

registerMaterial();
