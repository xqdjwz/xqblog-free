import { adminLayout, adminSidebar } from '../views.js';
import { esc } from '../lib/seo.js';
import { upload } from '../lib/storage.js';

const now = () => Date.now();

export async function bannersAdmin(req, env, cfg, ap, sub) {
  const m = req.method;

  // ── POST /banners/edit/new ──────────────────────────────────────────────
  if (m === 'POST' && sub === '/banners/edit/new') {
    const f = await req.formData();
    const g = k => String(f.get(k) ?? '').trim();

    let image_url = g('image_url');
    const file = f.get('image_file');
    if (file && file.size > 0) {
      const result = await upload(env, cfg, file);
      image_url = result.url;
    }

    await env.DB.prepare(
      'INSERT INTO banners(image_url,title,link_url,sort,enabled,created_at) VALUES(?,?,?,?,?,?)'
    ).bind(
      image_url,
      g('title') || null,
      g('link_url') || null,
      +g('sort') || 0,
      g('enabled') === '1' ? 1 : 0,
      now()
    ).run();

    return new Response(null, { status: 302, headers: { location: '/' + ap + '/banners' } });
  }

  // ── POST /banners/edit/:id ──────────────────────────────────────────────
  const editPostMatch = m === 'POST' && sub.match(/^\/banners\/edit\/(\d+)$/);
  if (editPostMatch) {
    const id = +editPostMatch[1];
    const f = await req.formData();
    const g = k => String(f.get(k) ?? '').trim();

    // Keep existing image_url as fallback
    const existing = await env.DB.prepare('SELECT image_url FROM banners WHERE id=?').bind(id).first();
    let image_url = g('image_url') || (existing ? existing.image_url : '');
    const file = f.get('image_file');
    if (file && file.size > 0) {
      const result = await upload(env, cfg, file);
      image_url = result.url;
    }

    await env.DB.prepare(
      'UPDATE banners SET image_url=?,title=?,link_url=?,sort=?,enabled=? WHERE id=?'
    ).bind(
      image_url,
      g('title') || null,
      g('link_url') || null,
      +g('sort') || 0,
      g('enabled') === '1' ? 1 : 0,
      id
    ).run();

    return new Response(null, { status: 302, headers: { location: '/' + ap + '/banners' } });
  }

  // ── POST /banners（删除）────────────────────────────────────────────────
  if (m === 'POST' && sub === '/banners') {
    const f = await req.formData();
    const del = String(f.get('del') || '');
    if (del) {
      await env.DB.prepare('DELETE FROM banners WHERE id=?').bind(+del).run();
    }
    return new Response(null, { status: 302, headers: { location: '/' + ap + '/banners' } });
  }

  // ── GET /banners/edit/new ───────────────────────────────────────────────
  if (sub === '/banners/edit/new') {
    return adminLayout(
      '新建 Banner',
      adminSidebar(ap, '/banners'),
      editForm(ap, null)
    );
  }

  // ── GET /banners/edit/:id ───────────────────────────────────────────────
  const editGetMatch = sub.match(/^\/banners\/edit\/(\d+)$/);
  if (editGetMatch) {
    const id = +editGetMatch[1];
    const banner = await env.DB.prepare('SELECT * FROM banners WHERE id=?').bind(id).first();
    if (!banner) {
      return new Response('Banner 不存在', { status: 404 });
    }
    return adminLayout(
      '编辑 Banner',
      adminSidebar(ap, '/banners'),
      editForm(ap, banner)
    );
  }

  // ── GET /banners（列表）────────────────────────────────────────────────
  const banners = (await env.DB.prepare(
    'SELECT * FROM banners ORDER BY sort ASC, id ASC'
  ).all()).results;

  const rows = banners.map(b => `<tr>
    <td style="width:100px">
      ${b.image_url
        ? `<img src="${esc(b.image_url)}" alt="${esc(b.title || '')}" style="width:90px;height:52px;object-fit:cover;border-radius:4px;border:1px solid #e2e8f0">`
        : '<span class="muted">无图片</span>'}
    </td>
    <td>${esc(b.title || '')}</td>
    <td style="max-width:200px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">
      ${b.link_url ? `<a href="${esc(b.link_url)}" target="_blank" rel="noopener" style="font-size:13px">${esc(b.link_url)}</a>` : '<span class="muted">-</span>'}
    </td>
    <td style="text-align:center">${b.sort}</td>
    <td style="text-align:center">
      <span style="display:inline-block;padding:2px 10px;border-radius:12px;font-size:12px;${b.enabled ? 'background:#dcfce7;color:#15803d' : 'background:#f1f5f9;color:#64748b'}">
        ${b.enabled ? '启用' : '禁用'}
      </span>
    </td>
    <td style="white-space:nowrap">
      <a href="/${ap}/banners/edit/${b.id}" class="btn btn-sm btn-outline">编辑</a>
      <form method="post" action="/${ap}/banners" style="display:inline"
            onsubmit="return confirm('确认删除此 Banner？')">
        <input type="hidden" name="del" value="${b.id}">
        <button class="btn btn-sm btn-danger">删除</button>
      </form>
    </td>
  </tr>`).join('');

  const content = `<div class="admin-card">
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px">
      <span class="muted">共 ${banners.length} 条 Banner，按排序值升序显示</span>
      <a href="/${ap}/banners/edit/new" class="btn">+ 新建 Banner</a>
    </div>
    ${banners.length === 0
      ? '<p class="muted" style="text-align:center;padding:32px 0">暂无 Banner，点击右上角新建。</p>'
      : `<div style="overflow-x:auto"><table>
          <thead><tr>
            <th>图片预览</th><th>标题</th><th>链接 URL</th>
            <th style="text-align:center">排序</th><th style="text-align:center">状态</th><th>操作</th>
          </tr></thead>
          <tbody>${rows}</tbody>
        </table></div>`
    }
  </div>`;

  return adminLayout('Banner 管理', adminSidebar(ap, '/banners'), content);
}

