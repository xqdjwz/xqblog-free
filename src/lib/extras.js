// 首页弹窗公告 + 资源下载卡片（三个版本共用）
import { esc } from './seo.js';

export const EXTRA_FIELDS = [
  ['弹窗公告', [
    ['popup_enabled', '开启弹窗公告'],
    ['popup_title', '弹窗标题'],
    ['popup_content', '弹窗内容（支持换行，可写简单 HTML 如 <b>加粗</b>）'],
    ['popup_image', '弹窗图片地址（可选）'],
    ['popup_btn_text', '按钮文字（可选，如：立即查看）'],
    ['popup_btn_link', '按钮链接（可选）'],
    ['popup_freq', '弹出频率'],
    ['popup_scope', '弹出页面'],
  ]],
];

const clean = s => String(s || '').replace(/<(script|style|iframe|object|embed)[\s\S]*?<\/\1>/gi, '').replace(/\son\w+\s*=\s*(["']).*?\1/gi, '').replace(/javascript:/gi, '');

export function popupHtml(cfg, path) {
  if (cfg.popup_enabled !== '1' || (!cfg.popup_title && !cfg.popup_content && !cfg.popup_image)) return '';
  if ((cfg.popup_scope || 'home') === 'home' && path !== '/') return '';
  const ver = [...String((cfg.popup_title || '') + (cfg.popup_content || '') + (cfg.popup_image || ''))].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7).toString(36);
  const freq = cfg.popup_freq || 'daily';
  return `<div id="xq-pop" class="xq-pop" role="dialog" aria-modal="true" hidden>
  <div class="xq-pop-box">
    <button class="xq-pop-x" aria-label="关闭">✕</button>
    ${cfg.popup_image ? `<img src="${esc(cfg.popup_image)}" alt="" class="xq-pop-img">` : ''}
    <div class="xq-pop-body">
      ${cfg.popup_title ? `<h3>${esc(cfg.popup_title)}</h3>` : ''}
      ${cfg.popup_content ? `<div class="xq-pop-txt">${clean(cfg.popup_content).replace(/\n/g, '<br>')}</div>` : ''}
      <div class="xq-pop-act">${cfg.popup_btn_text && cfg.popup_btn_link ? `<a class="btn" href="${esc(cfg.popup_btn_link)}">${esc(cfg.popup_btn_text)}</a>` : ''}<button class="btn btn-outline xq-pop-ok">我知道了</button></div>
    </div>
  </div>
</div>
<style>
.xq-pop{position:fixed;inset:0;background:#0008;z-index:400;display:flex;align-items:center;justify-content:center;padding:16px}.xq-pop[hidden]{display:none}
.xq-pop-box{position:relative;background:#fff;border-radius:16px;max-width:440px;width:100%;overflow:hidden;box-shadow:0 20px 50px #0004;animation:xqp .25s ease}
@keyframes xqp{from{transform:translateY(20px) scale(.96);opacity:0}}
.xq-pop-img{display:block;width:100%;max-height:260px;object-fit:cover}.xq-pop-body{padding:20px 22px}
.xq-pop-body h3{margin:0 0 8px;font-size:19px}.xq-pop-txt{font-size:14px;line-height:1.8;color:#475569}
.xq-pop-act{display:flex;gap:10px;justify-content:flex-end;margin-top:16px;flex-wrap:wrap}
.xq-pop-x{position:absolute;top:8px;right:10px;border:0;background:#0005;color:#fff;width:28px;height:28px;border-radius:50%;cursor:pointer}
html[data-theme=dark] .xq-pop-box{background:#181b24}html[data-theme=dark] .xq-pop-txt{color:#c3c8d3}
</style>
<script>(function(){var k='xqpop_${ver}',f='${freq}',p=document.getElementById('xq-pop');if(!p)return;
try{var s=localStorage.getItem(k),t=new Date().toDateString();if(f==='once'&&s)return;if(f==='daily'&&s===t)return;}catch(e){}
setTimeout(function(){p.hidden=false;},600);
function c(){p.hidden=true;try{localStorage.setItem(k,f==='daily'?new Date().toDateString():'1');}catch(e){}}
p.querySelector('.xq-pop-x').onclick=c;p.querySelector('.xq-pop-ok').onclick=c;p.addEventListener('click',function(e){if(e.target===p)c();});})();</script>`;
}

// 资源下载卡片：正文里的 [download name="" size="" url="" code="" pwd=""] 或 [download name="" url=""]...[/download]
const attrs = s => { const o = {}; String(s).replace(/(\w+)\s*=\s*"([^"]*)"/g, (_, k, v) => { o[k.toLowerCase()] = v; }); return o; };
export function renderDownloads(md, locked = false, lockHint = '') {
  return String(md || '').replace(/\[download\b([^\]]*)\](?:([\s\S]*?)\[\/download\])?/gi, (all, a, inner) => {
    const o = attrs(a);
    const url = String(o.url || '').trim();
    const safe = /^(https?:\/\/|\/)/i.test(url) ? url : '';
    const host = safe && /^https?:/i.test(safe) ? (() => { try { return new URL(safe).hostname.replace(/^www\./, ''); } catch { return ''; } })() : '';
    const pan = /pan\.baidu/.test(host) ? '百度网盘' : /aliyundrive|alipan/.test(host) ? '阿里云盘' : /quark/.test(host) ? '夸克网盘' : /lanzou|lanzn|ilanzou/.test(host) ? '蓝奏云' : /123pan|123684|123865/.test(host) ? '123 云盘' : /cloud\.189/.test(host) ? '天翼云盘' : /drive\.google/.test(host) ? 'Google Drive' : /github/.test(host) ? 'GitHub' : /mega\.nz/.test(host) ? 'MEGA' : host ? host : '本站下载';
    const meta = [o.size && `📦 ${esc(o.size)}`, o.ver && `🏷 ${esc(o.ver)}`, `☁ ${esc(pan)}`].filter(Boolean).join('<span class="dl-dot">·</span>');
    const codes = [o.code && `<span class="dl-code">提取码 <b>${esc(o.code)}</b><button type="button" data-cp="${esc(o.code)}">复制</button></span>`, o.pwd && `<span class="dl-code">解压密码 <b>${esc(o.pwd)}</b><button type="button" data-cp="${esc(o.pwd)}">复制</button></span>`].filter(Boolean).join('');
    return `\n\n<div class="dl-card${locked ? ' dl-locked' : ''}"><div class="dl-ico">⬇</div><div class="dl-main"><div class="dl-name">${esc(o.name || o.title || '资源下载')}</div><div class="dl-meta">${meta}</div>${inner && inner.trim() ? `<div class="dl-desc">${esc(inner.trim())}</div>` : ''}${!locked && codes ? `<div class="dl-codes">${codes}</div>` : ''}</div>${locked ? `<span class="btn dl-btn dl-btn-lock">🔒 ${esc(lockHint || '购买后可下载')}</span>` : safe ? `<a class="btn dl-btn" href="${esc(safe)}" target="_blank" rel="noopener nofollow">立即下载</a>` : '<span class="btn dl-btn" style="opacity:.6">链接未设置</span>'}</div>\n\n`;
  });
}
export const DL_CSS = `.dl-card{display:flex;gap:14px;align-items:center;border:1px solid #e2e8f0;border-left:4px solid #7c3aed;border-radius:12px;padding:14px 16px;margin:18px 0;background:linear-gradient(90deg,#faf5ff,#fff)}
.dl-ico{flex:0 0 46px;height:46px;border-radius:12px;background:#7c3aed;color:#fff;display:flex;align-items:center;justify-content:center;font-size:22px}
.dl-main{flex:1;min-width:0}.dl-name{font-weight:700;font-size:16px;color:#1e293b;word-break:break-all}.dl-meta{font-size:13px;color:#64748b;margin-top:3px}.dl-dot{margin:0 6px;color:#cbd5e1}
.dl-desc{font-size:13px;color:#475569;margin-top:4px}.dl-codes{display:flex;gap:8px;flex-wrap:wrap;margin-top:8px}
.dl-code{font-size:12.5px;background:#f1f5f9;border-radius:6px;padding:3px 4px 3px 8px;color:#334155}.dl-code b{font-family:monospace;letter-spacing:1px;margin:0 4px}
.dl-code button{border:0;background:#7c3aed;color:#fff;border-radius:4px;font-size:11px;padding:2px 6px;cursor:pointer}
.dl-btn{flex-shrink:0;margin:0!important;white-space:nowrap}.dl-btn-lock{background:#94a3b8!important;cursor:default}
@media(max-width:560px){.dl-card{flex-wrap:wrap}.dl-btn{width:100%;text-align:center}}
html[data-theme=dark] .dl-card{background:#141722!important;border-color:#2a2f3c!important;border-left-color:#7c3aed!important}html[data-theme=dark] .dl-name{color:#f3f4f6!important}html[data-theme=dark] .dl-code{background:#232838;color:#d1d5db}`;
export const DL_JS = `<script>document.addEventListener('click',function(e){var b=e.target.closest('.dl-code button[data-cp]');if(!b)return;var t=b.dataset.cp,ok=function(){b.textContent='✓';setTimeout(function(){b.textContent='复制';},1500);};if(navigator.clipboard)navigator.clipboard.writeText(t).then(ok);else{var a=document.createElement('textarea');a.value=t;document.body.appendChild(a);a.select();document.execCommand('copy');a.remove();ok();}});</script>`;
