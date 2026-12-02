import { lstat, realpath } from 'node:fs/promises';
import path from 'node:path';
import type { Task } from '../shared/types';

const suffixes = { report: '.md', raw: '.log', events: '.events.jsonl', progress: '.progress.log' } as const;

export async function cleanupPaths(task: Task): Promise<string[]> {
    const { name, repo } = task;
    if (!name || /[<>:"/\\|?*\x00-\x1f]/.test(name) || /[. ]$/.test(name) || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name))
        throw Error('记录名无效，无法清理文件');
    const dir = path.join(repo, '.codex-runs');
    const info = await lstat(dir).catch(ignoreMissing);
    if (!info) return [];
    if (!info.isDirectory() || info.isSymbolicLink()) throw Error('记录目录不是普通目录，无法清理文件');
    const resolvedDir = await realpath(dir);
    if (path.relative(await realpath(repo), resolvedDir) !== '.codex-runs') throw Error('记录目录位置已改变');
    const files: string[] = [];
    // 最后移除进度文件；它在派发器中也是防止并发复用记录名的占位文件。
    for (const key of Object.keys(suffixes) as (keyof typeof suffixes)[]) {
        const file = path.join(dir, name + suffixes[key]);
        if (task[key] && path.relative(file, task[key]!) !== '') throw Error('记录文件路径与任务不匹配');
        if (!task[key] && !task.imported) continue;
        const target = path.join(resolvedDir, name + suffixes[key]);
        const entry = await lstat(target).catch(ignoreMissing);
        if (!entry) continue;
        if (!entry.isFile() || entry.isSymbolicLink()) throw Error('记录文件不是普通文件，无法清理');
        files.push(target);
    }
    return files;
}

export function ignoreMissing(error: NodeJS.ErrnoException): undefined {
    if (error.code !== 'ENOENT') throw error;
}
