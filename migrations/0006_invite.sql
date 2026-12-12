CREATE TABLE IF NOT EXISTS invite_codes (
  code TEXT PRIMARY KEY,
  max_uses INTEGER DEFAULT 1,
  used INTEGER DEFAULT 0,
  note TEXT DEFAULT '',
  expires_at INTEGER DEFAULT 0,
  created_at INTEGER,
  owner_id INTEGER DEFAULT NULL,
  used_by INTEGER DEFAULT NULL,
  used_at INTEGER DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_invite_owner ON invite_codes(owner_id);
ALTER TABLE users ADD COLUMN invite_code TEXT DEFAULT '';
