# 🔍 dsh-session-lens · 会话透镜

[English](README.md) | 中文

> **搜索每一段 DSH 对话**——已归档与未归档、全部工作区、用户消息与 AI 回复，一次找全；双击直达命中轮次，切换会话面板也不消失。

![DSH 右侧栏中的会话透镜](docs/screenshot-panel.jpg)

## ✨ 为什么需要会话透镜

DSH 自带的 `session-query-sqlite` 使用 FTS5 `unicode61` 分词，连续中文会被当成一个 token，搜「会话」找不到「这个会话搜索插件」。现有插件要么把已归档会话排除出索引，要么只能打开会话不能跳到具体消息，要么每次搜索都重新扫描全部日志。

会话透镜自建持久 SQLite 索引：

- 🗂️ **全部会话**：已归档 + 未归档，支持「全部 / 未归档 / 仅归档」筛选
- 🌍 **全部工作区**：读取 `$DSH_HOME/sessions/**/session.v*.jsonl.zstd`
- 💬 **默认搜用户消息 + AI 回复**：思考、工具调用、工具结果、标题为可选筛选
- 🈶 **中文子串**：FTS5 `trigram` 支持 ≥3 字子串；1–2 个字回退 `instr()` 扫描原文，也能搜
- 🧩 **模糊模式**：精确/分段无结果时，按窗口内子序列做容错匹配
- 🎯 **精确定位**：打开会话并滚动到命中轮次/消息；已归档会话自动先恢复再打开
- ⚡ **增量索引**：按 `(mtime, size)` 只重建变化的日志，另有手动重建接口（`/session-lens/api/rebuild`）
- 📌 **跨会话侧栏**：手动打开会话透镜后，切换会话仍保持打开；手动关闭右侧栏或「会话透镜」标签页后停止跟随

## 🤖 一句话让 Agent 安装

复制下面的安装指令，交给任意可执行终端命令的 Agent：

> 请帮我为 DSH 安装「会话透镜」插件：将 `https://github.com/huihut/dsh-session-lens.git` 克隆到 `~/dsh-session-lens`，然后执行 `dsh plugin --profile desktop add ~/dsh-session-lens`；安装完成后提醒我重启 DSH Desktop。

Agent 会完成克隆与插件注册；重启 DSH Desktop 后生效。之后从右侧栏打开「会话透镜」，或点会话标题栏的搜索按钮。

### 手动安装

```bash
git clone https://github.com/huihut/dsh-session-lens.git
dsh plugin --profile desktop add ~/dsh-session-lens
```

如果 `dsh` 不在 `PATH`，使用 DSH 自带的 CLI：

```bash
"/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh" \
  plugin --profile desktop add ~/dsh-session-lens
```

安装后重启 DSH Desktop。

## 🖱️ 使用

1. 打开右侧栏 → **会话透镜**，或点会话标题栏的搜索按钮。
2. 输入关键词，结果按会话分组，显示工作区路径、角色、轮次和片段。
3. 按「全部 / 未归档 / 仅归档」、角色筛选，或打开「模糊」。
4. 双击命中：打开会话并滚动到对应轮次；归档会话会自动恢复。
5. 手动打开会话透镜后，切换会话仍会保持；关闭右侧栏或「会话透镜」标签页后停止跟随。

模型也可以调用 `session_lens_search` 工具，参数：`query`、`roles`、`archived`、`session`、`limit`、`context`、`fuzzy`。

## 🧠 工作原理

会话透镜在 `$DSH_HOME/cache/dsh-session-lens/index.sqlite3` 维护自己的持久索引：

```text
$DSH_HOME/sessions/**/session.v*.jsonl.zstd
        │
        ▼
  多帧 zstd 解析器
        │
        ▼
  messages / messages_fts（FTS5 trigram）
        │
        ▼
  /session-lens/api/search  ──►  右侧栏面板
  session_lens_search       ──►  Agent
```

索引是增量的：`(mtime, size)` 未变化的日志会跳过。在 DSH 关闭时删除 SQLite 文件是安全的，下次搜索会自动重建。

## 🧱 项目结构

```text
dsh-session-lens/
├── client/
│   └── client.js          # React 右侧栏面板 + 精确轮次跳转
├── lib/
│   ├── config.js          # 常量与 DSH 路径
│   ├── session-parser.js  # 多帧 zstd 解析 + 归档状态
│   ├── indexer.js         # SQLite schema、增量索引、状态
│   ├── query.js           # FTS5 + 中文 + 模糊检索与排序
│   ├── params.js          # 请求参数解析
│   ├── format.js          # 模型工具输出格式
│   ├── routes.js          # /session-lens/api/* 路由
│   ├── tool.js            # session_lens_search 工具
│   ├── search.js          # 搜索能力公共 facade
│   └── index.js           # Host 入口
├── locale/{en,zh}.json
├── docs/
│   ├── architecture.md
│   ├── install-with-agent.md
│   └── screenshot-panel.jpg
├── test/search.test.js + test/host.test.js
├── .github/workflows/test.yml
├── AGENTS.md
├── CHANGELOG.md
├── CONTRIBUTING.md
├── cordis.patch.yml
├── icon.svg
└── package.json
```

## 🛠️ 开发

```bash
npm test
```

测试会创建临时 DSH home 和两个合成会话，覆盖增量索引、中文子串、助手回复、标题命中、归档筛选、模糊匹配、角色过滤、会话列表与重建。

## 📦 兼容性

- DSH Desktop `0.2.x`；开发与验证版本为 `0.2.3-alpha.2`
- Node.js `>=22.5`（使用 `node:sqlite` 与 `node:zlib` zstd；DSH 内置 Node 24）

## 🔒 隐私

- 会话日志只在本地读取，来源为 `$DSH_HOME/sessions`。
- 索引只保存在你的机器上。
- 无外部网络请求、无遥测、无外部服务。

## 🗺️ 已知限制

- 精确跳转依赖 DSH 内部的 `data-chat-turn` / `[data-conversation-scroll]` DOM 契约；DSH UI 大改时可能需要适配。
- 模糊匹配只在精确/分段查询无结果且用户主动开启时运行，避免结果噪音。
- 当前正在写入的大会话首次搜索可能需要重建该会话索引，之后会使用缓存。

## 🤝 参与贡献

欢迎提交 Issue 或 Pull Request。请保持插件对 DSH 会话日志的只读原则，并在提交前运行 `npm test`。

## 📄 License

MIT
