# Files

- [Architecture overview](overview.md) - How the single Node process, Hono app, SQLite file, uploads directory and built client fit together, with the workspace packages, middleware order, body caps, timers, shutdown and test injection.
- [PWA and Android app](pwa-and-android.md) - How Sudo Tracker installs as a PWA, opens offline, receives push on a device, and ships as an Android Trusted Web Activity verified through assetlinks.json, including Back-button and link handling on phones.
- [Sync engine](sync-engine.md) - How the app loads its data with GET /api/bootstrap, saves field-level operations with POST /api/sync, and receives other people's changes over Server-Sent Events. Covers merging, conflicts, rejects, retries, Undo, visibility and server rules.
- [Web client](web-client.md) - How the browser app stores workspace data, renders HTML strings, dispatches delegated events, and syncs edits through a queue persisted in IndexedDB. Covers routes and overlays, offline behaviour, rejected changes, escaping, styles and analytics.
