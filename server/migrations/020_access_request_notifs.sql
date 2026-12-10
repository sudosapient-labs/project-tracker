-- Access requests are marked `access: true` so the inbox keeps them for an Owner who can't open the
-- private project they're about (server/notify.js, NOTIF_VISIBLE). Mark the ones already sent: the
-- server writes their text, "requested access to <project>", and they're about no task.
UPDATE notifications
SET data = json_set(data, '$.access', json('true'))
WHERE json_extract(data, '$.type') = 'update'
  AND json_extract(data, '$.task') IS NULL
  AND json_extract(data, '$.text') LIKE 'requested access to %';
