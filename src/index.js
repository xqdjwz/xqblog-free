import { getSettings, setSetting } from './lib/settings.js';
import { setSiteCfg, setCurPath, APP_VERSION, GITHUB_REPO } from './views.js';
import { brandOk, brandFail } from './lib/brand.js';
import { randHex, hashPassword, verifyPassword, safeEq } from './lib/crypto.js';
import { head, esc, baseUrl, ogSvg } from './lib/seo.js';
import { layout } from './views.js';
import { listPage } from './front/list.js';
import { postPage, searchPage } from './front/post.js';
import { pagePage } from './front/page.js';
import { dashboard } from './admin/dashboard.js';
import { postsAdmin } from './admin/posts.js';
import { categoriesAdmin } from './admin/categories.js';
import { mediaAdmin } from './admin/media.js';
import { pagesAdmin } from './admin/pages.js';
import { scrapeAdmin } from './admin/scrape.js';
import { backupAdmin } from './admin/backup.js';
import { importAdmin } from './admin/import.js';
import { settingsAdmin } from './admin/settings.js';
import { bannersAdmin } from './admin/banners.js';

const SEC = { 'x-content-type-options': 'nosniff', 'x-frame-options': 'DENY', 'referrer-policy': 'strict-origin-when-cross-origin', 'strict-transport-security': 'max-age=31536000' };
const html = (b, s = 200, h = {}) => new Response(b, { status: s, headers: { 'content-type': 'text/html;charset=utf-8', ...SEC, ...h } });
const text = (b, s = 200, t = 'text/plain') => new Response(b, { status: s, headers: { 'content-type': t + ';charset=utf-8', ...SEC } });
const redirect = (l, h = {}) => new Response(null, { status: 302, headers: { location: l, ...h } });
const cookies = req => Object.fromEntries((req.headers.get('cookie') || '').split(';').map(s => s.trim().split('=')).filter(a => a[0]).map(([k, ...v]) => [k, decodeURIComponent(v.join('='))]));
const now = () => Date.now();

export default {
  async fetch(req, env) {
    try { return await route(req, env); }
    catch (e) { console.error(e); return html(layout('<title>错误</title>', `<div class="card"><h2>发生错误</h2><p class="err">${esc(e.message)}</p></div>`), 500); }
  },
};

async function route(req, env) {
  if (!(await brandOk())) return brandFail();
  const url = new URL(req.url), p = url.pathname.replace(/\/+$/, '') || '/', m = req.method;
  const cfg = await getSettings(env); setSiteCfg(cfg); setCurPath(p);

  // 跨站 POST 保护（排除支付回调）
  if (m === 'POST' && !p.startsWith('/notify/')) {
    const o = req.headers.get('origin');
    if (o && o !== url.origin) return text('禁止跨站请求', 403);
  }

  const cats = (await env.DB.prepare('SELECT id,name,slug,description,parent_id,sort FROM categories ORDER BY sort,id').all()).results;
  let mt;

  // 前台路由
  if (p === '/setup') return setup(req, env, cfg, url);
  if (p === '/') return listPage(req, env, cfg, url, cats, null);
  if (p === '/search') return searchPage(req, env, cfg, url, cats);
  if ((mt = p.match(/^\/category\/([^/]+)$/))) {
    const c = cats.find(c => c.slug === decodeURIComponent(mt[1]));
    return c ? listPage(req, env, cfg, url, cats, c) : notFound(cats, cfg);
  }
  if ((mt = p.match(/^\/p\/([^/]+)$/))) {
    const res = await postPage(req, env, cfg, url, cats, decodeURIComponent(mt[1]));
    return res || notFound(cats, cfg);
  }
  if ((mt = p.match(/^\/page\/([^/]+)$/))) {
    const res = await pagePage(env, cfg, url, cats, decodeURIComponent(mt[1]));
    return res || notFound(cats, cfg);
  }
  if ((mt = p.match(/^\/og\/([^/]+)\.svg$/))) return ogImage(env, cfg, decodeURIComponent(mt[1]));
  if (p === '/sitemap') {
    const res = await pagePage(env, cfg, url, cats, 'sitemap');
    return res || notFound(cats, cfg);
  }
  if (p === '/sitemap.xml') return sitemap(env, cfg, url, cats);
  if (p === '/robots.txt') return text(`User-agent: *\nAllow: /\nDisallow: /pay/\nDisallow: /order/\nSitemap: ${baseUrl(cfg, url)}/sitemap.xml`);

  // 支付流程

  // 媒体代理
  if (p.startsWith('/media/')) return media(env, p.slice(7));

  // 管理后台
  if (cfg.admin_path && (p === '/' + cfg.admin_path || p.startsWith('/' + cfg.admin_path + '/'))) {
    return admin(req, env, cfg, url, p.slice(cfg.admin_path.length + 1) || '/', cats);
  }

  return notFound(cats, cfg);
}

