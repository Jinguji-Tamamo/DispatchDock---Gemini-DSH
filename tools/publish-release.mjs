import { execFileSync } from 'node:child_process';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export async function releaseFiles(root, tag) {
  const { version } = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'));
  if (tag !== 'v' + version) throw Error('Release 标签与 package.json 版本不一致');
  const files = [
    `DispatchDock-Setup-${version}-x64.exe`, `dispatchdock-skills-${version}.zip`,
  ].map(name => path.join(root, 'release', name));
  for (const file of files) {
    const info = await stat(file);
    if (!info.isFile() || !info.size) throw Error(`发布附件为空或不是文件：${file}`);
  }
  return files;
}

async function publish(root, tag) {
  const files = await releaseFiles(root, tag);
  const gh = (...args) => execFileSync('gh', ['release', ...args], { encoding: 'utf8' });
  let existing;
  try { existing = JSON.parse(gh('view', tag, '--json', 'body')); }
  catch { /* 新标签尚无 Release，创建时由 GitHub 检查标签和权限。 */ }
  if (existing) {
    gh('upload', tag, ...files, '--clobber');
    return;
  }
  const notes = await readFile(path.join(root, 'docs/releases', tag + '.md'), 'utf8')
    .catch(error => { if (error.code !== 'ENOENT') throw error; return ''; });
  gh('create', tag, ...files, '--verify-tag', '--title', 'DispatchDock ' + tag,
    ...(notes.trim() ? ['--notes', notes.trim()] : ['--generate-notes']));
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  await publish(process.cwd(), process.env.RELEASE_TAG);
