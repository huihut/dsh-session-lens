# 🔍 dsh-session-lens · Session Lens

[中文](README.zh.md) | English

Full-text search for every DeepSeek Harness conversation — all workspaces, active and archived, user messages and AI replies. Jump straight to the matching turn.

![Session Lens in the DSH right sidebar](docs/screenshot-panel.jpg)

## ✨ Features

- 🗂️ **All sessions** — archived and active, with All / Active / Archived filters
- 🌍 **All workspaces** — reads `$DSH_HOME/sessions/**/session.v*.jsonl.zstd`
- 💬 **User messages + AI replies by default** — reasoning, tool calls, tool results, and titles are optional filters
- 🈶 **CJK substrings** — FTS5 `trigram` for ≥3 characters; 1–2 characters fall back to `instr()`
- 🧩 **Fuzzy mode** — windowed subsequence matching for typos and word-order differences
- 🎯 **Exact navigation** — opens the session and scrolls to the matching turn; archived sessions are restored automatically
- ⚡ **Incremental index** — reindexes only changed `(mtime, size)` logs; manual rebuild at `/session-lens/api/rebuild`

## 🤖 Install with one sentence

Give this sentence to any agent that can run terminal commands:

> Read `AGENTS.md` and install the Session Lens plugin for DSH (repository: https://github.com/huihut/dsh-session-lens.git).

After installation, restart DSH Desktop and open **会话透镜 / Session Lens** from the right sidebar or the conversation-header search button.

### Manual install

Works on macOS and Windows.

```bash
git clone https://github.com/huihut/dsh-session-lens.git
cd dsh-session-lens
dsh plugin --profile desktop add .
```

If `dsh` is not on `PATH`, use the CLI bundled with DSH Desktop from its install directory: `resources/runtime/cli/bin/dsh` (Windows: `dsh.cmd`). Restart DSH Desktop after installation.

## 🖱️ Usage

1. Open the right sidebar → **会话透镜 / Session Lens**, or click the search icon in a conversation header.
2. Type a query; results are grouped by session with workspace path, role, turn, and snippet.
3. Filter by **All / Active / Archived**, role, or toggle **Fuzzy**.
4. Double-click a hit to open the session and scroll to that turn. Archived sessions are restored automatically.

Agents can call the `session_lens_search` tool with `query`, `roles`, `archived`, `session`, `limit`, `context`, and `fuzzy`.

## 🧠 How it works

Session Lens keeps a persistent SQLite index at `$DSH_HOME/cache/dsh-session-lens/index.sqlite3`, built from `$DSH_HOME/sessions/**/session.v*.jsonl.zstd`. The index is incremental: unchanged `(mtime, size)` logs are skipped. Deleting the index while DSH is closed is safe; the next search rebuilds it.

See `docs/architecture.md` for the module map, schema, and query flow.

## 🛠️ Development

```bash
npm test
```

The test suite covers incremental indexing, Chinese substrings, assistant replies, title hits, archive filters, fuzzy matching, role filters, listing, and rebuild.

## 📦 Compatibility

- DSH Desktop 0.3.x (tested against 0.3.0-rc.2)
- Node.js ≥22.5 (uses `node:sqlite` and `node:zlib` zstd support)

## 🔒 Privacy

- Session logs are read locally from `$DSH_HOME/sessions`.
- The index stays on your machine.
- No external network requests, telemetry, or external services.

## 🗺️ Known limitations

- Exact navigation relies on DSH's internal `data-chat-turn` / `[data-conversation-scroll]` DOM contract; a future DSH UI change may require an update.
- Fuzzy matching runs only when exact search has no hits and the user enables it.
- Indexing a large active session can take a moment on the first search; later queries use the cached index.

## 🤝 Contributing

Issues and pull requests are welcome. Keep the plugin read-only with respect to DSH session logs, and run `npm test` before opening a PR.

## 📄 License

MIT
