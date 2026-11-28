# Architecture

`dsh-session-lens` is split into a host half and a browser half.

```text
┌──────────────────────────────────────────────────────────────┐
│ DSH Desktop                                                  │
│                                                              │
│  client/client.js                                            │
│    right-sidebar panel ──fetch──► /session-lens/api/search   │
│    exact-turn navigation                                     │
│                                                              │
│  lib/index.js (host entry)                                   │
│    ├── lib/routes.js ──► lib/query.js                        │
│    └── lib/tool.js   ──► lib/query.js                        │
│                                                              │
│  lib/query.js                                                │
│    ├── lib/indexer.js ──► SQLite index                       │
│    └── lib/session-parser.js ──► $DSH_HOME/sessions/**        │
└──────────────────────────────────────────────────────────────┘
```

## Host modules

| Module | Responsibility |
| --- | --- |
| `lib/config.js` | Constants, roles, DSH home and index paths |
| `lib/session-parser.js` | Multi-frame zstd decoding, event parsing, title extraction, archive ids |
| `lib/indexer.js` | SQLite schema, incremental indexing, status, rebuild |
| `lib/query.js` | FTS5 trigram search, CJK fallback, fuzzy matching, ranking |
| `lib/routes.js` | Exact HTTP routes consumed by the panel |
| `lib/tool.js` | `session_lens_search` model tool |
| `lib/search.js` | Public facade re-exporting the engine API |
| `lib/index.js` | DSH host entry (`apply`, `inject`) |

## Index schema

```sql
sessions(session_id PRIMARY KEY, file, mtime_ms, size, workspace_dir,
         header_json, title, cwd, created_at, event_count, indexed_at)

messages(id PRIMARY KEY, session_id, seq, role, type, time,
         turn, step, text, lower_text)

messages_fts USING fts5(lower_text, tokenize='trigram')
```

`message_grams` is retained as an empty compatibility table from schema v1. Schema v2 deliberately avoids per-message CJK bigram rows: the `messages.lower_text` `instr()` fallback is faster and keeps the index smaller.

## Query flow

1. `searchSessions` ensures the index is fresh (15 s cache for interactive use).
2. Exact queries:
   - ≥3 characters use FTS5 trigram phrase matching;
   - 1–2 characters use `instr(lower_text, term)`.
3. Multi-word queries use exact phrase first, then AND across terms.
4. If no hits, the query is segmented at punctuation/Markdown boundaries and retried.
5. If `fuzzy` is on and still no hits, candidate ids are narrowed by the first character and checked with windowed subsequence/edit-distance matching.
6. Results are ranked by occurrence count plus a role boost (user > assistant > title).

## Client modules

`client/client.js` is a single DSH UI module because it is loaded by `window.__ModuleLoader__`. It provides:

- the sidebar tab body and the conversation-header entry button;
- search state persisted in `panelStore`;
- archive/role/fuzzy filters;
- exact-turn navigation using `data-chat-turn` and `[data-conversation-scroll]`;
- cross-session follow mode (`FOLLOW_KEY`, `ensureLensTab`) that reopens the tab when the selected session changes; closing the right sidebar or the tab clears `FOLLOW_KEY`.

## Read-only boundary

The only writable path is `$DSH_HOME/cache/dsh-session-lens/index.sqlite3`. Session logs are opened read-only. No external network requests are made by the plugin.
