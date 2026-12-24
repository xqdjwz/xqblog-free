import { marked } from 'marked';
import { head, esc, strip, baseUrl, highlight } from '../lib/seo.js';
import { layout, shareBar } from '../views.js';
import { renderDownloads, DL_CSS, DL_JS } from '../lib/extras.js';

// ─── cookie 解析（复用） ───────────────────────────────────────────────────────
function parseCookies(req) {
  return Object.fromEntries(
    (req.headers.get('cookie') || '')
      .split(';')
      .map(s => s.trim().split('='))
      .filter(a => a[0])
      .map(([k, ...v]) => [k, decodeURIComponent(v.join('='))])
  );
}

// ─── Markdown 预处理：视频短代码 → iframe HTML ────────────────────────────────
function processVideoShortcodes(md, autoplay = true) {
  const ap = autoplay ? 1 : 0;
  const bili = q => `<div class="video-wrap"><iframe src="//player.bilibili.com/player.html?${q}&high_quality=1&danmaku=0&autoplay=${ap}&muted=${ap}" allowfullscreen allow="autoplay; fullscreen; picture-in-picture" referrerpolicy="no-referrer"></iframe></div>`;
  const yt = id => `<div class="video-wrap"><iframe src="https://www.youtube.com/embed/${id}?autoplay=${ap}&mute=${ap}&playsinline=1&rel=0&origin=__ORIGIN__" allowfullscreen allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerpolicy="strict-origin-when-cross-origin"></iframe></div><p class="video-fallback"><a href="https://www.youtube.com/watch?v=${id}" target="_blank" rel="noopener">▶ 无法播放？点此在 YouTube 打开</a></p>`;
  // 短代码
  md = md.replace(/\[bilibili\s+(BV[A-Za-z0-9]{10})\]/gi, (_, v) => bili('bvid=' + v));
  md = md.replace(/\[bilibili\s+av(\d+)\]/gi, (_, v) => bili('aid=' + v));
  md = md.replace(/\[youtube\s+([A-Za-z0-9_-]{11})\]/gi, (_, v) => yt(v));
  // 单独一行的视频链接自动识别（可带 <> 或 Markdown 自动链接）
  md = md.replace(/^[ \t]*<?(https?:\/\/[^\s<>]+)>?[ \t]*$/gm, (line, u) => {
    let m;
    if ((m = u.match(/bilibili\.com\/video\/(BV[A-Za-z0-9]{10})/i))) {
      const p = u.match(/[?&]p=(\d+)/);
      return bili('bvid=' + m[1] + (p ? '&page=' + p[1] : ''));
    }
    if ((m = u.match(/bilibili\.com\/video\/av(\d+)/i))) return bili('aid=' + m[1]);
    if ((m = u.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/))) return yt(m[1]);
    return line;
  });
  return md;
}

// ─── iframe 安全过滤（仅允许 bilibili / youtube-nocookie） ────────────────────
const ALLOWED_IFRAME_ORIGINS = [
  /^\/\/player\.bilibili\.com\//,
  /^https:\/\/www\.youtube-nocookie\.com\//,
  /^https:\/\/www\.youtube\.com\/embed\//,
];

function sanitizeIframes(html) {
  return html.replace(/<iframe([^>]*)>/gi, (tag, attrs) => {
    const srcMatch = /src\s*=\s*["']([^"']*)["']/i.exec(attrs);
    if (!srcMatch) return '';
    const src = srcMatch[1];
    if (ALLOWED_IFRAME_ORIGINS.some(re => re.test(src))) return tag;
    return '';
  });
}

// ─── 付费墙内容拆分 ───────────────────────────────────────────────────────────
/**
 * Returns { free: string, paid: string|null }
 * free  = Markdown shown to everyone
 * paid  = Markdown shown only to buyers/members (null = no paywall)
 */
function splitPaywall(content) {
  // 1. <!--paywall--> 分隔线
  const pwIdx = content.indexOf('<!--paywall-->');
  if (pwIdx !== -1) {
    return {
      free: content.slice(0, pwIdx).trim(),
      paid: content.slice(pwIdx + 14).trim(),
    };
  }

  // 2. [pay]...[/pay] 短代码（可多段）
  if (/\[pay\]/i.test(content)) {
    let free = content;
    const paidParts = [];
    free = free.replace(/\[pay\]([\s\S]*?)\[\/pay\]/gi, (_, inner) => {
      paidParts.push(inner.trim());
      return '';
    });
    return {
      free: free.trim(),
      paid: paidParts.join('\n\n').trim() || null,
    };
  }

  // 3. 无标记
  return { free: content, paid: null };
}

// ─── 会员有效性检查 ───────────────────────────────────────────────────────────
async function isMember(env, cookies) {
  const usid = cookies['usid'];
  if (!usid) return false;
  try {
    const session = await env.DB.prepare(
      'SELECT user_id FROM user_sessions WHERE token=? AND expires_at > ?'
    ).bind(usid, Date.now()).first();
    if (!session) return false;
    const user = await env.DB.prepare(
      'SELECT membership_expires_at FROM users WHERE id=?'
    ).bind(session.user_id).first();
    if (!user) return false;
    const exp = user.membership_expires_at;
    // -1 = 永久；> now = 有效
    return exp === -1 || (exp != null && exp > Date.now());
  } catch {
    return false;
  }
}

