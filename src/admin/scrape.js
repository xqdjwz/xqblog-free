import { adminLayout, adminSidebar } from '../views.js';
import { esc, strip } from '../lib/seo.js';
import { randHex } from '../lib/crypto.js';
import { upload } from '../lib/storage.js';

const slugify = s => String(s || '').trim().toLowerCase().replace(/[^\w\u4e00-\u9fa5-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80) || randHex(4);
const now = () => Date.now();

export async function scrapeAdmin(req, env, cfg, ap, sub) {
  const m = req.method;

  // 执行采集
  if (sub === '/scrape/fetch' && m === 'POST') {
    const f = await req.formData();
    const urls = String(f.get('urls') || '').split('\n').map(s => s.trim()).filter(s => s.startsWith('http'));
    const saveImages = f.get('save_images') === '1';
    const results = [];
    for (const urlStr of urls.slice(0, 10)) {
      try {
        const r = await fetch(urlStr, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; PaidBlogBot/1.0)' }, cf: { cacheTtl: 0 } });
        if (!r.ok) { results.push({ url: urlStr, error: `HTTP ${r.status}` }); continue; }
        const rawHtml = await r.text();
        const title = extractMeta(rawHtml, 'title');
        const ogImage = extractMeta(rawHtml, 'og:image') || extractMeta(rawHtml, 'image');
        const description = extractMeta(rawHtml, 'description') || extractMeta(rawHtml, 'og:description');
        const content = extractContent(absolutize(fixLazy(rawHtml), r.url || urlStr));
        results.push({ url: urlStr, title, ogImage: ogImage ? new URL(ogImage, r.url || urlStr).href : '', description, content: content.slice(0, 300000), imgCount: (content.match(/!\[[^\]]*\]\(/g) || []).length });
      } catch (e) {
        results.push({ url: urlStr, error: e.message });
      }
    }
    return Response.json(results);
  }

  // 保存为草稿
  if (sub === '/scrape/save' && m === 'POST') {
    const f = await req.formData();
    const title = String(f.get('title') || '').trim();
    const content = String(f.get('content') || '');
    const excerpt = String(f.get('excerpt') || content.replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/[#*>`\-\[\]()]/g, '').replace(/\s+/g, ' ').trim().slice(0, 200));
    const cover = String(f.get('cover') || '');
    if (!title) return Response.json({ error: '标题不能为空' }, { status: 400 });
    let slug = slugify(title);
    if (await env.DB.prepare('SELECT 1 FROM posts WHERE slug=?').bind(slug).first()) slug += '-' + randHex(2);
    const src = String(f.get('source') || '');
    const catId = +String(f.get('category_id') || '') || null;
    let finalContent = content, finalCover = cover, report = null;
    if (f.get('save_images') === '1') {
      const r = await rehostImages(env, cfg, content, cover, src);
      finalContent = r.html; finalCover = r.cover; report = r.report;
    }
    if (src && f.get('add_source') === '1') finalContent += `\n\n---\n\n> 原文链接：[${src}](${src})`;
    const ins = await env.DB.prepare(
      'INSERT INTO posts(title,slug,excerpt,content,price_cents,cover,published,category_id,access_type,created_at,updated_at) VALUES(?,?,?,?,0,?,0,?,?,?,?)'
    ).bind(title, slug, excerpt, finalContent, finalCover, catId, 'free', now(), now()).run();
    return Response.json({ ok: true, slug, id: ins.meta.last_row_id, report });
  }

  // 采集页面
  const cats = (await env.DB.prepare('SELECT id,name FROM categories ORDER BY sort,id').all()).results;
  const form = `<div class="admin-card">
    <p class="muted" style="color:#b45309;background:#fef3c7;padding:10px 14px;border-radius:8px;margin:0 0 16px">
      ⚠️ 请仅采集您有权使用的内容，遵守相关版权法律法规。
    </p>
    <label>输入网址（每行一个，最多 10 个）</label>
    <textarea id="urls_input" rows="6" placeholder="https://example.com/article1&#10;https://example.com/article2"></textarea>
    <label style="font-weight:400"><input type="checkbox" id="save_images_cb" style="width:auto" checked> 保存时把正文图片和封面<b>转存到我的存储</b>（防止原站删图或防盗链，每篇最多 40 张）</label>
    <label style="font-weight:400"><input type="checkbox" id="add_src_cb" style="width:auto" checked> 文章末尾附上原文链接</label>
    <div style="margin-top:12px">
      <button class="btn" onclick="fetchArticles()">🕷️ 开始采集</button>
    </div>
  </div>
  <div id="results"></div>
  <script>
  async function fetchArticles(){
    const urls = document.getElementById('urls_input').value;
    const saveImages = document.getElementById('save_images_cb').checked ? '1' : '0';
    const btn = event.target;
    btn.textContent = '采集中…'; btn.disabled = true;
    const fd = new FormData();
    fd.append('urls', urls);
    fd.append('save_images', saveImages);
    try {
      const r = await fetch('/${ap}/scrape/fetch', { method: 'POST', body: fd });
      const data = await r.json();
      const container = document.getElementById('results');
      container.innerHTML = '';
      data.forEach((item, idx) => {
        if (item.error) {
          container.insertAdjacentHTML('beforeend', '<div class="admin-card"><p class="err">❌ ' + escHtml(item.url) + '：' + escHtml(item.error) + '</p></div>');
          return;
        }
        container.insertAdjacentHTML('beforeend', \`<div class="admin-card" id="result_\${idx}">
          <h3 style="margin:0 0 10px">采集结果：\${escHtml(item.url)}</h3>
          <div class="form-row">
            <div><label>标题</label><input id="title_\${idx}" value="\${escHtml(item.title||'')}"></div>
            <div><label>封面图</label><input id="cover_\${idx}" value="\${escHtml(item.ogImage||'')}"></div>
          </div>
          <input type="hidden" id="src_\${idx}" value="\${escHtml(item.url)}">
          <div class="form-row"><div><label>分类</label><select id="cat_\${idx}"><option value="">未分类</option>${cats.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select></div>
          <div><label>正文图片</label><p class="muted" style="margin:8px 0">\${item.imgCount || 0} 张</p></div></div>
          <label>摘要</label>
          <textarea id="excerpt_\${idx}" rows="2">\${escHtml(item.description||'')}</textarea>
          <label>正文内容（已转成 Markdown，可编辑后保存）</label>
          <textarea id="content_\${idx}" rows="10">\${escHtml(item.content||'')}</textarea>
          <div style="margin-top:10px">
            <button class="btn" onclick="saveDraft(\${idx})">💾 保存为草稿</button>
            <span id="save_result_\${idx}" class="muted" style="margin-left:10px"></span>
          </div>
        </div>\`);
      });
    } catch(e) {
      document.getElementById('results').innerHTML = '<div class="admin-card"><p class="err">采集失败：' + escHtml(e.message) + '</p></div>';
    }
    btn.textContent = '🕷️ 开始采集'; btn.disabled = false;
  }
  async function saveDraft(idx){
    const fd = new FormData();
    fd.append('title', document.getElementById('title_'+idx).value);
    fd.append('content', document.getElementById('content_'+idx).value);
    fd.append('excerpt', document.getElementById('excerpt_'+idx).value);
    fd.append('cover', document.getElementById('cover_'+idx).value);
    fd.append('source', document.getElementById('src_'+idx).value);
    fd.append('category_id', document.getElementById('cat_'+idx).value);
    fd.append('save_images', document.getElementById('save_images_cb').checked ? '1' : '0');
    fd.append('add_source', document.getElementById('add_src_cb').checked ? '1' : '0');
    const el0 = document.getElementById('save_result_'+idx);
    el0.textContent = document.getElementById('save_images_cb').checked ? '⏳ 正在转存图片并保存，图片多时需要一会儿…' : '⏳ 保存中…';
    const r = await fetch('/${ap}/scrape/save', { method: 'POST', body: fd });
    const j = await r.json();
    const el = document.getElementById('save_result_'+idx);
    if (j.ok) {
      var rp = j.report ? '（图片：成功 ' + j.report.ok + ' 张' + (j.report.fail ? '，失败 ' + j.report.fail + ' 张已保留原链接' : '') + (j.report.skipped ? '，超出上限 ' + j.report.skipped + ' 张未转存' : '') + '）' : '';
      el.innerHTML = '✅ 已保存草稿' + rp + ' <a href="/${ap}/post/'+j.id+'" target="_blank">去编辑</a>';
    } else {
      el.textContent = '❌ ' + (j.error || '保存失败');
    }
  }
  function escHtml(s){ return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
  </script>`;

  return adminLayout('文章采集', adminSidebar(ap, '/scrape'), form);
}

function extractMeta(html, name) {
  const og = html.match(new RegExp('<meta[^>]+property=["\']og:' + name + '["\'][^>]+content=["\'](.*?)["\']', 'i'));
  if (og) return og[1];
  const name2 = html.match(new RegExp('<meta[^>]+name=["\']' + name + '["\'][^>]+content=["\'](.*?)["\']', 'i'));
  if (name2) return name2[1];
  if (name === 'title') {
    const t = html.match(/<title[^>]*>(.*?)<\/title>/is);
    return t ? strip(t[1]) : '';
  }
  return '';
}

function extractContent(html) {
  let clean = html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(script|style|noscript|iframe|svg|form|button|select|textarea|nav|header|footer|aside)\b[\s\S]*?<\/\1>/gi, '');
  // 1. 常见正文容器（WordPress / 子比 / Typecho / 通用）
  const SEL = ['wp-posts-content', 'entry-content', 'wp-block-post-content', 'post-content', 'article-content', 'single-content', 'theme-box wp-posts-content', 'wp-posts-content', 'post-body', 'article-body', 'markdown-body', 'rich_media_content', 'content-body', 'post_content', 'entry'];
  let body = '';
  for (const c of SEL) { body = pickByClass(clean, c); if (body && strip(body).length > 80) break; body = ''; }
  if (!body) { const a = clean.match(/<article\b[\s\S]*?<\/article>/i) || clean.match(/<main\b[\s\S]*?<\/main>/i); body = a ? a[0] : (clean.match(/<body\b[\s\S]*<\/body>/i) || [clean])[0]; }
  // 2. 去掉正文里常见的杂项块
  const JUNK = /(comment|related|share|social|copyright|post-nav|navigation|breadcrumb|sidebar|author-box|reward|tags?-|meta|widget|ad-|advert|recommend|pay-box|zib-widget|article-header|article-avatar|article-title|user-info|post-metas|article-footer|avatar|follow|signin|action-|but |em09|notice|disclaimer|vip-privilege|the-end|post-tags)/i;
  body = removeByClass(body, JUNK);
  return htmlToMd(body);
}

// 找到 class 包含 name 的第一个元素（处理嵌套 div）
function pickByClass(html, name) {
  const re = new RegExp('<(div|section|article)\\b[^>]*class=["\'][^"\']*\\b' + name.replace(/[-]/g, '\\-') + '\\b[^"\']*["\'][^>]*>', 'i');
  const m = re.exec(html);
  if (!m) return '';
  return balanced(html, m.index, m[1]);
}
function balanced(html, start, tag) {
  const re = new RegExp('<(/?)' + tag + '\\b[^>]*>', 'gi');
  re.lastIndex = start; let depth = 0, mm;
  while ((mm = re.exec(html))) {
    depth += mm[1] ? -1 : 1;
    if (depth === 0) return html.slice(start, re.lastIndex);
  }
  return html.slice(start);
}
function removeByClass(html, junk) {
  for (let guard = 0; guard < 50; guard++) {
    const re = /<(div|section|ul|p)\b[^>]*class=["']([^"']*)["'][^>]*>/gi; let m, hit = null;
    while ((m = re.exec(html))) { if (junk.test(m[2]) && !/entry-content|post-content|article-content|wp-posts-content/.test(m[2])) { hit = m; break; } }
    if (!hit) break;
    const blk = balanced(html, hit.index, hit[1]);
    html = html.slice(0, hit.index) + html.slice(hit.index + blk.length);
  }
  return html;
}

const decode = s => String(s || '').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'")
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&amp;/g, '&');
const attr = (tag, n) => { const m = tag.match(new RegExp('\\s' + n + '\\s*=\\s*(["\'])([\\s\\S]*?)\\1', 'i')); return m ? decode(m[2]).trim() : ''; };

// HTML → Markdown（够用的简化版）
export function htmlToMd(html) {
  let h = String(html || '').replace(/\r\n?/g, '\n');
  // 代码块先保护起来
  const codes = [];
  h = h.replace(/<pre\b[^>]*>([\s\S]*?)<\/pre>/gi, (_, inner) => {
    const lang = (inner.match(/class=["'][^"']*(?:language|lang)-([\w+-]+)/i) || [])[1] || '';
    const txt = decode(inner.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ''));
    codes.push('\n```' + lang + '\n' + txt.replace(/\n+$/, '') + '\n```\n');
    return '\u0000C' + (codes.length - 1) + '\u0000';
  });
  h = h.replace(/\s+/g, ' ');
  // 图片
  h = h.replace(/<img\b[^>]*>/gi, t => {
    const src = attr(t, 'src'); if (!src || /^data:/i.test(src)) return '';
    const alt = (attr(t, 'alt') || '').replace(/[\[\]]/g, '');
    return '\n\n![' + alt + '](' + src.replace(/\s/g, '%20').replace(/\)/g, '%29') + ')\n\n';
  });
  // figure 说明
  h = h.replace(/<figcaption\b[^>]*>([\s\S]*?)<\/figcaption>/gi, (_, x) => '\n*' + x.replace(/<[^>]+>/g, '').trim() + '*\n');
  // 标题
  h = h.replace(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi, (_, n, x) => { const t = x.replace(/<[^>]+>/g, '').trim(); return t ? '\n\n' + '#'.repeat(Math.max(2, +n)) + ' ' + t + '\n\n' : ''; });
  // 链接
  h = h.replace(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi, (all, a, x) => {
    const href = attr('<a' + a + '>', 'href'), t = x.trim();
    if (!t) return ''; if (!href || /^(#|javascript:)/i.test(href) || t.includes('![')) return t;
    return '[' + t.replace(/<[^>]+>/g, '') + '](' + href + ')';
  });
  // 行内
  h = h.replace(/<(strong|b)\b[^>]*>([\s\S]*?)<\/\1>/gi, (_, __, x) => x.trim() ? '**' + x.trim() + '**' : '')
       .replace(/<(em|i)\b[^>]*>([\s\S]*?)<\/\1>/gi, (_, __, x) => x.trim() ? '*' + x.trim() + '*' : '')
       .replace(/<(del|s|strike)\b[^>]*>([\s\S]*?)<\/\1>/gi, (_, __, x) => '~~' + x.trim() + '~~')
       .replace(/<code\b[^>]*>([\s\S]*?)<\/code>/gi, (_, x) => '`' + decode(x.replace(/<[^>]+>/g, '')) + '`');
  // 引用
  h = h.replace(/<blockquote\b[^>]*>([\s\S]*?)<\/blockquote>/gi, (_, x) => '\n\n' + x.replace(/<\/?p\b[^>]*>/gi, '\n').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').split('\n').map(l => l.trim()).filter(Boolean).map(l => '> ' + l).join('\n') + '\n\n');
  // 列表
  h = h.replace(/<ol\b[^>]*>([\s\S]*?)<\/ol>/gi, (_, x) => { let n = 0; return '\n\n' + x.replace(/<li\b[^>]*>([\s\S]*?)<\/li>/gi, (_, y) => (++n) + '. ' + y.replace(/<[^>]+>/g, '').trim() + '\n') .replace(/<[^>]+>/g, '') + '\n'; });
  h = h.replace(/<ul\b[^>]*>([\s\S]*?)<\/ul>/gi, (_, x) => '\n\n' + x.replace(/<li\b[^>]*>([\s\S]*?)<\/li>/gi, (_, y) => '- ' + y.replace(/<[^>]+>/g, '').trim() + '\n').replace(/<[^>]+>/g, '') + '\n');
  // 表格（简单）
  h = h.replace(/<table\b[^>]*>([\s\S]*?)<\/table>/gi, (_, x) => {
    const rows = [...x.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map(r => [...r[1].matchAll(/<t[hd]\b[^>]*>([\s\S]*?)<\/t[hd]>/gi)].map(c => c[1].replace(/<[^>]+>/g, '').replace(/\|/g, '\\|').trim()));
    if (!rows.length) return '';
    const w = Math.max(...rows.map(r => r.length));
    const line = r => '| ' + Array.from({ length: w }, (_, i) => r[i] || '').join(' | ') + ' |';
    return '\n\n' + [line(rows[0]), '|' + ' --- |'.repeat(w), ...rows.slice(1).map(line)].join('\n') + '\n\n';
  });
  // 段落 / 换行 / 分隔线
  h = h.replace(/<hr\b[^>]*>/gi, '\n\n---\n\n').replace(/<br\s*\/?>/gi, '  \n').replace(/<\/(p|div|section|figure|li|tr)>/gi, '\n\n').replace(/<(p|div|section|figure)\b[^>]*>/gi, '\n\n');
  // 其余标签全部去掉
  h = h.replace(/<[^>]+>/g, '');
  h = decode(h);
  h = h.split('\n').map(l => l.replace(/[ \t]+$/g, l.endsWith('  ') ? '  ' : '').replace(/^[ \t]+/, '')).join('\n');
  h = h.replace(/\n{3,}/g, '\n\n').trim();
  return h.replace(/\u0000C(\d+)\u0000/g, (_, n) => codes[+n]);
}

// 懒加载图片：data-src / data-original 等换成 src
function fixLazy(html) {
  return html.replace(/<img\b[^>]*>/gi, tag => {
    const m = tag.match(/\s(?:data-src|data-original|data-lazy-src|data-actualsrc|data-url)=["']([^"']+)["']/i);
    if (!m) return tag;
    return tag.replace(/\ssrc=["'][^"']*["']/i, '').replace(/<img\b/i, `<img src="${m[1]}"`);
  });
}
// 相对地址 → 绝对地址
function absolutize(html, base) {
  return html.replace(/(<(?:img|a)\b[^>]*?\s(?:src|href)=["'])([^"']+)(["'])/gi, (all, a, u, b) => {
    if (/^(data:|#|mailto:|javascript:)/i.test(u)) return /^javascript:/i.test(u) ? a + '#' + b : all;
    try { return a + new URL(u.replace(/&amp;/g, '&'), base).href + b; } catch { return all; }
  });
}

const MAX_IMG = 40;
const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif', 'image/webp': 'webp', 'image/avif': 'avif', 'image/svg+xml': 'svg' };

async function grab(env, cfg, url, referer) {
  const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/124 Safari/537.36', Referer: referer || new URL(url).origin + '/', Accept: 'image/avif,image/webp,image/*,*/*;q=0.8' } });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const type = (r.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  const ext = EXT[type];
  if (!ext) throw new Error('不是图片：' + type);
  const len = +r.headers.get('content-length') || 0;
  if (len > 10 * 1024 * 1024) throw new Error('超过 10MB');
  const buf = await r.arrayBuffer();
  if (buf.byteLength > 10 * 1024 * 1024) throw new Error('超过 10MB');
  const name = (decodeURIComponent(new URL(url).pathname.split('/').pop() || 'img').replace(/\.[^.]+$/, '').replace(/[^\w\u4e00-\u9fa5-]/g, '').slice(0, 40) || 'img') + '.' + ext;
  const res = await upload(env, cfg, new File([buf], name, { type }));
  return res.url || res;
}

// 把正文和封面里的外部图片转存到当前存储，失败的保留原链接
async function rehostImages(env, cfg, html, cover, pageUrl) {
  const report = { ok: 0, fail: 0, skipped: 0 };
  const isOwn = u => /^\/media\//.test(u) || (cfg.r2_public_url && u.startsWith(cfg.r2_public_url)) || (cfg.s3_public_url && u.startsWith(cfg.s3_public_url));
  const urls = [];
  const add = u => { u = u.replace(/&amp;/g, '&'); if (/^https?:\/\//i.test(u) && !isOwn(u) && !urls.includes(u)) urls.push(u); };
  html.replace(/<img\b[^>]*?\ssrc=["']([^"']+)["']/gi, (_, u) => add(u));
  html.replace(/!\[[^\]]*\]\(([^)\s]+)\)/g, (_, u) => add(u));
  if (cover && /^https?:\/\//i.test(cover) && !isOwn(cover) && !urls.includes(cover)) urls.unshift(cover);
  const map = {};
  const todo = urls.slice(0, MAX_IMG); report.skipped = Math.max(0, urls.length - MAX_IMG);
  for (let i = 0; i < todo.length; i += 5) {
    await Promise.all(todo.slice(i, i + 5).map(async u => {
      try { map[u] = await grab(env, cfg, u, pageUrl); report.ok++; } catch (e) { report.fail++; console.log('转存失败', u, e.message); }
    }));
  }
  const out = html.replace(/(<img\b[^>]*?\ssrc=["'])([^"']+)(["'])/gi, (all, a, u, b) => { const k = u.replace(/&amp;/g, '&'); return map[k] ? a + map[k] + b : all; })
    .replace(/\s(?:srcset|data-srcset)=["'][^"']*["']/gi, '')
    .replace(/(!\[[^\]]*\]\()([^)\s]+)(\))/g, (all, a, u, b) => map[u] ? a + map[u] + b : all);
  return { html: out, cover: map[cover] || cover, report };
}
