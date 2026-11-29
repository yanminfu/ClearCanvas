import {existsSync} from 'node:fs';
import {mkdir, rename, rm, writeFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';

// GitHub Pages is static-only: Next.js cannot export route handlers, so the
// server API is set aside for this build and restored afterwards.
const stash = '.static-build/api';
if (existsSync(stash) && !existsSync('app/api')) await rename(stash, 'app/api');
if (existsSync(stash)) throw new Error(`${stash} already exists; remove it before building`);
if (existsSync('app/api')) {
  await mkdir('.static-build', {recursive: true});
  await rename('app/api', stash);
}

let failed = false;
try {
  const result = spawnSync(process.execPath, ['node_modules/next/dist/bin/next', 'build'], {
    stdio: 'inherit',
    env: {...process.env, STATIC_EXPORT: '1'},
  });
  if (result.error) {
    console.error(result.error);
    failed = true;
  }
  failed ||= result.status !== 0;
} finally {
  if (existsSync(stash)) await rename(stash, 'app/api');
  await rm('.static-build', {recursive: true, force: true});
}
if (failed) process.exit(1);

await writeFile('out/.nojekyll', '');
console.log('Static site exported to out/');