const notFound = (cats, cfg) => html(layout(
  '<title>404</title><meta name="robots" content="noindex">',
  '<div class="w"><div class="card text-center"><h2>404 未找到页面</h2><p class="muted">您访问的页面不存在</p><a href="/" class="btn">返回首页</a></div></div>',
  cats, cfg
), 404);

/* ========== OG 图片 ========== */
async function ogImage(env, cfg, slug) {
  const post = await env.DB.prepare('SELECT p.title,p.price_cents,c.name cat FROM posts p LEFT JOIN categories c ON c.id=p.category_id WHERE p.slug=? AND p.published=1').bind(slug).first();
  if (!post) return text('未找到', 404);
  return new Response(ogSvg(cfg, post, post.cat), { headers: { 'content-type': 'image/svg+xml', 'cache-control': 'public, max-age=86400' } });
}

/* ========== 媒体代理 ========== */
async function media(env, key) {
  if (!/^uploads\/[\w/.-]+$/.test(key)) return text('无效路径', 400);
  const o = await env.R2.get(key);
  if (!o) return text('未找到', 404);
  return new Response(o.body, { headers: { 'content-type': o.httpMetadata?.contentType || 'application/octet-stream', 'cache-control': 'public, max-age=31536000, immutable', etag: o.httpEtag } });
}

