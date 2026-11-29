-- Update this lesson: kestrel checks the web for what changed on a lesson's topic and proposes an updated lesson, each
-- change with the pages that say so. One row per lesson at most: the update at work, its proposal waiting for me, or
-- why it failed. base: the lesson's body it was made from (JSON), so Approve writes only over the lesson it read;
-- proposal: what it found (JSON: the verdict, the changes, the pages read, the new body).
CREATE TABLE lesson_updates (
  id TEXT PRIMARY KEY,
  lesson TEXT NOT NULL UNIQUE REFERENCES lessons (id) ON DELETE CASCADE,
  state TEXT NOT NULL CHECK (state IN ('running', 'ready', 'failed')),
  step TEXT NOT NULL DEFAULT '',
  started TEXT NOT NULL,
  finished TEXT,
  base TEXT NOT NULL,
  proposal TEXT,
  error TEXT NOT NULL DEFAULT ''
) STRICT;
-- Every approved update and every restore keeps the body it replaced, so any earlier version can come back. reason:
-- what replaced it; note: what that update changed, in a line.
CREATE TABLE lesson_versions (
  id TEXT PRIMARY KEY,
  lesson TEXT NOT NULL REFERENCES lessons (id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  saved_at TEXT NOT NULL,
  reason TEXT NOT NULL CHECK (reason IN ('update', 'restore')),
  note TEXT NOT NULL DEFAULT ''
) STRICT;
CREATE INDEX lesson_versions_lesson ON lesson_versions (lesson, saved_at);
