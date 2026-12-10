-- A Slack channel is linked to at most one project (server/sync/rules.js settleSlackChannel), so
-- the Slack bot always knows which project a channel means.
CREATE UNIQUE INDEX IF NOT EXISTS projects_slack_channel ON projects(json_extract(data, '$.slackChannel'))
  WHERE json_extract(data, '$.slackChannel') IS NOT NULL;