// ─── 访问权限判断 ─────────────────────────────────────────────────────────────
/**
 * access_type 语义：
 *   free            = 所有人可读
 *   paid            = 需购买订单
 *   member          = 需有效会员
 *   paid_or_member  = 购买或会员均可
 *
 * 旧 price_cents <= 0 逻辑保留作兜底。
 */
export async function hasAccess(req, env, post) {
  // 旧字段兜底：无价格 = 免费
  if (post.price_cents <= 0) return true;

  const accessType = post.access_type || 'paid';
  if (accessType === 'free') return true;

  const cookies = parseCookies(req);

  // 购买检查
  const hasPurchase = async () => {
    const t = cookies['ac_' + post.id];
    if (cookies.usid) {
      const own = await env.DB.prepare("SELECT 1 FROM orders o JOIN user_sessions s ON s.user_id=o.user_id WHERE s.token=? AND s.expires_at>? AND o.post_id=? AND o.status='paid' AND o.order_type='post'").bind(cookies.usid, Date.now(), post.id).first();
      if (own) return true;
    }
    if (!t) return false;
    return !!(await env.DB.prepare(
      "SELECT 1 FROM orders WHERE post_id=? AND access_token=? AND status='paid'"
    ).bind(post.id, t).first());
  };

  // 会员检查
  const hasMembership = () => isMember(env, cookies);

  if (accessType === 'paid') return hasPurchase();
  if (accessType === 'member') return hasMembership();
  if (accessType === 'paid_or_member') {
    if (await hasMembership()) return true;
    return hasPurchase();
  }

  return hasPurchase(); // 未知值降级
}

// ─── 自动为 h2/h3 添加 ID ─────────────────────────────────────────────────────
function addHeadingIds(html) {
  let idx = 0;
  return html.replace(/<(h[23])([^>]*)>(.*?)<\/h[23]>/gi, (match, tag, attrs, inner) => {
    if (/id=/i.test(attrs)) return match;
    return `<${tag}${attrs} id="h-${++idx}">${inner}</${tag}>`;
  });
}

// ─── 从 HTML 提取目录 ─────────────────────────────────────────────────────────
function extractToc(html) {
  const toc = [];
  const re = /<h([23])[^>]*id=["']([^"']+)["'][^>]*>(.*?)<\/h[23]>/gi;
  let m;
  while ((m = re.exec(html)) !== null) {
    toc.push({ level: parseInt(m[1]), id: m[2], text: strip(m[3]) });
  }
  return toc;
}

// ─── 版权声明 ─────────────────────────────────────────────────────────────────
function buildCopyright(cfg, post, fullUrl) {
  const tpl = cfg.copyright_template ||
    '本文标题：{标题}，原文链接：{链接}，作者：{作者}，来源：{站点}，转载请注明。';
  const siteName = cfg.site_name || 'XQBLOG博客';
  const author = cfg.site_author || siteName;
  const text = tpl
    .replace('{标题}', post.title)
    .replace('{链接}', fullUrl)
    .replace('{作者}', author)
    .replace('{站点}', siteName);
  const DEF = '文章部分内容可能来源于网络，仅供大家学习与参考，如有侵权请联系站长进行删除处理。\n需要进群交流学习的，添加 QQ群 xxxxxxx ，或者添加微信 xxxxxx\n需要投稿可联系站长免费换取付费资源，资源互换。';
  const lines = String(cfg.article_notice ?? DEF).split(/\r?\n/).map(x => x.trim()).filter(Boolean);
  return `<div class="copyright-box"><p style="margin:0">${esc(text)}</p>${lines.length ? `<ul class="notice-list">${lines.map(l => `<li>${esc(l)}</li>`).join('')}</ul>` : ''}</div>`;
}


// ─── 服务端 Markdown 渲染（不再依赖浏览器 CDN） ───────────────────────────────
function renderMd(md) {
  const renderer = {
    link({ href, title, text, tokens, autolink }) {
      const body = autolink ? text : this.parser.parseInline(tokens);
      const external = /^https?:\/\//i.test(String(href || ''));
      const attrs = external ? ' target="_blank" rel="noopener noreferrer nofollow"' : ' target="_blank"';
      return `<a href="${href}"${title ? ` title="${title}"` : ''}${attrs}>${body}</a>`;
    },
  };
  let html = marked.parse(md || '', { gfm: true, breaks: true, async: false, renderer });
  let n = 0;
  html = html.replace(/<h([23])([^>]*)>/g, (m, lv, attrs) => `<h${lv} id="h-${++n}"${attrs.replace(/\sid="[^"]*"/, '')}>`);
  return html;
}

// ─── marked + hljs 渲染脚本（浏览器端） ──────────────────────────────────────
/**
 * content：要渲染的 Markdown 文字（可能包含我们注入的 <div class="video-wrap"> HTML）
 * marked 配置 mangle:false / headerIds:false 是 marked v5+ 默认，
 * 在 v12 中直接 marked.parse() 即可；保留 sanitize:false 以便 iframe pass-through。
 */
