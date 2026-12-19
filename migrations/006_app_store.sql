CREATE TABLE IF NOT EXISTS app_store (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  payload jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
