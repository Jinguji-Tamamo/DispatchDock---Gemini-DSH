import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, realpathSync } from 'node:fs';
import { delimiter, dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(import.meta.url);
const hash = value => createHash('sha256').update(value).digest('hex').slice(0, 24);

export function windowsPythonInstructions(runId, platform = process.platform) {
  if (platform !== 'win32') return '';
  const command = `node '${script.replaceAll("'", "''")}' ${hash(runId)}`;
  return [
    'Windows Python：优先使用项目指定且能运行的环境。如果需要临时 Python 环境，从仓库根目录使用下面的任务工具。不要在 output、.codex-runs 等目录创建或探测临时 venv，也不要用 uv run 创建隐式环境。新建和旧的 Scripts/python.exe 都可能报 0xc0000142。',
    `临时依赖示例：${command} install pytest。运行示例：${command} run -m pytest。按项目版本要求，可在 install 和 run 前都加 --python 3.12（版本按需替换）。工具使用已安装的基础解释器。缺少 uv 时使用已确认可用的基础解释器；同一路径报 0xc0000142 后停止重试。`,
  ].join('\n');
}

export function taskPython(argv, { cwd = process.cwd(), env = process.env, spawn = spawnSync } = {}) {
  const [task, ...args] = argv;
  const version = args[0] === '--python' ? args.splice(0, 2)[1] : undefined;
  const action = args.shift();
  if (!/^[a-f0-9]{24}$/.test(task ?? '') || (argv[1] === '--python' && !/^\d+(?:\.\d+){0,2}$/.test(version ?? '')) ||
      !['install', 'run'].includes(action) || !args.length)
    throw Error('用法：python-task.mjs <任务标识> [--python 3.12] <install 包名… | run Python参数…>');
  if (action === 'install') {
    for (let i = 0; i < args.length; i++) {
      if (args[i] === '-r' && args[i + 1] && !args[i + 1].startsWith('-')) { i++; continue; }
      if (args[i].startsWith('-')) throw Error('install 接受包名、wheel 文件或 -r 依赖清单');
    }
  }
  const uv = process.platform === 'win32' ? 'uv.exe' : 'uv';
  const options = { cwd, env, shell: false, windowsHide: true };
  const found = spawn(uv, ['python', 'find', '--system', '--offline', '--no-cache', '--no-python-downloads', ...(version ? [version] : [])],
    { ...options, encoding: 'utf8', timeout: 15000 });
  if (found.error) throw Error(`无法运行 uv 查找基础 Python：${found.error.message}`);
  const candidate = found.stdout?.trim();
  if (found.status !== 0 || !candidate || !isAbsolute(candidate)) throw Error(found.stderr?.trim() || '没有找到所需的基础 Python');
  const python = realpathSync(candidate);
  for (const file of [candidate, python]) {
    if ([dirname(file), dirname(dirname(file))].some(dir => existsSync(join(dir, 'pyvenv.cfg'))))
      throw Error('uv 返回了虚拟环境的解释器，请指定已安装的基础 Python 版本');
  }
  const target = join(cwd, '.codex-runs', 'python-deps', task, hash(python));
  let result;
  if (action === 'install') {
    result = spawn(uv, ['pip', 'install', '--no-cache', '--no-python-downloads', '--only-binary', ':all:', '--python', python, '--target', target, ...args],
      { ...options, stdio: 'inherit' });
  } else {
    const pathKey = Object.keys(env).find(k => process.platform === 'win32' ? k.toUpperCase() === 'PATH' : k === 'PATH') ?? 'PATH';
    const runtime = { ...env, [pathKey]: [dirname(python), env[pathKey]].filter(Boolean).join(delimiter) };
    if (existsSync(target)) runtime.PYTHONPATH = [target, env.PYTHONPATH].filter(Boolean).join(delimiter);
    result = spawn(python, args, { ...options, env: runtime, stdio: 'inherit' });
  }
  if (result.error) throw result.error;
  return result.status ?? 1;
}

if (process.argv[1] && resolve(process.argv[1]) === script) {
  try { process.exitCode = taskPython(process.argv.slice(2)); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
