ALTER TABLE microcourse_jobs
ADD COLUMN IF NOT EXISTS transcript_meta JSONB NOT NULL DEFAULT '{}'::jsonb;
