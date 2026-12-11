<p align="center"><img src="docs/images/app-icon.png" width="96" alt="DispatchDock — Antigravity &amp; DeepSeek Harness"></p>

<h1 align="center">DispatchDock — Antigravity &amp; DeepSeek Harness</h1>

<p align="center">让 Antigravity 或 DeepSeek Harness Desktop 把工作派给 Codex CLI，你在一个地方查看、停止、验收。</p>

<p align="center">中文 · <a href="README.en.md">English</a></p>

<p align="center">基于 <a href="https://github.com/LBEILC/DispatchDock">LBEILC/DispatchDock</a> 扩展定制 · 新增 Antigravity / DeepSeek Harness 派活方支持、自定义图标与 GitHub Actions Windows 安装包构建</p>

![任务页：左边是任务列表，右边是选中任务的计划和进展时间线](docs/images/tasks-dark.png)

## 这是什么

你在 **Antigravity** 或 **DeepSeek Harness Desktop** 里和模型讨论、做决定；能写清楚要求的执行工作，让它派给 **Codex CLI** 在后台去做。本仓库管理两件事：

- **派活**：两个技能，装进派活的 agent 里，告诉它怎么后台派活、怎么跟进进度、怎么收汇报和验收。
- **看活**：一个桌面软件，所有派出去的任务在一个窗口里看：实时进展、汇报、改了哪些文件，可以随时停止。

两部分可以分开用。只装技能也能工作，进度在一个只读的终端窗口里看。

当前支持：

| | |
|---|---|
| 派活方 | **Antigravity**、**DeepSeek Harness Desktop / CLI**（同时兼容 Claude Code、Devin） |
| 干活方 | Codex CLI |
| 系统 | Windows 10 / 11、macOS（Apple Silicon） |

## 两个技能

- **`codex-dispatch`**：把一项工作（任务说明文件，或者一段任务文字）派给 Codex，在后台运行，跟进进度，读汇报，审查结果。它本身不带角色。
- **`dual-role-workflow`**：一种分工方式。对话里的模型当"设计负责人"，只做方向、审美、决定和验收；Codex 当"工程负责人"，做所有能写清楚要求、能客观验收的执行工作。目的是把贵的 token 花在判断上，把量大的执行交给 Codex。

技能会按宿主自动合成对应版本并装到各自的独立目录（不共用 `~/.agents/skills`，避免多宿主工具指令串台）：

