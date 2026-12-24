import { adminLayout, adminSidebar } from '../views.js';
import { esc } from '../lib/seo.js';
import { randHex } from '../lib/crypto.js';

const MAX_FILE = 10 * 1024 * 1024; // 10 MB
const now = () => Date.now();

// mysqldump 默认不写列名时使用 Typecho 标准表结构的列顺序
const DEFAULT_COLS = {
  contents: ['cid', 'title', 'slug', 'created', 'modified', 'text', 'order', 'authorId', 'template', 'type', 'status', 'password', 'commentsNum', 'allowComment', 'allowPing', 'allowFeed', 'parent', 'views', 'agree'],
  metas: ['mid', 'name', 'slug', 'type', 'description', 'count', 'order', 'parent'],
  relationships: ['cid', 'mid'],
};

// Generate a URL-safe slug from a string; falls back to random hex.
const slugify = s =>
  String(s || '').trim().toLowerCase()
    .replace(/[^\w\u4e00-\u9fa5-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80) || randHex(4);

// Extract the text between the first occurrence of <tag>…</tag> (non-greedy).
function extractTag(xml, tag) {
  const m = xml.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i'));
  return m ? m[1].trim() : '';
}

// Extract all text matches for a given regex globally.
function extractAll(xml, re) {
  const results = [];
  let m;
  const g = new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g');
  while ((m = g.exec(xml)) !== null) results.push(m);
  return results;
}

// Decode XML character entities and CDATA sections.
function decodeXml(s) {
  return String(s || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, (_, inner) => inner)
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n));
}

// ─── WordPress WXR parser ─────────────────────────────────────────────────────

function parseWxr(xml) {
  // 1. Collect attachment id → url mapping
  const attachments = {};
  const itemBlocks = extractAll(xml, /<item>([\s\S]*?)<\/item>/);
  for (const [, block] of itemBlocks) {
    if (extractTag(block, 'wp:post_type') !== 'attachment') continue;
    const id = extractTag(block, 'wp:post_id');
    const url = extractTag(block, 'wp:attachment_url');
    if (id && url) attachments[id] = url;
  }

  // 2. Parse wp:category blocks for parent–child hierarchy
  const catDefs = {};
  const catDefBlocks = extractAll(xml, /<wp:category>([\s\S]*?)<\/wp:category>/);
  for (const [, block] of catDefBlocks) {
    const nicename = extractTag(block, 'wp:cat_nicename');
    const name = decodeXml(extractTag(block, 'wp:cat_name'));
    const parent = extractTag(block, 'wp:category_parent'); // nicename of parent, or empty
    if (nicename) catDefs[nicename] = { nicename, name: name || nicename, parent: parent || '' };
  }

  // 3. Parse posts
  const posts = [];
  const categories = {}; // nicename → { name, nicename, parent }
  const tags = new Set();

  for (const [, block] of itemBlocks) {
    if (extractTag(block, 'wp:post_type') !== 'post') continue;

    const title = decodeXml(extractTag(block, 'title'));
    const postName = extractTag(block, 'wp:post_name');
    const pubDate = extractTag(block, 'pubDate');
    const content = decodeXml(extractTag(block, 'content:encoded'));
    const excerpt = decodeXml(extractTag(block, 'excerpt:encoded'));
    const status = extractTag(block, 'wp:status'); // publish / draft
    const postId = extractTag(block, 'wp:post_id');

    // Categories and tags from <category domain="…" nicename="…">
    const catMatches = extractAll(block, /<category\s+domain="category"\s+nicename="([^"]*)"[^>]*>([\s\S]*?)<\/category>/);
    const tagMatches = extractAll(block, /<category\s+domain="post_tag"\s+nicename="([^"]*)"[^>]*>([\s\S]*?)<\/category>/);

    let primaryCatNicename = '';
    for (const [, nicename, rawName] of catMatches) {
      const name = decodeXml(rawName.replace(/<!\[CDATA\[|\]\]>/g, '').trim()) || nicename;
      categories[nicename] = { nicename, name, parent: (catDefs[nicename] || {}).parent || '' };
      if (!primaryCatNicename) primaryCatNicename = nicename;
    }
    for (const [, , rawName] of tagMatches) {
      const name = decodeXml(rawName.replace(/<!\[CDATA\[|\]\]>/g, '').trim());
      if (name) tags.add(name);
    }

    // Post meta
    let priceCents = 0;
    let accessType = 'free';
    let thumbnailId = '';

    const metaBlocks = extractAll(block, /<wp:postmeta>([\s\S]*?)<\/wp:postmeta>/);
    for (const [, mb] of metaBlocks) {
      const key = extractTag(mb, 'wp:meta_key');
      const val = decodeXml(extractTag(mb, 'wp:meta_value'));
      if (key === 'zib_post_price') {
        const n = parseFloat(val);
        if (!isNaN(n)) priceCents = Math.round(n * 100);
      } else if (key === 'zib_post_view_type') {
        accessType = val === 'pay' ? 'paid' : val === 'vip' ? 'member' : 'free';
      } else if (key === '_thumbnail_id') {
        thumbnailId = val;
      }
    }

    const cover = thumbnailId ? (attachments[thumbnailId] || '') : '';
    const slug = slugify(postName || title);
    const createdAt = pubDate ? new Date(pubDate).getTime() : now();

    posts.push({
      title,
      slug,
      content,
      excerpt,
      published: status === 'publish' ? 1 : 0,
      priceCents,
      accessType,
      cover,
      createdAt,
      catNicename: primaryCatNicename,
      tags: [...tagMatches.map(([, , rawName]) => decodeXml(rawName.replace(/<!\[CDATA\[|\]\]>/g, '').trim()))].filter(Boolean).join(','),
    });
  }

  return { posts, categories: Object.values(categories), tags: [...tags] };
}

