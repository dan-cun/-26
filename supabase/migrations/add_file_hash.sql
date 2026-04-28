ALTER TABLE books
ADD COLUMN IF NOT EXISTS file_hash TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_books_file_hash ON books(file_hash);

