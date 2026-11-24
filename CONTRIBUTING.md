# Contributing

Thanks for helping make Session Lens better.

## Development setup

- Node.js >= 22.5 (Node 24 recommended)
- DSH Desktop 0.2.x if you want to test the UI

```bash
git clone https://github.com/huihut/dsh-session-lens.git
cd dsh-session-lens
npm test
```

To test the panel locally, install the checkout into a DSH profile:

```bash
dsh plugin --profile desktop add "$PWD"
```

Then restart DSH Desktop.

## Pull requests

- Keep the plugin read-only with respect to DSH session logs.
- Add or update tests for parser/indexer/query changes.
- Run `npm test` and `node --check` on modified files.
- Keep UI styling on DSH theme tokens (`--dsw-alias-*`).
- If behavior changes, update `README.md` and `README.zh.md`.

## Reporting issues

Please include:

- DSH version (`dsh --version`)
- Node version
- Operating system
- Steps to reproduce
- Whether the issue happens in the panel, the `session_lens_search` tool, or the index build
