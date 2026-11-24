# Changelog

All notable changes to Session Lens are documented here.

## v0.2.0

- ✨ Cross-session sidebar: the Session Lens tab follows the selected conversation instead of hiding after a jump.
- 🧱 Refactored host code into focused modules: `config`, `session-parser`, `indexer`, `query`, `routes`, `tool`, and a thin `search` facade.
- 📝 Rewrote English and Chinese READMEs with quick-start guides, screenshots, architecture notes, and an agent install prompt.
- 🎨 Added a package icon and refreshed the panel screenshot.
- 🧪 Kept all eight tests green after the module split, including host route and tool registration.

## v0.1.0

- Initial working release: SQLite FTS5 trigram index, CJK substring fallback, fuzzy matching, archive filters, exact-turn navigation, and sidebar panel.
