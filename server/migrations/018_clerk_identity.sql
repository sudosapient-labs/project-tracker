-- Sign-in through Clerk (server/lib/clerk.js). A person's Clerk user, linked the first time they
-- sign in with Clerk; and the Clerk session an app session was opened from, so ending that Clerk
-- session can end it.
ALTER TABLE users ADD COLUMN clerk_user_id TEXT;
CREATE UNIQUE INDEX users_clerk ON users(clerk_user_id) WHERE clerk_user_id IS NOT NULL;
ALTER TABLE sessions ADD COLUMN clerk_session_id TEXT;
CREATE INDEX sessions_clerk ON sessions(clerk_session_id) WHERE clerk_session_id IS NOT NULL;
