import { adminLayout, adminSidebar } from '../views.js';
import { esc, baseUrl } from '../lib/seo.js';
import { getSettings, setSetting, SECRET_KEYS, FIELDS } from '../lib/settings.js';
import { hashPassword, verifyPassword, randHex, mask } from '../lib/crypto.js';
import { imgProcScript } from '../lib/imgproc.js';

// 支付渠道字段分组
const PAY_GROUPS = ['支付按钮名称', '支付宝', 'EPay（易支付）', 'BEpusdt', 'HashPay', '个人收款码'];
const STORAGE_GROUP = '存储驱动';
const IMG_GROUP = '图片处理';
const SITE_GROUPS = ['站点基本', '显示与分页', '弹窗公告', '广告与文章'];

export async function settingsAdmin(req, env, cfg, url, ap, sub, sess) {
  const m = req.method;
  const cur = await getSettings(env);
  const urlOrigin = url.origin;

  // ===== 账号安全 =====
  if (sub === '/settings/security') {
    let msg = '', ok = '';
    if (m === 'POST') {
      const f = await req.formData();
      if (f.get('_rotate')) {
        const np = 'm-' + randHex(12);
        await setSetting(env, 'admin_path', np);
        return new Response(`<!doctype html><html><head><meta charset="utf-8"><title>路径已轮换</title></head><body style="font-family:sans-serif;max-width:600px;margin:40px auto;padding:20px">
          <h2>✅ 管理路径已轮换</h2>
          <p>新地址：<code>${esc(urlOrigin)}/${np}/login</code></p>
          <a href="/${np}/login" style="display:inline-block;padding:10px 20px;background:#6d28d9;color:#fff;border-radius:8px;text-decoration:none">前往新地址登录</a>
        </body></html>`, { status: 200, headers: { 'content-type': 'text/html;charset=utf-8' } });
      }
      if (f.get('_pw')) {
        const a = await env.DB.prepare('SELECT * FROM admins WHERE id=?').bind(sess.admin_id).first();
        const np = String(f.get('new_pw') || '');
        const op = String(f.get('old_pw') || '');
        if (!await verifyPassword(op, a.pass_hash)) msg = '旧密码错误';
        else if (np.length < 10) msg = '新密码至少 10 个字符';
        else {
          await env.DB.prepare('UPDATE admins SET pass_hash=? WHERE id=?').bind(await hashPassword(np), a.id).run();
          await env.DB.prepare('DELETE FROM sessions WHERE admin_id=? AND token!=?').bind(a.id, (req.headers.get('cookie') || '').match(/sid=([^;]+)/)?.[1] || '').run();
          ok = '密码已更新，其他会话已注销';
        }
      }
    }
    const content = `
    <div class="admin-card">
      <h3>修改密码</h3>
      ${ok ? `<p class="ok">✅ ${esc(ok)}</p>` : ''}
      ${msg ? `<p class="err">${esc(msg)}</p>` : ''}
      <form method="post">
        <input type="hidden" name="_pw" value="1">
        <label>旧密码</label><input type="password" name="old_pw" required>
        <label>新密码（≥10 字符）</label><input type="password" name="new_pw" required minlength="10">
        <label>确认新密码</label><input type="password" id="confirm_pw" required minlength="10">
        <div style="margin-top:16px"><button class="btn">更新密码</button></div>
      </form>
    </div>
    <div class="admin-card">
      <h3>重新生成管理后台路径</h3>
      <p class="muted">当前路径：<code>/${esc(ap)}/login</code></p>
      <p class="muted" style="color:#b45309;background:#fef3c7;padding:10px;border-radius:8px">⚠️ 执行后旧路径立即失效，请立即保存新路径。</p>
      <form method="post" onsubmit="return confirm('确认轮换管理路径？旧路径将立即失效！')">
        <input type="hidden" name="_rotate" value="1">
        <button class="btn btn-danger">🔄 生成新路径</button>
      </form>
    </div>
    <script>
    document.querySelector('form').addEventListener('submit', function(e){
      const np = document.querySelector('[name=new_pw]').value;
      const cp = document.getElementById('confirm_pw').value;
      if (np !== cp) { e.preventDefault(); alert('两次输入的密码不一致'); }
    });
    </script>`;
    return adminLayout('账号安全', adminSidebar(ap, '/settings/security'), content);
  }

  // ===== 存储配置（简化版） =====
  if (sub === '/settings/storage') {
    let saved = '';
    if (m === 'POST') {
      const f = await req.formData();
      const storageFields = FIELDS.filter(([g]) => g === STORAGE_GROUP || g === IMG_GROUP).flatMap(([, fs]) => fs);
      for (const [k] of storageFields) {
        if (k === 'watermark_enabled') { await setSetting(env, k, f.get(k) === '1' ? '1' : '0'); continue; }
        if (!f.has(k)) continue;
        const v = String(f.get(k) || '').trim();
        if (SECRET_KEYS.includes(k)) {
          if (f.get(k + '__clear') === '1') await setSetting(env, k, '');
          else if (v) await setSetting(env, k, v);
        } else await setSetting(env, k, v);
      }
      saved = '1';
    }
    const C = await getSettings(env);
    const v = (k, d = '') => esc(C[k] ?? d);
    const drv = C.storage_driver || 'r2';
    const inp = (k, label, help, ph = '', d = '') => `<label>${label}</label><input name="${k}" value="${v(k, d)}" placeholder="${esc(ph)}">${help ? `<p class="help">${help}</p>` : ''}`;
    const sec = (k, label, help) => `<label>${label} 🔐</label><input type="password" name="${k}" autocomplete="off" placeholder="${C[k] ? '已保存：' + esc(mask(C[k])) + '（留空保持不变）' : '未设置'}">${help ? `<p class="help">${help}</p>` : ''}`;
    const sel = (k, label, opts, d) => `<label>${label}</label><select name="${k}" id="f_${k}">${opts.map(([o, t]) => `<option value="${o}"${(C[k] || d) === o ? ' selected' : ''}>${t}</option>`).join('')}</select>`;
    const opt = (n, title, desc) => `<label class="drv${drv === n ? ' on' : ''}"><input type="radio" name="storage_driver" value="${n}"${drv === n ? ' checked' : ''}><b>${title}</b><span>${desc}</span></label>`;

    const form = `<style>
.help{font-size:12px;color:#64748b;margin:4px 0 0}.drvs{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px}
.drv{border:2px solid #e2e8f0;border-radius:10px;padding:12px;cursor:pointer;display:block}.drv.on{border-color:#7c3aed;background:#faf5ff}
.drv input{width:auto;margin-right:6px}.drv span{display:block;font-size:12px;color:#64748b;margin-top:4px;font-weight:400}
.pane{display:none;margin-top:14px}.pane.on{display:block}.grid2{display:grid;grid-template-columns:1fr 1fr;gap:0 16px}
@media(max-width:700px){.grid2{grid-template-columns:1fr}}.pv{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:10px}
.pv figure{margin:0;background:#f8fafc;border-radius:8px;padding:8px;text-align:center}.pv img{max-width:100%;max-height:260px}.pv figcaption{font-size:12px;color:#475569;margin-top:6px}
.wmrow{display:none}.wmrow.on{display:block}</style>
${saved ? '<div class="admin-card ok">✅ 已保存</div>' : ''}
<form method="post" id="stform">
<div class="admin-card"><h3>① 存储方式</h3>
  <div class="drvs">
    ${opt('r2', 'Cloudflare R2（推荐）', '已自动配置好，什么都不用填')}
    ${opt('s3', 'S3 兼容存储', 'AWS S3、阿里云 OSS、腾讯云 COS、MinIO、B2 等')}
    ${opt('imgbed', '外部图床', '兰空图床、EasyImage 等有上传 API 的图床')}
  </div>
  <div class="pane${drv === 'r2' ? ' on' : ''}" data-d="r2">
    <p class="ok" style="padding:10px;border-radius:8px">✅ R2 已经绑定，可以直接上传。图片地址形如 <code>/media/uploads/...</code></p>
    ${inp('r2_public_url', 'R2 公开域名（可选）', '在 Cloudflare 后台给 R2 存储桶绑定了自定义域名才填，例如 <code>https://img.example.com</code>。不填就通过博客自己的 /media/ 访问，也完全能用。', 'https://img.example.com')}
  </div>
  <div class="pane${drv === 's3' ? ' on' : ''}" data-d="s3"><div class="grid2">
    <div>${inp('s3_endpoint', 'Endpoint 接口地址', '例：阿里云 <code>https://oss-cn-hangzhou.aliyuncs.com</code>；腾讯云 <code>https://cos.ap-guangzhou.myqcloud.com</code>', 'https://...')}</div>
    <div>${inp('s3_region', '地域 Region', '例：<code>cn-hangzhou</code>、<code>ap-guangzhou</code>、<code>us-east-1</code>，R2 填 <code>auto</code>', 'auto')}</div>
    <div>${inp('s3_bucket', '存储桶名称 Bucket', '', 'my-bucket')}</div>
    <div>${inp('s3_public_url', '公开访问地址', '图片对外访问的网址前缀（存储桶需设为公共读），例 <code>https://my-bucket.oss-cn-hangzhou.aliyuncs.com</code>', 'https://...')}</div>
    <div>${inp('s3_access_key', 'AccessKey ID', '', '')}</div>
    <div>${sec('s3_secret_key', 'AccessKey Secret', '加密保存，页面只显示打码')}</div>
  </div></div>
  <div class="pane${drv === 'imgbed' ? ' on' : ''}" data-d="imgbed">
    ${inp('imgbed_api', '上传接口地址', '例：兰空图床 <code>https://你的图床/api/v1/upload</code>', 'https://...')}
    ${sec('imgbed_token', '认证 Token', '兰空图床填 <code>Bearer 你的token</code>；不需要认证可留空')}
    <div class="grid2"><div>${inp('imgbed_field', '文件字段名', '一般是 <code>file</code>', 'file', 'file')}</div>
    <div>${inp('imgbed_url_path', '返回结果里图片地址的位置', '兰空图床：<code>data.links.url</code>；EasyImage：<code>url</code>', 'data.links.url', 'data.links.url')}</div></div>
  </div>
  <div style="margin-top:14px;display:flex;gap:10px;align-items:center;flex-wrap:wrap">
    <button class="btn" type="submit">💾 保存</button>
    <button class="btn btn-outline" type="button" id="testUp">🧪 测试上传</button>
    <span class="help">测试前请先保存。会上传一张小测试图到当前存储方式。</span>
  </div>
  <div id="testRes" style="margin-top:10px"></div>
</div>

<div class="admin-card"><h3>② 图片压缩</h3><div class="grid2">
  <div>${inp('img_max_width', '最大宽度（像素）', '超过这个宽度会等比缩小，默认 1920', '1920', '1920')}</div>
  <div><label>压缩质量：<b id="qv">${v('img_quality', '0.82')}</b></label><input type="range" name="img_quality" min="0.4" max="1" step="0.02" value="${v('img_quality', '0.82')}" oninput="qv.textContent=this.value"><p class="help">越低文件越小，0.8 左右肉眼几乎看不出区别</p></div>
  <div>${sel('img_format', '输出格式', [['webp', 'WebP（推荐，体积最小）'], ['jpeg', 'JPG（兼容性最好）'], ['png', 'PNG（无损，体积大）']], 'webp')}</div>
</div><p class="help">GIF 动图和 SVG 不压缩、不加水印，原样上传。</p></div>

<div class="admin-card"><h3>③ 水印</h3>
  <label style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="watermark_enabled" value="1" style="width:auto" ${C.watermark_enabled === '1' ? 'checked' : ''}> <b>上传图片时自动加水印</b></label>
  <div class="grid2">
    <div>${sel('watermark_type', '水印类型', [['text', '文字水印'], ['image', '图片水印（如 Logo）']], 'text')}</div>
    <div>${sel('watermark_position', '位置', [['bottom-right', '右下'], ['bottom-left', '左下'], ['bottom-center', '底部居中'], ['center', '正中'], ['top-right', '右上'], ['top-left', '左上']], 'bottom-right')}</div>
    <div class="wmrow" data-w="text">${inp('watermark_text', '水印文字', '例如你的网址或站名', 'blog.example.com', C.site_name || '')}</div>
    <div class="wmrow" data-w="text"><label>文字大小：<b id="sv">${v('watermark_size', '24')}</b></label><input type="range" name="watermark_size" min="12" max="80" value="${v('watermark_size', '24')}" oninput="sv.textContent=this.value"><p class="help">以 1200 像素宽为基准，会随图片大小自动缩放</p></div>
    <div class="wmrow" data-w="image"><label>水印图片</label><div style="display:flex;gap:6px"><input name="watermark_image" id="wmimg" value="${v('watermark_image')}" placeholder="/media/uploads/... 推荐透明背景 PNG"><button type="button" class="btn btn-outline btn-sm" id="pickWm">从媒体库选</button></div><div id="wmGrid" style="display:none;grid-template-columns:repeat(auto-fill,minmax(70px,1fr));gap:6px;margin-top:6px;max-height:220px;overflow:auto"></div></div>
    <div class="wmrow" data-w="image"><label>图片水印宽度：<b id="scv">${Math.round((parseFloat(C.watermark_scale || '0.18')) * 100)}%</b> 图片宽</label><input type="range" name="watermark_scale" min="0.05" max="0.5" step="0.01" value="${v('watermark_scale', '0.18')}" oninput="scv.textContent=Math.round(this.value*100)+'%'"></div>
    <div><label>透明度：<b id="ov">${v('watermark_opacity', '0.5')}</b></label><input type="range" name="watermark_opacity" min="0.1" max="1" step="0.05" value="${v('watermark_opacity', '0.5')}" oninput="ov.textContent=this.value"></div>
    <div>${inp('watermark_min_width', '小图不加水印（宽度小于多少像素）', '避免给图标、小图加水印', '400', '400')}</div>
  </div>
</div>

<div class="admin-card"><h3>④ 预览效果</h3>
  <p class="help">选一张本地图片，按上面<b>当前填写的</b>设置（不用先保存）实时预览压缩和水印效果。预览不会上传。</p>
  <input type="file" id="pvFile" accept="image/*" style="width:auto">
  <div class="pv" id="pv" style="display:none"><figure><img id="pvA"><figcaption id="pvAc"></figcaption></figure><figure><img id="pvB"><figcaption id="pvBc"></figcaption></figure></div>
  <div style="margin-top:12px"><button class="btn" type="submit">💾 保存全部设置</button></div>
</div>
</form>
${imgProcScript(C)}
<script>
(function(){
  var F = document.getElementById('stform');
  F.querySelectorAll('input[name=storage_driver]').forEach(function(r){ r.onchange = function(){
    F.querySelectorAll('.drv').forEach(function(l){ l.classList.toggle('on', l.contains(r) ); });
    F.querySelectorAll('.pane').forEach(function(p){ p.classList.toggle('on', p.dataset.d === r.value); });
  };});
  var wt = document.getElementById('f_watermark_type');
  function wm(){ F.querySelectorAll('.wmrow').forEach(function(x){ x.classList.toggle('on', x.dataset.w === wt.value); }); }
  wt.onchange = function(){ wm(); runPv(); }; wm();
  function kb(n){ return n > 1048576 ? (n/1048576).toFixed(2)+' MB' : Math.round(n/1024)+' KB'; }
  function curOpt(){
    var g = function(n){ var e = F.elements[n]; return e ? e.value : ''; };
    return { maxW: parseInt(g('img_max_width')) || 1920, q: parseFloat(g('img_quality')) || 0.82, fmt: g('img_format') || 'webp',
      wm: F.elements.watermark_enabled.checked ? g('watermark_type') : 'off', text: g('watermark_text'), img: g('watermark_image'),
      pos: g('watermark_position'), op: parseFloat(g('watermark_opacity')) || 0.5, size: parseInt(g('watermark_size')) || 24,
      scale: parseFloat(g('watermark_scale')) || 0.18, minW: parseInt(g('watermark_min_width')) || 0 };
  }
  var pvF = document.getElementById('pvFile'), timer;
  function runPv(){
    var f = pvF.files[0]; if (!f) return;
    clearTimeout(timer); timer = setTimeout(function(){
      var a = new Image(); a.onload = function(){ document.getElementById('pvAc').textContent = '原图：' + a.naturalWidth + '×' + a.naturalHeight + '，' + kb(f.size); };
      document.getElementById('pvA').src = a.src = URL.createObjectURL(f);
      processImage(f, curOpt()).then(function(o){
        var b = new Image(); b.onload = function(){
          var pct = Math.round((1 - o.size / f.size) * 100);
          document.getElementById('pvBc').textContent = '处理后：' + b.naturalWidth + '×' + b.naturalHeight + '，' + kb(o.size) + (pct > 0 ? '（减小 ' + pct + '%）' : '');
        };
        document.getElementById('pvB').src = b.src = URL.createObjectURL(o);
        document.getElementById('pv').style.display = 'grid';
      });
    }, 250);
  }
  pvF.onchange = runPv;
  F.addEventListener('input', function(e){ if (e.target !== pvF) runPv(); });
  F.addEventListener('change', function(e){ if (e.target !== pvF) runPv(); });
  // 水印图从媒体库选
  document.getElementById('pickWm').onclick = function(){
    var g = document.getElementById('wmGrid'); g.style.display = 'grid'; g.innerHTML = '加载中…';
    fetch('/${ap}/media/list.json').then(function(r){ return r.json(); }).then(function(j){
      g.innerHTML = j.items.length ? '' : '媒体库是空的，先去「媒体管理」上传一张 PNG';
      j.items.forEach(function(it){ var im = new Image(); im.src = it.url; im.style.cssText = 'width:100%;height:60px;object-fit:contain;background:#ccc;border-radius:4px;cursor:pointer';
        im.onclick = function(){ document.getElementById('wmimg').value = it.url; g.style.display = 'none'; runPv(); }; g.appendChild(im); });
    });
  };
  // 测试上传
  document.getElementById('testUp').onclick = function(){
    var res = document.getElementById('testRes'); res.innerHTML = '⏳ 正在上传测试图…';
    var cv = document.createElement('canvas'); cv.width = 320; cv.height = 120; var x = cv.getContext('2d');
    x.fillStyle = '#7c3aed'; x.fillRect(0, 0, 320, 120); x.fillStyle = '#fff'; x.font = 'bold 22px sans-serif'; x.fillText('上传测试 ' + new Date().toLocaleTimeString(), 20, 68);
    cv.toBlob(function(b){
      var fd = new FormData(); fd.append('file', new File([b], 'storage-test.png', { type: 'image/png' }));
      fetch('/${ap}/upload', { method: 'POST', body: fd }).then(function(r){ return r.json().then(function(j){ return [r, j]; }); }).then(function(a){
        var j = a[1];
        if (j.url) res.innerHTML = '<div class="ok" style="padding:10px;border-radius:8px">✅ 上传成功：<a href="' + j.url + '" target="_blank">' + j.url + '</a><br><img src="' + j.url + '" style="margin-top:8px;max-height:80px" onerror="this.outerHTML=\\'<span class=err>⚠️ 上传成功但图片打不开，请检查「公开访问地址」是否正确、存储桶是否公共读</span>\\'"></div>';
        else res.innerHTML = '<p class="err">❌ 上传失败：' + (j.error || a[0].status) + '</p>';
      }).catch(function(e){ res.innerHTML = '<p class="err">❌ ' + e.message + '</p>'; });
    }, 'image/png');
  };
})();
</script>`;
    return adminLayout('存储与图片', adminSidebar(ap, '/settings/storage'), form);
  }

  // ===== 站点配置 =====
  if (sub === '/settings/site') {
    let saved = '';
    if (m === 'POST') {
      const f = await req.formData();
      const siteFields = FIELDS.filter(([g]) => SITE_GROUPS.includes(g)).flatMap(([, fs]) => fs);
      for (const [k] of siteFields) {
        const v = String(f.get(k) || '').trim();
        if (k === 'popup_enabled') { await setSetting(env, k, f.get(k) === '1' ? '1' : '0'); continue; }
        await setSetting(env, k, v);
      }
      saved = '1';
    }
    const latestCfg = await getSettings(env);
    const renderField = ([k, l]) => {
      const v = latestCfg[k] || '';
      if (k === 'footer_analytics') {
        return `<label>${esc(l)}</label><textarea name="${k}" rows="4" placeholder="<!-- Google Analytics 代码 -->">${esc(v)}</textarea>`;
      }
      if (k === 'register_mode') {
        const cur = v || 'invite';
        return `<label>${esc(l)}</label><select name="${k}">${[['open', '开放注册（任何人可用邮箱注册）'], ['invite', '邀请码注册（需要你发的邀请码）'], ['closed', '关闭注册（只能由你在后台开账号）']].map(([o, tx]) => `<option value="${o}"${cur === o ? ' selected' : ''}>${tx}</option>`).join('')}</select>
          <p class="muted" style="font-size:12px;margin:4px 0 0">邀请码在「会员管理 → 邀请码」里生成。</p>`;
      }
      if (k === 'popup_enabled') return `<label style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="${k}" value="1" style="width:auto" ${v === '1' ? 'checked' : ''}> <b>${esc(l)}</b></label>`;
      if (k === 'popup_freq') return `<label>${esc(l)}</label><select name="${k}">${[['always', '每次打开都弹'], ['daily', '每天弹一次'], ['once', '每人只弹一次（改内容后会重新弹）']].map(([o, x]) => `<option value="${o}"${(v || 'daily') === o ? ' selected' : ''}>${x}</option>`).join('')}</select>`;
      if (k === 'popup_scope') return `<label>${esc(l)}</label><select name="${k}">${[['home', '只在首页弹'], ['all', '全站页面都弹']].map(([o, x]) => `<option value="${o}"${(v || 'home') === o ? ' selected' : ''}>${x}</option>`).join('')}</select>`;
      if (k === 'popup_content') return `<label>${esc(l)}</label><textarea name="${k}" rows="4">${esc(v)}</textarea>`;
      if (k === 'nav_links') return `<label>${esc(l)}</label><textarea name="${k}" rows="3" placeholder="👑 会员 | /vip&#10;关于我们 | /page/about">${esc(v)}</textarea>`;
      if (k === 'article_notice') {
        return `<label>${esc(l)}</label><textarea name="${k}" rows="4">${esc(latestCfg[k] ?? '文章部分内容可能来源于网络，仅供大家学习与参考，如有侵权请联系站长进行删除处理。\n需要进群交流学习的，添加 QQ群 xxxxxxx ，或者添加微信 xxxxxx\n需要投稿可联系站长免费换取付费资源，资源互换。')}</textarea>`;
      }
      if (k === 'ad_top_list' || k === 'ad_side_list') {
        let val = latestCfg[k];
        if (val == null) { const o = k === 'ad_top_list' ? 'ad_top' : 'ad_side'; val = latestCfg[o + '_img'] ? latestCfg[o + '_img'] + (latestCfg[o + '_link'] ? ' | ' + latestCfg[o + '_link'] : '') : ''; }
        const tip = k === 'ad_top_list' ? '显示在文章标题下方。2 张时左宽右窄并排（建议左 1000×220、右 380×220）；1 张时通栏（建议 1200×220）。' : '显示在右侧最上面，竖着排列。建议 600×300 左右的横图。';
        return `<label>${esc(l)}</label><p class="muted" style="font-size:12px;margin:2px 0 6px">${tip}<br>每行一张，格式：<code>图片地址 | 点击跳转链接</code>（链接可省略）。留空不显示。</p>
          <textarea name="${k}" id="in_${k}" rows="3" placeholder="/media/uploads/xxx.webp | https://example.com">${esc(val)}</textarea>
          <div style="margin-top:6px"><input type="file" accept="image/*" style="width:auto" onchange="upAd(this,'${k}')"> <span id="st_${k}" class="muted" style="font-size:12px">上传后会自动加一行，再补上跳转链接</span></div>
          <div id="pv_${k}" style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px"></div>`;
      }
      if (k === 'default_layout') {
        return `<label>${esc(l)}</label><select name="${k}"><option value="list"${v === 'list' || !v ? ' selected' : ''}>列表</option><option value="card"${v === 'card' ? ' selected' : ''}>卡片</option></select>`;
      }
      return `<label>${esc(l)}</label><input name="${k}" value="${esc(v)}">`;
    };
    const siteGroups = FIELDS.filter(([g]) => SITE_GROUPS.includes(g));
    const adScript = `<script>function pvAd(k){var b=document.getElementById('pv_'+k);if(!b)return;b.innerHTML='';document.getElementById('in_'+k).value.split('\\n').forEach(function(l){var u=l.split('|')[0].trim();if(u){var i=new Image();i.src=u;i.style.cssText='height:60px;border-radius:6px;border:1px solid #e2e8f0';b.appendChild(i);}});}document.addEventListener('DOMContentLoaded',function(){['ad_top_list','ad_side_list'].forEach(function(k){var t=document.getElementById('in_'+k);if(t){pvAd(k);t.addEventListener('input',function(){pvAd(k);});}});});async function upAd(inp,k){var f=inp.files[0];if(!f)return;var st=document.getElementById('st_'+k);st.textContent='上传中…';var fd=new FormData();fd.append('file',f);try{var r=await fetch('/${ap}/upload',{method:'POST',body:fd});var j=await r.json();if(j.url){var ta=document.getElementById('in_'+k);ta.value=(ta.value.trim()?ta.value.trim()+'\\n':'')+j.url+' | ';pvAd(k);st.textContent=j.reused?'♻️ 这张图片已经传过，直接用了原来的地址':'✅ 已上传，补上跳转链接后点保存';}else st.textContent='❌ '+(j.error||'上传失败');}catch(e){st.textContent='❌ '+e.message;}}</script>`;
    const form = adScript + `${saved ? '<div class="admin-card ok">✅ 站点配置已保存</div>' : ''}
    <form method="post">
      ${siteGroups.map(([g, fs]) => `<div class="admin-card"><h3>${esc(g)}</h3>${fs.map(renderField).join('')}</div>`).join('')}
      <div class="admin-card"><button class="btn">💾 保存站点配置</button></div>
    </form>`;
    return adminLayout('站点配置', adminSidebar(ap, '/settings/site'), form);
  }

  return null;
}