function mdScripts(containerSelector = '#article-body') {
  return `<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/highlight.js@11/styles/atom-one-light.min.css" id="hl-light">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/highlight.js@11/styles/atom-one-dark.min.css" id="hl-dark" media="not all">
<script src="https://cdn.jsdelivr.net/npm/highlight.js@11/highlight.min.js" defer><\/script>
<style>
.code-box{margin:16px 0;border:1px solid #e2e8f0;border-radius:10px;overflow:hidden;background:#fafafa}
.code-head{display:flex;align-items:center;gap:8px;padding:8px 12px;background:#f1f5f9;border-bottom:1px solid #e2e8f0;font-size:12px;color:#64748b}
.code-head i{width:11px;height:11px;border-radius:50%;display:inline-block}
.code-head .sp{flex:1}
.code-head button{border:0;background:transparent;color:#475569;cursor:pointer;font-size:12px;padding:2px 6px;border-radius:4px}
.code-head button:hover{background:#e2e8f0}
.content .code-box pre,.md-content .code-box pre{margin:0!important;border-radius:0!important;background:transparent!important;color:inherit!important;padding:12px 0!important;max-height:560px;overflow:auto}
.code-box pre code{display:block;padding:0 14px 0 0!important;counter-reset:ln;font-size:13.5px;line-height:1.7;background:transparent!important;white-space:pre}
.code-box .ln{display:inline-block;width:2.6em;padding-right:12px;text-align:right;color:#94a3b8;user-select:none}
.code-box.fold pre{max-height:260px}
html[data-theme=dark] .code-box{background:#0b0d13!important;border-color:#2a2f3c!important}
html[data-theme=dark] .code-head{background:#141722!important;border-color:#2a2f3c!important;color:#9ca3af}
html[data-theme=dark] .code-head button{color:#cbd5e1}html[data-theme=dark] .code-head button:hover{background:#232838}
</style>
<script>
document.addEventListener('DOMContentLoaded', function () {
  var el = document.querySelector('${containerSelector}');
  var dark = document.documentElement.dataset.theme === 'dark';
  document.getElementById('hl-dark').media = dark ? 'all' : 'not all';
  document.getElementById('hl-light').media = dark ? 'not all' : 'all';
  new MutationObserver(function () { var d = document.documentElement.dataset.theme === 'dark'; document.getElementById('hl-dark').media = d ? 'all' : 'not all'; document.getElementById('hl-light').media = d ? 'not all' : 'all'; })
    .observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  if (!el) return;
  el.querySelectorAll('pre').forEach(function (pre) {
    var code = pre.querySelector('code') || pre;
    var raw = code.textContent.replace(/\\n$/, '');
    if (!raw.trim()) { pre.remove(); return; }
    var lang = ((code.className || '').match(/language-([\\w+#-]+)/) || [])[1] || '';
    var box = document.createElement('div'); box.className = 'code-box';
    var lines = raw.split('\\n').length;
    box.innerHTML = '<div class="code-head"><i style="background:#ff5f57"></i><i style="background:#febc2e"></i><i style="background:#28c840"></i><span class="sp"></span><span class="lg">' + (lang || 'code') + '</span><button type="button" class="cp">复制代码</button>' + (lines > 15 ? '<button type="button" class="fd">收起</button>' : '') + '</div>';
    pre.parentNode.insertBefore(box, pre); box.appendChild(pre);
    var paint = function () {
      if (window.hljs) { try { if (lang && hljs.getLanguage(lang)) code.innerHTML = hljs.highlight(raw, { language: lang }).value; else { var r = hljs.highlightAuto(raw); code.innerHTML = r.value; if (!lang && r.language) box.querySelector('.lg').textContent = r.language; } code.classList.add('hljs'); } catch (e) {} }
      code.innerHTML = code.innerHTML.split('\\n').map(function (l, i) { return '<span class="ln">' + (i + 1) + '</span>' + l; }).join('\\n');
    };
    if (window.hljs) paint(); else { var tries = 0, t = setInterval(function () { if (window.hljs || ++tries > 30) { clearInterval(t); paint(); } }, 100); }
    box.querySelector('.cp').onclick = function () {
      var b = this, ok = function () { b.textContent = '✓ 已复制'; setTimeout(function () { b.textContent = '复制代码'; }, 1800); };
      if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(raw).then(ok, fb); else fb();
      function fb() { var ta = document.createElement('textarea'); ta.value = raw; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); ok(); } catch (e) { b.textContent = '复制失败'; } ta.remove(); }
    };
    var fdb = box.querySelector('.fd'); if (fdb) fdb.onclick = function () { box.classList.toggle('fold'); this.textContent = box.classList.contains('fold') ? '展开' : '收起'; };
  });
});
<\/script>`;
}

