import { adminLayout, adminSidebar } from '../views.js';
import { esc } from '../lib/seo.js';

const now = () => Date.now();

export async function pagesAdmin(req, env, ap, sub) {
  const m = req.method;

  if (m === 'POST' && sub.match(/^\/pages\/edit\/([^/]+)$/)) {
    const slug = sub.match(/^\/pages\/edit\/([^/]+)$/)[1];
    const f = await req.formData();
    const title = String(f.get('title') || '').trim();
    const content = String(f.get('content') || '');
    const existing = await env.DB.prepare('SELECT id FROM pages WHERE slug=?').bind(slug).first();
    if (existing) {
      await env.DB.prepare('UPDATE pages SET title=?,content=?,updated_at=? WHERE slug=?').bind(title, content, now(), slug).run();
    } else {
      await env.DB.prepare('INSERT INTO pages(slug,title,content,created_at,updated_at) VALUES(?,?,?,?,?)').bind(slug, title, content, now(), now()).run();
    }
    return new Response(null, { status: 302, headers: { location: '/' + ap + '/pages' } });
  }

  if (sub.match(/^\/pages\/edit\/([^/]+)$/)) {
    const slug = sub.match(/^\/pages\/edit\/([^/]+)$/)[1];
    const page = await env.DB.prepare('SELECT * FROM pages WHERE slug=?').bind(slug).first() || { slug, title: '', content: '' };
    const quill = `<link href="https://cdn.jsdelivr.net/npm/quill@2/dist/quill.snow.css" rel="stylesheet">
<script src="https://cdn.jsdelivr.net/npm/quill@2/dist/quill.js"></script>`;
    const form = `<div class="admin-card">
      <form method="post" action="/${ap}/pages/edit/${esc(slug)}">
        <label>页面标题</label>
        <input name="title" value="${esc(page.title)}" required>
        <label>页面内容（HTML）</label>
        <div id="editor-container" style="height:400px;border:1px solid #cbd5e1;border-radius:8px;background:#fff">${page.content}</div>
        <input type="hidden" name="content" id="content_input">
        <div style="margin-top:16px;display:flex;gap:10px">
          <button class="btn" type="submit">💾 保存页面</button>
          <a href="/${ap}/pages" class="btn btn-outline">取消</a>
          <a href="/page/${esc(slug)}" target="_blank" class="btn btn-outline">预览</a>
        </div>
      </form>
    </div>
    <script>
    var quill = new Quill('#editor-container', {
      theme: 'snow',
      modules: { toolbar: [
        [{'header':[1,2,3,false]}],
        ['bold','italic','underline','strike'],
        ['blockquote','code-block'],
        [{'list':'ordered'},{'list':'bullet'}],
        ['link','image'],
        ['clean']
      ]}
    });
    document.querySelector('form').addEventListener('submit', function(){
      document.getElementById('content_input').value = quill.root.innerHTML;
    });
    </script>`;
    return adminLayout(`编辑页面：${page.title || slug}`, adminSidebar(ap, '/pages'), form, quill);
  }

  // 页面列表
  const pages = (await env.DB.prepare('SELECT slug,title,updated_at FROM pages ORDER BY id').all()).results;
  const slugTitles = {
    about: '关于我们', privacy: '隐私政策', contact: '联系我们',
    disclaimer: '免责声明', refund: '退款政策', sitemap: '站点地图'
  };

  const rows = pages.map(p => `<tr>
    <td><code>${esc(p.slug)}</code></td>
    <td>${esc(p.title)}</td>
    <td class="muted">${p.updated_at ? new Date(p.updated_at).toLocaleDateString('zh-CN') : '-'}</td>
    <td>
      <a href="/${ap}/pages/edit/${esc(p.slug)}" class="btn btn-sm btn-outline">编辑</a>
      <a href="/page/${esc(p.slug)}" target="_blank" class="btn btn-sm btn-outline">预览</a>
    </td>
  </tr>`).join('');

  // 未创建的默认页面提示
  const existingSlugs = pages.map(p => p.slug);
  const missing = Object.entries(slugTitles).filter(([slug]) => !existingSlugs.includes(slug));
  const missingHint = missing.length ? `<p class="muted">以下默认页面尚未创建：${missing.map(([slug, title]) => `<a href="/${ap}/pages/edit/${slug}">${title}</a>`).join('、')}</p>` : '';

  const content = `<div class="admin-card">
    ${missingHint}
    <table>
      <tr><th>Slug</th><th>标题</th><th>更新时间</th><th>操作</th></tr>
      ${rows}
    </table>
    <div style="margin-top:12px">
      <a href="/${ap}/pages/edit/new-page" class="btn btn-sm btn-outline">+ 新建自定义页面</a>
    </div>
  </div>`;

  return adminLayout('页面管理', adminSidebar(ap, '/pages'), content);
}
