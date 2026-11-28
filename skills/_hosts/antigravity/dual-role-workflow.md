<!-- host:agents-md -->
共同规则只写在 `AGENTS.md` 一处，**不需要另建 `GEMINI.md`**（Antigravity 会自动向上查找并加载仓库根目录的 `AGENTS.md`）。项目里已有的 `GEMINI.md` 不要再写共同规则，只放确实只针对 Antigravity 的内容，避免两份不一致。
<!-- /host:agents-md -->

<!-- host:look -->
   截图、关键帧直接用 `read_file` 看图；网页类项目需要看交互预览时，交给 `browser` 子智能体打开预览地址亲自看一眼、截图。
<!-- /host:look -->
