CREATE TABLE IF NOT EXISTS learning_courses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_type TEXT NOT NULL CHECK (source_type IN ('book', 'microcourse')),
  source_id UUID NOT NULL,
  original_filename TEXT NOT NULL,
  normalized_title TEXT NOT NULL,
  grade TEXT,
  subject TEXT,
  chapter TEXT,
  date_text TEXT,
  knowledge_tags JSONB NOT NULL DEFAULT '[]'::jsonb,
  difficulty_factor NUMERIC(6,2) NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_learning_courses_source ON learning_courses(source_type, source_id);

CREATE TABLE IF NOT EXISTS qa_attempt_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  set_id UUID NOT NULL REFERENCES ai_question_sets(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL,
  source_type TEXT,
  source_id UUID,
  events JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_qa_attempt_events_set_user ON qa_attempt_events(set_id, user_id);

CREATE TABLE IF NOT EXISTS qa_analysis_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  set_id UUID NOT NULL REFERENCES ai_question_sets(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL,
  report_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_qa_analysis_reports_set_user ON qa_analysis_reports(set_id, user_id);

CREATE TABLE IF NOT EXISTS qa_data_warehouse_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_name TEXT NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

