import {cp, mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';

function run(cmd, args, cwd, env = process.env) {
  const result = spawnSync(cmd, args, {cwd, stdio: 'inherit', env});
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}

function capture(cmd, args) {
  const result = spawnSync(cmd, args, {encoding: 'utf8'});
  return result.status === 0 ? result.stdout.trim() : '';
}

const remote = capture('git', ['remote', 'get-url', 'origin']);
const match = remote.match(/github\.com[:/](.+?)(?:\.git)?$/);
if (!match) {
  console.error('找不到 GitHub 远程仓库，请先设置 origin。');
  process.exit(1);
}
const slug = match[1].replace(/\.git$/, '');
const repoName = slug.split('/').pop();
const basePath = `/${repoName}`;
const name = capture('git', ['config', 'user.name']) || 'ClearCanvas';
const email = capture('git', ['config', 'user.email']) || 'clearcanvas@users.noreply.github.com';

console.log(`Building ${slug} for ${basePath}`);
run(process.execPath, ['scripts/build-static.mjs'], process.cwd(), {
  ...process.env,
  NEXT_PUBLIC_BASE_PATH: basePath,
});

const work = await mkdtemp(join(tmpdir(), 'clearcanvas-pages-'));
const site = join(work, 'site');
try {
  await cp('out', site, {recursive: true});
  run('git', ['init', '-q'], site);
  run('git', ['checkout', '-q', '-b', 'gh-pages'], site);
  run('git', ['add', '-A'], site);
  run('git', ['-c', `user.name=${name}`, '-c', `user.email=${email}`, 'commit', '-q', '-m', 'Deploy ClearCanvas'], site);
  run('git', ['push', '-f', `https://github.com/${slug}.git`, 'gh-pages'], site);
  console.log(`Published to https://${slug.split('/')[0]}.github.io/${repoName}/`);
} finally {
  await rm(work, {recursive: true, force: true});
}
