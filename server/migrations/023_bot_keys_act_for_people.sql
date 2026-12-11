-- A bot key that may act for people (the Slack bot): with it, a request that names a person in the
-- Sudo-Acting-For header runs as that person, with their role and project access, never the bot's
-- (api/middleware.js). Only an Owner can make one, and it acts for people only while that Owner
-- still is one. Every key made before this acts as its bot only.
ALTER TABLE api_keys ADD COLUMN acts_for_people INTEGER NOT NULL DEFAULT 0;
