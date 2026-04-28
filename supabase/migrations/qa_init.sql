CREATE TABLE IF NOT EXISTS ai_question_sets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL,
  source_type TEXT NOT NULL CHECK (source_type IN ('book', 'microcourse')),
  source_id UUID NOT NULL,
  title TEXT NOT NULL,
  extracted_knowledge JSONB NOT NULL DEFAULT '{}'::jsonb,
  total_score INT NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'generated' CHECK (status IN ('generated', 'submitted', 'graded', 'regraded')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ai_question_sets_user ON ai_question_sets(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ai_question_sets_source ON ai_question_sets(source_type, source_id);

CREATE TABLE IF NOT EXISTS ai_questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  set_id UUID NOT NULL REFERENCES ai_question_sets(id) ON DELETE CASCADE,
  sort_order INT NOT NULL,
  question_type TEXT NOT NULL CHECK (question_type IN ('single', 'multiple', 'blank', 'short', 'calculation', 'code')),
  difficulty INT NOT NULL CHECK (difficulty BETWEEN 1 AND 5),
  stem TEXT NOT NULL,
  options JSONB,
  correct_answer JSONB,
  rubric JSONB,
  score INT NOT NULL DEFAULT 0,
  expected_seconds INT NOT NULL DEFAULT 60,
  tags JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ai_questions_set ON ai_questions(set_id, sort_order);

CREATE TABLE IF NOT EXISTS ai_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  set_id UUID NOT NULL REFERENCES ai_question_sets(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL,
  question_id UUID NOT NULL REFERENCES ai_questions(id) ON DELETE CASCADE,
  answer_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_objective BOOLEAN NOT NULL DEFAULT FALSE,
  score NUMERIC(6,2) NOT NULL DEFAULT 0,
  feedback TEXT,
  suggestions TEXT,
  reference_answer TEXT,
  grading_meta JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_final BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ai_attempts_set_user ON ai_attempts(set_id, user_id);
CREATE INDEX IF NOT EXISTS idx_ai_attempts_question ON ai_attempts(question_id);

CREATE TABLE IF NOT EXISTS ai_regrades (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  attempt_id UUID NOT NULL REFERENCES ai_attempts(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL,
  appeal_text TEXT NOT NULL,
  previous_score NUMERIC(6,2) NOT NULL,
  final_score NUMERIC(6,2) NOT NULL,
  reason TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ai_regrades_attempt ON ai_regrades(attempt_id, created_at DESC);

CREATE TABLE IF NOT EXISTS learning_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL UNIQUE,
  mastery_by_tag JSONB NOT NULL DEFAULT '{}'::jsonb,
  total_answered INT NOT NULL DEFAULT 0,
  avg_score NUMERIC(6,2) NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

