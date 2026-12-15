# Changelog

All notable changes to Session Lens are documented here.

## v0.2.2

- 🧹 Removed the sidebar session-follow feature; the panel now keeps DSH's native per-session sidebar state.
- 📝 Rewrote README, AGENTS, and supporting docs in concise, OS-neutral form.
- ✍️ Shortened the one-sentence agent install prompt; detailed steps moved to `AGENTS.md`.
- 🎛️ Made all role filters visible and clarified the default search scope.

## v0.2.1

- 🩹 Restored compatibility with DSH Desktop 0.3.0-rc.2: updated `engines.dsh` to `^0.3.0-rc.2`.

## v0.2.0

- 🧱 Refactored host code into focused modules: `config`, `session-parser`, `indexer`, `query`, `routes`, `tool`, and a thin `search` facade.
- 📝 Rewrote English and Chinese READMEs with quick-start guides, screenshot, architecture notes, and an agent install prompt.
- 🎨 Added a package icon and refreshed the panel screenshot.
- 🧪 Kept all eight tests green after the module split, including host route and tool registration.
- ✨ Added the right-sidebar Session Lens panel with exact-turn navigation.

## v0.1.0

- Initial working release: SQLite FTS5 trigram index, CJK substring fallback, fuzzy matching, archive filters, exact-turn navigation, and sidebar panel.
