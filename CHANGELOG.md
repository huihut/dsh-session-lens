# Changelog

All notable changes to Session Lens are documented here.

## v0.2.1

- 🩹 Restored compatibility with DSH Desktop 0.3.0-rc.2: updated `engines.dsh` to `^0.3.0-rc.2`.

## Unreleased

- ✍️ Shortened the one-sentence agent install prompt; detailed steps moved to `AGENTS.md`.
- 📝 Clarified the default search scope: user messages and AI replies; titles, reasoning, and tool roles are optional filters.
- 🎛️ Made all role filters visible so reasoning, tool calls, and tool results can be selected directly.
- 🔁 Cross-session follow now stops when the right sidebar or the Session Lens tab is closed, while a manually opened panel keeps following session switches.
- ✍️ Refined the agent installation wording in the READMEs and `docs/install-with-agent.md`.

## v0.2.0

- ✨ Cross-session sidebar: the Session Lens tab follows the selected conversation instead of hiding after a jump.
- 🧱 Refactored host code into focused modules: `config`, `session-parser`, `indexer`, `query`, `routes`, `tool`, and a thin `search` facade.
- 📝 Rewrote English and Chinese READMEs with quick-start guides, screenshots, architecture notes, and an agent install prompt.
- 🎨 Added a package icon and refreshed the panel screenshot.
- 🧪 Kept all eight tests green after the module split, including host route and tool registration.

## v0.1.0

- Initial working release: SQLite FTS5 trigram index, CJK substring fallback, fuzzy matching, archive filters, exact-turn navigation, and sidebar panel.
