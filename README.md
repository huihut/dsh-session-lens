# 🔍 dsh-session-lens · Session Lens

[中文](README.zh.md) | English

> **Full-text search for every DeepSeek Harness conversation** — archived and active, across all workspaces, including user messages and AI replies. Find it, jump to the exact turn, keep the panel open while you switch sessions.

![Session Lens in the DSH right sidebar](docs/screenshot-panel.jpg)

## ✨ Why Session Lens

DSH's built-in `session-query-sqlite` uses FTS5 `unicode61`, which treats a run of Chinese text as one token. Searching `会话` will not find `这个会话搜索插件`. Most existing search plugins also either exclude archived sessions, cannot jump to the exact message, or rescan every log on every query.

Session Lens takes a different path:

- 🗂️ **All sessions** — archived and active; filter with `All / Active / Archived`
- 🌍 **All workspaces** — reads `$DSH_HOME/sessions/**/session.v*.jsonl.zstd`
- 💬 **User messages + AI replies by default** — reasoning, tool calls, tool results, and titles are optional filters
- 🈶 **CJK substrings** — FTS5 `trigram` for ≥3 characters; 1–2 characters fall back to `instr()` over the original text
- 🧩 **Fuzzy mode** — windowed subsequence matching for typos and word-order differences
- 🎯 **Exact navigation** — opens the session and scrolls to the matching turn/message; archived sessions are restored automatically
- ⚡ **Incremental index** — reindexes only changed `(mtime, size)` logs; a manual rebuild endpoint is available at `/session-lens/api/rebuild`
- 📌 **Cross-session sidebar** — once you open Session Lens manually, switching conversations keeps it open; closing the right sidebar or the Session Lens tab stops following

## 🤖 Install with one sentence

Copy the installation instruction below and give it to any agent that can run terminal commands:

> Please install **Session Lens** for my DSH setup: clone `https://github.com/huihut/dsh-session-lens.git` into `~/dsh-session-lens`, then run `dsh plugin --profile desktop add ~/dsh-session-lens`. When it's done, remind me to restart DSH Desktop.

The agent should clone the repository, register the plugin, and ask you to restart DSH. After restart, open **会话透镜 / Session Lens** from the right sidebar or the conversation-header search button.

### Manual install

```bash
git clone https://github.com/huihut/dsh-session-lens.git
dsh plugin --profile desktop add ~/dsh-session-lens
```

If `dsh` is not on your `PATH`, use the bundled CLI:

```bash
"/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh" \
  plugin --profile desktop add ~/dsh-session-lens
```

Restart DSH Desktop after installation.

## 🖱️ Usage

1. Open the right sidebar → **会话透镜 / Session Lens**, or click the search icon in a conversation header.
2. Type a query; results are grouped by session with workspace path, role, turn and snippet.
3. Filter by **All / Active / Archived**, role, or toggle **Fuzzy**.
4. Double-click a hit to open the session and scroll to that turn. Archived sessions are restored automatically.
5. Open Session Lens manually and it follows session switches; closing the right sidebar or the Session Lens tab stops following.

Agents can also call the `session_lens_search` tool with `query`, `roles`, `archived`, `session`, `limit`, `context`, and `fuzzy`.

## 🧠 How it works

Session Lens builds its own persistent SQLite index under `$DSH_HOME/cache/dsh-session-lens/index.sqlite3`:

```text
$DSH_HOME/sessions/**/session.v*.jsonl.zstd
        │
        ▼
  multi-frame zstd parser
        │
        ▼
  messages / messages_fts (FTS5 trigram)
        │
        ▼
  /session-lens/api/search  ──►  right-sidebar panel
  session_lens_search       ──►  agents
```

The index is incremental: unchanged `(mtime, size)` logs are skipped. Deleting the SQLite file while DSH is closed is safe; the next search rebuilds it.

## 🧱 Project structure

```text
dsh-session-lens/
├── client/
│   └── client.js          # React sidebar panel + exact-turn navigation
├── lib/
│   ├── config.js          # constants and DSH paths
│   ├── session-parser.js  # multi-frame zstd parser + archive state
│   ├── indexer.js         # SQLite schema, incremental indexing, status
│   ├── query.js           # FTS5 + CJK + fuzzy search and ranking
│   ├── params.js          # shared request parameter parsing
│   ├── format.js          # model-tool output formatting
│   ├── routes.js          # /session-lens/api/* routes
│   ├── tool.js            # session_lens_search tool
│   ├── search.js          # public facade for the search engine
│   └── index.js           # host entry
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

## 🛠️ Development

```bash
npm test
```

The test suite creates a temporary DSH home with two synthetic sessions and covers incremental indexing, Chinese substring search, assistant replies, title hits, archive filtering, fuzzy matching, role filters, listing, and rebuild.

## 📦 Compatibility

- DSH Desktop `0.2.x`; developed and tested against `0.2.3-alpha.2`
- Node.js `>=22.5` (uses `node:sqlite` and `node:zlib` zstd support; DSH bundles Node 24)

## 🔒 Privacy

- Session logs are read locally from `$DSH_HOME/sessions`.
- The index stays on your machine.
- No external network requests, telemetry, or external services.

## 🗺️ Known limitations

- Exact navigation relies on DSH's internal `data-chat-turn` / `[data-conversation-scroll]` DOM contract; a future DSH UI change may require an update.
- Fuzzy matching is intentionally conservative: it runs only when the exact/segmented query has no hits and the user enables it.
- Indexing a large active session can take a moment on the first search; subsequent queries use the cached index.

## 🤝 Contributing

Issues and pull requests are welcome. Please keep the plugin read-only with respect to DSH session logs, and run `npm test` before opening a PR.

## 📄 License

MIT
