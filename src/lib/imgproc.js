// 浏览器端图片处理（压缩 + 文字/图片水印），输出为可内联的 <script> 片段
export function imgCfg(cfg) {
  return {
    maxW: parseInt(cfg.img_max_width || '1920') || 1920,
    q: Math.min(1, Math.max(0.3, parseFloat(cfg.img_quality || '0.82') || 0.82)),
    fmt: cfg.img_format || 'webp',
    wm: cfg.watermark_enabled === '1' ? (cfg.watermark_type || 'text') : 'off',
    text: cfg.watermark_text || '',
    img: cfg.watermark_image || '',
    pos: cfg.watermark_position || 'bottom-right',
    op: parseFloat(cfg.watermark_opacity || '0.5') || 0.5,
    size: parseInt(cfg.watermark_size || '24') || 24,
    scale: parseFloat(cfg.watermark_scale || '0.18') || 0.18,
    minW: parseInt(cfg.watermark_min_width || '400') || 400,
  };
}

export function imgProcScript(cfg) {
  const c = JSON.stringify(imgCfg(cfg)).replace(/</g, '\\u003c');
  return `<script>
window.IMG_CFG = ${c};
window.processImage = function (file, opt) {
  var C = Object.assign({}, window.IMG_CFG, opt || {});
  return new Promise(function (resolve) {
    if (!/^image\\/(jpeg|png|webp|bmp)$/.test(file.type)) return resolve(file); // gif/svg 原样上传
    var img = new Image(), src = URL.createObjectURL(file);
    img.onload = function () {
      var w = img.naturalWidth, h = img.naturalHeight;
      if (w > C.maxW) { h = Math.round(h * C.maxW / w); w = C.maxW; }
      var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
      var ctx = cv.getContext('2d');
      if (C.fmt === 'jpeg') { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h); }
      ctx.drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(src);
      var pad = Math.max(10, Math.round(w * 0.02));
      function place(tw, th) {
        var p = C.pos;
        var x = p.indexOf('left') > -1 ? pad : p.indexOf('right') > -1 ? w - tw - pad : (w - tw) / 2;
        var y = p.indexOf('top') > -1 ? pad : p.indexOf('bottom') > -1 ? h - th - pad : (h - th) / 2;
        return [x, y];
      }
      function finish() {
        var mime = C.fmt === 'jpeg' ? 'image/jpeg' : C.fmt === 'png' ? 'image/png' : 'image/webp';
        cv.toBlob(function (b) {
          if (!b) return resolve(file);
          var ext = mime.split('/')[1].replace('jpeg', 'jpg');
          var out = new File([b], file.name.replace(/\\.[^.]+$/, '') + '.' + ext, { type: mime });
          // 压缩后反而更大且无水印、未缩放时，用原图
          if (out.size >= file.size && C.wm === 'off' && img.naturalWidth <= C.maxW) return resolve(file);
          resolve(out);
        }, mime, C.q);
      }
      if (w < C.minW || C.wm === 'off') return finish();
      ctx.globalAlpha = C.op;
      if (C.wm === 'text' && C.text) {
        var fs = Math.max(12, Math.round(C.size * w / 1200));
        ctx.font = 'bold ' + fs + 'px -apple-system,"PingFang SC","Microsoft YaHei",sans-serif';
        ctx.textBaseline = 'top';
        var tw = ctx.measureText(C.text).width, xy = place(tw, fs);
        ctx.lineWidth = Math.max(2, fs / 10); ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.fillStyle = '#fff';
        ctx.strokeText(C.text, xy[0], xy[1]); ctx.fillText(C.text, xy[0], xy[1]);
        ctx.globalAlpha = 1; return finish();
      }
      if (C.wm === 'image' && C.img) {
        var wi = new Image(); wi.crossOrigin = 'anonymous';
        wi.onload = function () {
          var ww = Math.round(w * C.scale), wh = Math.round(wi.naturalHeight * ww / wi.naturalWidth), xy = place(ww, wh);
          ctx.drawImage(wi, xy[0], xy[1], ww, wh); ctx.globalAlpha = 1;
          try { cv.toDataURL(); finish(); } catch (e) { alert('水印图片跨域无法使用，请改用媒体库（/media/）里的图片'); ctx.globalAlpha = 1; resolve(file); }
        };
        wi.onerror = function () { ctx.globalAlpha = 1; finish(); };
        wi.src = C.img;
        return;
      }
      ctx.globalAlpha = 1; finish();
    };
    img.onerror = function () { URL.revokeObjectURL(src); resolve(file); };
    img.src = src;
  });
};
</script>`;
}
