ALTER TABLE media ADD COLUMN hash TEXT DEFAULT '';
CREATE INDEX IF NOT EXISTS idx_media_hash ON media(hash);
