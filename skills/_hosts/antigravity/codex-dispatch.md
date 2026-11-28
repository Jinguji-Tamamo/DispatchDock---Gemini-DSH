<!-- host:dispatch -->
3. **后台派发**：用 `run_command` 工具，设 `WaitMsBeforeAsync: 3000`、`NotificationTimeoutSeconds: 1800`、`IsDaemon: false`，先切到仓库根目录再运行脚本并加 `--host antigravity`，例如：
   ```powershell
   cd "<仓库根目录>" && node "<技能目录>/codex-task.mjs" docs/specs/012-xxx.md --role engineering --host antigravity
   ```
   若命令转入后台前输出里还没有 `记录名：`，调用一次 `manage_task`（`Action: "status"`）读取开头输出拿到实际记录名。若开启了 Terminal Sandbox 导致无法写 `%APPDATA%\codex-dispatch` 或无法启动 `codex`，提示用户打开 DispatchDock 托管或对该命令放行沙箱。
<!-- /host:dispatch -->

<!-- host:wait -->
5. **等待时**不要编辑 Codex 可能在改的文件，避免它 `git add` 时把你的半成品一起提交。可以做不冲突的事。结束当前回合即可，后台命令完成时系统会自动唤醒你，**不要用 sleep 循环或定时器轮询**；用户问进度时用 `read_file` 读 `progress.log` 的末尾几十行。
<!-- /host:wait -->

<!-- host:interrupt -->
- **关闭 Antigravity 或终止当前后台任务，可能连带中断 Codex**（它是后台命令的子进程）。需要关掉会话也不中断，就让用户在监控软件里打开托管。中断了就重新派发，在补充说明里写明"上次中断，工作区里未提交的文件是上次写的，核对后继续"。
<!-- /host:interrupt -->
