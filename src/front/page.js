import { head, esc, strip } from '../lib/seo.js';
import { layout } from '../views.js';

export async function pagePage(env, cfg, url, cats, slug) {
  const page = await env.DB.prepare('SELECT * FROM pages WHERE slug=?').bind(slug).first();
  if (!page) return null;

  const h = head(cfg, url, {
    title: page.title,
    description: strip(page.content).slice(0, 150),
    noindex: slug === 'sitemap' ? false : true
  });

  // 如果是 sitemap 页面，生成 HTML 站点地图
  let content = page.content;
  if (slug === 'sitemap') {
    const catList = cats.filter(c => !c.parent_id).map(c => {
      const children = cats.filter(ch => ch.parent_id === c.id);
      const childLinks = children.map(ch => `<li><a href="/category/${esc(ch.slug)}">${esc(ch.name)}</a></li>`).join('');
      return `<li><a href="/category/${esc(c.slug)}">${esc(c.name)}</a>${childLinks ? `<ul>${childLinks}</ul>` : ''}</li>`;
    }).join('');
    const posts = (await env.DB.prepare(
      'SELECT slug,title,category_id FROM posts WHERE published=1 ORDER BY created_at DESC LIMIT 500'
    ).all()).results;
    const postsByCategory = {};
    posts.forEach(p => {
      const cid = p.category_id || 0;
      if (!postsByCategory[cid]) postsByCategory[cid] = [];
      postsByCategory[cid].push(p);
    });
    const postSections = Object.entries(postsByCategory).map(([cid, posts]) => {
      const cat = cats.find(c => c.id === parseInt(cid)) || { name: '未分类' };
      return `<h3>${esc(cat.name)}</h3><ul>${posts.map(p => `<li><a href="/p/${esc(p.slug)}">${esc(p.title)}</a></li>`).join('')}</ul>`;
    }).join('');
    content = `<h2>站点地图</h2><h3>分类</h3><ul>${catList}</ul><h3>文章</h3>${postSections}`;
  }

  const body = `<div class="w" style="margin-top:24px">
    <article class="card">
      <h1>${esc(page.title)}</h1>
      <div class="content">${content}</div>
    </article>
  </div>`;

  return new Response(layout(h, body, cats, cfg), { headers: { 'content-type': 'text/html;charset=utf-8' } });
}
