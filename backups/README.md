# Database backups (gitignored)

Backups of the local SQLite database. They can contain lead data (fictional in this demo), so
everything here except this README is gitignored and must never be committed.

- `aurel.local.db.2026-12-17-before-ai-upgrade.bak`: the database before migration 2 (the AI upgrade).

To restore one, stop the app, then copy it over `data/aurel.local.db`.
