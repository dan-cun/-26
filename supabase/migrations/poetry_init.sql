CREATE TABLE IF NOT EXISTS poet_progress (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL,
  poet_id TEXT NOT NULL,
  activated_point_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, poet_id)
);

CREATE INDEX IF NOT EXISTS idx_poet_progress_user_poet ON poet_progress(user_id, poet_id);

CREATE TABLE IF NOT EXISTS poet_chat_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL,
  poet_id TEXT NOT NULL,
  point_id TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant', 'system')),
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_poet_chat_messages_lookup ON poet_chat_messages(user_id, poet_id, point_id, created_at DESC);

