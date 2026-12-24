import { adminLayout, adminSidebar } from '../views.js';
import { esc } from '../lib/seo.js';
import { SECRET_KEYS } from '../lib/settings.js';

const now = () => Date.now();

export async function backupAdmin(req, env, cfg, ap, sub) {
  const m = req.method;

  // 下载 JSON 备份
  if (sub === '/backup/download' && m === 'GET') {
    const [categories, posts, pages, orders, settings] = await Promise.all([
      env.DB.prepare('SELECT * FROM categories').all(),
      env.DB.prepare('SELECT * FROM posts').all(),
      env.DB.prepare('SELECT * FROM pages').all(),
      env.DB.prepare('SELECT * FROM orders').all(),
      env.DB.prepare('SELECT key,value FROM settings WHERE key NOT IN (' + SECRET_KEYS.map(() => '?').join(',') + ')').bind(...SECRET_KEYS).all(),
    ]);
    const backup = {
      version: 1,
      timestamp: now(),
      categories: categories.results,
      posts: posts.results,
      pages: pages.results,
      orders: orders.results,
      settings: settings.results,
    };
    const filename = `xqblog_backup_${new Date().toISOString().slice(0, 10)}.json`;
    return new Response(JSON.stringify(backup, null, 2), {
      headers: { 'content-type': 'application/json', 'content-disposition': `attachment;filename="${filename}"` }
    });
  }

  // 备份到 R2
  if (sub === '/backup/r2' && m === 'POST') {
    const [categories, posts, pages, orders, settings] = await Promise.all([
      env.DB.prepare('SELECT * FROM categories').all(),
      env.DB.prepare('SELECT * FROM posts').all(),
      env.DB.prepare('SELECT * FROM pages').all(),
      env.DB.prepare('SELECT * FROM orders').all(),
      env.DB.prepare('SELECT key,value FROM settings WHERE key NOT IN (' + SECRET_KEYS.map(() => '?').join(',') + ')').bind(...SECRET_KEYS).all(),
    ]);
    const backup = {
      version: 1,
      timestamp: now(),
      categories: categories.results,
      posts: posts.results,
      pages: pages.results,
      orders: orders.results,
      settings: settings.results,
    };
    const filename = `backups/backup_${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
    await env.R2.put(filename, JSON.stringify(backup), {
      httpMetadata: { contentType: 'application/json' }
    });
    return new Response(null, { status: 302, headers: { location: '/' + ap + '/backup?ok=r2' } });
  }

  // 列出 R2 备份
  if (sub === '/backup/r2/list' && m === 'GET') {
    const list = await env.R2.list({ prefix: 'backups/', limit: 100 });
    const files = (list.objects || []).map(o => ({
      key: o.key,
      size: (o.size / 1024).toFixed(1) + ' KB',
      uploaded: new Date(o.uploaded).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' })
    }));
    return Response.json(files);
  }

  // 导入恢复（上传 JSON）——按列名写入，兼容新旧版本的备份
  if (sub === '/backup/restore' && m === 'POST') {
    const f = await req.formData();
    const file = f.get('file');
    if (!file || !file.size) return Response.json({ error: '未选择文件' }, { status: 400 });
    let data;
    try { data = JSON.parse(await file.text()); } catch { return Response.json({ error: '备份文件不是有效的 JSON' }, { status: 400 }); }
    if (!data || !Array.isArray(data.categories) || !Array.isArray(data.posts)) return Response.json({ error: '备份格式不正确' }, { status: 400 });
    const colsOf = async t => (await env.DB.prepare(`PRAGMA table_info(${t})`).all()).results.map(c => c.name);
    const ins = async (table, rows, conflict = 'OR REPLACE') => {
      if (!rows || !rows.length) return [];
      const cols = await colsOf(table);
      return rows.map(r => {
        const ks = Object.keys(r).filter(k => cols.includes(k));
        return env.DB.prepare(`INSERT ${conflict} INTO ${table}(${ks.join(',')}) VALUES(${ks.map(() => '?').join(',')})`).bind(...ks.map(k => r[k] === undefined ? null : r[k]));
      });
    };
    const stmts = [];
    if (f.get('mode') === 'replace') stmts.push(env.DB.prepare('DELETE FROM posts'), env.DB.prepare('DELETE FROM categories'), env.DB.prepare('DELETE FROM pages'));
    stmts.push(...await ins('categories', data.categories));
    stmts.push(...await ins('posts', data.posts.map(p => ({ access_type: p.access_type || (p.price_cents > 0 ? 'paid' : 'free'), ...p }))));
    stmts.push(...await ins('pages', data.pages || []));
    if (Array.isArray(data.orders)) stmts.push(...await ins('orders', data.orders, 'OR IGNORE'));
    const skip = ['admin_path'];
    stmts.push(...(data.settings || []).filter(s => s && s.key && !skip.includes(s.key)).map(s => env.DB.prepare('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').bind(s.key, s.value)));
    try {
      for (let i = 0; i < stmts.length; i += 50) await env.DB.batch(stmts.slice(i, i + 50));
    } catch (e) { return Response.json({ error: '恢复失败：' + e.message }, { status: 500 }); }
    return new Response(null, { status: 302, headers: { location: '/' + ap + '/backup?ok=restore' } });
  }

  // 备份页面
  const msg = new URL('http://x' + (req.url.includes('?') ? req.url.split('?')[1] : '')).searchParams.get('ok');
  const content = `${msg === 'r2' ? '<div class="admin-card ok">✅ 已备份到 R2</div>' : ''}${msg === 'restore' ? '<div class="admin-card ok">✅ 恢复完成。文章、分类、页面、订单和设置已导入（后台地址保持不变）</div>' : ''}
  <div class="admin-card">
    <h3>导出备份</h3>
    <p class="muted">导出包含：分类、文章、页面、订单、非敏感配置（不含密钥）</p>
    <a href="/${ap}/backup/download" class="btn">📥 下载 JSON 备份</a>
  </div>
  <div class="admin-card">
    <h3>备份到 R2</h3>
    <p class="muted">自动备份到 R2 存储桶的 backups/ 目录，可保留历史版本</p>
    <form method="post" action="/${ap}/backup/r2" onsubmit="return confirm('确认备份到 R2？')">
      <button class="btn">☁️ 备份到 R2</button>
    </form>
    <div id="r2_backups" style="margin-top:12px"></div>
    <button class="btn btn-sm btn-outline" onclick="loadR2Backups()">查看 R2 历史备份</button>
  </div>
  <div class="admin-card">
    <h3>导入恢复</h3>
    <p class="muted" style="color:#b91c1c;background:#fee2e2;padding:10px;border-radius:8px">⚠️ 恢复前请备份现有数据！会先删除现有文章、分类、页面再导入；订单只补充不删除。新旧版本的备份都能导入。</p>
    <form method="post" action="/${ap}/backup/restore" enctype="multipart/form-data" onsubmit="return confirm('确认恢复备份？当前数据将被替换！')">
      <input type="file" name="file" accept=".json" required style="margin-bottom:8px">
      <input type="hidden" name="mode" value="replace">
      <br>
      <button class="btn btn-danger">⚠️ 导入并替换所有数据</button>
    </form>
  </div>
  <script>
  async function loadR2Backups(){
    const r = await fetch('/${ap}/backup/r2/list');
    const data = await r.json();
    const el = document.getElementById('r2_backups');
    if (!data.length) { el.innerHTML = '<p class="muted">暂无 R2 备份</p>'; return; }
    el.innerHTML = '<table><tr><th>文件名</th><th>大小</th><th>上传时间</th></tr>' +
      data.map(f => '<tr><td><code>'+escHtml(f.key.replace('backups/',''))+'</code></td><td>'+f.size+'</td><td class="muted">'+f.uploaded+'</td></tr>').join('') +
      '</table>';
  }
  function escHtml(s){ return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
  </script>`;

  return adminLayout('博客备份', adminSidebar(ap, '/backup'), content);
}
