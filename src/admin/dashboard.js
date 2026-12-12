import { adminLayout, adminSidebar, APP_EDITION, UPGRADE_TO, UPGRADE_CONTACT } from '../views.js';
import { baseUrl, esc } from '../lib/seo.js';

export async function dashboard(env, cfg, url, ap) {
  const now = Date.now();
  const todayStr = new Date().toISOString().slice(0, 10);

  const [
    postStats, orderStats, todayOrder, totalViews, todayViews, top10, trend30
  ] = await Promise.all([
    env.DB.prepare("SELECT COUNT(*) total,SUM(CASE WHEN published=1 THEN 1 ELSE 0 END) published,SUM(CASE WHEN price_cents>0 AND published=1 THEN 1 ELSE 0 END) paid,COUNT(DISTINCT category_id) cat_count FROM posts").first(),
    env.DB.prepare("SELECT COUNT(*) n,COALESCE(SUM(amount_cents),0) s FROM orders WHERE status='paid'").first(),
    env.DB.prepare("SELECT COUNT(*) n,COALESCE(SUM(amount_cents),0) s FROM orders WHERE status='paid' AND date(paid_at/1000,'unixepoch')=?").bind(todayStr).first(),
    env.DB.prepare("SELECT value FROM site_stats WHERE key='total_views'").first(),
    env.DB.prepare("SELECT COALESCE(SUM(count),0) cnt FROM page_views WHERE date=?").bind(todayStr).first(),
    env.DB.prepare("SELECT p.title,p.slug,p.views FROM posts p WHERE p.published=1 ORDER BY p.views DESC LIMIT 10").all(),
    env.DB.prepare("SELECT date,SUM(count) views FROM page_views WHERE date>=date(?,'-30 days') GROUP BY date ORDER BY date").bind(todayStr).all(),
  ]);

  const catCount = (await env.DB.prepare("SELECT COUNT(*) n FROM categories").first()).n || 0;

  const viewTrend = trend30.results || [];
  const orderTrend = await env.DB.prepare(
    "SELECT date(paid_at/1000,'unixepoch') d,COUNT(*) n,SUM(amount_cents) s FROM orders WHERE status='paid' AND paid_at>=? GROUP BY d ORDER BY d"
  ).bind(now - 30 * 86400000).all();

  // 生成 SVG 折线图
  function sparkLine(data, key, color, maxVal) {
    if (!data.length) return '<div class="muted text-center" style="height:80px;line-height:80px">暂无数据</div>';
    const max = maxVal || Math.max(...data.map(d => d[key] || 0), 1);
    const W = 600, H = 80, pad = 4;
    const pts = data.map((d, i) => {
      const x = pad + (i / Math.max(data.length - 1, 1)) * (W - 2 * pad);
      const y = H - pad - ((d[key] || 0) / max) * (H - 2 * pad);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    }).join(' ');
    return `<svg class="chart" width="100%" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="height:80px">
      <polyline fill="none" stroke="${color}" stroke-width="2" points="${pts}"/>
      ${data.map((d, i) => {
        const x = pad + (i / Math.max(data.length - 1, 1)) * (W - 2 * pad);
        const y = H - pad - ((d[key] || 0) / max) * (H - 2 * pad);
        return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3" fill="${color}"><title>${d.date || d.d}: ${d[key] || 0}</title></circle>`;
      }).join('')}
    </svg>`;
  }

  // 填充 30 天日期
  const days30 = [];
  for (let i = 29; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10);
    days30.push(d);
  }
  const viewMap = Object.fromEntries(viewTrend.map(r => [r.date, r.views]));
  const orderMap = Object.fromEntries((orderTrend.results || []).map(r => [r.d, { n: r.n, s: r.s }]));
  const viewData = days30.map(d => ({ date: d, views: viewMap[d] || 0 }));
  const orderData = days30.map(d => ({ date: d, n: (orderMap[d]?.n || 0), s: ((orderMap[d]?.s || 0) / 100) }));

  const stats = `<div class="stat-grid">
    <div class="stat-card"><div class="stat-value">${postStats.published || 0}</div><div class="stat-label">已发布文章</div></div>
    <div class="stat-card"><div class="stat-value">${(postStats.total || 0) - (postStats.published || 0)}</div><div class="stat-label">草稿</div></div>
    <div class="stat-card"><div class="stat-value">${catCount}</div><div class="stat-label">分类数</div></div>
    <div class="stat-card"><div class="stat-value">${(totalViews?.value || 0).toLocaleString()}</div><div class="stat-label">总访问量</div></div>
    <div class="stat-card"><div class="stat-value">${(todayViews?.cnt || 0).toLocaleString()}</div><div class="stat-label">今日访问</div></div>
  </div>`;

  const trends = `<div class="admin-card">
    <h3>近 30 天访问趋势</h3>
    <div class="chart-wrap">${sparkLine(viewData, 'views', '#7c3aed')}</div>
  </div>`;

  const topTable = top10.results?.length
    ? `<div class="admin-card"><h3>🔥 热门文章 Top 10</h3><table>
        <tr><th>#</th><th>标题</th><th>阅读量</th></tr>
        ${top10.results.map((r, i) => `<tr><td>${i + 1}</td><td><a href="/p/${esc(r.slug)}" target="_blank">${esc(r.title)}</a></td><td>${r.views || 0}</td></tr>`).join('')}
      </table></div>`
    : '';

  const sus = [];
  const susHtml = `<div class="admin-card"><h3>⚠️ 近 24 小时可疑 IP</h3>
    <p class="muted" style="font-size:13px">24 小时内未支付订单 ≥ 3 笔的 IP。可能是有人在恶意刷单，也可能只是反复下单没付款。</p>
    ${sus.length ? `<table><tr><th>IP</th><th>地区</th><th>未支付</th><th>已支付</th><th>最近下单</th><th></th></tr>
    ${sus.map(s => `<tr><td><a href="/${ap}/orders?ip=${encodeURIComponent(s.ip)}"><code>${esc(s.ip)}</code></a></td><td>${esc(s.country || '')}</td><td class="err"><b>${s.unpaid}</b></td><td>${s.paid}</td>
      <td class="muted">${new Date(s.last).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' })}</td>
      <td>${s.banned ? '<span class="muted">已拉黑</span>' : `<form method="post" action="/${ap}/blacklist" style="display:inline" onsubmit="return confirm('拉黑并删除它的未支付订单？')"><input type="hidden" name="ban" value="${esc(s.ip)}"><input type="hidden" name="reason" value="仪表盘：短时间大量未支付"><input type="hidden" name="clear" value="1"><input type="hidden" name="back" value="/${ap}/"><button class="btn btn-sm btn-danger">拉黑</button></form>`}</td></tr>`).join('')}</table>` : '<p class="ok" style="padding:8px 12px;border-radius:8px">✅ 暂无可疑 IP</p>'}
  </div>`;
  const upCard = `<div class="admin-card" style="background:linear-gradient(135deg,#faf5ff,#eef2ff);border:1px solid #e9d5ff;display:flex;gap:14px;align-items:center;flex-wrap:wrap"><span style="font-size:28px">🚀</span><div style="flex:1;min-width:220px"><b>当前为 XQBLOG ${APP_EDITION}</b><div class="muted" style="font-size:13px;margin-top:4px">想要更多功能？可升级到 ${UPGRADE_TO}。联系作者：${UPGRADE_CONTACT}</div></div></div>`;
  const content = upCard + stats + trends + topTable;
  return adminLayout('仪表盘', adminSidebar(ap, '/'), content);
}
