CREATE TABLE IF NOT EXISTS custom_template (
  slug text PRIMARY KEY,
  title text NOT NULL,
  summary text NOT NULL,
  kind text NOT NULL,
  audience text NOT NULL,
  gender text,
  trend boolean NOT NULL DEFAULT false,
  shots jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS custom_template_created_idx
  ON custom_template (created_at DESC);