// ─── 主文章页 ─────────────────────────────────────────────────────────────────
export async function postPage(req, env, cfg, url, cats, slug) {
  const post = await env.DB.prepare(
    'SELECT p.*,c.name cat_name,c.slug cat_slug FROM posts p LEFT JOIN categories c ON c.id=p.category_id WHERE p.slug=? AND p.published=1'
  ).bind(slug).first();
  if (!post) {
    let hit = null;
    if (/^\d+$/.test(slug)) hit = await env.DB.prepare('SELECT slug FROM posts WHERE id=? AND published=1').bind(+slug).first();
    if (!hit) hit = await env.DB.prepare("SELECT slug FROM posts WHERE old_slug=? AND old_slug<>'' AND published=1").bind(slug).first().catch(() => null);
    if (hit && hit.slug !== slug) return new Response(null, { status: 301, headers: { location: '/p/' + encodeURIComponent(hit.slug) } });
    return null;
  }

  post.price_cents = 0; post.access_type = 'free'; // 免费版：所有文章都是免费的
  const unlocked = true;
  const base = baseUrl(cfg, url);
  const fullUrl = `${base}/p/${post.slug}`;
  const price = (post.price_cents / 100).toFixed(2);
  const desc = post.seo_desc || post.excerpt || strip(post.content || '').slice(0, 150);
  const image = post.og_image || post.cover || `${base}/og/${encodeURIComponent(post.slug)}.svg`;
  const iso = t => new Date(t).toISOString();

  // ── SEO ──
  const jsonld = [{
    '@context': 'https://schema.org', '@type': 'Article',
    headline: post.title, description: desc, image,
    datePublished: iso(post.created_at), dateModified: iso(post.updated_at),
    mainEntityOfPage: fullUrl,
    isAccessibleForFree: post.price_cents <= 0,
    ...(post.price_cents > 0 ? { hasPart: { '@type': 'WebPageElement', isAccessibleForFree: false, cssSelector: '.paywalled' } } : {})
  }];
  if (post.price_cents > 0) jsonld.push({
    '@context': 'https://schema.org', '@type': 'Product',
    name: post.seo_title || post.title, description: desc, image,
    offers: { '@type': 'Offer', price, priceCurrency: 'CNY', availability: 'https://schema.org/InStock', url: fullUrl }
  });

  const metaExtra = post.price_cents > 0
    ? `\n<meta property="product:price:amount" content="${price}"><meta property="product:price:currency" content="CNY">`
    : '';

  const h = head(cfg, url, {
    title: post.seo_title || post.title, description: desc, image,
    type: 'article', published: iso(post.created_at), modified: iso(post.updated_at),
    section: post.cat_name, jsonld
  }) + metaExtra;

  // ── 阅读量计数（cookie 去重） ──
  const cookies = parseCookies(req);
  const viewCookieKey = `vw_${post.id}`;
  const todayStr = new Date().toISOString().slice(0, 10);
  let viewCookieHeader = '';
  if (!cookies[viewCookieKey] || cookies[viewCookieKey] !== todayStr) {
    viewCookieHeader = `${viewCookieKey}=${todayStr}; Path=/; Max-Age=86400; SameSite=Lax`;
    try {
      await env.DB.prepare('UPDATE posts SET views=COALESCE(views,0)+1 WHERE id=?').bind(post.id).run();
      await env.DB.prepare(
        'INSERT INTO page_views(date,post_id,count) VALUES(?,?,1) ON CONFLICT(date,post_id) DO UPDATE SET count=count+1'
      ).bind(todayStr, post.id).run();
      await env.DB.prepare(
        "INSERT INTO site_stats(key,value) VALUES('total_views',1) ON CONFLICT(key) DO UPDATE SET value=value+1"
      ).run();
    } catch {}
  }

  // ── 内容处理 ──
  // 1. 拆分付费墙
  let { free: freeRaw, paid: paidRaw } = splitPaywall((post.content || '').replace(/^\s*<!--\s*markdown\s*-->\s*/i, ''));
  // 付费/会员文章没有分隔线时，整篇正文都算付费内容（免费部分只显示摘要）
  if (paidRaw === null && post.price_cents > 0 && (post.access_type || 'paid') !== 'free') { paidRaw = freeRaw; freeRaw = ''; };

  // 2. 视频短代码替换
  const freeProcessed = renderDownloads(processVideoShortcodes(freeRaw, cfg.video_autoplay !== '0'));
  const paidProcessed = paidRaw ? renderDownloads(processVideoShortcodes(paidRaw, cfg.video_autoplay !== '0')) : null;
  // 付费部分里的下载卡片：未解锁时只显示“锁住”的卡片（不含下载地址）
  const lockedDl = (!unlocked && paidRaw) ? (paidRaw.match(/\[download\b[^\]]*\](?:[\s\S]*?\[\/download\])?/gi) || []).map(x => renderDownloads(x.replace(/\s(url|code|pwd)\s*=\s*"[^"]*"/gi, ''), true, '购买后可下载')).join('') : '';

  // 3. 决定最终下发的 Markdown（未购只发免费部分，含 TOC 锚点占位）
  //    TOC 从最终 HTML 提取，所以先用 freeProcessed 做占位
  const visibleMd = unlocked && paidProcessed
    ? freeProcessed + '\n\n' + paidProcessed
    : freeProcessed;

  // 4. 生成带 ID 的占位 HTML（仅用于提取 TOC，不直接输出到浏览器）
  //    marked 在浏览器端运行，服务端只需要 TOC；用简单 regex 扫 ## 标题
  const tocItems = [];
  let hIdx = 0;
  const headingRe = /^(#{2,3})\s+(.+)$/gm;
  let hm;
  while ((hm = headingRe.exec(visibleMd)) !== null) {
    const level = hm[1].length;
    const text = hm[2].trim();
    const id = `h-${++hIdx}`;
    tocItems.push({ level, id, text });
  }

  // ── 目录 ──
  const tocHtml = tocItems.length >= 3 ? `<div class="post-toc">
    <h4>📋 目录</h4>
    <ul class="toc-list">
      ${tocItems.map(item => `<li class="${item.level === 3 ? 'toc-h3' : ''}"><a href="#${esc(item.id)}">${esc(item.text)}</a></li>`).join('')}
    </ul>
  </div>` : '';

  // ── 付费墙区域 ──
  const chs = [];

  let contentArea;
  if (post.price_cents <= 0 || unlocked) {
    // 免费文章 or 已解锁：整段 Markdown 传给浏览器渲染
    // sanitizeIframes 在浏览器端不可用，但我们已在服务端只注入允许域名的 iframe，
    // 其他来源的 iframe（如正文里手写的）通过 data-md 属性原样传出，
    // marked 渲染时 iframe 标签会被原样输出，故在此处对原始 Markdown 中非法 iframe 过滤。
    const safeMd = sanitizeIframes(visibleMd).replaceAll('__ORIGIN__', encodeURIComponent(url.origin));
    contentArea = `<div class="content md-content paywalled" id="article-body">${renderMd(safeMd)}</div>`;
  } else {
    // 未购买：只发免费部分
    const safeFree = sanitizeIframes(freeProcessed).replaceAll('__ORIGIN__', encodeURIComponent(url.origin));
    const freeBlock = safeFree
      ? `<div class="content md-content" id="article-body">${renderMd(safeFree)}</div>`
      : '';
    const at = post.access_type || 'paid';
    const plans = at === 'paid' ? [] : (await env.DB.prepare('SELECT id,name,days,price_cents FROM membership_plans WHERE enabled=1 ORDER BY sort,id LIMIT 3').all()).results;
    const loginU = parseCookies(req).usid ? true : false;
    const durTxt = d => d === 0 ? '永久' : d % 365 === 0 ? d / 365 + ' 年' : d % 30 === 0 ? d / 30 + ' 个月' : d + ' 天';
    const buyOpt = `<div class="pw-opt">
        <div class="pw-h">📄 单独购买本篇</div>
        <div class="pw-p"><small>¥</small>${price}</div>
        <div class="pw-d">一次付费，永久阅读本篇</div>
        <form method="post" action="/pay/${esc(post.slug)}" class="pw-btns">
          ${chs.map(c => `<button class="btn" name="channel" value="${esc(c.id)}">${esc(c.label)}</button>`).join('') || '<p class="err">暂无可用支付方式</p>'}
        </form>
        ${loginU ? '' : '<p class="pw-tip">💡 建议先 <a href="/user/login?next=' + encodeURIComponent('/p/' + post.slug) + '">登录</a> 再购买，换设备也能看</p>'}
      </div>`;
    const vipOpt = plans.length ? `<div class="pw-opt pw-vip">
        <div class="pw-h">👑 开通会员 · 全站畅读</div>
        <div class="pw-p"><small>¥</small>${(plans[0].price_cents / 100).toFixed(2)}<span> 起</span></div>
        <div class="pw-d">${plans.map(p => esc(p.name) + ' ¥' + (p.price_cents / 100).toFixed(2) + ' / ' + durTxt(p.days)).join('　')}</div>
        <ul class="pw-perk"><li>✓ 本篇及全部会员专享文章免费读</li><li>✓ 赠送邀请码，可邀请朋友注册</li></ul>
        <a class="btn" href="/vip" style="width:100%">查看会员套餐</a>
      </div>` : (at === 'member' ? '<div class="pw-opt"><p class="muted">站长还没有上架会员套餐</p></div>' : '');
    const opts = at === 'member' ? vipOpt : at === 'paid_or_member' ? buyOpt + vipOpt : buyOpt;
    const lockBlock = `<div class="lock pw">
        <h3>🔒 以下为付费内容</h3>
        <p class="muted" style="margin:0 0 18px">${at === 'member' ? '本文为会员专享，开通会员即可阅读全文' : at === 'paid_or_member' ? '两种方式任选其一，即可阅读全文' : '购买后即可阅读全文'}</p>
        <div class="pw-grid${(at === 'paid_or_member' && plans.length) ? ' two' : ''}">${opts}</div>
        <details style="margin-top:16px"><summary class="muted" style="cursor:pointer">已经买过？用订单号恢复</summary>
          <form method="post" action="/restore" style="margin-top:8px;display:flex;gap:8px;max-width:420px;margin-left:auto;margin-right:auto">
            <input name="order" placeholder="32 位订单号"><button class="btn btn-sm">恢复</button>
          </form>
        </details>
      </div>
      <style>
      .pw{text-align:center}.pw-grid{display:grid;gap:14px;max-width:420px;margin:0 auto}.pw-grid.two{grid-template-columns:1fr 1fr;max-width:760px}
      .pw-opt{background:#fff;border:1px solid #e2e8f0;border-radius:14px;padding:20px;display:flex;flex-direction:column;gap:6px;text-align:center}
      .pw-vip{border:2px solid #7c3aed;background:linear-gradient(180deg,#faf5ff,#fff)}
      .pw-h{font-weight:700;font-size:16px}.pw-p{font-size:32px;font-weight:800;color:#dc2626}.pw-p small{font-size:16px}.pw-p span{font-size:14px;color:#94a3b8;font-weight:400}
      .pw-d{font-size:13px;color:#64748b;line-height:1.7}.pw-perk{list-style:none;padding:0;margin:4px 0 8px;font-size:13px;color:#475569;line-height:1.9}
      .pw-btns{display:flex;flex-direction:column;gap:8px;margin-top:6px}.pw-btns .btn{width:100%;margin:0}.pw-tip{font-size:12px;color:#64748b;margin:6px 0 0}
      @media(max-width:640px){.pw-grid.two{grid-template-columns:1fr}}
      html[data-theme=dark] .pw-opt{background:#141722;border-color:#2a2f3c}html[data-theme=dark] .pw-vip{border-color:#7c3aed;background:#1a1530}html[data-theme=dark] .pw-perk{color:#b6bcc8}
      </style>`;
    contentArea = freeBlock + (lockedDl ? `<div class="content md-content">${renderMd(lockedDl)}</div>` : '') + lockBlock;
  }

  // ── 上一篇 / 下一篇 ──
  const [prevP, nextP] = await Promise.all([
    env.DB.prepare('SELECT title,slug FROM posts WHERE published=1 AND (created_at<? OR (created_at=? AND id<?)) ORDER BY created_at DESC,id DESC LIMIT 1').bind(post.created_at, post.created_at, post.id).first(),
    env.DB.prepare('SELECT title,slug FROM posts WHERE published=1 AND (created_at>? OR (created_at=? AND id>?)) ORDER BY created_at ASC,id ASC LIMIT 1').bind(post.created_at, post.created_at, post.id).first(),
  ]);
  const navHtml = `<nav class="post-nav">
    <div>${prevP ? `<span class="muted">← 上一篇</span><a href="/p/${encodeURIComponent(prevP.slug)}">${esc(prevP.title)}</a>` : '<span class="muted">← 上一篇</span><span class="muted">没有了</span>'}</div>
    <div style="text-align:right">${nextP ? `<span class="muted">下一篇 →</span><a href="/p/${encodeURIComponent(nextP.slug)}">${esc(nextP.title)}</a>` : '<span class="muted">下一篇 →</span><span class="muted">没有了</span>'}</div>
  </nav>`;

  // ── 热门文章 ──
  const hotN = Math.min(20, Math.max(1, parseInt(cfg.hot_count || '8') || 8));
  const hot = (await env.DB.prepare('SELECT title,slug,views,cover,price_cents FROM posts WHERE published=1 AND id!=? ORDER BY views DESC,created_at DESC LIMIT ?').bind(post.id, hotN).all()).results;
  const hotHtml = hot.length ? `<div class="side-box"><h4>🔥 热门文章</h4><ol class="hot-list">${hot.map((h, i) => `<li><span class="hot-n${i < 3 ? ' top' : ''}">${i + 1}</span><a href="/p/${encodeURIComponent(h.slug)}">${esc(h.title)}</a></li>`).join('')}</ol></div>` : '';

  // ── 广告（每个广告位可放多张；顶部最多 2 张并排，侧边竖排） ──
  const parseAds = (raw, img1, link1) => {
    const list = String(raw || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean).map(l => { const [a, b] = l.split('|').map(x => (x || '').trim()); return { img: a, link: b || '' }; }).filter(x => /^(https?:|\/)/.test(x.img));
    if (!list.length && img1 && raw == null) list.push({ img: img1, link: link1 || '' });
    return list;
  };
  const adItem = a => `<a class="ad-item" ${a.link ? `href="${esc(a.link)}" target="_blank" rel="sponsored noopener"` : ''}><img src="${esc(a.img)}" alt="广告" loading="lazy" onerror="this.closest('.ad-item').remove()"><span class="ad-tag">广告</span></a>`;
  const topAds = parseAds(cfg.ad_top_list, cfg.ad_top_img, cfg.ad_top_link).slice(0, 2);
  const sideAds = parseAds(cfg.ad_side_list, cfg.ad_side_img, cfg.ad_side_link).slice(0, 6);
  const topAd = topAds.length ? `<div class="ad-top n${topAds.length}">${topAds.map(adItem).join('')}</div>` : '';
  const sideAd = sideAds.length ? `<div class="ad-side">${sideAds.map(adItem).join('')}</div>` : '';

  // ── 版权声明 ──
  const copyrightHtml = buildCopyright(cfg, post, fullUrl);

  // ── 分享栏 ──
  const shareHtml = shareBar(fullUrl, post.title, cfg);

  // ── 标签 ──
  const tags = post.tags ? post.tags.split(',').filter(Boolean) : [];

  // ── 文章主体 ──
  const articleContent = `<article class="card">
    <h1>${esc(post.title)}</h1>
    <div class="muted" style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:8px 0 16px">
      ${post.cat_name ? `<a class="tag" href="/category/${esc(post.cat_slug)}">${esc(post.cat_name)}</a>` : ''}
      <span>${new Date(post.created_at).toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric' })}</span>
      <span>👁 ${(post.views || 0) + 1} 阅读</span>
      ${post.price_cents > 0 ? `<span class="price">¥${price}</span>` : ''}
    </div>
    ${tags.length ? `<div style="margin-bottom:14px">${tags.map(t => `<span class="tag" style="margin-right:4px">${esc(t.trim())}</span>`).join('')}</div>` : ''}
    ${topAd ? `<hr class="meta-sep">${topAd}` : ''}
    ${post.cover ? `<img src="${esc(post.cover)}" alt="${esc(post.title)}" style="width:100%;border-radius:10px;margin-bottom:16px;max-height:400px;object-fit:cover">` : ''}
    ${post.excerpt ? `<p style="color:#64748b;font-size:15px;border-left:3px solid #7c3aed;padding-left:14px;margin:0 0 20px">${esc(post.excerpt)}</p>` : ''}
    ${contentArea}
    ${copyrightHtml}
    ${shareHtml}
    ${navHtml}
  </article>`;

  // ── video-wrap CSS + marked/hljs scripts ──
  const extraHead = DL_JS + `<style>
${DL_CSS}
.video-wrap{position:relative;padding-bottom:56.25%;height:0;overflow:hidden;border-radius:8px;margin:16px 0}
.video-fallback{margin:-8px 0 16px;font-size:13px;text-align:right}
.video-wrap iframe{position:absolute;top:0;left:0;width:100%;height:100%;border:0}
.meta-sep{border:0;border-top:1px solid #e2e8f0;margin:6px 0 18px}
.ad-top{display:grid;gap:14px;margin-bottom:20px}
.ad-top.n2{grid-template-columns:2.6fr 1fr}
.ad-side{display:flex;flex-direction:column;gap:12px}
.ad-item{position:relative;display:block;border-radius:12px;overflow:hidden;line-height:0;transition:transform .2s,box-shadow .2s}
.ad-item:hover{transform:translateY(-2px);box-shadow:0 8px 20px #0002}
.ad-top .ad-item img{width:100%;height:100%;max-height:200px;object-fit:cover}
.ad-side .ad-item img{width:100%;height:auto}
.ad-tag{position:absolute;right:8px;bottom:8px;background:#0007;color:#fff;font-size:11px;line-height:1.6;padding:0 6px;border-radius:4px}
.ad-box{padding:12px!important}
@media(max-width:768px){.ad-top.n2{grid-template-columns:1fr}.hot-wrap{display:none}}
.post-side{display:flex;flex-direction:column;gap:16px;min-width:0}
.post-side .post-toc{position:static}
.side-box{background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:16px 18px}
.side-box h4{margin:0 0 10px;font-size:15px;color:#1e293b}
.hot-list{list-style:none;margin:0;padding:0}
.hot-list li{display:flex;gap:10px;align-items:flex-start;padding:7px 0;border-bottom:1px dashed #eef2f7;font-size:14px;line-height:1.5}
.hot-list li:last-child{border-bottom:0}
.hot-list a{color:#334155;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.hot-list a:hover{color:#6d28d9}
.hot-n{flex:0 0 20px;height:20px;border-radius:5px;background:#e2e8f0;color:#64748b;font-size:12px;text-align:center;line-height:20px}
.hot-n.top{background:#7c3aed;color:#fff}
.notice-list{margin:10px 0 0;padding-left:18px}
.notice-list li{margin:3px 0}
.post-nav{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:20px;padding-top:16px;border-top:1px solid #e2e8f0}
.post-nav div{display:flex;flex-direction:column;gap:4px;font-size:14px;min-width:0}
.post-nav a{color:#334155;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.post-nav a:hover{color:#6d28d9}
.toc-mobile{display:none}
@media(max-width:768px){.toc-mobile{display:block}.post-side .post-toc{display:none}.post-nav{grid-template-columns:1fr}.post-nav div:last-child{text-align:left!important}}
.copyright-box{background:#f8fafc;border-left:4px solid #7c3aed;padding:12px 16px;border-radius:0 8px 8px 0;font-size:13px;color:#475569;margin:24px 0}
</style>
${mdScripts('#article-body')}`;

  const body = `<div class="w">
    <div class="post-layout">
      <div class="post-content-wrap">${tocHtml ? `<div class="toc-mobile">${tocHtml}</div>` : ''}${articleContent}</div>
      <aside class="post-side">${sideAd ? `<div class="side-box ad-box">${sideAd}</div>` : ''}${tocHtml}${hotHtml ? `<div class="hot-wrap">${hotHtml}</div>` : ''}</aside>
    </div>
  </div>`;

  const resHeaders = { 'content-type': 'text/html;charset=utf-8', 'cache-control': 'private, no-store' };
  if (viewCookieHeader) resHeaders['set-cookie'] = viewCookieHeader;
  return new Response(layout(h + '\n' + extraHead, body, cats, cfg), { headers: resHeaders });
}

// ─── 搜索页 ───────────────────────────────────────────────────────────────────
// ─── Markdown/HTML → 纯文本（搜索用） ─────────────────────────────────────────
function plainText(md) {
  return String(md || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/\[(bilibili|youtube)\s+[^\]]+\]/gi, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\\r\\n|\\n|\\r/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
    .replace(/^#{1,6}\s+/gm, '').replace(/[*_~`>#|]/g, '')
    .replace(/\s+/g, ' ').trim();
}

export async function searchPage(req, env, cfg, url, cats) {
  const q = url.searchParams.get('q') || '';
  const page = Math.max(1, parseInt(url.searchParams.get('page') || '1'));
  const perPage = parseInt(cfg.per_page || '10');

  if (!q.trim()) {
    const h = head(cfg, url, { title: '搜索', noindex: true });
    return new Response(
      layout(h, `<div class="w"><div class="card"><h2>搜索文章</h2><form action="/search"><input name="q" placeholder="输入关键词…" autofocus><br><button class="btn" style="margin-top:8px">搜索</button></form></div></div>`, cats, cfg),
      { headers: { 'content-type': 'text/html;charset=utf-8' } }
    );
  }

  const kw = q.trim().slice(0, 50);
  const like = '%' + kw.replace(/[\\%_]/g, '\\$&') + '%';
  // 先粗筛（标题/摘要/正文），再在代码里只保留“标题、摘要或免费正文”命中的文章 —— 付费部分不参与搜索
  const cand = (await env.DB.prepare(
    `SELECT p.id,p.title,p.slug,p.excerpt,p.content,p.price_cents,p.access_type,p.cover,p.views,p.pinned,p.created_at,
            c.name cat_name,c.slug cat_slug
     FROM posts p LEFT JOIN categories c ON c.id=p.category_id
     WHERE p.published=1 AND (p.title LIKE ? ESCAPE '\\' OR p.excerpt LIKE ? ESCAPE '\\' OR p.content LIKE ? ESCAPE '\\')
     ORDER BY p.pinned DESC,p.created_at DESC LIMIT 500`
  ).bind(like, like, like).all()).results;

  const lower = kw.toLowerCase();
  const hits = [];
  for (const p of cand) {
    let { free, paid } = splitPaywall(String(p.content || '').replace(/^\s*<!--\s*markdown\s*-->\s*/i, ''));
    if (paid === null && p.price_cents > 0 && (p.access_type || 'paid') !== 'free') free = '';
    const freeText = plainText(free);
    const inTitle = String(p.title || '').toLowerCase().includes(lower);
    const inExcerpt = String(p.excerpt || '').toLowerCase().includes(lower);
    const pos = freeText.toLowerCase().indexOf(lower);
    if (!inTitle && !inExcerpt && pos < 0) continue;
    let snippet;
    if (pos >= 0 && !inExcerpt) {
      const st = Math.max(0, pos - 40);
      snippet = (st > 0 ? '…' : '') + freeText.slice(st, pos + kw.length + 80) + (pos + kw.length + 80 < freeText.length ? '…' : '');
    } else snippet = strip(p.excerpt || '') || freeText.slice(0, 120);
    hits.push({ ...p, content: undefined, snippet, score: (inTitle ? 4 : 0) + (inExcerpt ? 2 : 0) + (pos >= 0 ? 1 : 0) });
  }
  hits.sort((a, b) => (b.pinned || 0) - (a.pinned || 0) || b.score - a.score || b.created_at - a.created_at);
  const total = hits.length;
  const posts = hits.slice((page - 1) * perPage, page * perPage);
  const more = total > page * perPage;

  const h = head(cfg, url, { title: `搜索"${q}"`, noindex: true });

  const items = posts.map(p => {
    const titleHl = highlight(p.title, kw);
    const excerptHl = highlight(p.snippet.slice(0, 200), kw);
    return `<div class="card" style="margin:10px 0">
      <h3 style="margin:0 0 6px"><a href="/p/${esc(p.slug)}">${titleHl}</a></h3>
      <p class="muted" style="margin:0 0 6px">
        ${p.cat_name ? `<span class="tag">${esc(p.cat_name)}</span> ` : ''}
        ${new Date(p.created_at).toLocaleDateString('zh-CN')}
        ${false && p.price_cents > 0 ? `<span class="price"> ¥${(p.price_cents / 100).toFixed(2)}</span>` : ''}
      </p>
      <p style="margin:0;font-size:14px;color:#475569">${excerptHl}</p>
    </div>`;
  });

  const body = `<div class="w" style="margin-top:20px">
    <h1 style="margin:0 0 4px;font-size:22px">搜索：${esc(q)}</h1>
    <p class="muted">共找到 ${total} 篇文章${total >= 500 ? '（结果较多，只显示前 500 篇里的匹配）' : ''}</p>
    ${items.join('') || '<div class="card text-center muted">未找到相关文章</div>'}
    ${pagerSearch(page, more, q)}
  </div>`;

  return new Response(layout(h, body, cats, cfg), { headers: { 'content-type': 'text/html;charset=utf-8' } });
}

function pagerSearch(page, more, q) {
  const eq = encodeURIComponent(q);
  return `<div class="pager">
    ${page > 1 ? `<a href="/search?q=${eq}&page=${page - 1}">← 上一页</a>` : '<span>← 上一页</span>'}
    <span>第 ${page} 页</span>
    ${more ? `<a href="/search?q=${eq}&page=${page + 1}">下一页 →</a>` : '<span>下一页 →</span>'}
  </div>`;
}
