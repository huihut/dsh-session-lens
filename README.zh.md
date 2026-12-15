# 🔍 dsh-session-lens · 会话透镜

[English](README.md) | 中文

搜索每一段 DeepSeek Harness 对话——全部工作区、已归档与未归档、用户消息与 AI 回复，双击直达命中轮次。

![DSH 右侧栏中的会话透镜](docs/screenshot-panel.jpg)

## ✨ 功能

- 🗂️ **全部会话**——已归档 + 未归档，支持「全部 / 未归档 / 仅归档」筛选
- 🌍 **全部工作区**——读取 `$DSH_HOME/sessions/**/session.v*.jsonl.zstd`
- 💬 **默认搜用户消息 + AI 回复**——思考、工具调用、工具结果、标题为可选筛选
- 🈶 **中文子串**——FTS5 `trigram` 支持 ≥3 字；1–2 字回退 `instr()`
- 🧩 **模糊模式**——按窗口内子序列做容错匹配
- 🎯 **精确定位**——打开会话并滚动到命中轮次；已归档会话自动恢复
- ⚡ **增量索引**——按 `(mtime, size)` 只重建变化的日志；手动重建接口 `/session-lens/api/rebuild`

## 🤖 一句话让 Agent 安装

把这句话交给任意可执行终端命令的 Agent：

> 阅读 AGENTS.md，为 DSH 安装「会话透镜」插件（仓库地址：https://github.com/huihut/dsh-session-lens.git）。

安装完成后重启 DSH Desktop，再从右侧栏或会话标题栏的搜索按钮打开「会话透镜」。

### 手动安装

适用于 macOS 和 Windows。

```bash
git clone https://github.com/huihut/dsh-session-lens.git
cd dsh-session-lens
dsh plugin --profile desktop add .
```

如果 `dsh` 不在 `PATH`，使用 DSH Desktop 安装目录中自带的 CLI：`resources/runtime/cli/bin/dsh`（Windows：`dsh.cmd`）。安装后重启 DSH Desktop。

## 🖱️ 使用

1. 打开右侧栏 → **会话透镜**，或点会话标题栏的搜索按钮。
2. 输入关键词，结果按会话分组，显示工作区路径、角色、轮次和片段。
3. 按「全部 / 未归档 / 仅归档」、角色筛选，或打开「模糊」。
4. 双击命中：打开会话并滚动到对应轮次；归档会话会自动恢复。

模型也可以调用 `session_lens_search` 工具，参数：`query`、`roles`、`archived`、`session`、`limit`、`context`、`fuzzy`。

## 🧠 工作原理

会话透镜在 `$DSH_HOME/cache/dsh-session-lens/index.sqlite3` 维护自己的持久 SQLite 索引，数据来自 `$DSH_HOME/sessions/**/session.v*.jsonl.zstd`。索引是增量的：`(mtime, size)` 未变化的日志会跳过。在 DSH 关闭时删除索引文件是安全的，下次搜索会自动重建。

详见 `docs/architecture.md` 的模块、表结构和查询流程。

## 🛠️ 开发

```bash
npm test
```

测试覆盖增量索引、中文子串、助手回复、标题命中、归档筛选、模糊匹配、角色过滤、会话列表与重建。

## 📦 兼容性

- DSH Desktop 0.3.x（验证版本 0.3.0-rc.2）
- Node.js ≥22.5（使用 `node:sqlite` 和 `node:zlib` zstd）

## 🔒 隐私

- 会话日志只在本地读取，来源为 `$DSH_HOME/sessions`。
- 索引只保存在你的机器上。
- 无外部网络请求、无遥测、无外部服务。

## 🗺️ 已知限制

- 精确跳转依赖 DSH 内部的 `data-chat-turn` / `[data-conversation-scroll]` DOM 契约；DSH UI 大改时可能需要适配。
- 模糊匹配只在精确查询无结果且用户主动开启时运行。
- 当前正在写入的大会话首次搜索可能需要重建该会话索引，之后使用缓存。

## 🤝 参与贡献

欢迎提交 Issue 或 Pull Request。请保持插件对 DSH 会话日志的只读原则，并在提交前运行 `npm test`。

## 📄 License

MIT
