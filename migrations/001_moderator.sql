CREATE TABLE IF NOT EXISTS template_text (
  slug text PRIMARY KEY,
  title text,
  summary text,
  shots jsonb NOT NULL DEFAULT '[]'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS template_image (
  path text PRIMARY KEY,
  prompt text,
  bytes bytea,
  mime text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS generation_event (
  job_id text NOT NULL,
  shot_id text NOT NULL,
  template_slug text NOT NULL,
  user_id text,
  email text,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (job_id, shot_id)
);

CREATE INDEX IF NOT EXISTS generation_event_slug_idx ON generation_event (template_slug);

CREATE TABLE IF NOT EXISTS moderator_session (
  token_hash text PRIMARY KEY,
  expires_at timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS moderator_guard (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  failures integer NOT NULL DEFAULT 0,
  locked_until timestamptz
);

INSERT INTO moderator_guard (id) VALUES (true) ON CONFLICT DO NOTHING;
