-- 用户表
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    name VARCHAR(100) NOT NULL,
    role VARCHAR(20) DEFAULT 'student' CHECK (role IN ('student', 'teacher', 'admin')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 创建用户索引
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);

-- 课程表
CREATE TABLE IF NOT EXISTS courses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(200) NOT NULL,
    teacher_id UUID REFERENCES users(id),
    description TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_courses_teacher ON courses(teacher_id);

-- 电子书表
CREATE TABLE IF NOT EXISTS books (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    course_id UUID REFERENCES courses(id),
    uploader_id UUID REFERENCES users(id),
    title VARCHAR(300) NOT NULL,
    file_url VARCHAR(500) NOT NULL,
    file_type VARCHAR(10) CHECK (file_type IN ('pdf', 'epub', 'mobi')),
    file_size INTEGER,
    parsed_text TEXT,
    chapter_structure JSONB,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_books_course ON books(course_id);
CREATE INDEX IF NOT EXISTS idx_books_uploader ON books(uploader_id);
CREATE INDEX IF NOT EXISTS idx_books_created ON books(created_at DESC);

-- 术语表
CREATE TABLE IF NOT EXISTS terms (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    book_id UUID REFERENCES books(id),
    term_text VARCHAR(100) NOT NULL,
    confidence FLOAT CHECK (confidence >= 0 AND confidence <= 1),
    position JSONB,
    is_highlighted BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- GIN全文索引用于术语搜索
-- 注意：Supabase环境通常预置了全文索引支持，但这里使用常规GIN索引或简单的tsvector索引
CREATE INDEX IF NOT EXISTS idx_terms_book ON terms(book_id);
CREATE INDEX IF NOT EXISTS idx_terms_confidence ON terms(confidence DESC);

-- 术语解释表
CREATE TABLE IF NOT EXISTS explanations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    term_id UUID REFERENCES terms(id),
    explanation_text TEXT,
    related_concepts JSONB,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_explanations_term ON explanations(term_id);

-- 学习记录表
CREATE TABLE IF NOT EXISTS study_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id),
    term_id UUID REFERENCES terms(id),
    action_type VARCHAR(20) CHECK (action_type IN ('view', 'hover', 'click', 'note')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_study_user ON study_records(user_id);
CREATE INDEX IF NOT EXISTS idx_study_term ON study_records(term_id);
CREATE INDEX IF NOT EXISTS idx_study_created ON study_records(created_at DESC);

-- RLS 策略 (Row Level Security)
ALTER TABLE books ENABLE ROW LEVEL SECURITY;
ALTER TABLE courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE terms ENABLE ROW LEVEL SECURITY;
ALTER TABLE explanations ENABLE ROW LEVEL SECURITY;
ALTER TABLE study_records ENABLE ROW LEVEL SECURITY;

-- 简单的允许所有认证用户读取策略
CREATE POLICY "Public read access for authenticated users" ON courses FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY "Public read access for authenticated users" ON books FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY "Public read access for authenticated users" ON terms FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY "Public read access for authenticated users" ON explanations FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY "Users can manage their own records" ON study_records FOR ALL USING (auth.uid() = user_id);
