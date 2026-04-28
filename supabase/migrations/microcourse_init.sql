CREATE TABLE IF NOT EXISTS microcourse_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT,
  file_url TEXT,
  file_type TEXT,
  file_size BIGINT,
  file_hash TEXT,
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'uploading', 'extracting_audio', 'transcribing', 'analyzing', 'generating_graph', 'succeeded', 'failed')),
  progress INT NOT NULL DEFAULT 0 CHECK (progress >= 0 AND progress <= 100),
  error_message TEXT,
  transcript TEXT,
  graph_json JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_microcourse_jobs_created_at ON microcourse_jobs(created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_microcourse_jobs_file_hash ON microcourse_jobs(file_hash);
CREATE INDEX IF NOT EXISTS idx_microcourse_jobs_status ON microcourse_jobs(status);

