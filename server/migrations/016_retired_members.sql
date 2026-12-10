-- Ids that belonged to someone who has left. Their comments, activity, files and the notifications
-- they caused keep the id, so a new member must never get it: they'd inherit that history (and be
-- able to edit the comments). Ids still referenced by records but no longer a member are retired now.
CREATE TABLE retired_members (
  id         TEXT PRIMARY KEY,
  retired_at INTEGER NOT NULL
);

INSERT OR IGNORE INTO retired_members (id, retired_at)
SELECT DISTINCT ref, CAST(strftime('%s', 'now') AS INTEGER) * 1000
FROM (
  SELECT json_extract(data, '$.by') ref FROM comments
  UNION SELECT json_extract(data, '$.by') FROM activity
  UNION SELECT json_extract(data, '$.by') FROM files
  UNION SELECT json_extract(data, '$.by') FROM notifications
)
WHERE ref IS NOT NULL AND typeof(ref) = 'text' AND ref NOT IN (SELECT id FROM members);
