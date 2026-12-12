-- Banner/轮播图
CREATE TABLE IF NOT EXISTS banners (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  image_url TEXT NOT NULL,
  title TEXT DEFAULT '',
  link_url TEXT DEFAULT '',
  sort INTEGER DEFAULT 0,
  enabled INTEGER DEFAULT 1,
  created_at INTEGER
);

-- 会员套餐
CREATE TABLE IF NOT EXISTS membership_plans (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  days INTEGER DEFAULT 365,  -- 0=永久
  price_cents INTEGER NOT NULL,
  description TEXT DEFAULT '',
  enabled INTEGER DEFAULT 1,
  sort INTEGER DEFAULT 0,
  created_at INTEGER
);

-- 用户表（前台注册）
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT UNIQUE NOT NULL,
  pass_hash TEXT NOT NULL,
  nickname TEXT DEFAULT '',
  membership_expires_at INTEGER DEFAULT 0,  -- 0=非会员, -1=永久
  created_at INTEGER
);

CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);

-- 用户会话
CREATE TABLE IF NOT EXISTS user_sessions (
  token TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);

-- 会员订单（扩展 orders 表逻辑，order_type 区分 post/membership）
ALTER TABLE orders ADD COLUMN order_type TEXT DEFAULT 'post';
ALTER TABLE orders ADD COLUMN user_id INTEGER DEFAULT NULL;
ALTER TABLE orders ADD COLUMN ip TEXT DEFAULT '';
ALTER TABLE orders ADD COLUMN country TEXT DEFAULT '';
ALTER TABLE orders ADD COLUMN ua TEXT DEFAULT '';
ALTER TABLE orders ADD COLUMN plan_id INTEGER DEFAULT NULL;

-- 文章阅读权限类型：free/paid/member/paid_or_member
ALTER TABLE posts ADD COLUMN access_type TEXT DEFAULT 'free';

-- IP 黑名单
CREATE TABLE IF NOT EXISTS ip_blacklist (
  ip TEXT PRIMARY KEY,
  reason TEXT DEFAULT '',
  created_at INTEGER
);

-- 下单限流记录
CREATE TABLE IF NOT EXISTS order_rate (
  ip TEXT NOT NULL,
  window_start INTEGER NOT NULL,
  count INTEGER DEFAULT 0,
  PRIMARY KEY (ip, window_start)
);

-- 索引
CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id);
CREATE INDEX IF NOT EXISTS idx_orders_ip ON orders(ip);
CREATE INDEX IF NOT EXISTS idx_orders_type ON orders(order_type);
CREATE INDEX IF NOT EXISTS idx_banners_sort ON banners(sort, id);
