import { watch, type FSWatcher } from 'node:fs';
import { open, readFile, writeFile, appendFile, mkdir, rename, unlink, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import type { Task } from '../shared/types';
import { commitFrom } from '../shared/markdown';
import { c } from '../shared/copy';
import { dispatchMatches, type Platform, type ProcessInfo } from './platform';
import { canonicalPath } from '../../../skills/codex-dispatch/lib/paths.mjs';
import { cleanupPaths, ignoreMissing } from './taskFiles';
const repositoryKey = (repo: string) => { const file = canonicalPath(repo); return process.platform === 'win32' ? file.toLowerCase() : file; };
function taskIdentity(t: Task, repos: Map<string, string>) {
    if (!repos.has(t.repo)) repos.set(t.repo, repositoryKey(t.repo));
    return JSON.stringify([repos.get(t.repo), t.name, Math.floor(t.started / 1000)]);
}
interface TaskSummary {
    progressStamp: string;
    reportStamp: string;
    last: string;
    progressTime?: number;
    footer?: { exit: number | null; minutes: number; report: string };
    commit?: string;
}

async function taskSummary(t: Task, cached?: TaskSummary): Promise<TaskSummary> {
    const [progress, report] = await Promise.all([t.progress, t.report].map(file => stat(file).catch(ignoreMissing)));
    const stamp = (file: string, info: typeof progress) => JSON.stringify([file, info?.ino, info?.size, info?.mtimeMs, info?.ctimeMs]);
    const progressStamp = stamp(t.progress, progress), reportStamp = stamp(t.report, report);
    if (cached?.progressStamp === progressStamp && cached.reportStamp === reportStamp) return cached;
    const summary: TaskSummary = { last: '', ...cached, progressStamp, reportStamp, progressTime: progress?.mtimeMs };
    if (cached?.progressStamp !== progressStamp) {
        const text = progress ? await tail(t.progress) : '';
        const last = text.trimEnd().split('\n').at(-1) ?? '';
        summary.last = last.replace(/^\[.*?\]\s*/, '');
        const footer = text.endsWith('\n') && /^=== Codex 结束：exit=(null|-?\d+)，用时 (\d+(?:\.\d+)?) 分钟，汇报在 (.+) ===$/.exec(last);
        summary.footer = footer ? { exit: footer[1] === 'null' ? null : Number(footer[1]), minutes: Number(footer[2]), report: footer[3] } : undefined;
    }
    if (cached?.reportStamp !== reportStamp) summary.commit = report ? commitFrom(await reportText(t.report)) : undefined;
    return summary;
}
export function mergeLine(tasks: Map<string, Task>, line: string, deleted?: Set<string>) {
    try {
        const e = JSON.parse(line);
        if (e.v !== 1 || typeof e.id !== 'string')
            return;
        if (e.event === 'deleted') {
            deleted?.add(e.id);
            return;
        }
        if (e.event === 'start') {
            if (!['repo', 'name', 'progress', 'report'].every(k => typeof e[k] === 'string') || !Number.isFinite(e.started) || !Number.isFinite(new Date(e.started).getTime()) || !path.isAbsolute(e.repo) || !path.isAbsolute(e.progress) || !path.isAbsolute(e.report))
                return;
            const t: Task = { id: e.id, repo: e.repo, name: e.name, title: typeof e.title === 'string' ? e.title : e.name, spec: typeof e.spec === 'string' ? e.spec : null, role: typeof e.role === 'string' ? e.role : null, pid: Number.isSafeInteger(e.pid) && e.pid > 0 ? e.pid : 0, started: e.started, progress: e.progress, report: e.report, model: typeof e.model === 'string' ? e.model : null, effort: typeof e.effort === 'string' ? e.effort : null, tier: typeof e.tier === 'string' ? e.tier : null, status: 'run', last: '' };
            for (const key of ['raw', 'events', 'sandbox', 'agent', 'agentVersion'] as const)
                if (typeof e[key] === 'string')
                    t[key] = e[key];
            for (const key of ['search', 'networkAccess'] as const)
                if (e[key] === true) t[key] = true;
            if (e.dispatcher && typeof e.dispatcher.host === 'string')
                t.dispatcher = { host: e.dispatcher.host, session: typeof e.dispatcher.session === 'string' ? e.dispatcher.session : null };
            t.managed = e.managed === true;
            tasks.set(t.id, t);
        }
        else {
            const t = tasks.get(e.id);
            if (!t)
                return;
            if (e.event === 'spawned')
                t.agentPid = e.agentPid ?? e.codexPid;
            if (e.event === 'end') {
                t.exit = Number.isInteger(e.exit) ? e.exit : null;
                t.ended = Number.isFinite(e.at) ? e.at : undefined;
                t.minutes = Number.isFinite(e.minutes) && e.minutes >= 0 ? e.minutes : undefined;
                t.status = t.exit === 0 ? 'done' : 'fail';
            }
            if (e.event === 'interrupted' && t.exit === undefined) {
                t.ended = Number.isFinite(e.at) ? e.at : undefined;
                t.signal = typeof e.signal==='string' ? e.signal : undefined;
                t.status = 'stop';
            }
        }
    }
    catch { /* 单行损坏不影响后续记录。 */ }
}
export function parseRegistry(text: string) {
    const tasks = new Map<string, Task>(), deleted = new Set<string>();
    for (const line of text.slice(0, text.lastIndexOf('\n') + 1).split('\n')) mergeLine(tasks, line, deleted);
    return [...tasks.values()].filter(t => !deleted.has(t.id));
}
export function statusOf(t: Task, ps: ProcessInfo[]): Task['status'] { return t.exit !== undefined ? (t.exit === 0 ? 'done' : 'fail') : t.status === 'stop' ? 'stop' : dispatchMatches(ps.find(p => p.pid === t.pid), t.started) ? 'run' : 'stop'; }
export class RegistryReader {
    rows = new Map<string, Task>();
    deleted = new Set<string>();
    private offset = 0;
    private identity = '';
    async read(file: string) {
        const h = await open(file, 'r').catch((e: NodeJS.ErrnoException) => { if (e.code !== 'ENOENT')
            throw e; return null; });
        if (!h) {
            this.rows.clear();
            this.deleted.clear();
            this.offset = 0;
            return [];
        }
        try {
            const s = await h.stat(), identity = `${s.ino}:${s.birthtimeMs}`;
            if (identity !== this.identity || s.size < this.offset) {
                this.rows.clear();
                this.deleted.clear();
                this.offset = 0;
                this.identity = identity;
            }
            // 每次只保留尾部未完成的偏移，不缓存已读清单文本。
            let pos = this.offset, fragments: Buffer[] = [];
            while (pos < s.size) {
                const b = Buffer.alloc(Math.min(2 * 1024 * 1024, s.size - pos));
                const { bytesRead } = await h.read(b, 0, b.length, pos);
                if (!bytesRead) break;
                const chunk = b.subarray(0, bytesRead);
                let from = 0;
                for (let end = chunk.indexOf(10); end >= 0; end = chunk.indexOf(10, from)) {
                    const part = chunk.subarray(from, end);
                    const line = fragments.length ? Buffer.concat([...fragments, part]) : part;
                    mergeLine(this.rows, line.toString('utf8'), this.deleted);
                    fragments = [];
                    from = end + 1;
                    this.offset = pos + from;
                }
                if (from < chunk.length) fragments.push(chunk.subarray(from));
                pos += bytesRead;
            }
            return [...this.rows.values()].filter(t => !this.deleted.has(t.id)).map(t => ({ ...t }));
        }
        finally {
            await h.close();
        }
    }
}
export async function tail(file: string, first = false) { try {
    const h = await open(file, 'r');
    try {
        const size = (await h.stat()).size, start = first ? 0 : Math.max(0, size - 65536), b = Buffer.alloc(Math.min(size, 65536));
        await h.read(b, 0, b.length, start);
        const text = b.toString('utf8');
        return start ? text.slice(text.indexOf('\n') + 1) : text;
    }
    finally {
        await h.close();
    }
}
catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT')
        return '';
    throw e;
} }
export async function reportText(file: string) { try {
    return await readFile(file, 'utf8');
}
catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT')
        return '';
    throw e;
} }
export async function importTasks(folder: string): Promise<Task[]> {
    const repo = path.basename(folder) === '.codex-runs' ? path.dirname(folder) : folder, dir = path.join(repo, '.codex-runs');
    const tasks: Task[] = [];
    for (const file of await readdir(dir)) {
        if (!file.endsWith('.progress.log'))
            continue;
        const progress = path.join(dir, file), head = (await tail(progress, true)).split('\n')[0], m = head.match(/^=== Codex 开始：(.*?)\s{2}(\d{4})\/(\d+)\/(\d+)\s+(?:(上午|下午))?(\d+):(\d+):(\d+) ===\r?$/);
        if (!m)
            continue;
        let hour = +m[6];
        if (m[5] === '下午' && hour < 12)
            hour += 12;
        if (m[5] === '上午' && hour === 12)
            hour = 0;
        const started = new Date(+m[2], +m[3] - 1, +m[4], hour, +m[7], +m[8]).getTime(), name = file.slice(0, -13), end = (await tail(progress)).trimEnd().match(/=== Codex 结束：exit=(null|-?\d+)，用时 ([\d.]+) 分钟[^\n]*===$/);
        const exit = end ? (end[1] === 'null' ? null : +end[1]) : undefined, minutes = end ? +end[2] : undefined;
        tasks.push({ id: 'import-' + createHash('sha256').update(`${repo}\0${name}\0${started}`).digest('hex').slice(0, 24), repo, name, title: m[1].replace(/（角色：.*）$/, ''), role: m[1].match(/（角色：(.*)）$/)?.[1] ?? null, spec: null, pid: 0, started, progress, report: path.join(dir, name + '.md'), model: null, effort: null, tier: null, last: '', status: end ? (exit === 0 ? 'done' : 'fail') : 'stop', exit, minutes, ended: end ? started + minutes! * 60000 : (await stat(progress)).mtimeMs, imported: true });
    }
    return tasks;
}
export class Registry {
    tasks: Task[] = [];
    private reader = new RegistryReader();
    private imports: Task[] = [];
    private hidden = new Set<string>();
    private watchers: FSWatcher[] = [];
    private signature = '';
    private timer?: ReturnType<typeof setTimeout>;
    private fallback?: ReturnType<typeof setInterval>;
    private work?: Promise<void>;
    private ready = false;
    private closed = false;
    private missingSince = new Map<string, number>();
    private summaries = new Map<string, TaskSummary>();
    private mutations: Promise<unknown> = Promise.resolve();
    constructor(readonly home: string, readonly data: string, readonly platform: Platform, private changed: (tasks: Task[]) => void, private finished: (t: Task) => void, private error: (e: unknown) => void) { }
    get file() { return path.join(this.home, 'runs.jsonl'); }
    private key(t: Task) { return `${t.id}:${t.started}`; }
    async start() {
        await mkdir(this.home, { recursive: true });
        await mkdir(this.data, { recursive: true });
        const saved = await reportText(path.join(this.data, 'tasks.json'));
        if (saved) {
            const v = JSON.parse(saved);
            this.imports = Array.isArray(v.imports) ? v.imports.flatMap((value:Task)=>{
                if(!value?.imported||!['done','fail','stop'].includes(value.status))return [];
                const task=parseRegistry(JSON.stringify({...value,v:1,event:'start',pid:0})+'\n')[0];
                if(!task)return [];
                task.imported=true;task.status=value.status;
                task.exit=value.status==='done'?0:value.status==='fail'?(Number.isInteger(value.exit)?value.exit:null):undefined;
                task.ended=Number.isFinite(value.ended)?value.ended:undefined;
                task.minutes=Number.isFinite(value.minutes)&&value.minutes!>=0?value.minutes:undefined;
                return [task];
            }) : [];
            this.hidden = new Set(Array.isArray(v.hidden)?v.hidden.filter((key:unknown)=>typeof key==='string'):[]);
        }
        await this.refresh();
        this.ready = true;
        await this.viewer();
        this.fallback = setInterval(() => void this.refresh().catch(this.error), 2000);
    }
    refresh() { if (this.work)
        return this.work; this.work = this.refreshOnce().finally(() => { this.work = undefined; }); return this.work; }
    private async refreshOnce() {
        if (this.closed)
            return;
        const rows = await this.reader.read(this.file), ps = await this.platform.processes(rows.filter(t => t.status === 'run' && t.pid).map(t => t.pid));
        const previous = new Map(this.tasks.map(t => [t.id, t]));
        const processes = new Map(ps.map(p => [p.pid, p]));
        let latestRows: Map<string, Task> | undefined;
        const inferred = new Set<string>();
        for (const t of rows) {
            if (t.status === 'run' && !dispatchMatches(processes.get(t.pid), t.started)) {
                // 启动时已经退出的是历史记录；本次运行中消失的进程才需要等待结束事件。
                const since = this.missingSince.get(t.id) ?? (this.ready ? Date.now() : -Infinity);
                this.missingSince.set(t.id, since);
                // 到达宽限期后再次读取，避免平台查询期间刚写入的终止记录被遗漏。
                if (Date.now() - since >= 3000) {
                    latestRows ??= new Map((await this.reader.read(this.file)).map(row => [row.id, row]));
                    const latest = latestRows.get(t.id);
                    if (latest && latest.status !== 'run') {
                        Object.assign(t, latest);
                        this.missingSince.delete(t.id);
                    } else {
                        t.status = 'stop';
                        inferred.add(t.id);
                    }
                } else t.status = 'run';
            } else {
                this.missingSince.delete(t.id);
            }
        }
        const repos = new Map<string, string>();
        const identity = (t: Task) => taskIdentity(t, repos);
        const identities = new Set(this.imports.length ? Array.from(this.reader.rows.values(), identity) : []);
        const next = [...rows, ...this.imports.filter(t => !identities.has(identity(t)))]
            .filter(t => !this.reader.deleted.has(t.id) && (t.status === 'run' || !this.hidden.has(this.key(t))))
            .sort((a, b) => b.started - a.started);
        const summaries = new Map<string, TaskSummary>();
        for (const t of next) {
            const summary = await taskSummary(t, this.summaries.get(t.id));
            summaries.set(t.id, summary);
            t.last = summary.last;
            t.commit = summary.commit;
            if (inferred.has(t.id)) {
                // 派发器先写进度末行，再写清单；两次写入之间退出时仍可还原实际结果。
                const footer = summary.footer;
                if (footer && footer.report === t.report) {
                    t.exit = footer.exit;
                    t.status = t.exit === 0 ? 'done' : 'fail';
                    t.minutes = footer.minutes;
                    t.ended = t.started + t.minutes * 60000;
                } else {
                    t.ended = previous.get(t.id)?.ended ?? summary.progressTime ?? t.started;
                }
            }
        }
        this.summaries = summaries;
        if (this.ready)
            for (const t of next)
                if (t.status !== 'run' && previous.get(t.id)?.status === 'run')
                    this.finished(t);
        if (this.closed)
            return;
        const different = JSON.stringify(this.tasks) !== JSON.stringify(next);
        this.tasks = next;
        if (different)
            this.changed(next);
        const dirs = [...new Set([this.home, ...next.map(t => path.dirname(t.progress))])].sort(), signature = dirs.join('\0');
        if (signature !== this.signature) {
            this.watchers.forEach(w => w.close());
            this.watchers = [];
            this.signature = signature;
            for (const dir of dirs)
                try {
                    const w = watch(dir, () => { clearTimeout(this.timer); this.timer = setTimeout(() => void this.refresh().then(() => this.changed(this.tasks)).catch(this.error), 200); });
                    w.on('error', e => { this.signature = ''; this.error(e); });
                    this.watchers.push(w);
                }
                catch {
                    this.signature = '';
                }
        }
    }
    async viewer() { await writeFile(path.join(this.home, 'viewer.json'), JSON.stringify({ app: 'DispatchDock', pid: process.pid, suppressWatchWindow: true, acceptsManaged: true, updated: Date.now() })); }
    private serial<T>(fn: () => Promise<T>): Promise<T> { const p = this.mutations.then(fn); this.mutations = p.catch(() => { }); return p; }
    private async save() { const file = path.join(this.data, 'tasks.json'); await writeFile(file + '.tmp', JSON.stringify({ imports: this.imports, hidden: [...this.hidden] })); await rename(file + '.tmp', file); }
    import(folder: string) { return this.serial(async () => { const incoming = await importTasks(folder); this.imports = [...new Map([...this.imports, ...incoming].map(t => [t.id, t])).values()]; await this.save(); await this.refresh(); }); }
    hide(id: string) { return this.serial(async () => { await this.refresh(); const t = this.tasks.find(t => t.id === id); if (!t || t.status === 'run')
        throw Error(c.changed); const ps = t.pid ? await this.platform.processes([t.pid]) : []; if (dispatchMatches(ps[0], t.started))
        throw Error(c.changed); this.hidden.add(this.key(t)); await this.save(); await this.refresh(); }); }
    remove(ids: string[], cleanFiles: boolean) {
        return this.serial(async () => {
            await this.refresh();
            const visible = new Map(this.tasks.map(t => [t.id, t]));
            const selected = [...new Set(ids)].map(id => {
                const t = visible.get(id);
                if (!t || t.status === 'run') throw Error(c.changed);
                return t;
            });
            const uncertain = selected.filter(t => this.reader.rows.get(t.id)?.status === 'run');
            const pids = new Set(uncertain.flatMap(t => [t.pid, t.agentPid].filter((n): n is number => Number.isSafeInteger(n) && Number(n) > 0)));
            const processes = new Map((await this.platform.processes([...pids])).map(p => [p.pid, p]));
            for (const t of uncertain) {
                const agent = t.agentPid && processes.get(t.agentPid);
                if (dispatchMatches(processes.get(t.pid), t.started) || (agent && agent.command.toLowerCase().includes(t.report.toLowerCase())))
                    throw Error(c.changed);
            }
            const files = new Map<string, string[]>();
            if (cleanFiles) {
                const owners = new Map<string, Set<string>>();
                const repos = new Map<string, string>();
                const registered = new Set(Array.from(this.reader.rows.values(), t => taskIdentity(t, repos)));
                const imported = this.imports.filter(t => !registered.has(taskIdentity(t, repos)));
                for (const t of [...this.reader.rows.values(), ...imported]) {
                    if (this.reader.deleted.has(t.id)) continue;
                    for (const file of [t.progress, t.report, t.raw, t.events]) {
                        if (!file) continue;
                        const key = repositoryKey(file);
                        if (!owners.has(key)) owners.set(key, new Set());
                        owners.get(key)!.add(t.id);
                    }
                }
                for (const t of selected) {
                    const paths = await cleanupPaths(t);
                    for (const file of paths) {
                        const others = owners.get(repositoryKey(file));
                        if (others && [...others].some(id => id !== t.id)) throw Error('记录文件也属于其他任务，请保留文件后删除');
                    }
                    files.set(t.id, paths);
                }
            }
            // 每完成一条才追加删除事件，避免改写清单时丢掉并行派发的新事件。
            try {
                for (const t of selected) {
                    for (const file of files.get(t.id) ?? []) await unlink(file).catch(ignoreMissing);
                    await appendFile(this.file, '\n' + JSON.stringify({ v: 1, event: 'deleted', id: t.id, at: Date.now() }) + '\n');
                    this.missingSince.delete(t.id);
                }
            } finally {
                await this.work;
                await this.refresh();
            }
        });
    }
    stop(id: string) {
        return this.serial(async () => {
            await this.refresh();
            const t = this.tasks.find(t => t.id === id);
            if (!t || t.imported || t.status !== 'run' || !t.pid)
                throw Error(c.changed);
            const ps = await this.platform.processes([t.pid]);
            const identity = ps.find(p => p.pid === t.pid);
            if (!identity || !dispatchMatches(identity, t.started))
                throw Error(c.changed);
            await this.platform.killTree(identity, t.started);
            const after = await this.platform.processes([t.pid]);
            if (after.some(p => ps.some(old => old.pid === p.pid && old.created === p.created)))
                throw Error(c.changed);
            await appendFile(this.file, '\n' + JSON.stringify({ v: 1, event: 'interrupted', id, signal: 'stopped-by-app', at: Date.now() }) + '\n');
            await this.refresh();
        });
    }
    async close() { this.closed = true; clearTimeout(this.timer); clearInterval(this.fallback); this.watchers.forEach(w => w.close()); await this.work?.catch(() => { }); await this.mutations; const file = path.join(this.home, 'viewer.json'); try {
        if (JSON.parse(await readFile(file, 'utf8')).pid === process.pid)
            await unlink(file);
    }
    catch (e) {
        if ((e as NodeJS.ErrnoException).code !== 'ENOENT')
            this.error(e);
    } }
}
