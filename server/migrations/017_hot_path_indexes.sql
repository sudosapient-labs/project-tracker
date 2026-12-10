-- Lookups that scanned whole tables, some once per record inside a write transaction (moving or
-- deleting tasks, deleting a project), which blocks every other request while they run.
CREATE INDEX IF NOT EXISTS activity_task ON activity(json_extract(data, '$.task'));
CREATE INDEX IF NOT EXISTS activity_project ON activity(project_id, created_at DESC);
CREATE INDEX IF NOT EXISTS files_task ON files(json_extract(data, '$.task'));
CREATE INDEX IF NOT EXISTS files_storage ON files(storage_key);
CREATE INDEX IF NOT EXISTS favorites_entity ON favorites(kind, entity_id);
CREATE INDEX IF NOT EXISTS notifications_created ON notifications(created_at);
