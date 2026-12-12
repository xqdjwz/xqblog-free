import { adminLayout, adminSidebar } from '../views.js';
import { esc } from '../lib/seo.js';
import { randHex } from '../lib/crypto.js';

const slugify = s => String(s || '').trim().toLowerCase().replace(/[^\w\u4e00-\u9fa5-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80) || randHex(4);

export async function categoriesAdmin(req, env, ap) {
  const m = req.method;

  if (m === 'POST') {
    const f = await req.formData();
    const g = k => String(f.get(k) || '');

    if (g('move')) {
      const [cid, dir] = g('move').split(':');
      const me = await env.DB.prepare('SELECT id,parent_id FROM categories WHERE id=?').bind(+cid).first();
      if (me) {
        const sibs = (await env.DB.prepare('SELECT id FROM categories WHERE ' + (me.parent_id ? 'parent_id=?' : 'parent_id IS NULL') + ' ORDER BY sort,id').bind(...(me.parent_id ? [me.parent_id] : [])).all()).results.map(r => r.id);
        const i = sibs.indexOf(me.id), j = dir === 'up' ? i - 1 : i + 1;
        if (j >= 0 && j < sibs.length) [sibs[i], sibs[j]] = [sibs[j], sibs[i]];
        await env.DB.batch(sibs.map((x, k) => env.DB.prepare('UPDATE categories SET sort=? WHERE id=?').bind((k + 1) * 10, x)));
      }
    } else if (g('del')) {
      // 检查分类下是否有文章
      const postCount = (await env.DB.prepare('SELECT COUNT(*) n FROM posts WHERE category_id=?').bind(+g('del')).first()).n || 0;
      const childCount = (await env.DB.prepare('SELECT COUNT(*) n FROM categories WHERE parent_id=?').bind(+g('del')).first()).n || 0;
      if (postCount > 0) {
        // 继续删除但提示
      }
      if (childCount > 0) {
        // 先将子分类的 parent_id 置空
        await env.DB.prepare('UPDATE categories SET parent_id=NULL WHERE parent_id=?').bind(+g('del')).run();
      }
      await env.DB.prepare('DELETE FROM categories WHERE id=?').bind(+g('del')).run();
    } else if (g('id')) {
      await env.DB.prepare('UPDATE categories SET name=?,slug=?,description=?,sort=?,parent_id=? WHERE id=?').bind(
        g('name'), slugify(g('slug') || g('name')), g('description'), +g('sort') || 0,
        g('parent_id') ? +g('parent_id') : null, +g('id')
      ).run();
    } else {
      const pid = g('parent_id') ? +g('parent_id') : null;
      const mx = (await env.DB.prepare('SELECT COALESCE(MAX(sort),0) m FROM categories WHERE ' + (pid ? 'parent_id=?' : 'parent_id IS NULL')).bind(...(pid ? [pid] : [])).first()).m;
      let slug = slugify(g('slug') || g('name'));
      if (await env.DB.prepare('SELECT 1 FROM categories WHERE slug=?').bind(slug).first()) slug += '-' + randHex(2);
      await env.DB.prepare('INSERT INTO categories(name,slug,description,sort,parent_id) VALUES(?,?,?,?,?)').bind(
        g('name'), slug, g('description'), mx + 10, pid
      ).run();
    }
    return new Response(null, { status: 302, headers: { location: '/' + ap + '/categories' } });
  }

  const cats = (await env.DB.prepare('SELECT * FROM categories ORDER BY sort,id').all()).results;
  const parentCats = cats.filter(c => !c.parent_id);
  const childMap = {};
  cats.filter(c => c.parent_id).forEach(c => {
    if (!childMap[c.parent_id]) childMap[c.parent_id] = [];
    childMap[c.parent_id].push(c);
  });

  // 构建父分类选项（供子分类选择）
  const parentOpts = id => `<option value="">无（顶级分类）</option>` +
    parentCats.filter(c => c.id !== id).map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('');

  const renderCat = (c, indent = 0) => {
    const postCount = 0; // 可以查但暂省略性能
    const opts = cats.filter(x => !x.parent_id && x.id !== c.id).map(x => `<option value="${x.id}"${x.id === c.parent_id ? ' selected' : ''}>${esc(x.name)}</option>`).join('');
    return `<form method="post" class="admin-card" style="padding:12px 16px;${indent ? 'margin-left:24px;border-left:3px solid #ede9fe' : ''}">
      <input type="hidden" name="id" value="${c.id}">
      <div style="display:grid;grid-template-columns:2fr 2fr 3fr 1fr 2fr auto auto;gap:8px;align-items:flex-end;flex-wrap:wrap">
        <div><label style="font-size:12px">名称</label><input name="name" value="${esc(c.name)}" required></div>
        <div><label style="font-size:12px">Slug</label><input name="slug" value="${esc(c.slug)}"></div>
        <div><label style="font-size:12px">描述</label><input name="description" value="${esc(c.description || '')}"></div>
        <div><label style="font-size:12px">排序</label><input name="sort" type="number" value="${c.sort || 0}"></div>
        <div><label style="font-size:12px">父分类</label><select name="parent_id"><option value="">顶级分类</option>${opts}</select></div>
        <div style="padding-top:18px;white-space:nowrap"><button class="btn btn-sm">保存</button> <button class="btn btn-sm btn-outline" name="move" value="${c.id}:up" formnovalidate title="上移">↑</button><button class="btn btn-sm btn-outline" name="move" value="${c.id}:down" formnovalidate title="下移">↓</button></div>
        <div style="padding-top:18px"><button class="btn btn-sm btn-danger" name="del" value="${c.id}" onclick="return confirm('删除分类「${esc(c.name)}」？文章将变为未分类。')">删除</button></div>
      </div>
    </form>`;
  };

  // 树形展示
  const catTree = parentCats.map(c => renderCat(c, 0) + (childMap[c.id] || []).map(ch => renderCat(ch, 1)).join('')).join('');

  const addForm = `<div class="admin-card" style="border:2px dashed #c4b5fd;background:#faf5ff">
    <h3 style="margin:0 0 12px">➕ 添加新分类</h3><p class="muted" style="font-size:12px;margin:-6px 0 10px">新分类会排在同级分类的最后，可以用 ↑ ↓ 调整顺序。</p>
    <form method="post">
      <div style="display:grid;grid-template-columns:2fr 2fr 3fr 2fr auto;gap:8px;align-items:flex-end">
        <div><label style="font-size:12px">名称 *</label><input name="name" required placeholder="分类名称"></div>
        <div><label style="font-size:12px">Slug（可选）</label><input name="slug" placeholder="自动生成"></div>
        <div><label style="font-size:12px">描述</label><input name="description" placeholder="分类描述"></div>
        <div><label style="font-size:12px">父分类</label><select name="parent_id"><option value="">顶级分类</option>${parentCats.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select></div>
        <div style="padding-top:18px"><button class="btn">添加</button></div>
      </div>
    </form>
  </div>`;

  return adminLayout('分类管理', adminSidebar(ap, '/categories'), addForm + `<h3 style="margin:18px 4px 8px">已有分类（${cats.length}）</h3>` + (catTree || '<p class="muted">还没有分类</p>'));
}
