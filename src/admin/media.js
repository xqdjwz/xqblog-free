import { adminLayout, adminSidebar } from '../views.js';
import { esc } from '../lib/seo.js';
import { upload } from '../lib/storage.js';
import { imgProcScript } from '../lib/imgproc.js';

export async function mediaAdmin(req, env, cfg, ap, sub) {
  const m = req.method;

  // 上传接口
  if (sub === '/upload' && m === 'POST') {
    const f = await req.formData();
    const file = f.get('file');
    if (!file || !file.size) return Response.json({ error: '未选择文件' }, { status: 400 });
    try {
      const result = await upload(env, cfg, file);
      const succMap = {}; succMap[result.key.split('/').pop()] = result.url; return Response.json({ code: 0, data: { succMap, url: result.url }, url: result.url, key: result.key, reused: !!result.reused });
    } catch (e) {
      return Response.json({ error: e.message }, { status: 400 });
    }
  }

  // 媒体库 JSON（供编辑器选图）
  if (sub === '/media/list.json') {
    const u = new URL(req.url);
    const pg = Math.max(1, parseInt(u.searchParams.get('page') || '1'));
    const rs = (await env.DB.prepare('SELECT id,url,name,width,height FROM media ORDER BY created_at DESC LIMIT ? OFFSET ?').bind(31, (pg - 1) * 30).all()).results;
    return Response.json({ items: rs.slice(0, 30), more: rs.length > 30, page: pg }, { headers: { 'cache-control': 'no-store' } });
  }

  // 删除媒体
  if (sub === '/media/delete' && m === 'POST') {
    const f = await req.formData();
    const id = +String(f.get('id') || '0');
    if (id) {
      const rec = await env.DB.prepare('SELECT key FROM media WHERE id=?').bind(id).first();
      if (rec?.key) {
        try { await env.R2.delete(rec.key); } catch {}
        await env.DB.prepare('DELETE FROM media WHERE id=?').bind(id).run();
      }
    }
    return new Response(null, { status: 302, headers: { location: '/'+ap+'/media' } });
  }

  // 媒体列表
  const page = Math.max(1, parseInt(new URL('http://x' + (req.url.split('?')[1] ? '?' + req.url.split('?')[1] : '')).searchParams.get('page') || '1'));
  const perPage = 48;
  const rows = (await env.DB.prepare(
    'SELECT * FROM media ORDER BY created_at DESC LIMIT ? OFFSET ?'
  ).bind(perPage + 1, (page - 1) * perPage).all()).results;
  const more = rows.length > perPage;
  const items = rows.slice(0, perPage);

  const grid = items.map(r => `<div class="media-item">
    <img src="${esc(r.url)}" alt="${esc(r.name)}" loading="lazy" onerror="this.style.display='none'">
    <div class="media-item-info" title="${esc(r.name)}">${esc(r.name)}</div>
    <div class="media-item-actions">
      <button class="btn btn-sm" style="padding:3px 8px;font-size:11px" onclick="navigator.clipboard.writeText('${esc(r.url)}');this.textContent='✓'" title="复制链接">复制</button>
      <form method="post" action="/${ap}/media/delete" style="display:inline" onsubmit="return confirm('确认删除？')">
        <input type="hidden" name="id" value="${r.id}">
        <button class="btn btn-sm btn-danger" style="padding:3px 8px;font-size:11px">删除</button>
      </form>
    </div>
  </div>`).join('');

  const uploadForm = `<div class="admin-card">
    <h3>上传图片</h3>
    <p class="muted">支持 jpg/jpeg/png/gif/webp/avif，单文件最大 10MB。图片在浏览器端处理（缩放/压缩/水印）后上传。</p>
    <input type="file" id="upload_files" accept="image/*" multiple style="margin-bottom:10px">
    <br>
    <button class="btn" onclick="uploadFiles()">📤 上传</button>
    <div id="upload_progress" style="margin-top:10px"></div>
  </div>`;

  const pagerHtml = `<div class="pager" style="margin:16px 0">
    ${page > 1 ? `<a href="/${ap}/media?page=${page - 1}">← 上一页</a>` : ''}
    <span>第 ${page} 页</span>
    ${more ? `<a href="/${ap}/media?page=${page + 1}">下一页 →</a>` : ''}
  </div>`;

  const maxWidth = parseInt(cfg.img_max_width || '1920');
  const quality = parseFloat(cfg.img_quality || '0.82');
  const wmEnabled = cfg.watermark_enabled === '1';
  const wmText = cfg.watermark_text || '';
  const wmPos = cfg.watermark_position || 'bottom-right';
  const wmOpacity = parseFloat(cfg.watermark_opacity || '0.5');
  const wmSize = parseInt(cfg.watermark_size || '24');

  const script = imgProcScript(cfg) + `<script>
async function uploadFiles() {
  const files = document.getElementById('upload_files').files;
  if (!files.length) return;
  const prog = document.getElementById('upload_progress');
  prog.innerHTML = '';
  for (const file of files) {
    let processed;
    try {
      processed = await processImage(file);
    } catch(e) {
      processed = file;
    }
    const fd = new FormData();
    fd.append('file', processed, processed.name);
    const p = document.createElement('div');
    p.className = 'muted'; p.textContent = '上传中：' + file.name + '…';
    prog.appendChild(p);
    try {
      const r = await fetch('/${ap}/upload', { method: 'POST', body: fd });
      const j = await r.json();
      if (j.url) {
        p.innerHTML = '✅ <a href="' + j.url + '" target="_blank">' + j.url + '</a> <button class="btn btn-sm" onclick="navigator.clipboard.writeText(' + JSON.stringify(j.url) + ')">复制</button>';
      } else {
        p.textContent = '❌ ' + (j.error || '上传失败');
      }
    } catch(e) {
      p.textContent = '❌ ' + e.message;
    }
  }
  setTimeout(() => location.reload(), 1500);
}
</script>`;

  const content = uploadForm + `<div class="admin-card">
    <h3>媒体库（${items.length}${more ? '+' : ''} 张）</h3>
    ${items.length ? `<div class="media-grid">${grid}</div>` : '<p class="muted">暂无媒体文件</p>'}
    ${pagerHtml}
  </div>` + script;

  return adminLayout('媒体管理', adminSidebar(ap, '/media'), content);
}