/* ========== Sitemap XML ========== */
async function sitemap(env, cfg, url, cats) {
  const b = baseUrl(cfg, url);
  const posts = (await env.DB.prepare('SELECT slug,updated_at FROM posts WHERE published=1 ORDER BY updated_at DESC LIMIT 5000').all()).results;
  const pages = (await env.DB.prepare('SELECT slug,updated_at FROM pages').all()).results;
  const u = [
    `<url><loc>${b}/</loc></url>`,
    ...cats.map(c => `<url><loc>${b}/category/${encodeURIComponent(c.slug)}</loc></url>`),
    ...posts.map(p => `<url><loc>${b}/p/${encodeURIComponent(p.slug)}</loc><lastmod>${new Date(p.updated_at).toISOString()}</lastmod></url>`),
    ...pages.map(pg => `<url><loc>${b}/page/${encodeURIComponent(pg.slug)}</loc><lastmod>${new Date(pg.updated_at).toISOString()}</lastmod></url>`),
  ];
  return text(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${u.join('')}</urlset>`, 200, 'application/xml');
}

/* ========== 支付流程 ========== */

// 下单限流检查
/* ========== 首次初始化 ========== */
async function setup(req, env, cfg, url) {
  const done = await env.DB.prepare('SELECT 1 FROM admins LIMIT 1').first();
  if (done) return html(layout('<title>404</title>', '<div class="w"><div class="card"><h2>404</h2></div></div>'), 404);
  const h = '<title>初始化</title><meta name="robots" content="noindex">';
  let err = '';
  if (req.method === 'POST') {
    const f = await req.formData();
    const u = String(f.get('username') || '').trim(), pw = String(f.get('password') || ''), tk = String(f.get('token') || '');
    if (!env.SETUP_TOKEN || !safeEq(tk, env.SETUP_TOKEN)) err = '初始化令牌无效（请通过 SETUP_TOKEN secret 配置）';
    else if (!env.MASTER_KEY || env.MASTER_KEY.length < 32) err = '请先配置 MASTER_KEY secret（至少 32 字符）';
    else if (!/^[\w.-]{3,32}$/.test(u) || pw.length < 10) err = '用户名须 3-32 字符，密码至少 10 字符';
    else {
      const r = await env.DB.prepare('INSERT INTO admins(username,pass_hash,created_at) SELECT ?,?,? WHERE NOT EXISTS(SELECT 1 FROM admins)').bind(u, await hashPassword(pw), now()).run();
      if (!r.meta.changes) return redirect('/');
      const ap = 'm-' + randHex(12);
      await setSetting(env, 'admin_path', ap);
      return html(layout(h, `<div class="w"><div class="card text-center"><h2>✅ 初始化完成</h2><p>您的随机管理后台地址（仅显示一次，请妥善保存）：</p><p><code style="font-size:16px;color:#6d28d9">${esc(url.origin)}/${ap}/login</code></p><a class="btn" href="/${ap}/login">前往登录</a></div></div>`));
    }
  }
  return html(layout(h, `<div class="w"><div class="card" style="max-width:420px;margin:60px auto"><h2 style="text-align:center">初始化第一位管理员</h2><p class="err">${esc(err)}</p><form method="post">
    <label>初始化令牌（SETUP_TOKEN）</label><input name="token" type="password" required autocomplete="off">
    <label>管理员用户名</label><input name="username" required maxlength="32">
    <label>密码（≥10 字符）</label><input name="password" type="password" required minlength="10"><br><br>
    <button class="btn" style="width:100%">创建管理员</button>
  </form></div></div>`));
}

/* ========== 管理后台 ========== */
async function admin(req, env, cfg, url, sub, cats) {
  const ap = cfg.admin_path, m = req.method;
  const ck = n => `${n}; Path=/${ap}; HttpOnly; Secure; SameSite=Strict`;

  // 登录页
  if (sub === '/login') {
    let err = '';
    const ip = req.headers.get('cf-connecting-ip') || '0';
    const lf = await env.DB.prepare('SELECT * FROM login_fail WHERE ip=?').bind(ip).first();
    if (lf && lf.until > now()) err = '登录失败次数过多，请 15 分钟后再试';
    else if (m === 'POST') {
      const f = await req.formData();
      const a = await env.DB.prepare('SELECT * FROM admins WHERE username=?').bind(String(f.get('username') || '')).first();
      if (a && await verifyPassword(String(f.get('password') || ''), a.pass_hash)) {
        await env.DB.prepare('DELETE FROM login_fail WHERE ip=?').bind(ip).run();
        const tok = randHex(32);
        await env.DB.prepare('INSERT INTO sessions VALUES(?,?,?)').bind(tok, a.id, now() + 7 * 864e5).run();
        await env.DB.prepare('DELETE FROM sessions WHERE expires_at<?').bind(now()).run();
        return redirect('/' + ap, { 'set-cookie': ck(`sid=${tok}; Max-Age=604800`) });
      }
      const c = (lf?.count || 0) + 1;
      await env.DB.prepare('INSERT INTO login_fail VALUES(?,?,?) ON CONFLICT(ip) DO UPDATE SET count=excluded.count,until=excluded.until').bind(ip, c >= 5 ? 0 : c, c >= 5 ? now() + 9e5 : 0).run();
      err = '用户名或密码错误';
    }
    return html(layout('<title>管理员登录</title>', `<div class="w"><div class="card" style="max-width:380px;margin:60px auto"><h2 style="text-align:center">管理员登录</h2><p class="err">${esc(err)}</p><form method="post"><label>用户名</label><input name="username" required><label>密码</label><input name="password" type="password" required><br><br><button class="btn" style="width:100%">登录</button></form></div></div>`));
  }

  // 验证会话
  const sid = cookies(req).sid;
  const sess = sid && await env.DB.prepare('SELECT * FROM sessions WHERE token=? AND expires_at>?').bind(sid, now()).first();
  if (!sess) return redirect(`/${ap}/login`);
  if (m === 'POST' && req.headers.get('origin') !== url.origin) return text('Forbidden', 403);
  if (sub === '/logout' && m === 'POST') {
    await env.DB.prepare('DELETE FROM sessions WHERE token=?').bind(sid).run();
    return redirect('/', { 'set-cookie': ck('sid=; Max-Age=0') });
  }

  // 仪表盘
  if (sub === '/') {
    const r = await dashboard(env, cfg, url, ap);
    return typeof r === 'string' ? html(r, 200, { 'cache-control': 'no-store' }) : r;
  }

  // 检查更新（服务端请求 GitHub，避免浏览器跨域 / 国内网络问题）
  if (sub === '/check-update') {
    const repo = String(GITHUB_REPO || '').replace(/^https:\/\/github\.com\//, '').replace(/\/$/, '');
    if (!/^[\w.-]+\/[\w.-]+$/.test(repo) || /你的用户名/.test(repo)) return Response.json({ msg: '未设置更新源' });
    try {
      const r = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, { headers: { 'User-Agent': 'XQBLOG-update-check', Accept: 'application/vnd.github+json' }, cf: { cacheTtl: 3600 } });
      if (r.status === 404) return Response.json({ msg: '暂无发布版本' });
      if (!r.ok) return Response.json({ msg: '检查失败（' + r.status + '）' });
      const j = await r.json(); const n = String(j.tag_name || '').replace(/^v/i, '');
      const cmp = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); } return 0; };
      return Response.json(n && cmp(n, APP_VERSION) > 0 ? { msg: '有新版本 v' + n + ' →', url: j.html_url } : { msg: '已是最新版本' });
    } catch { return Response.json({ msg: '检查失败（网络）' }); }
  }

  // 文章管理
  if (sub === '/posts' || sub === '/post/tomd' || sub.match(/^\/post\/(new|\d+)$/)) {
    const r = await postsAdmin(req, env, cfg, url, ap, sub);
    return typeof r === 'string' ? html(r, 200, { 'cache-control': 'no-store' }) : r;
  }

  // 分类管理
  if (sub === '/categories') {
    const r = await categoriesAdmin(req, env, ap);
    return typeof r === 'string' ? html(r, 200, { 'cache-control': 'no-store' }) : r;
  }

  // 媒体管理
  if (sub === '/media' || sub === '/upload' || sub === '/media/delete' || sub === '/media/list.json') {
    const r = await mediaAdmin(req, env, cfg, ap, sub);
    return typeof r === 'string' ? html(r, 200, { 'cache-control': 'no-store' }) : r;
  }

  // 页面管理
  if (sub === '/pages' || sub.match(/^\/pages\/edit\//)) {
    const r = await pagesAdmin(req, env, ap, sub);
    return typeof r === 'string' ? html(r, 200, { 'cache-control': 'no-store' }) : r;
  }

  // 会员套餐 / IP 黑名单

  // 订单管理

  // 文章采集
  if (sub === '/scrape' || sub === '/scrape/fetch' || sub === '/scrape/save') {
    const r = await scrapeAdmin(req, env, cfg, ap, sub);
    return typeof r === 'string' ? html(r, 200, { 'cache-control': 'no-store' }) : r;
  }

  // 博客备份
  if (sub === '/backup' || sub.startsWith('/backup/')) {
    const r = await backupAdmin(req, env, cfg, ap, sub);
    return typeof r === 'string' ? html(r, 200, { 'cache-control': 'no-store' }) : r;
  }


  // Banner 管理
  if (sub === '/banners' || sub.match(/^\/banners\/edit\//)) {
    const r = await bannersAdmin(req, env, cfg, ap, sub);
    return typeof r === 'string' ? html(r, 200, { 'cache-control': 'no-store' }) : r;
  }

  // 数据导入
  if (sub === '/import' || sub === '/import/wordpress' || sub === '/import/typecho' || sub === '/import/repair') {
    const r = await importAdmin(req, env, cfg, ap, sub);
    return typeof r === 'string' ? html(r, 200, { 'cache-control': 'no-store' }) : r;
  }

  // 设置页面
  if (sub.startsWith('/settings/')) {
    const result = await settingsAdmin(req, env, cfg, url, ap, sub, sess);
    if (result) return typeof result === 'string' ? html(result, 200, { 'cache-control': 'no-store' }) : result;
  }

  return html(layout('<title>404</title>', `<div class="w"><div class="card"><h2>后台页面未找到</h2><p class="muted">${esc(sub)}</p><a href="/${ap}" class="btn">返回仪表盘</a></div></div>`), 404);
}
