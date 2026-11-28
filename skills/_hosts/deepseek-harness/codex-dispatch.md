---
description: "把一项工作（任务说明文件，或直接一段任务文字）派给 Codex CLI 在后台执行，让用户能实时看到进度（监控软件，或自动弹出的只读窗口）；之后监控进度、读汇报、审查结果。本身不带角色，需要时用 --role 指定。用于交给 Codex 做、用 codex 跑这个一类工作。"
---

<!-- host:dispatch -->
3. **后台派发**：用 `bash` 工具，设 `run_in_background: true`，先切到仓库根目录再运行脚本并加 `--host deepseek-harness`，例如：
   ```bash
   cd "<仓库根目录>" && node "<技能目录>/codex-task.mjs" docs/specs/012-xxx.md --role engineering --host deepseek-harness
   ```
   拿到返回的后台 `taskId` 后，调一次 `job_output`（`job_id: taskId, wait: false`；若尚未打印则用 `wait: true, timeout_ms: 3000`）读取开头输出拿到实际记录名。
<!-- /host:dispatch -->

<!-- host:wait -->
5. **等待时**不要编辑 Codex 可能在改的文件，避免它 `git add` 时把你的半成品一起提交。可以做不冲突的事。用 `job_output(job_id: taskId, wait: true, timeout_ms: 600000)` 等待后台任务结束（超时不会终止任务，继续等待即可；用户中途发消息会自动打断等待，届时读 `progress.log` 末尾几十行回答用户）。**不要用 bash sleep 循环轮询，也不要用 `job_kill` 停任务**（停止任务必须运行 `--stop <记录名>`）。
<!-- /host:wait -->

<!-- host:interrupt -->
- **关闭 DeepSeek Harness Desktop 会停止本地 `dsh` 服务并连带中断 Codex**（它是后台作业的子进程）。需要关掉应用也不中断，就让用户在监控软件里打开托管。中断了就重新派发，在补充说明里写明"上次中断，工作区里未提交的文件是上次写的，核对后继续"。
<!-- /host:interrupt -->
