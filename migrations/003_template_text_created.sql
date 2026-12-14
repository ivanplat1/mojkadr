ALTER TABLE template_text ADD COLUMN IF NOT EXISTS created_at timestamptz;
UPDATE template_text SET created_at = COALESCE(created_at, updated_at, now()) WHERE created_at IS NULL;
ALTER TABLE template_text ALTER COLUMN created_at SET DEFAULT now();
