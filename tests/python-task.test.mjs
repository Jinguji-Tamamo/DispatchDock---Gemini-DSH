import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { windowsPythonInstructions, taskPython } from '../skills/codex-dispatch/python-task.mjs';

const task = '123456789012345678901234';
test('临时依赖和子进程共用同一个基础解释器，目录按任务隔离', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'dispatch-python-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const env = { PATH: 'original', PYTHONPATH: 'project' };
  const python = realpathSync(process.execPath), calls = [];
  const opts = { cwd, env, spawn(command, args, options) {
    calls.push({ command, args, options });
    if (args[0] === 'python') return { status: 0, stdout: python };
    return { status: args[0] === 'pip' ? 0 : 17 };
  } };
  const head = [task, '--python', '3.12'];
  assert.equal(taskPython([...head, 'install', '-r', 'test deps.txt'], opts), 0);
  const install = calls[1].args;
  assert.ok(calls[0].args.includes('--system') && calls[0].args.includes('3.12'));
  assert.equal(install[install.indexOf('--python') + 1], python);
  const target = install[install.indexOf('--target') + 1];
  assert.equal(dirname(target), join(cwd, '.codex-runs', 'python-deps', task));
  mkdirSync(target, { recursive: true });
  assert.equal(taskPython([...head, 'run', '-m', 'pytest'], opts), 17);
  assert.equal(calls[3].command, python);
  assert.deepEqual(calls[3].args, ['-m', 'pytest']);
  assert.equal(calls[3].options.env.PYTHONPATH, target + delimiter + 'project');
  assert.equal(calls[3].options.env.PATH.split(delimiter)[0], dirname(python));
  assert.deepEqual(env, { PATH: 'original', PYTHONPATH: 'project' });
  assert.throws(() => taskPython([task, 'install', '--system', 'pytest'], opts), /install/);
  assert.throws(() => taskPython(['../outside', 'run', '-V'], opts), /用法/);
  assert.notEqual(windowsPythonInstructions('a', 'win32'), windowsPythonInstructions('a-2', 'win32'));
  assert.equal(windowsPythonInstructions('a', 'darwin'), '');
});

test('识别任意目录内的新旧 venv，拒绝启动其转发器', t => {
  const root = mkdtempSync(join(tmpdir(), 'dispatch-python-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const dir of ['output', '.codex-runs']) {
    const env = join(root, dir, 'fresh'), python = join(env, 'Scripts', 'python.exe');
    mkdirSync(dirname(python), { recursive: true });
    writeFileSync(join(env, 'pyvenv.cfg'), '');
    writeFileSync(python, '');
    let calls = 0;
    const spawn = () => { calls++; return { stdout: python, status: 0 }; };
    assert.throws(() => taskPython([task, 'run', '-V'], { cwd: root, spawn }), /虚拟环境/);
    assert.equal(calls, 1);
  }
});
