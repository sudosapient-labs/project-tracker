-- Creating and deleting tasks read every task in the workspace, once per task and inside the write
-- transaction, so a bulk delete stopped the server for everyone (see deleteTasksCascade in
-- sync/rules.js and topOrder in repo.js).
-- Tasks that wait on others, with the list itself, so finding who waits on a deleted task reads only
-- these. A query uses it only if it repeats the WHERE below as it is.
CREATE INDEX IF NOT EXISTS tasks_deps ON tasks(json_extract(data, '$.deps')) 
  WHERE json_type(data, '$.deps') = 'array' AND json_extract(data, '$.deps') != '[]';
-- The highest manual order, which each new task goes after.
CREATE INDEX IF NOT EXISTS tasks_order ON tasks(json_extract(data, '$.order'));
