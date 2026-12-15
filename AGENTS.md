# AGENTS.md

## Agent install request

When a user sends the one-sentence request below, follow this playbook:

> 阅读 AGENTS.md，为 DSH 安装「会话透镜」插件（仓库地址：https://github.com/huihut/dsh-session-lens.git）。

1. Clone the repository to `~/dsh-session-lens`:
   `git clone https://github.com/huihut/dsh-session-lens.git ~/dsh-session-lens`
   (If the directory already exists, run `git -C ~/dsh-session-lens pull --ff-only` instead.)
2. Check the DSH version with `dsh --version`. Session Lens requires DSH Desktop 0.3.x (`engines.dsh: ^0.3.0-rc.2`).
3. Register the plugin for the desktop profile:
   `dsh plugin --profile desktop add ~/dsh-session-lens`
   If `dsh` is not on `PATH`, use the bundled CLI:
   `"/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh" plugin --profile desktop add ~/dsh-session-lens`
   If the user's profile is not `desktop`, use its profile name instead.
4. A zero exit code means the plugin is registered. Tell the user to restart DSH Desktop. After restart, open the right sidebar → **会话透镜 / Session Lens**, or click the search icon in the conversation header.
5. If the command fails, report the exact error and stop. Do not edit files under `~/.dsh` by hand.

## Project

`dsh-session-lens` is a read-only DeepSeek Harness plugin that indexes and searches DSH session logs. The shipped artifact is a DSH bundle, not a standalone web app.

## Commands

```bash
npm test                 # unit tests for the search engine
node --check lib/index.js
node --check client/client.js
dsh plugin --profile desktop add /path/to/dsh-session-lens
```

Use the bundled DSH CLI if `dsh` is not on `PATH`:

```bash
"/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh" --version
```

## Architecture rules

- `lib/session-parser.js` reads `$DSH_HOME/sessions/**/session.v*.jsonl.zstd`; never write to session logs.
- `lib/indexer.js` owns the only writable state: `$DSH_HOME/cache/dsh-session-lens/index.sqlite3`.
- `lib/query.js` must stay independent of HTTP and UI concerns.
- `client/client.js` is a DSH UI plugin module. Use slots only; never append to `document.body`, use iframes, or replace the app root.
- Use `--dsw-alias-*` design tokens in any new styles.
- Keep `lib/search.js` as the public facade so existing imports and tests keep working.
- Every host resource registration must return a disposer through `ctx.effect`.

## UX contract

- Search defaults: user + assistant; titles, reasoning, tool calls, and tool results are optional role filters.
- Archive scope: `all`, `exclude`, `only`.
- Double-clicking a hit opens the session at the matching turn; archived sessions are restored first.
- Once the user opens the panel manually, switching sessions must keep the Session Lens tab available (see `FOLLOW_KEY` and `ensureLensTab` in `client/client.js`).

## Release checklist

1. `npm test`
2. `node --check` all modified JS files
3. bump `package.json` version
4. update `README.md` / `README.zh.md` if behavior changes
5. `npm pack --dry-run` and verify `files`
6. commit and tag `vX.Y.Z`

## Useful facts

- DSH session logs are append-only, multi-frame zstd files.
- DSH's built-in FTS5 `unicode61` tokenizer cannot search arbitrary CJK substrings; Session Lens uses `trigram` plus an `instr()` fallback for 1–2 characters.
- `ctx.sidebarRight.openTabIn(sessionId, kind, options)` only works after that session's sidebar store is adopted; retry after `ctx.sidebarRight.mounted` changes.