// ─── Typecho SQL parser ───────────────────────────────────────────────────────

function parseTypechoSql(sql) {
  // 逐字符解析 INSERT INTO `xxx_表名` (列) VALUES (...),(...);  正确处理 MySQL 转义（\n \r \' \\ 等）
  function extractInserts(src, tableSuffix) {
    const rows = [];
    const head = new RegExp('INSERT\\s+(?:IGNORE\\s+)?INTO\\s+`?([\\w]*' + tableSuffix + ')`?\\s*(?:\\(([^)]*)\\))?\\s*VALUES\\s*', 'gi');
    let m;
    while ((m = head.exec(src))) {
      const cols = m[2] ? m[2].split(',').map(c => c.trim().replace(/`/g, '')) : DEFAULT_COLS[tableSuffix] || [];
      let i = head.lastIndex;
      while (i < src.length) {
        while (i < src.length && /[\s,]/.test(src[i])) i++;
        if (src[i] !== '(') break;
        i++;
        const vals = []; let cur = '', inStr = false, quoted = false;
        for (; i < src.length; i++) {
          const ch = src[i];
          if (inStr) {
            if (ch === '\\') { const n = src[++i]; cur += { n: '\n', r: '\r', t: '\t', '0': '\0', Z: '\x1a', b: '\b' }[n] ?? n; continue; }
            if (ch === "'") { if (src[i + 1] === "'") { cur += "'"; i++; continue; } inStr = false; continue; }
            cur += ch; continue;
          }
          if (ch === "'") { inStr = true; quoted = true; continue; }
          if (ch === ',' || ch === ')') {
            const v = cur.trim(); vals.push(quoted ? cur : (v === 'NULL' ? null : v)); cur = ''; quoted = false;
            if (ch === ')') { i++; break; }
            continue;
          }
          cur += ch;
        }
        const obj = {}; cols.forEach((c, k) => { obj[c] = vals[k] ?? null; }); rows.push(obj);
        while (i < src.length && /\s/.test(src[i])) i++;
        if (src[i] === ';') { i++; break; }
      }
      head.lastIndex = i;
    }
    return rows;
  }

  const contentRows = extractInserts(sql, 'contents');
  const metaRows = extractInserts(sql, 'metas');
  const relRows = extractInserts(sql, 'relationships');

  // Build mid → meta map
  const metas = {};
  for (const r of metaRows) {
    const mid = String(r.mid || r.id || '');
    if (mid) metas[mid] = r;
  }

  // Build cid → [mid] map
  const cidToMids = {};
  for (const r of relRows) {
    const cid = String(r.cid || '');
    const mid = String(r.mid || '');
    if (cid && mid) {
      (cidToMids[cid] = cidToMids[cid] || []).push(mid);
    }
  }

  const posts = [];
  const categories = {};
  const tagSet = new Set();

  for (const r of contentRows) {
    if ((r.type || '') !== 'post') continue;
    if ((r.status || '') !== 'publish' && (r.status || '') !== 'draft') continue;

    // Strip Typecho markdown prefix
    let content = normalizeText(String(r.text || ''));

    const title = String(r.title || '');
    const slug = slugify(r.slug || title);
    const createdAt = r.created ? +r.created * 1000 : now();
    const published = (r.status || '') === 'publish' ? 1 : 0;
    const cid = String(r.cid || r.id || '');

    let catNicename = '';
    const tagNames = [];

    for (const mid of (cidToMids[cid] || [])) {
      const meta = metas[mid];
      if (!meta) continue;
      if (meta.type === 'category') {
        const nicename = slugify(meta.slug || meta.name || '');
        const pm = meta.parent && meta.parent !== '0' ? metas[String(meta.parent)] : null;
        const parent = pm ? slugify(pm.slug || pm.name || '') : '';
        if (pm) { const pn = slugify(pm.slug || pm.name || ''); if (!categories[pn]) categories[pn] = { nicename: pn, name: String(pm.name || pn), parent: '' }; }
        categories[nicename] = { nicename, name: String(meta.name || nicename), parent };
        if (!catNicename) catNicename = nicename;
      } else if (meta.type === 'tag') {
        const name = String(meta.name || '');
        if (name) { tagSet.add(name); tagNames.push(name); }
      }
    }

    const views = +(r.views || 0) || 0;
    posts.push({
      title,
      slug,
      content,
      views,
      excerpt: '',
      published,
      priceCents: 0,
      accessType: 'free',
      cover: '',
      createdAt,
      catNicename,
      tags: tagNames.join(','),
    });
  }

  return { posts, categories: Object.values(categories), tags: [...tagSet] };
}


// 修正导入正文：去 <!--markdown-->、把字面量 \r\n 还原成换行
export function normalizeText(t) {
  let s = String(t || '');
  s = s.replace(/^\s*<!--\s*markdown\s*-->\s*/i, '');
  // 被二次转义的换行（正文里出现了两个字符 \ r \ n）
  if (/\\r\\n|\\n/.test(s) && (s.match(/\\r\\n|\\n/g) || []).length > (s.match(/\n/g) || []).length) {
    s = s.replace(/\\r\\n/g, '\n').replace(/\\n/g, '\n').replace(/\\r/g, '\n').replace(/\\t/g, '\t').replace(/\\"/g, '"').replace(/\\'/g, "'");
  }
  return s.replace(/\r\n?/g, '\n');
}

// Typecho 自带“备份与恢复”导出的 .dat 文件（var/Widget/Backup.php 格式）
//   文件头/尾：%TYPECHO_BACKUP_XXXX%
//   每条记录：pack('vvV', type, len(header), len(body)) + header(JSON：字段名→字节长度) + body(各字段值依次拼接) + md5(前面全部)
//   type：1=内容 3=分类标签 4=关联 （2 评论、5 自定义字段、6 用户、7 选项 忽略）
function parseTypechoDat(buf) {
  const u8 = new Uint8Array(buf), td = new TextDecoder('utf-8');
  const head = td.decode(u8.slice(0, 21));
  if (!/^%TYPECHO_BACKUP_[\w]{4}%$/.test(head)) throw new Error('不是 Typecho 备份文件（文件头不对）');
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  let off = 21; const tables = { 1: [], 3: [], 4: [] };
  let bad = 0;
  while (off + 8 <= u8.length - 21) {
    const type = dv.getUint16(off, true), hl = dv.getUint16(off + 2, true), bl = dv.getUint32(off + 4, true);
    const hStart = off + 8, bStart = hStart + hl, end = bStart + bl;
    if (end + 32 > u8.length || hl === 0) { bad++; break; }
    let schema;
    try { schema = JSON.parse(td.decode(u8.slice(hStart, bStart))); } catch { bad++; break; }
    if (tables[type]) {
      const row = {}; let p = bStart;
      for (const [k, len] of Object.entries(schema)) {
        if (len === null) { row[k] = null; continue; }
        row[k] = td.decode(u8.slice(p, p + len)); p += len;
      }
      tables[type].push(row);
    }
    off = end + 32; // 跳过 md5
  }
  if (!tables[1].length) throw new Error('备份文件里没有读到文章' + (bad ? '（文件可能已损坏或版本不兼容）' : ''));
  return tables;
}

// 把 .dat 的三张表转换成和 SQL 导入相同的结构
function datToSql(tables) {
  const q = v => v === null || v === undefined ? 'NULL' : "'" + String(v).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n').replace(/\r/g, '\\r') + "'";
  const ins = (name, rows) => rows.length ? `INSERT INTO \`typecho_${name}\` (${Object.keys(rows[0]).map(k => '`' + k + '`').join(',')}) VALUES ` + rows.map(r => '(' + Object.keys(rows[0]).map(k => q(r[k])).join(',') + ')').join(',') + ';\n' : '';
  return ins('contents', tables[1]) + ins('metas', tables[3]) + ins('relationships', tables[4]);
}

// ─── Write to D1 ─────────────────────────────────────────────────────────────

const normT = t => String(t || '').normalize('NFKC').replace(/\s+/g, '').toLowerCase();
async function writeToDb(env, { posts, categories: categories0 }, mode = 'merge', dry = false) {
  let categories = categories0;
  const ts = now();
  // 文件内部先去重（slug 或标题相同只保留一篇）
  const seen = new Set(), list = [];
  let dupInFile = 0;
  for (const p of posts) {
    const tk = 't:' + normT(p.title), sk = 's:' + p.slug;
    if (seen.has(tk) || seen.has(sk)) { dupInFile++; continue; }
    seen.add(tk); seen.add(sk); list.push(p);
  }

  // 现有文章：按 slug / 标题索引
  const existing = (await env.DB.prepare('SELECT id,slug,title,content FROM posts').all()).results;
  const bySlug = new Map(existing.map(r => [r.slug, r]));
  const byTitle = new Map(existing.map(r => [normT(r.title), r]));
  const stat = { added: 0, merged: 0, skipped: dupInFile, unchanged: 0, categories: 0, dupInFile };

  const plan = [];
  for (const p of list) {
    const hit = mode === 'overwrite' ? null : (bySlug.get(p.slug) || byTitle.get(normT(p.title)));
    if (hit) {
      if (mode === 'skip') { stat.skipped++; continue; }
      if (String(hit.content || '') === String(p.content || '')) { stat.unchanged++; continue; }
      stat.merged++; plan.push({ p, id: hit.id });
    } else { stat.added++; plan.push({ p, id: null }); }
  }
  const catSlugs = new Set((await env.DB.prepare('SELECT slug FROM categories').all()).results.map(r => r.slug));
  stat.categories = categories.filter(c => !catSlugs.has(c.nicename)).length;
  if (dry) return stat;

  if (mode === 'overwrite') await env.DB.prepare('DELETE FROM posts').run();

  // 分类
  // 同名分类视为同一个（不区分大小写、去空格），不重复创建
  const exCats = (await env.DB.prepare('SELECT id,slug,name FROM categories').all()).results;
  const catByName = new Map(exCats.map(c => [String(c.name).trim().toLowerCase(), c]));
  const seenName = new Set();
  categories = categories.filter(c => { const k = String(c.name || c.nicename).trim().toLowerCase(); if (seenName.has(k)) return false; seenName.add(k); return true; });
  const alias = {};
  for (const c of categories) { const hit = catByName.get(String(c.name || '').trim().toLowerCase()); if (hit && hit.slug !== c.nicename) { alias[c.nicename] = hit.slug; catSlugs.add(c.nicename); } }
  const catStmts = categories.filter(c => !catSlugs.has(c.nicename)).map(c =>
    env.DB.prepare('INSERT OR IGNORE INTO categories(name,slug,description,sort,parent_id) VALUES(?,?,?,?,?)').bind(c.name, c.nicename, '', 0, null));
  for (let i = 0; i < catStmts.length; i += 100) await env.DB.batch(catStmts.slice(i, i + 100));
  const catSlugToId = {};
  for (const c of (await env.DB.prepare('SELECT slug,id FROM categories').all()).results) catSlugToId[c.slug] = c.id;
  const parentStmts = categories.filter(c => c.parent && catSlugToId[c.parent] && catSlugToId[c.nicename] && c.parent !== c.nicename)
    .map(c => env.DB.prepare('UPDATE categories SET parent_id=? WHERE id=? AND parent_id IS NULL').bind(catSlugToId[c.parent], catSlugToId[c.nicename]));
  for (let i = 0; i < parentStmts.length; i += 100) await env.DB.batch(parentStmts.slice(i, i + 100));

  // 文章
  const usedSlugs = new Set(mode === 'overwrite' ? [] : existing.map(r => r.slug));
  const stmts = [];
  for (const { p, id } of plan) {
    const catId = catSlugToId[alias[p.catNicename] || p.catNicename] || null;
    p.tags = [...new Set(String(p.tags || '').split(/[,，]/).map(t => t.trim()).filter(Boolean).map(t => t.toLowerCase()))].map(k => String(p.tags).split(/[,，]/).map(t => t.trim()).find(t => t.toLowerCase() === k)).join(',');
    if (id) {
      stmts.push(env.DB.prepare(
        `UPDATE posts SET title=?,content=?,excerpt=CASE WHEN ?<>'' THEN ? ELSE excerpt END,category_id=COALESCE(?,category_id),
         cover=CASE WHEN ?<>'' THEN ? ELSE cover END,tags=CASE WHEN ?<>'' THEN ? ELSE tags END,
         price_cents=CASE WHEN ?>0 THEN ? ELSE price_cents END,access_type=CASE WHEN ?>0 THEN ? ELSE access_type END,updated_at=? WHERE id=?`
      ).bind(p.title, p.content, p.excerpt || '', p.excerpt || '', catId, p.cover || '', p.cover || '', p.tags || '', p.tags || '',
        p.priceCents || 0, p.priceCents || 0, p.priceCents || 0, p.accessType || 'free', ts, id));
    } else {
      let slug = p.slug || randHex(4);
      if (usedSlugs.has(slug)) { let n = 2; while (usedSlugs.has(`${slug}-${n}`)) n++; slug = `${slug}-${n}`; }
      usedSlugs.add(slug);
      stmts.push(env.DB.prepare(
        `INSERT INTO posts(title,slug,category_id,excerpt,content,price_cents,cover,seo_title,seo_desc,og_image,published,created_at,updated_at,views,pinned,tags,access_type)
         VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
      ).bind(p.title, slug, catId, p.excerpt || '', p.content, p.priceCents || 0, p.cover || '', '', '', '', p.published, p.createdAt, ts, p.views || 0, 0, p.tags || '', p.accessType || 'free'));
    }
  }
  for (let i = 0; i < stmts.length; i += 50) await env.DB.batch(stmts.slice(i, i + 50));
  return stat;
}

// ─── 修复已导入文章 ───────────────────────────────────────────────────────────
const looksHtml = t => (t.match(/<(p|div|span|a|img|h[1-6]|ul|li|br|strong|section)\b[^>]*>/gi) || []).length >= 3;

async function repairScan(env) {
  const rows = (await env.DB.prepare('SELECT id,title,slug,content,created_at,views FROM posts ORDER BY id').all()).results;
  const fixText = [], htmlPosts = [], groups = {};
  for (const r of rows) {
    const c = String(r.content || '');
    if (normalizeText(c) !== c) fixText.push(r);
    if (looksHtml(c) && /\sclass=["']|\sstyle=["']|data-src=/i.test(c)) htmlPosts.push(r);
    const t = normT(r.title);
    if (t) (groups[t] = groups[t] || []).push(r);
  }
  const dups = Object.values(groups).filter(g => g.length > 1);
  return { total: rows.length, fixText, htmlPosts, dups };
}

async function repairApply(env, opt) {
  const sc = await repairScan(env); const ts = now(); const done = { text: 0, html: 0, dupRemoved: 0 };
  const stmts = [];
  const changed = new Map();
  if (opt.text) for (const r of sc.fixText) { changed.set(r.id, normalizeText(r.content)); done.text++; }
  if (opt.html) {
    const { htmlToMd } = await import('./scrape.js');
    for (const r of sc.htmlPosts) {
      const src = changed.get(r.id) ?? r.content;
      const keep = [];
      const prot = String(src).replace(/<!--\s*paywall\s*-->|\[\/?pay\]|\[(?:bilibili|youtube)\s+[^\]]+\]/gi, x => { keep.push(x.trim()); return '\n\n@@K' + (keep.length - 1) + '@@\n\n'; });
      const md = htmlToMd(prot.replace(/\n/g, '<br>')).replace(/@@K(\d+)@@/g, (_, n) => keep[+n]);
      changed.set(r.id, md); done.html++;
    }
  }
  for (const [id, c] of changed) stmts.push(env.DB.prepare('UPDATE posts SET content=?,updated_at=? WHERE id=?').bind(c, ts, id));
  if (opt.dups) {
    for (const g of sc.dups) {
      // 保留：内容最长的一篇（内容相同时保留最早的）
      const keep = [...g].sort((a, b) => String(b.content || '').length - String(a.content || '').length || a.id - b.id)[0];
      for (const r of g) if (r.id !== keep.id) {
        stmts.push(env.DB.prepare('UPDATE orders SET post_id=? WHERE post_id=?').bind(keep.id, r.id));
        stmts.push(env.DB.prepare('UPDATE page_views SET post_id=? WHERE post_id=?').bind(keep.id, r.id));
        stmts.push(env.DB.prepare('UPDATE posts SET views=COALESCE(views,0)+? WHERE id=?').bind(r.views || 0, keep.id));
        stmts.push(env.DB.prepare('DELETE FROM posts WHERE id=?').bind(r.id));
        done.dupRemoved++;
      }
    }
  }
  for (let i = 0; i < stmts.length; i += 50) {
    try { await env.DB.batch(stmts.slice(i, i + 50)); }
    catch (e) { // page_views 主键冲突等：逐条执行，忽略冲突
      for (const st of stmts.slice(i, i + 50)) { try { await st.run(); } catch {} }
    }
  }
  return done;
}

// ─── Route handler ────────────────────────────────────────────────────────────
async function readUpload(req, field) {
  const fd = await req.formData();
  const file = fd.get(field);
  if (!file || !file.size) throw new Error('未选择文件');
  if (file.size > MAX_FILE) throw new Error('文件超过 10 MB，请分批导入');
  return { fd, file };
}

export async function importAdmin(req, env, cfg, ap, sub) {
  const m = req.method;
  const J = (o, st = 200) => Response.json(o, { status: st });

  if ((sub === '/import/wordpress' || sub === '/import/typecho') && m === 'POST') {
    let fd, file;
    try { ({ fd, file } = await readUpload(req, sub === '/import/wordpress' ? 'wxr_file' : 'typecho_file')); } catch (e) { return J({ error: e.message }, 400); }
    const mode = ['merge', 'skip', 'overwrite'].includes(String(fd.get('mode'))) ? String(fd.get('mode')) : 'merge';
    const dry = fd.get('action') !== 'import';
    if (mode === 'overwrite' && !dry && fd.get('confirm') !== '覆盖') return J({ error: '覆盖模式需要输入“覆盖”二字确认' }, 400);
    let parsed;
    try {
      if (sub === '/import/wordpress') parsed = parseWxr(await file.text());
      else if (/\.dat$/i.test(file.name)) parsed = parseTypechoSql(datToSql(parseTypechoDat(await file.arrayBuffer())));
      else parsed = parseTypechoSql(await file.text());
    } catch (e) { return J({ error: '解析失败：' + e.message }, 400); }
    if (!parsed.posts.length) return J({ error: '文件里没有找到文章。SQL 文件需包含 typecho_contents 表的数据。' }, 400);
    parsed.posts.forEach(p => { p.content = normalizeText(p.content); });
    try {
      const st = await writeToDb(env, parsed, mode, dry);
      return J({ ok: true, dry, mode, total: parsed.posts.length, tags: parsed.tags.length, ...st });
    } catch (e) { return J({ error: '写入失败：' + e.message }, 500); }
  }

  if (sub === '/import/repair' && m === 'POST') {
    const fd = await req.formData();
    if (fd.get('action') === 'scan') {
      const sc = await repairScan(env);
      return J({ total: sc.total, text: sc.fixText.map(r => r.title), html: sc.htmlPosts.map(r => r.title),
        dups: sc.dups.map(g => ({ title: g[0].title, n: g.length })) });
    }
    const done = await repairApply(env, { text: fd.get('text') === '1', html: fd.get('html') === '1', dups: fd.get('dups') === '1' });
    return J({ ok: true, ...done });
  }

  if (sub === '/import' && m === 'GET') {
    const box = (id, title, desc, accept, field) => `<div class="admin-card">
  <h3>${title}</h3><p class="muted">${desc}</p>
  <input type="file" id="${id}_file" accept="${accept}" style="display:block;margin:8px 0 12px">
  <label>遇到已存在的同名文章（标题或网址相同）时：</label>
  <div style="display:flex;gap:16px;flex-wrap:wrap;margin:6px 0 12px;font-size:14px">
    <label style="font-weight:400"><input type="radio" name="${id}_mode" value="merge" checked style="width:auto"> 合并（用导入的内容更新它）<b>推荐</b></label>
    <label style="font-weight:400"><input type="radio" name="${id}_mode" value="skip" style="width:auto"> 跳过（保留现有的，不动）</label>
    <label style="font-weight:400;color:#b91c1c"><input type="radio" name="${id}_mode" value="overwrite" style="width:auto"> 覆盖（先删除全部现有文章再导入）</label>
  </div>
  <button class="btn btn-outline" onclick="doImport('${id}','${field}','preview')">🔍 预览</button>
  <button class="btn" onclick="doImport('${id}','${field}','import')" id="${id}_go" style="display:none">📥 确认导入</button>
  <div id="${id}_res" style="margin-top:12px"></div></div>`;
    const content = `
<div class="admin-card" style="background:#f0f9ff;font-size:13px;line-height:1.8">
  💡 导入<b>默认不删除</b>现有文章。标题或网址相同的视为同一篇，按你选的方式合并或跳过；导入文件里重复的文章只导入一次。<br>
  ⚠️ 导入或修复前，建议先到「博客备份」下载一份备份。
</div>
${box('wp', 'WordPress / 子比主题', 'WordPress 后台 → 工具 → 导出 → 所有内容，得到 .xml 文件。子比的价格和付费类型会一起导入。', '.xml', 'wxr_file')}
${box('tc', 'Typecho', '支持两种文件：① Typecho 后台「备份与恢复」导出的 <b>.dat</b> 文件；② 数据库导出的 <b>.sql</b> 文件（需包含 typecho_contents / metas / relationships 表）。', '.sql,.txt,.dat', 'typecho_file')}

<div class="admin-card">
  <h3>🛠 修复已导入的文章</h3>
  <p class="muted">处理之前导入留下的问题：<code>\\r\\n</code> 乱码、<code>&lt;!--markdown--&gt;</code> 前缀、正文里夹着网页代码、重复文章。先扫描，看清楚再修复。</p>
  <button class="btn btn-outline" onclick="scanRepair()">🔍 扫描</button>
  <div id="rp_res" style="margin-top:12px"></div>
</div>

<script>
function escHtml(s){ return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
var base = location.pathname.replace(/\\/import.*/, '');
async function doImport(id, field, action) {
  var file = document.getElementById(id + '_file').files[0];
  if (!file) { alert('请先选择文件'); return; }
  var mode = document.querySelector('input[name=' + id + '_mode]:checked').value;
  var fd = new FormData(); fd.append(field, file); fd.append('mode', mode); fd.append('action', action);
  if (action === 'import' && mode === 'overwrite') {
    var c = prompt('⚠️ 覆盖模式会先删除博客里【全部】现有文章，无法撤销！\\n确定的话请输入：覆盖');
    if (c !== '覆盖') return; fd.append('confirm', c);
  }
  var res = document.getElementById(id + '_res'); res.innerHTML = '<span class="muted">处理中，文件大时需要一会儿…</span>';
  try {
    var r = await fetch(base + (id === 'wp' ? '/import/wordpress' : '/import/typecho'), { method: 'POST', body: fd });
    var d = await r.json();
    if (d.error) { res.innerHTML = '<p class="err">❌ ' + escHtml(d.error) + '</p>'; document.getElementById(id + '_go').style.display = 'none'; return; }
    var line = '新增 <b>' + d.added + '</b> 篇 · 合并更新 <b>' + d.merged + '</b> 篇 · 内容相同跳过 <b>' + d.unchanged + '</b> 篇' + (d.skipped ? ' · 跳过 <b>' + d.skipped + '</b> 篇' : '') + ' · 新分类 <b>' + d.categories + '</b> 个';
    if (d.dupInFile) line += '<br><span class="muted">（文件里有 ' + d.dupInFile + ' 篇重复，只算一次）</span>';
    if (d.dry) {
      res.innerHTML = '<div class="admin-card" style="background:#f0fdf4;padding:12px 16px">文件里共 ' + d.total + ' 篇文章。导入后将会：<br>' + line + (d.mode === 'overwrite' ? '<br><b class="err">覆盖模式：会先删除全部现有文章！</b>' : '') + '</div>';
      document.getElementById(id + '_go').style.display = '';
    } else {
      res.innerHTML = '<div class="admin-card" style="background:#f0fdf4;padding:12px 16px">✅ 导入完成：' + line + '</div>';
      document.getElementById(id + '_go').style.display = 'none';
    }
  } catch (e) { res.innerHTML = '<p class="err">❌ ' + escHtml(e.message) + '</p>'; }
}
async function scanRepair() {
  var res = document.getElementById('rp_res'); res.innerHTML = '<span class="muted">扫描中…</span>';
  var fd = new FormData(); fd.append('action', 'scan');
  var d = await (await fetch(base + '/import/repair', { method: 'POST', body: fd })).json();
  var li = function (a) { return a.length ? '<details><summary class="muted">查看列表</summary><ul style="font-size:13px;max-height:200px;overflow:auto">' + a.slice(0, 200).map(function (t) { return '<li>' + escHtml(t) + '</li>'; }).join('') + '</ul></details>' : ''; };
  res.innerHTML = '<p>共 ' + d.total + ' 篇文章，发现：</p>'
    + '<label style="font-weight:400"><input type="checkbox" id="rp_text" style="width:auto" ' + (d.text.length ? 'checked' : 'disabled') + '> <b>' + d.text.length + '</b> 篇有 \\\\r\\\\n 乱码或 &lt;!--markdown--&gt; 前缀 → 还原成正常换行</label>' + li(d.text)
    + '<label style="font-weight:400"><input type="checkbox" id="rp_html" style="width:auto" ' + (d.html.length ? '' : 'disabled') + '> <b>' + d.html.length + '</b> 篇正文夹着网页代码（class/style 等）→ 转成干净的 Markdown</label>' + li(d.html)
    + '<label style="font-weight:400"><input type="checkbox" id="rp_dups" style="width:auto" ' + (d.dups.length ? '' : 'disabled') + '> <b>' + d.dups.length + '</b> 组标题重复的文章 → 每组只保留内容最长的一篇，其余删除（订单和阅读量转到保留的那篇）</label>'
    + li(d.dups.map(function (g) { return g.title + '（' + g.n + ' 篇）'; }))
    + '<div style="margin-top:12px"><button class="btn" onclick="applyRepair()">🛠 开始修复</button></div>';
}
async function applyRepair() {
  var t = document.getElementById('rp_text').checked, h = document.getElementById('rp_html').checked, du = document.getElementById('rp_dups').checked;
  if (!t && !h && !du) { alert('请至少勾选一项'); return; }
  if (!confirm('确定开始修复？' + (du ? '\\n重复文章会被删除，无法撤销。' : '') + '\\n建议先下载备份。')) return;
  var fd = new FormData(); fd.append('text', t ? '1' : '0'); fd.append('html', h ? '1' : '0'); fd.append('dups', du ? '1' : '0');
  var res = document.getElementById('rp_res'); res.innerHTML = '<span class="muted">修复中…</span>';
  var d = await (await fetch(base + '/import/repair', { method: 'POST', body: fd })).json();
  res.innerHTML = '<div class="admin-card" style="background:#f0fdf4;padding:12px 16px">✅ 修复完成：乱码 ' + d.text + ' 篇，网页代码转换 ' + d.html + ' 篇，删除重复 ' + d.dupRemoved + ' 篇。<br><a href="' + base + '/import">再扫描一次</a></div>';
}
</script>`;
    return adminLayout('数据导入', adminSidebar(ap, '/import'), content);
  }
  return null;
}
