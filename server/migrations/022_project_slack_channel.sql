-- A Slack channel is linked to at most one project (server/sync/rules.js settleSlackChannel), so
-- the Slack bot always knows which project a channel means. Nothing set a project's Slack channel
-- before this, so any value already there was written by hand and is dropped rather than let two
-- of them stop the index being made.
UPDATE projects SET data = json_remove(data, '$.slackChannel') WHERE json_extract(data, '$.slackChannel') IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS projects_slack_channel ON projects(json_extract(data, '$.slackChannel'))
  WHERE json_extract(data, '$.slackChannel') IS NOT NULL;
