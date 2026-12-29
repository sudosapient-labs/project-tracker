# Files

- [Data lifecycle](data-lifecycle.md) - What creates, updates and deletes each kind of row, which cascades SQLite enforces and which the code does, how long housekeeping keeps rows, how a member is removed, and what backups contain.
- [Identity and access tables](identity-and-access-tables.md) - Column-level reference for the users, sessions, auth_tokens, devices, api_keys and api_idempotency tables, including keys, indexes, hashed and sealed values, and the code that writes and reads them.
- [JSON documents](json-documents.md) - Field-by-field shape of every JSON data column and the user_state JSON columns, with limits, server-owned fields and the code that writes them, unconstrained id references, and every enum's exact values.
- [Migrations](migrations.md) - How SQLite migrations run at startup, what each of the 23 migrations changes, and how to add one safely, including table rebuilds and fixes to saved values.
- [Database overview](overview.md) - How the server's SQLite database is opened and used, the data JSON column pattern, repo.js, transactions, every table with a link to its reference page, and which references are real foreign keys.
- [Personal and system tables](personal-and-system-tables.md) - Column-level reference for the per-person tables (notifications, favorites, user_state, push_subscriptions, recent_deletes) and the server's bookkeeping tables (reminders, outbox, retired_members, server_keys, schema_migrations), with their writers, readers and cleanup.
- [Slack bot store](slack-bot-store.md) - Every table, column and index in the Slack bot's own SQLite file, slack-bot.db, with writers, readers and row lifetimes, plus the separate agent checkpoint file whose schema a library owns.
- [Workspace tables](workspace-tables.md) - Column-level reference for the workspace, members, teams, projects, tasks, comments, activity, files, events and saved_views tables, with their indexes, writers, readers and the references SQLite does not enforce.
