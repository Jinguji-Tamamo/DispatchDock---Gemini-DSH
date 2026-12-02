import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, extname, join, resolve } from 'node:path';

export const validHosts = ['antigravity', 'deepseek-harness', 'claude-code', 'devin'];

export function parseArgs(args) {
  const opts = {}, positional = [];
  const names = ['role', 'name', 'host', 'model', 'effort', 'tier', 'sandbox', 'watch-window'];
  for (let k = 0; k < args.length; k++) {
    const a = args[k];
    if (a === '--') { positional.push(...args.slice(k + 1)); break; }
    if (a.startsWith('--')) {
      if (!names.includes(a.slice(2)) || !args[k + 1] || args[k + 1].startsWith('--')) throw new Error(`参数无效或缺少值：${a}`);
      opts[a.slice(2)] = args[++k];
    } else positional.push(a);
  }
  if (!positional[0]) throw new Error(`用法：node codex-task.mjs <任务说明文件 | "任务文字"> ["补充说明"] [--role <角色文档名>] [--name <记录名>] [--host <${validHosts.join('|')}>]`);
  if (opts.host && !validHosts.includes(opts.host)) throw new Error(`无效的派活方：${opts.host}`);
  return { opts, task: positional[0], extra: positional[1] ?? '' };
}

export const clipTitle = s => {
  const one = s.replace(/\s+/g, ' ').trim();
  return one.length > 60 ? `${one.slice(0, 60)}…` : one;
};

function windowsPythonHint(root, platform) {
  if (platform !== 'win32') return '';
  const runs = join(root, '.codex-runs');
  let entries;
  try { entries = readdirSync(runs, { withFileTypes: true }); }
  catch { return ''; } // 旧记录目录不可读时照常派发。
  if (!entries.some(entry => entry.isDirectory() && existsSync(join(runs, entry.name, 'pyvenv.cfg')))) return '';
  return '本仓库的 .codex-runs 下留有以前派发任务创建的 Python 虚拟环境。需要 Python 时，请使用项目声明的环境，不要探测或运行这些旧环境的 Scripts/python.exe。若项目未指定环境，可按项目所需版本用 uv python find --system 定位基础解释器，先验证版本与依赖，再执行测试。如果某个解释器报 0xc0000142，请记录该路径并停止重试它。';
}

export function taskDetails(root, { opts, task, extra }, platform = process.platform) {
  const target = resolve(root, task);
  const spec = existsSync(target) && statSync(target).isFile() ? task : null;
  let role = null;
  if (opts.role) {
    const doc = /[\\/.]/.test(opts.role) ? opts.role : `docs/roles/${opts.role}.md`;
    if (!existsSync(resolve(root, doc))) throw new Error(`找不到角色文档：${resolve(root, doc)}`);
    const title = readFileSync(resolve(root, doc), 'utf8').split(/\r?\n/).find(l => l.startsWith('# ')) ?? '';
    role = { doc, name: title.replace(/^#\s*(角色[:：]\s*)?/, '').trim() || opts.role };
  }
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 13);
  const name = opts.name ?? (spec ? basename(spec, extname(spec)) : `task-${stamp}`);
  if (!name || /[<>:"/\\|?*\x00-\x1f]/.test(name) || /[. ]$/.test(name) || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name)) throw new Error(`无效的记录名：${name}`);
  const prompt = [
    role ? `你在本项目中的角色是「${role.name}」。` : '',
    existsSync(join(root, 'AGENTS.md')) ? '请先阅读仓库根目录的 AGENTS.md（共同规则）。' : '',
    '执行中不要弹出让用户选择或确认的提示。小的不一致（例如工具、浏览器的名字和任务说明写法不同，但显然是同一个东西）自己判断后继续，在汇报里写明；只有真正必须用户决定的事（付款、对外发布、登录、验证码、改账号设置等）才停下：直接结束本轮，在汇报里说明原因，不要弹窗等用户选。',
    role ? `再阅读你的角色文档 ${role.doc}，严格遵守其中的职责、硬规则、完成标准和汇报格式。` : '',
    windowsPythonHint(root, platform),
    spec ? `然后完成任务说明 ${spec} 中的全部内容，按要求验证、提交，最后给出汇报。` : `任务：\n${task}`,
    extra,
  ].filter(Boolean).join('\n');
  return { spec, role, name, prompt, title: spec ?? clipTitle(task) };
}

export function dispatcher(host, env, scriptPath) {
  host ??= (env.ANTIGRAVITY_AGENT || env.ANTIGRAVITY_CONVERSATION_ID) ? 'antigravity'
    : (env.DSH_SHELL === '1' || env.DSH_SESSION_ID) ? 'deepseek-harness'
    : env.CLAUDECODE === '1' ? 'claude-code'
    : /\.gemini[\\/]+config/i.test(scriptPath) ? 'antigravity'
    : /\.dsh[\\/]/i.test(scriptPath) ? 'deepseek-harness'
    : /devin/i.test(scriptPath) ? 'devin' : 'unknown';
  const session = host === 'antigravity' ? (env.ANTIGRAVITY_CONVERSATION_ID || null)
    : host === 'deepseek-harness' ? (env.DSH_SESSION_ID || null)
    : host === 'claude-code' ? (env.CLAUDE_CODE_SESSION_ID || null) : null;
  return { host, session };
}