| 派活方 | 技能安装目录 | 自动识别环境变量 |
|---|---|---|
| **Antigravity** | `~/.gemini/config/skills/` | `ANTIGRAVITY_AGENT` / `ANTIGRAVITY_CONVERSATION_ID` |
| **DeepSeek Harness Desktop** | `~/.dsh/skills/`（或 `$DSH_HOME/skills/`） | `DSH_SHELL=1` / `DSH_SESSION_ID` |
| **Claude Code** | `~/.claude/skills/` | `CLAUDECODE=1` / `CLAUDE_CODE_SESSION_ID` |
| **Devin** | `%APPDATA%\devin\skills\`（macOS：`~/.config/devin/skills/`） | 路径识别 |

## 监控软件

在任务详情的「更多 → 删除任务」中可以删除单条历史记录。「批量选择」支持按当前搜索结果和筛选条件全选已结束的任务。删除时默认保留文件，勾选清理后会同时移除所选任务在 `.codex-runs` 下的日志和汇报。

| | |
|---|---|
| ![汇报页，TODO(design) 和推断清单高亮显示](docs/images/report-light.png) | ![连接页，显示各派活方装的技能版本和 Codex 的状态](docs/images/connect-dark.png) |

- **任务**：进行中的任务排在最上面，实时显示最新一步和用时。详情里能看计划、进展时间线（命令可以展开看输出）、汇报、改动的文件、派发参数。任务结束时发系统通知。
  列表支持按任务标题、记录名和项目路径搜索；空格分隔的关键词同时匹配，可叠加项目和状态筛选。搜索框内按 Esc 清空关键词。
- **连接**：检测本机装了哪些派活方（Antigravity、DeepSeek Harness、Claude Code、Devin），一键安装、更新技能；安装前自动备份，可以回退。你自己改过的技能默认不替换。
- **设置**：可调整派发默认的模型、推理强度、档位和沙箱。前三项留空时跟随 Codex，沙箱默认用 `workspace-write`。
- **托管**：打开后，派出去的任务由 DispatchDock 启动。关掉 Antigravity、DeepSeek Harness Desktop 或其他派活方会话，甚至关掉 DispatchDock 本身，任务都会照常跑完。

![设置页，托管开关打开](docs/images/settings-dark.png)

## 安装

先准备好：

- [Codex CLI](https://github.com/openai/codex)，已经登录。在终端里运行 `codex --version` 能看到版本号。
- [Node.js](https://nodejs.org/) 24 或更新。派发脚本用 Node 运行，零依赖，不需要 `npm install`。

### 方式一：装软件（推荐）

1. 到本仓库的 [Releases](https://github.com/Jinguji-Tamamo/DispatchDock---Gemini-DSH/releases) 选择版本。Windows x64 下载并运行 `DispatchDock-Setup-*-x64.exe`。只需要派发功能时可下载同一版本的独立技能包，安装方法见下文。
2. Windows 安装包没有代码签名，可能会出现「Windows 已保护你的电脑」。遇到系统提示时，先确认安装包来自本仓库的 Release。
3. 第一次打开时有一个引导：检测本机的 Antigravity / DeepSeek Harness / Codex，安装技能，设置默认值。每一步都能跳过，以后在"连接"和"设置"页里改。

### 方式二：只装技能

1. 从 Actions 产物或 Releases 下载 `dispatchdock-skills-<版本>.zip` 并解压（或直接克隆本仓库）。
2. 在目录里运行：
   ```bash
   node installer/install.mjs
   ```
   它会检测本机的 Antigravity、DeepSeek Harness、Claude Code 和 Devin，把对应版本的技能装到各自的技能目录，并询问是否设置默认值。也可以只针对某个宿主安装：
   ```bash
   node installer/install.mjs --host antigravity
   node installer/install.mjs --host deepseek-harness
   ```
3. 以后要撤销上一次安装或更新：
   ```bash
   node installer/install.mjs --rollback
   ```

## 怎么用

装好技能后，在 **Antigravity** 或 **DeepSeek Harness Desktop** 里**新开一个会话**（DeepSeek Harness 会按会话缓存技能目录），打开你的项目目录（git 仓库），然后直接说，例如：

- "把 `docs/specs/012-背包拖拽.md` 交给 Codex 做"
- "用 codex 跑一下：给登录页加上记住我"

模型会用 `codex-dispatch` 在后台派发，告诉你记录名和去哪里看进度：
- **Antigravity**：使用 `run_command` 后台启动，任务结束时自动唤醒；如果开启了 Terminal Sandbox 导致无法写 `%APPDATA%\codex-dispatch` 或启动 `codex`，请打开 DispatchDock 托管模式或对该命令放行沙箱。
- **DeepSeek Harness Desktop**：使用 `bash`（`run_in_background: true`）启动并用 `job_output` 等待结果；中途发消息会自动打断等待查看进度，不会中断后台任务。

Codex 做完后，模型会读汇报、看提交、抽查验证，再用白话告诉你结果。

软件找不到 Codex 时（比如装在不常见的位置），在连接页手动选择它。

想让模型按"设计负责人 + Codex 执行"的方式长期合作，在项目里说"用 dual-role-workflow 建立分工"。它会建好 `AGENTS.md`、角色文档和任务说明目录。

### 只为本次任务联网

可以直接告诉派活方「让 Codex 用网页搜索查最新文档，项目保持只读」，或者「让这个任务下载测试依赖」。也可以在目标项目根目录直接运行派发脚本，把下面的路径换成已安装的技能目录。

```bash
node "<技能目录>/codex-task.mjs" "查询最新官方文档并列出来源" --search --sandbox read-only
node "<技能目录>/codex-task.mjs" "下载项目的测试依赖并运行测试" --network-access --sandbox workspace-write
```

`--search` 开启 Codex 内置的实时网页搜索，命令的联网权限保持原样。`--network-access` 允许 `workspace-write` 沙箱中的命令联网，例如 `pip` 或 `curl`。如果任务既要查网页又要下载依赖，可以同时传两个开关。它们只对本次派发生效，省略时沿用原有行为。

在新版软件的任务详情中打开「参数」，可看到本次显式开启的「网页搜索」或「沙箱命令联网」。已安装旧版技能的用户可以在「连接」页更新技能，或用新版独立技能包重新安装。

### Windows 上的临时 Python 依赖

任务优先使用项目指定的 Python 环境。需要临时安装测试包时，派发指令会给出本次任务专用的 `python-task.mjs` 命令。它通过 uv 查找本机已有的基础 Python，把 wheel 安装到 `.codex-runs/python-deps/` 下按任务和解释器划分的目录，再用同一个解释器运行测试。这样可以绕开部分 Windows 派发环境中会报 `0xc0000142` 的虚拟环境启动器。需要从源码构建的依赖请沿用项目自己的安装流程。

### 默认配置

派发的默认值放在 `config.json`：Windows 在 `%APPDATA%\codex-dispatch\`，其他系统在 `~/.config/codex-dispatch/`。可以在软件的设置页改，也可以用命令：

```bash
node <codex-dispatch 技能目录>/codex-task.mjs --config
```

不加参数是查看，加 `model=<模型>`、`effort=high` 这类参数是修改，值写 `-` 表示改回跟随 Codex。

## 工作原理

技能和软件之间不走网络，只通过本机的几个文件通信：

- 每个任务的记录在仓库的 `.codex-runs/` 下：汇报、精简进度、结构化事件、原始输出。
- 所有任务的清单在 Windows 的 `%APPDATA%\codex-dispatch\runs.jsonl`，macOS 的 `~/.config/codex-dispatch/runs.jsonl`（设置了 `XDG_CONFIG_HOME` 时跟随它）。

格式写在 [`docs/protocol.md`](docs/protocol.md)。别的工具想读这些任务、或者想接一个新的干活方，照着它写就行；适配器的写法见 [`skills/codex-dispatch/adapters/README.md`](skills/codex-dispatch/adapters/README.md)。

## 隐私

任务清单、进度和汇报保存在本机，DispatchDock 不收集这些数据。Codex 会与配置的模型服务通信，实时网页搜索会发送搜索查询。允许沙箱命令联网后，命令也可以向其访问的服务发送数据。

## 开发与构建

```bash
npm install
npm run fonts            # 从官方下载页获取 MiSans 字体（不进仓库）
npm run demo             # 用演示数据启动，不碰你真实的任务
npm run verify           # 测试和类型检查
npm run dist -- --win --x64   # 打 Windows x64 安装包（.exe）
npm run pack:skills      # 打独立技能包（.zip）
```

推送到 `main` 或手动运行 [Build Windows installer](https://github.com/Jinguji-Tamamo/DispatchDock---Gemini-DSH/actions/workflows/build-windows.yml)，可以在 Actions 下载 Windows x64 安装包和独立技能包。推送与 `package.json` 版本一致的 `v<版本号>` 标签后，发布流程会把这两个文件上传到对应的 GitHub Release。

## 致谢与许可证

- 上游原项目：[LBEILC/DispatchDock](https://github.com/LBEILC/DispatchDock)（[原版两分半介绍视频](https://www.bilibili.com/video/BV1kBHX6CE3d)）
- 许可证：[MIT](LICENSE)。界面字体 MiSans 和图标库 Remix Icon 的声明见 [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md)。