// ── 新建 / 编辑表单 ─────────────────────────────────────────────────────────
function editForm(ap, b) {
  const isNew = !b;
  const action = isNew ? `/${ap}/banners/edit/new` : `/${ap}/banners/edit/${b.id}`;
  const title    = isNew ? '' : (b.title    || '');
  const link_url = isNew ? '' : (b.link_url || '');
  const sort     = isNew ? 0  : (b.sort     ?? 0);
  const enabled  = isNew ? true : !!b.enabled;
  const image_url = isNew ? '' : (b.image_url || '');

  return `<div class="admin-card">
  <form method="post" action="${esc(action)}" enctype="multipart/form-data">

    <label>封面图片（上传）</label>
    <input type="file" name="image_file" accept="image/*" style="margin-bottom:8px">
    ${!isNew && image_url
      ? `<div style="margin-bottom:8px"><img src="${esc(image_url)}" alt="当前图片"
           style="max-width:300px;max-height:120px;object-fit:cover;border-radius:6px;border:1px solid #e2e8f0"></div>`
      : ''}

    <label>图片 URL（手填，上传优先）</label>
    <input type="text" name="image_url" value="${esc(image_url)}"
      placeholder="https://example.com/banner.jpg"
      style="margin-bottom:14px">

    <label>标题（可选）</label>
    <input type="text" name="title" value="${esc(title)}"
      placeholder="Banner 标题文字"
      style="margin-bottom:14px">

    <label>链接 URL（可选）</label>
    <input type="text" name="link_url" value="${esc(link_url)}"
      placeholder="https://example.com/page"
      style="margin-bottom:14px">

    <label>排序（数字越小越靠前）</label>
    <input type="number" name="sort" value="${esc(sort)}" min="0"
      style="width:120px;margin-bottom:14px">

    <label style="display:flex;align-items:center;gap:10px;cursor:pointer;margin-bottom:18px">
      <input type="hidden" name="enabled" value="0">
      <input type="checkbox" name="enabled" value="1"${enabled ? ' checked' : ''}
        style="width:16px;height:16px;cursor:pointer">
      启用此 Banner
    </label>

    <div style="display:flex;gap:10px">
      <button class="btn" type="submit">💾 保存</button>
      <a href="/${ap}/banners" class="btn btn-outline">取消</a>
    </div>
  </form>
</div>`;
}
