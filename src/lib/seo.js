export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[c]));

export const strip = s => String(s || '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();

export const baseUrl = (cfg, url) => (cfg.site_url || url.origin).replace(/\/$/, '');

// 动态 canonical：固定根域 + 干净路径，只保留 page 参数
export function canonical(cfg, url) {
  const u = new URL(baseUrl(cfg, url) + (url.pathname.replace(/\/+$/, '') || '/'));
  const page = parseInt(url.searchParams.get('page') || '1');
  if (page > 1) u.searchParams.set('page', page);
  const q = url.searchParams.get('q');
  if (q) u.searchParams.set('q', q);
  return u.toString();
}

export function head(cfg, url, m) {
  const site = cfg.site_name || 'XQBLOG博客';
  const title = m.title ? `${m.title} - ${site}` : site;
  const desc = strip(m.description || cfg.site_desc || '').slice(0, 160);
  const can = canonical(cfg, url);
  const img = m.image ? new URL(m.image, baseUrl(cfg, url) + '/').toString() : (cfg.default_og_image || '');
  const t = [
    `<title>${esc(title)}</title>`,
    `<meta name="description" content="${esc(desc)}">`,
    cfg.site_keywords ? `<meta name="keywords" content="${esc(cfg.site_keywords)}">` : '',
    `<link rel="canonical" href="${esc(can)}">`,
    cfg.favicon_url ? `<link rel="icon" href="${esc(cfg.favicon_url)}">` : '',
    `<meta property="og:site_name" content="${esc(site)}">`,
    `<meta property="og:type" content="${m.type || 'website'}">`,
    `<meta property="og:title" content="${esc(m.title || site)}">`,
    `<meta property="og:description" content="${esc(desc)}">`,
    `<meta property="og:url" content="${esc(can)}">`,
    `<meta property="og:locale" content="zh_CN">`,
    `<meta name="twitter:card" content="${img ? 'summary_large_image' : 'summary'}">`,
    `<meta name="twitter:title" content="${esc(m.title || site)}">`,
    `<meta name="twitter:description" content="${esc(desc)}">`,
  ];
  if (img) t.push(
    `<meta property="og:image" content="${esc(img)}">`,
    `<meta property="og:image:width" content="1200">`,
    `<meta property="og:image:height" content="630">`,
    `<meta name="twitter:image" content="${esc(img)}">`
  );
  if (cfg.twitter_site) t.push(`<meta name="twitter:site" content="${esc(cfg.twitter_site)}">`);
  if (m.published) t.push(
    `<meta property="article:published_time" content="${m.published}">`,
    `<meta property="article:modified_time" content="${m.modified}">`
  );
  if (m.section) t.push(`<meta property="article:section" content="${esc(m.section)}">`);
  if (m.noindex) t.push('<meta name="robots" content="noindex,nofollow">');
  if (m.jsonld) t.push(`<script type="application/ld+json">${JSON.stringify(m.jsonld).replace(/</g, '\\u003c')}</script>`);
  return t.filter(Boolean).join('\n');
}

// OG 图片：1200×630 SVG 动态生成
export function ogSvg(cfg, post, cat) {
  const chars = [...post.title];
  const lines = [];
  for (let i = 0; i < chars.length && lines.length < 3; i += 16) {
    lines.push(chars.slice(i, i + 16).join(''));
  }
  const price = post.price_cents > 0 ? `¥${(post.price_cents / 100).toFixed(2)}` : '免费阅读';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
<stop offset="0" stop-color="#1e1b4b"/><stop offset="1" stop-color="#7c3aed"/></linearGradient></defs>
<rect width="1200" height="630" fill="url(#g)"/>
<text x="80" y="110" fill="#c4b5fd" font-size="34" font-family="sans-serif">${esc(cfg.site_name || 'XQBLOG博客')}${cat ? ' · ' + esc(cat) : ''}</text>
${lines.map((l, i) => `<text x="80" y="${240 + i * 90}" fill="#fff" font-size="68" font-weight="700" font-family="sans-serif">${esc(l)}</text>`).join('')}
<rect x="80" y="500" rx="12" width="${price.length * 26 + 60}" height="64" fill="#facc15"/>
<text x="110" y="545" fill="#1e1b4b" font-size="34" font-weight="700" font-family="sans-serif">${esc(price)}</text>
</svg>`;
}

// 高亮关键词
export function highlight(text, keyword) {
  if (!keyword) return esc(text);
  const kw = esc(keyword);
  return esc(text).replace(new RegExp(kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), '<mark>$&</mark>');
}
