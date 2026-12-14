CREATE TABLE IF NOT EXISTS moderator_avatar (
  id text PRIMARY KEY,
  label text NOT NULL DEFAULT '',
  bytes bytea NOT NULL,
  mime text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS moderator_avatar_created_idx
  ON moderator_avatar (created_at DESC);
