-- Outgoing webhooks (Settings → API → Webhooks, server/lib/webhooks.js). Each belongs to the Owner or
-- Admin who made it and only ever carries what that person can see; it goes when they leave.
-- `secret` signs deliveries, so it's kept (sealed with SECRET_KEY when set) rather than hashed.
-- `events` is a JSON list; `project_id` narrows it to one project. `failing_since` is when the
-- current run of failures began; `disabled_at` is set when the server gave up on the address.
CREATE TABLE webhooks (
  id            TEXT PRIMARY KEY,
  url           TEXT NOT NULL,
  name          TEXT NOT NULL DEFAULT '',
  events        TEXT NOT NULL,
  project_id    TEXT REFERENCES projects(id) ON DELETE CASCADE,
  secret        TEXT NOT NULL,
  active        INTEGER NOT NULL DEFAULT 1,
  failing_since INTEGER,
  disabled_at   INTEGER,
  created_by    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at    INTEGER NOT NULL
);
CREATE INDEX webhooks_created_by ON webhooks(created_by);
CREATE INDEX webhooks_project ON webhooks(project_id);

-- One row per event per webhook: the queue and the delivery log (kept 30 days).
CREATE TABLE webhook_deliveries (
  id           TEXT PRIMARY KEY,
  webhook_id   TEXT NOT NULL REFERENCES webhooks(id) ON DELETE CASCADE,
  event        TEXT NOT NULL,
  body         TEXT NOT NULL,
  status       TEXT NOT NULL CHECK (status IN ('pending', 'delivered', 'failed')),
  attempts     INTEGER NOT NULL DEFAULT 0,
  next_at      INTEGER,
  response     INTEGER,
  error        TEXT,
  created_at   INTEGER NOT NULL,
  finished_at  INTEGER
);
CREATE INDEX webhook_deliveries_due ON webhook_deliveries(next_at) WHERE status = 'pending';
CREATE INDEX webhook_deliveries_log ON webhook_deliveries(webhook_id, created_at);
CREATE INDEX webhook_deliveries_age ON webhook_deliveries(created_at);
