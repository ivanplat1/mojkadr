CREATE TABLE IF NOT EXISTS template_image_candidate (
  id text PRIMARY KEY,
  path text NOT NULL,
  prompt text,
  bytes bytea NOT NULL,
  mime text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS template_image_candidate_path_idx
  ON template_image_candidate (path, created_at DESC);
