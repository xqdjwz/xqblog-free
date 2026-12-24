import { adminLayout, adminSidebar } from '../views.js';
import { esc } from '../lib/seo.js';
import { randHex } from '../lib/crypto.js';
import { upload } from '../lib/storage.js';
import { imgProcScript } from '../lib/imgproc.js';
import { htmlToMd } from './scrape.js';

const slugify = s => String(s || '').trim().toLowerCase().replace(/[^\w\u4e00-\u9fa5-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80) || randHex(4);
const now = () => Date.now();

// access_type 显示标签
function accessBadge(type, priceCents) {
  if (type === 'member') return '<span class="badge" style="background:#dbeafe;color:#1d4ed8">会员专享</span>';
  if (type === 'paid_or_member') return '<span class="badge" style="background:#fce7f3;color:#9d174d">付费/会员</span>';
  if (type === 'paid' || priceCents > 0) return `<span class="badge badge-paid">¥${(priceCents / 100).toFixed(2)}</span>`;
  return '';
}

export async function postsAdmin(req, env, cfg, url, ap, sub) {
  const m = req.method;
  if (sub === '/posts' && m === 'POST') {
    const f = await req.formData();
    if (f.get('_toid') === '1') {
      // 按发布时间从早到晚重新编号 1、2、3…，旧链接存进 old_slug 自动 301 跳转
      const rows = (await env.DB.prepare('SELECT id, slug, old_slug FROM posts ORDER BY created_at ASC, id ASC').all()).results;
      const tmp = rows.map(r => env.DB.prepare("UPDATE posts SET slug='tmp-'||id, old_slug=CASE WHEN COALESCE(old_slug,'')='' AND slug NOT GLOB '[0-9]*' THEN slug ELSE old_slug END WHERE id=?").bind(r.id));
      const fin = rows.map((r, i) => env.DB.prepare('UPDATE posts SET slug=? WHERE id=?').bind(String(i + 1), r.id));
      for (const st of [tmp, fin]) for (let i = 0; i < st.length; i += 50) await env.DB.batch(st.slice(i, i + 50));
      return new Response(null, { status: 302, headers: { location: '/' + ap + '/posts?toid=' + rows.length } });
    }
  }
  if (sub === '/post/tomd' && m === 'POST') {
    const f = await req.formData();
    const src = String(f.get('html') || '');
    // 保留付费分隔线 / 短代码 / 已有 Markdown 图片
    const keep = [];
    const prot = src.replace(/<!--\s*paywall\s*-->|\[\/?pay\]|\[(?:bilibili|youtube)\s+[^\]]+\]/gi, x => { keep.push(x.trim()); return '\n\n@@K' + (keep.length - 1) + '@@\n\n'; });
    let md = htmlToMd(prot.replace(/\r\n?/g, '\n').replace(/\n/g, '<br>'));
    md = md.replace(/@@K(\d+)@@/g, (_, n) => keep[+n]);
    return Response.json({ md });
  }


  // ── 文章列表 ─────────────────────────────────────────────────────────────
  if (sub === '/posts') {
    const cats = (await env.DB.prepare('SELECT id,name,parent_id FROM categories ORDER BY sort,id').all()).results;
    const q = url.searchParams.get('q') || '';
    const catId = url.searchParams.get('cat') || '';
    const page = Math.max(1, parseInt(url.searchParams.get('page') || '1'));
    const perPage = 30;
    let where = '1=1';
    const args = [];
    if (q) { where += ' AND p.title LIKE ?'; args.push('%' + q + '%'); }
    if (catId) { where += ' AND p.category_id=?'; args.push(parseInt(catId)); }
    const rows = (await env.DB.prepare(
      `SELECT p.id,p.title,p.slug,p.price_cents,p.access_type,p.published,p.pinned,p.views,p.created_at,c.name cn FROM posts p LEFT JOIN categories c ON c.id=p.category_id WHERE ${where} ORDER BY p.id DESC LIMIT ? OFFSET ?`
    ).bind(...args, perPage + 1, (page - 1) * perPage).all()).results;
    const more = rows.length > perPage;

    const filters = `<div class="admin-card" style="padding:14px 20px">
      <form method="get" style="display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end">
        <div style="flex:1;min-width:140px"><label>搜索标题</label><input name="q" value="${esc(q)}" placeholder="关键词…"></div>
        <div style="flex:1;min-width:140px"><label>分类筛选</label>
          <select name="cat"><option value="">全部分类</option>
          ${cats.map(c => `<option value="${c.id}"${c.id == catId ? ' selected' : ''}>${esc(c.name)}</option>`).join('')}
          </select>
        </div>
        <div><label>&nbsp;</label><button class="btn">筛选</button> <a href="/${ap}/posts" class="btn btn-outline">重置</a></div>
      </form>
    </div>`;

    const table = `<div class="admin-card">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
        <h3 style="margin:0">文章列表（共 ${rows.length}${more ? '+' : ''} 篇）</h3>${url.searchParams.get('toid') ? `<span class="ok" style="padding:3px 10px;border-radius:6px;font-size:13px">✅ 已重新编号 ${esc(url.searchParams.get('toid'))} 篇</span>` : ''}
        <a href="/${ap}/post/new" class="btn btn-sm">✏ 写新文章</a>
        <form method="post" action="/${ap}/posts" style="display:inline" onsubmit="return confirm('按发布时间从早到晚，把所有文章链接重新编号为 /p/1、/p/2、/p/3…？\n原来的中文或英文链接会自动 301 跳转到新链接。')"><input type="hidden" name="_toid" value="1"><button class="btn btn-sm btn-outline">🔢 链接按顺序编号 1、2、3</button></form>
      </div>
      <table>
        <tr><th>标题</th><th>分类</th><th>状态</th><th>阅读</th><th>时间</th><th>操作</th></tr>
        ${rows.slice(0, perPage).map(r => `<tr>
          <td>${r.pinned ? '📌 ' : ''}<a href="/${ap}/post/${r.id}">${esc(r.title)}</a></td>
          <td>${esc(r.cn || '-')}</td>
          <td>${r.published ? '<span class="ok">已发布</span>' : '<span class="muted">草稿</span>'}</td>
          <td>${r.views || 0}</td>
          <td class="muted">${new Date(r.created_at).toLocaleDateString('zh-CN')}</td>
          <td><a href="/${ap}/post/${r.id}" class="btn btn-sm btn-outline">编辑</a> <a href="/p/${esc(r.slug)}" target="_blank" class="btn btn-sm btn-outline">预览</a></td>
        </tr>`).join('')}
      </table>
      <div class="pager" style="margin-top:12px">
        ${page > 1 ? `<a href="/${ap}/posts?page=${page - 1}${q ? '&q=' + encodeURIComponent(q) : ''}${catId ? '&cat=' + catId : ''}">← 上一页</a>` : ''}
        <span>第 ${page} 页</span>
        ${more ? `<a href="/${ap}/posts?page=${page + 1}${q ? '&q=' + encodeURIComponent(q) : ''}${catId ? '&cat=' + catId : ''}">下一页 →</a>` : ''}
      </div>
    </div>`;
    return adminLayout('文章管理', adminSidebar(ap, '/posts'), filters + table);
  }

  // ── 文章编辑 / 新建 ───────────────────────────────────────────────────────
  const mt = sub.match(/^\/post\/(new|\d+)$/);
  if (!mt) return null;
  const isNew = mt[1] === 'new';
  const cats = (await env.DB.prepare('SELECT id,name,parent_id FROM categories ORDER BY sort,id').all()).results;

  if (m === 'POST') {
    const f = await req.formData();
    const g = k => String(f.get(k) || '');

    // 删除
    if (g('_delete') === '1' && !isNew) {
      await env.DB.prepare('DELETE FROM posts WHERE id=?').bind(+mt[1]).run();
      return new Response(null, { status: 302, headers: { location: '/' + ap + '/posts' } });
    }

    // 处理封面上传
    let coverUrl = g('cover');
    const coverFile = f.get('cover_file');
    if (coverFile && coverFile.size > 0) {
      try {
        const { url: u } = await upload(env, cfg, coverFile);
        coverUrl = u;
      } catch {}
    }

    const title = g('title').trim();
    // 链接：只允许小写字母、数字、横线；留空则用文章编号（数字）
    let slug = g('slug').trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
    if (slug && await env.DB.prepare('SELECT 1 FROM posts WHERE slug=? AND id<>?').bind(slug, isNew ? 0 : +mt[1]).first()) slug += '-' + Date.now().toString(36).slice(-3);
    const oldRow = isNew ? null : await env.DB.prepare('SELECT slug, old_slug FROM posts WHERE id=?').bind(+mt[1]).first().catch(() => null);
    if (!slug) slug = isNew ? String((((await env.DB.prepare("SELECT MAX(CAST(slug AS INTEGER)) n FROM posts WHERE slug GLOB '[0-9]*' AND slug NOT GLOB '*[^0-9]*'").first())?.n) || 0) + 1) : (oldRow && /^\d+$/.test(oldRow.slug) ? oldRow.slug : String((((await env.DB.prepare("SELECT MAX(CAST(slug AS INTEGER)) n FROM posts WHERE slug GLOB '[0-9]*' AND slug NOT GLOB '*[^0-9]*'").first())?.n) || 0) + 1));
    const catId = +g('category_id') || null;
    const tags = g('tags').split(',').map(t => t.trim()).filter(Boolean).join(',');
    const accessType = g('access_type') || 'free';
    const priceCents = Math.round(parseFloat(g('price') || '0') * 100);

    const v = [
      title, slug, catId,
      g('excerpt'),          // posts.excerpt — 可选摘要
      g('content'),          // posts.content — Markdown 全文
      priceCents,
      accessType,
      coverUrl,
      g('seo_title'), g('seo_desc'), g('og_image'),
      g('published') === '1' ? 1 : 0,
      g('pinned') === '1' ? 1 : 0,
      tags,
      now(),
    ];

    if (isNew) {
      await env.DB.prepare(
        'INSERT INTO posts(title,slug,category_id,excerpt,content,price_cents,access_type,cover,seo_title,seo_desc,og_image,published,pinned,tags,updated_at,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)'
      ).bind(...v, now()).run();
    } else {
      if (oldRow && oldRow.slug && oldRow.slug !== slug && !oldRow.old_slug) await env.DB.prepare('UPDATE posts SET old_slug=? WHERE id=?').bind(oldRow.slug, +mt[1]).run().catch(() => {});
      await env.DB.prepare(
        'UPDATE posts SET title=?,slug=?,category_id=?,excerpt=?,content=?,price_cents=?,access_type=?,cover=?,seo_title=?,seo_desc=?,og_image=?,published=?,pinned=?,tags=?,updated_at=? WHERE id=?'
      ).bind(...v, +mt[1]).run();
    }
    return new Response(null, { status: 302, headers: { location: '/' + ap + '/posts' } });
  }

  // ── 编辑表单 ──────────────────────────────────────────────────────────────
  const p = isNew ? {} : await env.DB.prepare('SELECT * FROM posts WHERE id=?').bind(+mt[1]).first();
  if (!p && !isNew) return new Response(null, { status: 302, headers: { location: '/' + ap + '/posts' } });

  // 分类选项（父子层级）
  const parentCats = cats.filter(c => !c.parent_id);
  const childMap = {};
  cats.filter(c => c.parent_id).forEach(c => {
    if (!childMap[c.parent_id]) childMap[c.parent_id] = [];
    childMap[c.parent_id].push(c);
  });
  const catOptions = `<option value="">无分类</option>` + parentCats.map(c => {
    const opts = [`<option value="${c.id}"${c.id === p.category_id ? ' selected' : ''}>${esc(c.name)}</option>`];
    (childMap[c.id] || []).forEach(ch => opts.push(`<option value="${ch.id}"${ch.id === p.category_id ? ' selected' : ''}>&nbsp;&nbsp;└ ${esc(ch.name)}</option>`));
    return opts.join('');
  }).join('');

  // 旧文章迁移：excerpt + <!--paywall--> + content 合并为一段 Markdown
  let editorInitValue = '';
  if (!isNew) {
    const c0 = String(p.content || '');
    if (p.excerpt && c0 && p.price_cents > 0 && !/<!--\s*paywall\s*-->|\[pay\]/i.test(c0) && !p.access_type) {
      editorInitValue = p.excerpt + '\n\n<!--paywall-->\n\n' + c0;
    } else {
      editorInitValue = p.content || '';
    }
  }
  // JSON.stringify 安全地将初始值嵌入 JS（处理换行、引号、反斜杠）
  const editorInitJson = JSON.stringify(editorInitValue);

  // access_type 当前值
  const curAccessType = p.access_type || (p.price_cents > 0 ? 'paid' : 'free');

  const vditorHead = `<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/vditor@3.10.8/dist/index.min.css">
<script src="https://cdn.jsdelivr.net/npm/vditor@3.10.8/dist/index.min.js"></script>` + imgProcScript(cfg);

  const form = `<form method="post" enctype="multipart/form-data" class="admin-card" id="post-form">
    <div class="form-row">
      <div>
        <label>标题 <span style="color:#dc2626">*</span></label>
        <input name="title" value="${esc(p.title || '')}" required placeholder="文章标题">
      </div>
      <div>
        <label>文章链接（留空 = 自动按顺序编号，如 /p/1、/p/2）</label>
        <input name="slug" value="${esc(p.slug || '')}" placeholder="留空自动编号；也可填英文，如 christmas-code">
      </div>
    </div>
    <div class="form-row">
      <div>
        <label>分类</label>
        <select name="category_id">${catOptions}</select>
      </div>
      <div><input type="hidden" name="price" value="0"><input type="hidden" name="access_type" value="free"></div>
    </div>
    <div class="form-row">
      <div>
        <label>标签（逗号分隔）</label>
        <input name="tags" value="${esc(p.tags || '')}" placeholder="标签1,标签2">
      </div>
      <div style="display:flex;align-items:center;gap:20px;padding-top:20px">
        <label style="margin:0;font-weight:400;display:flex;align-items:center;gap:6px">
          <input type="checkbox" name="published" value="1" style="width:auto" ${p.published ? 'checked' : ''}>
          <strong>发布</strong>
        </label>
        <label style="margin:0;font-weight:400;display:flex;align-items:center;gap:6px">
          <input type="checkbox" name="pinned" value="1" style="width:auto" ${p.pinned ? 'checked' : ''}>
          <strong>置顶</strong>
        </label>
      </div>
    </div>

    <label>正文内容（Markdown）</label>
    <div style="background:#fffbeb;border:1px solid #fcd34d;border-radius:8px;padding:10px 14px;margin-bottom:8px;font-size:13px;color:#78350f;line-height:1.6">
      🎬 视频短代码：<code style="background:#fef3c7;padding:1px 5px;border-radius:3px">[bilibili BVxxx]</code> 或 <code style="background:#fef3c7;padding:1px 5px;border-radius:3px">[youtube VIDEO_ID]</code>（前台渲染时转换）。
    </div>
    <!-- 隐藏 textarea，Vditor 通过 JS 同步内容，表单提交时携带 -->
    <textarea id="vditor-content" name="content" style="display:none"></textarea>
    <div id="vditor"></div>

    <label style="margin-top:16px">文章摘要（可选，不填则自动截取正文前 200 字）</label>
    <textarea name="excerpt" rows="2" placeholder="可选摘要，显示在列表页…">${esc(p.excerpt || '')}</textarea>

    <div style="margin-top:16px">
      <label>封面图 URL</label>
      <div style="display:flex;gap:8px">
        <input name="cover" id="cover_url" value="${esc(p.cover || '')}" placeholder="输入 URL 或上传">
        <input type="file" id="cover_file" name="cover_file" accept="image/*" style="width:auto;flex-shrink:0">
      </div>
      ${p.cover ? `<img id="cover_preview" src="${esc(p.cover)}" style="margin-top:8px;max-height:120px;border-radius:8px">` : '<img id="cover_preview" style="display:none;margin-top:8px;max-height:120px;border-radius:8px">'}
    </div>

    <div style="border-top:1px solid #f1f5f9;margin-top:16px;padding-top:16px">
      <h3 style="margin:0 0 12px;font-size:15px">SEO / 社交分享</h3>
      <div class="form-row">
        <div>
          <label>SEO 标题（留空使用文章标题）</label>
          <input name="seo_title" value="${esc(p.seo_title || '')}">
        </div>
        <div>
          <label>分享图（1200×630，留空用封面）</label>
          <input name="og_image" value="${esc(p.og_image || '')}">
        </div>
      </div>
      <label>SEO 描述（留空使用摘要）</label>
      <textarea name="seo_desc" rows="2">${esc(p.seo_desc || '')}</textarea>
    </div>

    <div style="margin-top:20px;display:flex;gap:10px;flex-wrap:wrap">
      <button class="btn" type="submit">💾 保存文章</button>
      <a href="/${ap}/posts" class="btn btn-outline">取消</a>
      ${!isNew ? `<button class="btn btn-danger" name="_delete" value="1" onclick="return confirm('确认删除这篇文章？此操作不可撤销。')">删除文章</button>` : ''}
      ${!isNew && p.slug ? `<a href="/p/${esc(p.slug)}" target="_blank" class="btn btn-outline">预览</a>` : ''}
    </div>
  </form>

  <script>
  (function () {
    // Vditor 初始化
    var initValue = ${editorInitJson};
    var vd = new Vditor('vditor', {
      height: 600,
      mode: localStorage.getItem('vd_mode') || 'ir',
      theme: 'classic',
      value: initValue,
      toolbar: [
        'headings','bold','italic','strike',
        { name: 'tomd', tipPosition: 'n', tip: '一键清理：把正文里的 HTML 代码转成干净的 Markdown', icon: '<svg viewBox="0 0 24 24" width="16" height="16"><path fill="#059669" d="M19.4 3.6a2 2 0 0 0-2.8 0L4 16.2V20h3.8L20.4 7.4a2 2 0 0 0 0-2.8ZM7 18H6v-1l9-9 1 1Zm-3 4h16v2H4Z"/></svg>', click: function () {
          var v = vd.getValue();
          if (!/<[a-z][^>]*>/i.test(v)) { alert('正文里没有 HTML 代码，不需要清理'); return; }
          if (!confirm('把正文里的 HTML 代码转换成 Markdown？\\n（图片、标题、链接、列表、表格会保留，其余样式代码会去掉。转换后不满意可以点撤销）')) return;
          var fd = new FormData(); fd.append('html', v);
          fetch('/${ap}/post/tomd', { method: 'POST', body: fd }).then(function (r) { return r.json(); }).then(function (j) {
            if (j.md != null) { vd.setValue(j.md); } else alert('转换失败：' + (j.error || ''));
          }).catch(function (e) { alert('转换失败：' + e.message); });
        } },
        { name: 'vdmode', tipPosition: 'n', tip: '切换编辑模式：所见即所得 / 源码+预览', icon: '<svg viewBox="0 0 24 24" width="16" height="16"><path fill="currentColor" d="M3 5h8v14H3Zm10 0h8v14h-8Zm2 2v10h4V7Z"/></svg>', click: function () {
          var cur = localStorage.getItem('vd_mode') || 'ir', nx = cur === 'ir' ? 'sv' : 'ir';
          if (!confirm('切换到「' + (nx === 'ir' ? '所见即所得（图片直接显示）' : '源码 + 右侧预览') + '」模式？未保存的内容会保留在本地缓存里。')) return;
          document.getElementById('vditor-content').value = vd.getValue();
          localStorage.setItem('vd_mode', nx); location.reload();
        } },
        { name: 'image3', tipPosition: 'n', tip: '插入图片（本地上传 / 外链 / 媒体库）', icon: '<svg viewBox="0 0 24 24" width="16" height="16"><path fill="currentColor" d="M19 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2Zm0 16H5V5h14Zm-5.1-6.6-2.8 3.6-2-2.4L6 17h12Z"/></svg>', click: function () { openImgDlg(); } },
        { name: 'download', tipPosition: 'n', tip: '插入资源下载卡片', icon: '<svg viewBox="0 0 24 24" width="16" height="16"><path fill="#0ea5e9" d="M12 3a1 1 0 0 1 1 1v9.6l3.3-3.3a1 1 0 1 1 1.4 1.4l-5 5a1 1 0 0 1-1.4 0l-5-5a1 1 0 1 1 1.4-1.4l3.3 3.3V4a1 1 0 0 1 1-1ZM4 19h16a1 1 0 1 1 0 2H4a1 1 0 1 1 0-2Z"/></svg>', click: function () { openDlDlg(); } },
        { name: 'bilibili', tipPosition: 'n', tip: '插入哔哩哔哩视频', icon: '<svg viewBox="0 0 24 24" width="16" height="16"><path fill="#00a1d6" d="M17.8 4.6 16 6.4h1.9A3.1 3.1 0 0 1 21 9.5v7.4a3.1 3.1 0 0 1-3.1 3.1H6.1A3.1 3.1 0 0 1 3 16.9V9.5a3.1 3.1 0 0 1 3.1-3.1H8L6.2 4.6a.9.9 0 0 1 1.3-1.3L10.6 6.4h2.8l3.1-3.1a.9.9 0 0 1 1.3 1.3ZM6.1 8.3c-.7 0-1.2.5-1.2 1.2v7.4c0 .7.5 1.2 1.2 1.2h11.8c.7 0 1.2-.5 1.2-1.2V9.5c0-.7-.5-1.2-1.2-1.2Zm2.4 2.7c.5 0 .9.4.9.9v1.4a.9.9 0 0 1-1.8 0v-1.4c0-.5.4-.9.9-.9Zm7 0c.5 0 .9.4.9.9v1.4a.9.9 0 0 1-1.8 0v-1.4c0-.5.4-.9.9-.9Z"/></svg>', click: function () { insertVideo('bilibili'); } },
        { name: 'youtube', tipPosition: 'n', tip: '插入 YouTube 视频', icon: '<svg viewBox="0 0 24 24" width="16" height="16"><path fill="#ff0000" d="M23 7.2a3 3 0 0 0-2.1-2.1C19 4.6 12 4.6 12 4.6s-7 0-8.9.5A3 3 0 0 0 1 7.2 31 31 0 0 0 .5 12a31 31 0 0 0 .5 4.8 3 3 0 0 0 2.1 2.1c1.9.5 8.9.5 8.9.5s7 0 8.9-.5a3 3 0 0 0 2.1-2.1 31 31 0 0 0 .5-4.8 31 31 0 0 0-.5-4.8ZM9.7 15.1V8.9l5.8 3.1Z"/></svg>', click: function () { insertVideo('youtube'); } },
        '|',
        'list','ordered-list','check','outdent','indent','|',
        'quote','line','code','inline-code','|',
        'table','link','|',
        'undo','redo','|',
        'fullscreen','preview','both','outline','|',
        'export'
      ],
      upload: {
        url: '/${ap}/upload',
        accept: 'image/*',
        fieldName: 'file',
        // 将服务端返回的 vditor 格式（code/data/succMap）直接透传
        format: function (files, responseText) {
          // 服务端已返回 vditor 格式，直接透传
          return responseText;
        },
      },
      cache: {
        enable: true,
        id: 'vditor_post_${mt[1]}',
      },
      after: function () {
        // 编辑器就绪后无需额外操作，value 已在初始化时传入
      },
    });



    // ── 图片三选一弹窗 ──
    var imgDlg = document.createElement('div');
    imgDlg.id = 'img-dlg';
    imgDlg.innerHTML = '<div class="idlg-box"><div class="idlg-head"><b>插入图片</b><span class="idlg-x">✕</span></div>'
      + '<div class="idlg-tabs"><button type="button" data-t="local" class="on">本地上传</button><button type="button" data-t="url">外链地址</button><button type="button" data-t="lib">媒体库</button></div>'
      + '<div class="idlg-pane" data-p="local"><input type="file" id="idlg-file" accept="image/*" multiple><p class="muted" style="font-size:13px">可一次选多张，上传到媒体库后自动插入。也可以直接把图片拖进或粘贴到编辑器里。</p><div id="idlg-st" class="muted"></div></div>'
      + '<div class="idlg-pane" data-p="url" style="display:none"><label>图片地址</label><input id="idlg-url" placeholder="https://example.com/a.jpg"><label>图片说明（可选）</label><input id="idlg-alt" placeholder="图片描述"><img id="idlg-pv" style="display:none;max-width:100%;max-height:200px;margin-top:8px;border-radius:6px"><br><button type="button" class="btn" id="idlg-ins">插入</button></div>'
      + '<div class="idlg-pane" data-p="lib" style="display:none"><div id="idlg-grid"></div><div style="text-align:center;margin-top:8px"><button type="button" class="btn btn-outline" id="idlg-more" style="display:none">加载更多</button></div></div></div>';
    document.body.appendChild(imgDlg);
    var st = document.createElement('style');
    st.textContent = '#img-dlg{display:none;position:fixed;inset:0;background:#0007;z-index:9999;align-items:center;justify-content:center}#img-dlg.show{display:flex}'
      + '.idlg-box{background:#fff;border-radius:12px;width:min(720px,94vw);max-height:86vh;overflow:auto;padding:18px}.idlg-head{display:flex;justify-content:space-between;margin-bottom:10px}.idlg-x{cursor:pointer;font-size:18px}'
      + '.idlg-tabs{display:flex;gap:6px;margin-bottom:12px}.idlg-tabs button{border:1px solid #ddd;background:#f8fafc;padding:6px 14px;border-radius:6px;cursor:pointer}.idlg-tabs button.on{background:#7c3aed;color:#fff;border-color:#7c3aed}'
      + '#idlg-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr));gap:8px}#idlg-grid img{width:100%;height:100px;object-fit:cover;border-radius:6px;cursor:pointer;border:2px solid transparent}#idlg-grid img:hover{border-color:#7c3aed}';
    document.head.appendChild(st);
    function q(s) { return imgDlg.querySelector(s); }
    function insImg(url, alt) { vd.insertValue('\\n![' + (alt || '') + '](' + url + ')\\n'); }
    function closeDlg() { imgDlg.classList.remove('show'); }
    function openImgDlg() { imgDlg.classList.add('show'); }
    q('.idlg-x').onclick = closeDlg;
    imgDlg.addEventListener('click', function (e) { if (e.target === imgDlg) closeDlg(); });
    var libPage = 0, libLoaded = false;
    function loadLib() {
      libPage++;
      fetch('/${ap}/media/list.json?page=' + libPage).then(function (r) { return r.json(); }).then(function (j) {
        var g = q('#idlg-grid');
        if (!j.items.length && libPage === 1) g.innerHTML = '<p class="muted">媒体库还是空的，先在「本地上传」传几张吧。</p>';
        j.items.forEach(function (it) {
          var im = document.createElement('img'); im.src = it.url; im.title = it.name || ''; im.loading = 'lazy';
          im.onclick = function () { insImg(it.url, it.name ? it.name.replace(/\\.[^.]+$/, '') : ''); closeDlg(); };
          g.appendChild(im);
        });
        q('#idlg-more').style.display = j.more ? 'inline-block' : 'none';
      }).catch(function () { q('#idlg-grid').innerHTML = '<p class="err">媒体库加载失败</p>'; });
    }
    q('#idlg-more').onclick = loadLib;
    imgDlg.querySelectorAll('.idlg-tabs button').forEach(function (b) {
      b.onclick = function () {
        imgDlg.querySelectorAll('.idlg-tabs button').forEach(function (x) { x.classList.toggle('on', x === b); });
        imgDlg.querySelectorAll('.idlg-pane').forEach(function (p) { p.style.display = p.dataset.p === b.dataset.t ? '' : 'none'; });
        if (b.dataset.t === 'lib' && !libLoaded) { libLoaded = true; loadLib(); }
      };
    });
    q('#idlg-url').addEventListener('input', function () { var pv = q('#idlg-pv'); pv.src = this.value; pv.style.display = this.value ? 'block' : 'none'; });
    q('#idlg-ins').onclick = function () {
      var u = q('#idlg-url').value.trim();
      if (!/^https?:\\/\\//i.test(u)) { alert('请填写以 http:// 或 https:// 开头的图片地址'); return; }
      insImg(u, q('#idlg-alt').value.trim()); q('#idlg-url').value = ''; q('#idlg-alt').value = ''; q('#idlg-pv').style.display = 'none'; closeDlg();
    };
    q('#idlg-file').onchange = async function () {
      var files = Array.from(this.files), stEl = q('#idlg-st'), ok = 0;
      for (var i = 0; i < files.length; i++) {
        stEl.textContent = '正在上传 ' + (i + 1) + '/' + files.length + '…';
        var pf = window.processImage ? await processImage(files[i]) : files[i]; var fd = new FormData(); fd.append('file', pf, pf.name);
        try {
          var r = await fetch('/${ap}/upload', { method: 'POST', body: fd }); var j = await r.json();
          if (j.url) { insImg(j.url, files[i].name.replace(/\\.[^.]+$/, '')); ok++; } else stEl.textContent = '上传失败：' + (j.error || r.status);
        } catch (e) { stEl.textContent = '上传失败：' + e.message; }
      }
      this.value = ''; libLoaded = false; libPage = 0; q('#idlg-grid').innerHTML = '';
      if (ok === files.length) { stEl.textContent = ''; closeDlg(); } else stEl.textContent += '（成功 ' + ok + ' 张）';
    };

    // ── 资源下载卡片弹窗 ──
    function openDlDlg() {
      var d = document.getElementById('dl-dlg');
      if (!d) {
        d = document.createElement('div'); d.id = 'dl-dlg';
        d.style.cssText = 'position:fixed;inset:0;background:#0007;z-index:9999;display:flex;align-items:center;justify-content:center';
        d.innerHTML = '<div style="background:#fff;border-radius:12px;width:min(520px,94vw);padding:20px;max-height:90vh;overflow:auto"><div style="display:flex;justify-content:space-between;margin-bottom:10px"><b>📦 插入资源下载卡片</b><span id="dl-x" style="cursor:pointer">✕</span></div>'
          + '<label>资源名称 *</label><input id="dl-name" placeholder="例如：子比主题 9.2 开心版">'
          + '<label>下载地址 *</label><input id="dl-url" placeholder="网盘分享链接，或本站文件地址">'
          + '<div style="display:grid;grid-template-columns:1fr 1fr;gap:0 10px"><div><label>文件大小</label><input id="dl-size" placeholder="如 25MB"></div><div><label>版本</label><input id="dl-ver" placeholder="如 v9.2"></div>'
          + '<div><label>提取码</label><input id="dl-code" placeholder="网盘提取码"></div><div><label>解压密码</label><input id="dl-pwd" placeholder="可选"></div></div>'
          + '<label>说明（可选）</label><input id="dl-desc" placeholder="一句话说明">'
          + '<p style="font-size:12px;color:#64748b;margin:8px 0 0">💡 想要付费 / 会员才能下载：把卡片插在<b>付费分隔线下面</b>，没权限的人看不到下载地址。</p>'
          + '<div style="text-align:right;margin-top:12px"><button type="button" class="btn" id="dl-ok">插入</button></div></div>';
        document.body.appendChild(d);
        d.querySelector('#dl-x').onclick = function () { d.style.display = 'none'; };
        d.addEventListener('click', function (e) { if (e.target === d) d.style.display = 'none'; });
        d.querySelector('#dl-ok').onclick = function () {
          var g = function (id) { return document.getElementById(id).value.trim().replace(/"/g, '＂').replace(/\]/g, '】'); };
          if (!g('dl-name') || !g('dl-url')) { alert('请填写资源名称和下载地址'); return; }
          var s = '[download name="' + g('dl-name') + '" url="' + g('dl-url') + '"' + (g('dl-size') ? ' size="' + g('dl-size') + '"' : '') + (g('dl-ver') ? ' ver="' + g('dl-ver') + '"' : '') + (g('dl-code') ? ' code="' + g('dl-code') + '"' : '') + (g('dl-pwd') ? ' pwd="' + g('dl-pwd') + '"' : '') + ']';
          s += g('dl-desc') ? g('dl-desc') + '[/download]' : '';
          vd.insertValue('\\n\\n' + s + '\\n\\n'); d.style.display = 'none';
          ['dl-name', 'dl-url', 'dl-size', 'dl-ver', 'dl-code', 'dl-pwd', 'dl-desc'].forEach(function (id) { document.getElementById(id).value = ''; });
        };
      }
      d.style.display = 'flex';
    }
    function insertVideo(kind) {
      var tip = kind === 'bilibili'
        ? '粘贴哔哩哔哩视频链接（如 https://www.bilibili.com/video/BV1xx411c7mD），或直接输入 BV 号：'
        : '粘贴 YouTube 视频链接（支持 youtube.com/watch?v=、youtu.be/、shorts/）：';
      var u = prompt(tip);
      if (!u) return;
      u = u.trim();
      var code = '';
      if (kind === 'bilibili') {
        if (/b23\\.tv/i.test(u)) { alert('b23.tv 短链接无法识别，请在浏览器打开后复制地址栏里的完整链接（含 BV 号）。'); return; }
        var m = u.match(/(BV[A-Za-z0-9]{10})/) || null, a = u.match(/av(\\d+)/i);
        if (m) code = '[bilibili ' + m[1] + ']'; else if (a) code = '[bilibili av' + a[1] + ']';
      } else {
        var y = u.match(/(?:v=|youtu\\.be\\/|shorts\\/|embed\\/|live\\/)([A-Za-z0-9_-]{11})/) || (/^[A-Za-z0-9_-]{11}$/.test(u) ? [0, u] : null);
        if (y) code = '[youtube ' + y[1] + ']';
      }
      if (!code) { alert('没有识别出视频，请检查链接是否正确。'); return; }
      vd.insertValue('\\n\\n' + code + '\\n\\n');
    }
    // 表单提交前将编辑器内容同步到隐藏 textarea
    document.getElementById('post-form').addEventListener('submit', function () {
      document.getElementById('vditor-content').value = vd.getValue();
    });

    // 封面图预览
    var coverInput = document.getElementById('cover_url');
    var coverPreview = document.getElementById('cover_preview');
    function updateCoverPreview(src) {
      if (!src) { coverPreview.style.display = 'none'; return; }
      coverPreview.src = src;
      coverPreview.style.display = 'block';
    }
    coverInput.addEventListener('input', function () { updateCoverPreview(this.value); });
    // 如果初始已有封面，确保预览显示
    if (coverInput.value) { updateCoverPreview(coverInput.value); }
  })();
  </script>`;

  return adminLayout(
    isNew ? '写新文章' : '编辑文章',
    adminSidebar(ap, isNew ? '/post/new' : '/posts'),
    form,
    vditorHead
  );
}
