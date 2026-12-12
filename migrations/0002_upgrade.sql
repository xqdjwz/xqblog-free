-- 分类添加父分类支持
ALTER TABLE categories ADD COLUMN parent_id INTEGER DEFAULT NULL;

-- 文章添加新字段
ALTER TABLE posts ADD COLUMN views INTEGER DEFAULT 0;
ALTER TABLE posts ADD COLUMN pinned INTEGER DEFAULT 0;
ALTER TABLE posts ADD COLUMN tags TEXT DEFAULT '';

-- 单页表
CREATE TABLE IF NOT EXISTS pages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  content TEXT DEFAULT '',
  created_at INTEGER,
  updated_at INTEGER
);

-- 访问统计表（按日期+文章聚合）
CREATE TABLE IF NOT EXISTS page_views (
  date TEXT NOT NULL,
  post_id INTEGER NOT NULL,
  count INTEGER DEFAULT 0,
  PRIMARY KEY (date, post_id)
);

-- 站点总统计
CREATE TABLE IF NOT EXISTS site_stats (
  key TEXT PRIMARY KEY,
  value INTEGER DEFAULT 0
);

-- 媒体库
CREATE TABLE IF NOT EXISTS media (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  key TEXT NOT NULL,
  url TEXT NOT NULL,
  name TEXT NOT NULL,
  size INTEGER DEFAULT 0,
  width INTEGER DEFAULT 0,
  height INTEGER DEFAULT 0,
  created_at INTEGER
);

-- 创建索引
CREATE INDEX IF NOT EXISTS idx_posts_pinned ON posts(pinned DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_page_views_date ON page_views(date);
CREATE INDEX IF NOT EXISTS idx_media_created ON media(created_at DESC);

-- 初始化单页默认内容
INSERT OR IGNORE INTO pages (slug, title, content, created_at, updated_at) VALUES 
('about', '关于我们', '<p>这是一个基于 Cloudflare Workers 的知识付费博客平台。</p><p>我们致力于提供高质量的内容，帮助读者学习和成长。</p>', strftime('%s', 'now') * 1000, strftime('%s', 'now') * 1000),
('privacy', '隐私政策', '<p>我们重视您的隐私。本站仅收集必要的订单和访问信息，不会将您的个人信息分享给第三方。</p><p>Cookie 使用：本站使用 Cookie 来保存登录状态和已购内容访问权限。</p>', strftime('%s', 'now') * 1000, strftime('%s', 'now') * 1000),
('contact', '联系我们', '<p>如有任何问题或建议，欢迎通过以下方式联系我们：</p><p>邮箱：请在后台「站点配置」设置联系邮箱</p>', strftime('%s', 'now') * 1000, strftime('%s', 'now') * 1000),
('disclaimer', '免责声明', '<p>本站提供的所有内容仅供学习和参考，不构成任何投资、法律、医疗等专业建议。</p><p>用户应对使用本站内容产生的一切后果自行承担责任。</p>', strftime('%s', 'now') * 1000, strftime('%s', 'now') * 1000),
('refund', '退款政策', '<p><strong>虚拟内容商品特殊性</strong></p><p>本站销售的文章为虚拟数字内容商品，一经购买并成功查看，原则上不支持退款。</p><p><strong>例外情况</strong></p><ul><li>支付成功但未获得访问权限：请联系客服并提供订单号，我们将在核实后 3 个工作日内处理退款</li><li>重复支付：如因操作失误导致同一文章多次付款，请提供订单号联系客服，我们将退还多余款项</li><li>技术故障：如因本站技术问题导致无法正常阅读已购内容，请及时联系客服</li></ul><p>退款申请请通过「联系我们」页面提供的方式提交，并附上订单号和详细说明。</p>', strftime('%s', 'now') * 1000, strftime('%s', 'now') * 1000),
('sitemap', '站点地图', '', strftime('%s', 'now') * 1000, strftime('%s', 'now') * 1000);

-- 初始化站点统计
INSERT OR IGNORE INTO site_stats (key, value) VALUES ('total_views', 0);
