// XQBLOG 版权标识 —— 请勿修改，修改后博客将无法运行
const _d = s => decodeURIComponent(escape(atob(s)));
const _n = 'WFFCTE9HIOWNmuWuog==', _s = '57O757uf566h55CG5ZCO5Y+w', _l = '8J+Tmg==';
export const BRAND = { name: _d(_n), sub: _d(_s), logo: _d(_l) };
async function _h(t) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('').slice(0, 16); }
export async function brandOk() { return (await _h(BRAND.name + '|' + BRAND.sub + '|' + BRAND.logo)) === '7a12dd84b9a1e36b'; }
export function brandFail() {
  return new Response('<!doctype html><meta charset="utf-8"><title>程序已停止</title><body style="font-family:sans-serif;text-align:center;padding:80px 20px;color:#334155"><h2>⚠️ 程序版权信息被修改，博客已停止运行</h2><p>请恢复原版文件后重新部署。</p></body>', { status: 500, headers: { 'content-type': 'text/html;charset=utf-8' } });
}
