import { head, esc } from '../lib/seo.js';
import { layout, postListItem, postCard, pager } from '../views.js';

export async function listPage(req, env, cfg, url, cats, cat) {
  const page = Math.max(1, parseInt(url.searchParams.get('page') || '1'));
  const perPage = parseInt(cfg.per_page || '10');
  // 布局仅由后台配置决定，不再读 URL 参数
  const layoutType = cfg.default_layout || 'list';

  // 获取 Banner（首页显示）
  let banners = [];
  if (!cat) {
    banners = (await env.DB.prepare(
      'SELECT image_url,title,link_url FROM banners WHERE enabled=1 ORDER BY sort,id LIMIT 10'
    ).all().catch(() => ({ results: [] }))).results;
  }

  let catIds = cat ? [cat.id] : [];
  if (cat) {
    const children = cats.filter(c => c.parent_id === cat.id).map(c => c.id);
    catIds = catIds.concat(children);
  }

  const q = cat
    ? `SELECT p.id,p.title,p.slug,p.excerpt,p.price_cents,p.cover,p.views,p.pinned,p.created_at,p.access_type,c.name cat_name,c.slug cat_slug FROM posts p LEFT JOIN categories c ON c.id=p.category_id WHERE p.published=1 AND p.category_id IN (${catIds.map(() => '?').join(',')}) ORDER BY p.pinned DESC,p.created_at DESC LIMIT ? OFFSET ?`
    : `SELECT p.id,p.title,p.slug,p.excerpt,p.price_cents,p.cover,p.views,p.pinned,p.created_at,p.access_type,c.name cat_name,c.slug cat_slug FROM posts p LEFT JOIN categories c ON c.id=p.category_id WHERE p.published=1 ORDER BY p.pinned DESC,p.created_at DESC LIMIT ? OFFSET ?`;
  const args = cat ? [...catIds, perPage + 1, (page - 1) * perPage] : [perPage + 1, (page - 1) * perPage];
  const rows = (await env.DB.prepare(q).bind(...args).all()).results;
  const more = rows.length > perPage;
  const posts = rows.slice(0, perPage);

  // 检查已购
  const cookieStr = req.headers.get('cookie') || '';
  const cookies = Object.fromEntries(cookieStr.split(';').map(s => s.trim().split('=')).filter(a => a[0]).map(([k, ...v]) => [k, decodeURIComponent(v.join('='))]));
  const boughtIds = [];
  for (const p of posts) {
    continue; // 免费版没有付费文章
    const t = cookies['ac_' + p.id];
    if (t && (await env.DB.prepare("SELECT 1 FROM orders WHERE post_id=? AND access_token=? AND status='paid'").bind(p.id, t).first())) {
      boughtIds.push(p.id);
    }
  }

  // 面包屑
  let breadcrumb = '<a href="/">首页</a>';
  if (cat) {
    if (cat.parent_id) {
      const parent = cats.find(c => c.id === cat.parent_id);
      if (parent) breadcrumb += ` / <a href="/category/${esc(parent.slug)}">${esc(parent.name)}</a>`;
    }
    breadcrumb += ` / ${esc(cat.name)}`;
  }

  // 子分类入口（父分类页面顶部列出）
  let subCatLinks = '';
  if (cat) {
    const subCats = cats.filter(c => c.parent_id === cat.id);
    if (subCats.length) {
      subCatLinks = `<div style="display:flex;gap:8px;flex-wrap:wrap;margin:12px 0">
        ${subCats.map(c => `<a href="/category/${esc(c.slug)}" class="btn btn-sm btn-outline">${esc(c.name)}</a>`).join('')}
      </div>`;
    }
  }

  const h = head(cfg, url, {
    title: cat ? cat.name + (page > 1 ? ` - 第 ${page} 页` : '') : (page > 1 ? `第 ${page} 页` : ''),
    description: cat?.description,
    jsonld: {
      '@context': 'https://schema.org',
      '@type': cat ? 'CollectionPage' : 'WebSite',
      name: cat ? cat.name : cfg.site_name,
      url: url.origin + url.pathname
    }
  });

  const content = layoutType === 'card'
    ? `<div class="post-grid">${posts.map(p => postCard(p, boughtIds)).join('')}</div>`
    : `<div class="post-list">${posts.map(p => postListItem(p, boughtIds)).join('')}</div>`;

  const body = `
    ${cat ? `<div class="page-header"><div class="w"><h1>${esc(cat.name)}</h1>${cat.description ? `<p class="muted">${esc(cat.description)}</p>` : ''}<div class="breadcrumb">${breadcrumb}</div>${subCatLinks}</div></div>` : ''}
    <div class="w" style="margin-top:16px">
      ${content || '<div class="card text-center muted" style="padding:40px">暂无文章</div>'}
      ${pager(page, more, url.pathname)}
    </div>`;

  return new Response(layout(h, body, cats, cfg, banners), {
    headers: { 'content-type': 'text/html;charset=utf-8' }
  });
}
