-- A bot's key now stops working when the admin who made it is removed or stops being an Owner or
-- Admin (rules.js, revokeBotKeysMadeBy). Revoke the keys already in that state: made by someone since
-- removed (created_by went NULL) or who is no longer an Owner or Admin.
DELETE FROM api_keys
WHERE user_id IN (SELECT id FROM users WHERE kind = 'bot')
  AND (
    created_by IS NULL
    OR created_by NOT IN (SELECT id FROM members WHERE json_extract(data, '$.role') IN ('Owner', 'Admin'))
  );
