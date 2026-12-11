<p align="center"><img src="docs/images/app-icon.png" width="96" alt="DispatchDock — Antigravity &amp; DeepSeek Harness"></p>

<h1 align="center">DispatchDock — Antigravity &amp; DeepSeek Harness</h1>

<p align="center">Let Antigravity or DeepSeek Harness Desktop dispatch work to Codex CLI, and watch, stop and review it in one place.</p>

<p align="center"><a href="README.md">中文</a> · English</p>

<p align="center">Forked from <a href="https://github.com/LBEILC/DispatchDock">LBEILC/DispatchDock</a> · Adds Antigravity &amp; DeepSeek Harness dispatchers, custom app icon, and GitHub Actions Windows installer builds</p>

![The Tasks page: task list on the left, the selected task's plan and progress timeline on the right](docs/images/tasks-dark.png)

> The app's interface is in Chinese for now. The skills are written in Chinese too; the agents that read them work fine in any language.

## What it is

You talk things through with a model in **Antigravity** or **DeepSeek Harness Desktop** and make the decisions. Execution work that can be clearly specified gets dispatched to **Codex CLI** to run in the background. DispatchDock covers both sides of that:

- **Dispatching**: two skills you install into the dispatching agent. They teach it how to hand off work, follow progress, read the report and review the result.
- **Watching**: a desktop app that shows every dispatched task in one window: live progress, the report, which files changed. You can stop any task.

The two parts work independently. With only the skills installed, progress shows up in a read-only terminal window.

Supported platforms & agents:

| | |
|---|---|
| Dispatchers | **Antigravity**, **DeepSeek Harness Desktop / CLI** (plus Claude Code and Devin) |
| Workers | Codex CLI |
| OS | Windows 10 / 11, macOS (Apple Silicon) |

## The two skills

- **`codex-dispatch`**: hands a piece of work (a spec file or a plain task description) to Codex, runs it in the background, follows progress, reads the report and reviews the result. It assigns no role by itself.
- **`dual-role-workflow`**: a way of splitting the work. The model you are talking to acts as the *design lead*: direction, taste, decisions and review. Codex acts as the *engineering lead*: everything that can be clearly specified and objectively verified. The point is to spend the expensive tokens on judgment and hand the volume to Codex.

Each dispatcher gets its own synthesized skill overlay installed into its dedicated skill directory (rather than sharing `~/.agents/skills`, avoiding host-tool instruction conflicts):

| Dispatcher | Skill directory | Auto-detected environment variables |
|---|---|---|
| **Antigravity** | `~/.gemini/config/skills/` | `ANTIGRAVITY_AGENT` / `ANTIGRAVITY_CONVERSATION_ID` |
| **DeepSeek Harness Desktop** | `~/.dsh/skills/` (or `$DSH_HOME/skills/`) | `DSH_SHELL=1` / `DSH_SESSION_ID` |
| **Claude Code** | `~/.claude/skills/` | `CLAUDECODE=1` / `CLAUDE_CODE_SESSION_ID` |
| **Devin** | `%APPDATA%\devin\skills\` (macOS: `~/.config/devin/skills/`) | Script path detection |

## The app

To delete a single task, open its **More** menu. **Batch select** lets you select finished tasks in the current search and filter results. The confirmation keeps files by default. Select the cleanup checkbox to also remove the selected tasks’ logs and reports from `.codex-runs`.

| | |
|---|---|
| ![Report tab, with the TODO(design) and inference sections highlighted](docs/images/report-light.png) | ![Connections page, showing installed skill versions per dispatcher and Codex status](docs/images/connect-dark.png) |

- **Tasks**: running tasks stay on top with their latest step and elapsed time. The detail view shows the plan, a progress timeline (expand any command to see its output), the report, changed files and dispatch parameters. You get a system notification when a task ends.
  Search by task title, record name or project path. Space-separated terms must all match and can be combined with project and status filters. Press Esc in the search field to clear it.
- **Connections**: detects which dispatchers are installed (Antigravity, DeepSeek Harness, Claude Code, Devin), and installs or updates the skills in one click. It backs up first and can roll back. Skills you have modified yourself are never replaced unless you say so.
- **Settings** lets you choose the default model, reasoning effort, service tier and sandbox. The first three follow Codex’s configuration when unset. The sandbox defaults to `workspace-write`.
- **Managed mode**: when on, DispatchDock starts the dispatched tasks itself. Closing the dispatcher session, or even closing DispatchDock, does not stop them.

![Settings page with managed mode on](docs/images/settings-dark.png)

## Install

You need:

- [Codex CLI](https://github.com/openai/codex), signed in. `codex --version` should print a version.
- [Node.js](https://nodejs.org/) 24 or later. The dispatch script runs on Node with zero dependencies; no `npm install` needed.

### Option 1: the app (recommended)

1. Choose a version on the [Releases page](https://github.com/Jinguji-Tamamo/DispatchDock---Gemini-DSH/releases). On Windows x64, download and run `DispatchDock-Setup-*-x64.exe`. For dispatching without the desktop app, download the standalone skills archive from the same release and follow the instructions below.
2. The Windows installer is unsigned, so SmartScreen may display “Windows protected your PC.” If you see this warning, check that the installer came from this repository's Releases page before proceeding.
3. On first launch a short setup detects your dispatchers and Codex, installs the skills and sets defaults. Every step can be skipped and changed later on the Connections and Settings pages.

### Option 2: skills only

1. Download `dispatchdock-skills-<version>.zip` from Actions artifacts or Releases and unzip it (or clone this repo).
2. Run:
   ```bash
   node installer/install.mjs
   ```
   It detects Antigravity, DeepSeek Harness, Claude Code, and Devin, installs the tailored skills into their respective folders, and offers to set defaults. You can also target a single dispatcher:
   ```bash
   node installer/install.mjs --host antigravity
   node installer/install.mjs --host deepseek-harness
   ```
3. To undo the last install or update:
   ```bash
   node installer/install.mjs --rollback
   ```

## Usage

After installing the skills, start a **new session** in **Antigravity** or **DeepSeek Harness Desktop** inside your project folder (a git repository), then ask directly, for example:

- "Hand `docs/specs/012-inventory-drag.md` to Codex"
- "Have codex add a remember-me option to the login page"

Host-specific notes:
- **Antigravity**: launches in the background via `run_command` and wakes automatically when finished. If Terminal Sandbox prevents writing to `%APPDATA%\codex-dispatch` or spawning `codex`, enable Managed mode in DispatchDock or allow the command outside the sandbox.
- **DeepSeek Harness Desktop**: launches via `bash` (`run_in_background: true`) and waits with `job_output`. Sending a chat message interrupts the wait cleanly without stopping the background task.

The model reads the report, checks the commit, and summarizes the results when Codex finishes. For an ongoing "design lead + Codex executes" collaboration, ask it to set up `dual-role-workflow` in your project.

### Network access for one task

Ask the dispatcher to “use web search to check the latest docs and keep the project read-only” or “let this task download its test dependencies.” To run the dispatch script yourself, start in the target repository and substitute your installed skill folder below.

```bash
node "<skill folder>/codex-task.mjs" "Check the latest official docs and cite the sources" --search --sandbox read-only
node "<skill folder>/codex-task.mjs" "Download the project's test dependencies and run the tests" --network-access --sandbox workspace-write
```

`--search` enables Codex's built-in live web search and leaves network permissions for commands unchanged. `--network-access` lets commands such as `pip` or `curl` access the network in the `workspace-write` sandbox. Pass both flags if the task needs both capabilities. Each flag applies to this dispatch only. Omitting a flag preserves the existing behavior.

Open the **Parameters** tab (参数) in the updated app's task detail view to see which flags were explicitly enabled. If you already have an older skill installed, update it on the Connections page or reinstall it from the new skills archive.

### Temporary Python dependencies on Windows

Tasks use the project's configured environment first. When a task needs temporary test packages, its dispatch prompt includes a task-specific `python-task.mjs` command. The helper asks uv for an installed base Python, installs wheels under `.codex-runs/python-deps/` in a directory specific to the task and interpreter, and runs tests with that interpreter. This avoids virtual environment launchers that can fail with `0xc0000142` in some Windows dispatch sessions. Use the project's installation procedure for dependencies that require source builds.

### Defaults

Dispatch defaults live in `config.json`: `%APPDATA%\codex-dispatch\` on Windows, `~/.config/codex-dispatch/` elsewhere. Change them on the Settings page, or from the command line:

```bash
node <codex-dispatch skill folder>/codex-task.mjs --config
```

With no arguments it shows the current values. Pass `model=<name>`, `effort=high` and so on to change them; use `-` as the value to go back to following Codex.

## How it works

The skills and the app never talk over the network. They share a few local files:

- Each task's records live in the repo's `.codex-runs/`: the report, a short progress log, structured events, and raw output.
- The list of all tasks is in `%APPDATA%\codex-dispatch\runs.jsonl` on Windows, or `~/.config/codex-dispatch/runs.jsonl` on macOS (following `XDG_CONFIG_HOME` when set).

The format is specified in [`docs/protocol.md`](docs/protocol.md). New workers can be added through an adapter; see [`skills/codex-dispatch/adapters/README.md`](skills/codex-dispatch/adapters/README.md).

## Privacy

Task records, progress logs and reports are stored locally. DispatchDock does not collect them. Codex communicates with the configured model service, and live web search sends search queries. When sandboxed commands have network access, they can also send data to the services they contact.

## Development & Building

```bash
npm install
npm run fonts                 # fetch the MiSans font from its official page (not checked in)
npm run demo                  # start with demo data, never touches your real tasks
npm run verify                # tests and type checks
npm run dist -- --win --x64   # build the Windows x64 installer (.exe)
npm run pack:skills           # pack the standalone skills archive (.zip)
```

Pushes to `main` and manual runs of [Build Windows installer](https://github.com/Jinguji-Tamamo/DispatchDock---Gemini-DSH/actions/workflows/build-windows.yml) make the Windows x64 installer and standalone skills archive available as Actions artifacts. Pushing a `v<version>` tag matching `package.json` publishes both files to the corresponding GitHub Release.

## Upstream & License

- Upstream project: [LBEILC/DispatchDock](https://github.com/LBEILC/DispatchDock) ([intro video on Bilibili](https://www.bilibili.com/video/BV1kBHX6CE3d))
- License: [MIT](LICENSE). Notices for the MiSans font and the Remix Icon set are in [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md).
