// The deck and its demos import '@3sln/x3' by name. Bun cannot link a workspace to the root package
// (`workspace:*` does not resolve, `file:../` copies), so `prepare` links node_modules/@3sln/x3 to the repo root.
import {mkdirSync, rmSync, symlinkSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

const scope = fileURLToPath(new URL('../node_modules/@3sln/', import.meta.url));
mkdirSync(scope, {recursive: true});
rmSync(scope + 'x3', {recursive: true, force: true}); // a link is removed, not followed
symlinkSync('../..', scope + 'x3', 'dir');
