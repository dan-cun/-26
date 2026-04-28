## 1. 架构设计

```mermaid
graph TD
    A[用户浏览器] --> B[React前端应用]
    B --> C[Node.js后端API]
    C --> D[Supabase数据库]
    C --> E[智谱AI API]
    C --> F[OSS对象存储]
    
    subgraph "前端层"
        B
    end
    
    subgraph "后端服务层"
        C
    end
    
    subgraph "数据层"
        D
    end
    
    subgraph "外部服务"
        E
        F
    end
```

## 2. 技术栈描述

* **前端**: React\@18 + TypeScript\@5 + Tailwind CSS\@3 + Vite

* **初始化工具**: vite-init

* **后端**: Node.js\@18 + Express\@4 + TypeScript

* **数据库**: Supabase (PostgreSQL\@15)

* **文件存储**: OSS对象存储（阿里云/腾讯云）

* **AI服务**: 智谱AI官方API

## 3. 路由定义

| 路由              | 用途             |
| --------------- | -------------- |
| /               | 首页，显示课程列表和用户入口 |
| /login          | 登录页面           |
| /register       | 注册页面           |
| /upload         | 电子书上传页面        |
| /reader/:bookId | 电子书阅读学习页面      |
| /term/:termId   | 术语详情解释页面       |
| /profile        | 个人中心页面         |
| /experiments    | 实验模块预留页面       |
| /poetry         | 诗歌环游模块预留页面     |

## 4. API定义

### 4.1 用户认证API

**用户注册**

```
POST /api/auth/register
```

请求参数：

| 参数名      | 类型     | 必需 | 描述                 |
| -------- | ------ | -- | ------------------ |
| email    | string | 是  | 用户邮箱               |
| password | string | 是  | 密码（加密后）            |
| name     | string | 是  | 用户姓名               |
| role     | string | 否  | 角色：student/teacher |

响应示例：

```json
{
  "success": true,
  "data": {
    "userId": "uuid",
    "token": "jwt_token"
  }
}
```

**用户登录**

```
POST /api/auth/login
```

### 4.2 电子书管理API

**上传电子书**

```
POST /api/books/upload
```

请求参数：

| 参数名      | 类型     | 必需 | 描述              |
| -------- | ------ | -- | --------------- |
| file     | File   | 是  | PDF/EPUB/MOBI文件 |
| courseId | string | 是  | 所属课程ID          |

**获取电子书列表**

```
GET /api/books
```

**获取电子书详情**

```
GET /api/books/:bookId
```

### 4.3 术语提取API

**提取专业术语**

```
POST /api/terms/extract
```

请求参数：

| 参数名    | 类型     | 必需 | 描述        |
| ------ | ------ | -- | --------- |
| bookId | string | 是  | 电子书ID     |
| text   | string | 是  | 需要分析的文本内容 |

响应示例：

```json
{
  "success": true,
  "data": {
    "terms": [
      {
        "term": "机器学习",
        "confidence": 0.95,
        "position": { "start": 120, "end": 124 },
        "explanation": "机器学习是人工智能的一个子领域..."
      }
    ]
  }
}
```

**获取术语解释**

```
GET /api/terms/:termId/explanation
```

## 5. 服务器架构图

```mermaid
graph TD
    A[客户端请求] --> B[Express路由层]
    B --> C[中间件层]
    C --> D[控制器层]
    D --> E[服务层]
    E --> F[数据访问层]
    F --> G[(Supabase数据库)]
    E --> H[智谱AI API]
    E --> I[OSS对象存储]
    
    subgraph "Express服务器"
        B
        C
        D
        E
        F
    end
```

## 6. 数据模型

### 6.1 实体关系图

```mermaid
erDiagram
    USER ||--o{ BOOK : uploads
    USER ||--o{ COURSE : creates
    COURSE ||--o{ BOOK : contains
    BOOK ||--o{ TERM : contains
    TERM ||--o{ EXPLANATION : has
    USER ||--o{ STUDY_RECORD : creates
    
    USER {
        UUID id PK
        STRING email UK
        STRING password_hash
        STRING name
        STRING role
        TIMESTAMP created_at
        TIMESTAMP updated_at
    }
    
    COURSE {
        UUID id PK
        STRING name
        UUID teacher_id FK
        STRING description
        TIMESTAMP created_at
    }
    
    BOOK {
        UUID id PK
        UUID course_id FK
        UUID uploader_id FK
        STRING title
        STRING file_url
        STRING file_type
        INTEGER file_size
        TEXT parsed_text
        JSON chapter_structure
        TIMESTAMP created_at
    }
    
    TERM {
        UUID id PK
        UUID book_id FK
        STRING term_text
        FLOAT confidence
        JSON position
        BOOLEAN is_highlighted
        TIMESTAMP created_at
    }
    
    EXPLANATION {
        UUID id PK
        UUID term_id FK
        TEXT explanation_text
        JSON related_concepts
        TIMESTAMP created_at
    }
    
    STUDY_RECORD {
        UUID id PK
        UUID user_id FK
        UUID term_id FK
        STRING action_type
        TIMESTAMP created_at
    }
```

### 6.2 数据定义语言

**用户表**

```sql
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    name VARCHAR(100) NOT NULL,
    role VARCHAR(20) DEFAULT 'student' CHECK (role IN ('student', 'teacher', 'admin')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 创建索引
CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_role ON users(role);
```

**课程表**

```sql
CREATE TABLE courses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(200) NOT NULL,
    teacher_id UUID REFERENCES users(id),
    description TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_courses_teacher ON courses(teacher_id);
```

**电子书表**

```sql
CREATE TABLE books (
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

CREATE INDEX idx_books_course ON books(course_id);
CREATE INDEX idx_books_uploader ON books(uploader_id);
CREATE INDEX idx_books_created ON books(created_at DESC);
```

**术语表**

```sql
CREATE TABLE terms (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    book_id UUID REFERENCES books(id),
    term_text VARCHAR(100) NOT NULL,
    confidence FLOAT CHECK (confidence >= 0 AND confidence <= 1),
    position JSONB,
    is_highlighted BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- GIN全文索引用于术语搜索
CREATE INDEX idx_terms_text_gin ON terms USING GIN(to_tsvector('chinese', term_text));
CREATE INDEX idx_terms_book ON terms(book_id);
CREATE INDEX idx_terms_confidence ON terms(confidence DESC);
```

**术语解释表**

```sql
CREATE TABLE explanations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    term_id UUID REFERENCES terms(id),
    explanation_text TEXT,
    related_concepts JSONB,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_explanations_term ON explanations(term_id);
```

**学习记录表**

```sql
CREATE TABLE study_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id),
    term_id UUID REFERENCES terms(id),
    action_type VARCHAR(20) CHECK (action_type IN ('view', 'hover', 'click', 'note')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_study_user ON study_records(user_id);
CREATE INDEX idx_study_term ON study_records(term_id);
CREATE INDEX idx_study_created ON study_records(created_at DESC);
```

### 6.3 Supabase权限配置

```sql
-- 匿名用户权限
GRANT SELECT ON courses TO anon;
GRANT SELECT ON books TO anon;

-- 认证用户权限
GRANT ALL PRIVILEGES ON books TO authenticated;
GRANT ALL PRIVILEGES ON terms TO authenticated;
GRANT ALL PRIVILEGES ON explanations TO authenticated;
GRANT ALL PRIVILEGES ON study_records TO authenticated;

-- RLS策略示例
ALTER TABLE books ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can view their own books" ON books
    FOR SELECT USING (auth.uid() = uploader_id);
```

