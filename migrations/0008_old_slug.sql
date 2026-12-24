ALTER TABLE posts ADD COLUMN old_slug TEXT DEFAULT '';
CREATE INDEX IF NOT EXISTS idx_posts_old_slug ON posts(old_slug);
