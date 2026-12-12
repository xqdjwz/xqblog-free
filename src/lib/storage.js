import { randHex, hmac, sha256hex } from './crypto.js';

const pick = (o, path) => path.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
const ALLOWED = ['jpg', 'jpeg', 'png', 'gif', 'webp', 'avif', 'svg'];

export async function upload(env, cfg, file, extraMeta = {}) {
  // 内容相同的图片直接复用，不重复上传
  const buf = await file.arrayBuffer();
  const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', buf))].map(b => b.toString(16).padStart(2, '0')).join('');
  if (env.DB) {
    try {
      const dup = await env.DB.prepare('SELECT url,key FROM media WHERE hash=? LIMIT 1').bind(hash).first();
      if (dup) return { url: dup.url, key: dup.key, reused: true };
    } catch {}
  }
  file = new File([buf], file.name, { type: file.type });
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  if (!ALLOWED.includes(ext) || file.size > 10 * 1024 * 1024)
    throw new Error('只允许上传图片，最大 10MB');
  const key = `uploads/${new Date().toISOString().slice(0, 7)}/${randHex(10)}.${ext}`;
  const driver = cfg.storage_driver || 'r2';
  let url;
  if (driver === 'r2') {
    await env.R2.put(key, file.stream(), { httpMetadata: { contentType: file.type } });
    url = (cfg.r2_public_url ? cfg.r2_public_url.replace(/\/$/, '') + '/' : '/media/') + key;
  } else if (driver === 's3') {
    await s3Put(cfg, key, await file.arrayBuffer(), file.type);
    url = cfg.s3_public_url.replace(/\/$/, '') + '/' + key;
  } else if (driver === 'imgbed') {
    const fd = new FormData();
    fd.append(cfg.imgbed_field || 'file', file, file.name);
    const r = await fetch(cfg.imgbed_api, { method: 'POST', headers: cfg.imgbed_token ? { Authorization: cfg.imgbed_token } : {}, body: fd });
    const j = await r.json().catch(() => ({}));
    const u = pick(j, cfg.imgbed_url_path || 'data.links.url') || j.url || j.data?.url || (Array.isArray(j) && j[0]?.src);
    if (!u) throw new Error('图床未返回 URL: ' + JSON.stringify(j).slice(0, 200));
    url = u;
  } else {
    throw new Error('未知存储驱动');
  }
  // 记录到 media 表
  if (env.DB) {
    try {
      await env.DB.prepare(
        'INSERT INTO media(key,url,name,size,width,height,created_at,hash) VALUES(?,?,?,?,?,?,?,?)'
      ).bind(key, url, file.name, file.size, extraMeta.width || 0, extraMeta.height || 0, Date.now(), hash).run();
    } catch {
      try { await env.DB.prepare('INSERT INTO media(key,url,name,size,width,height,created_at) VALUES(?,?,?,?,?,?,?)').bind(key, url, file.name, file.size, 0, 0, Date.now()).run(); } catch {}
    }
  }
  return { url, key };
}

// AWS SigV4（兼容 AWS S3 / R2 S3 API / MinIO / Backblaze B2，路径格式）
async function s3Put(cfg, key, body, type) {
  const ep = new URL(cfg.s3_endpoint), region = cfg.s3_region || 'auto';
  const path = `/${cfg.s3_bucket}/${key}`;
  const amz = new Date().toISOString().replace(/[:-]|\.\d{3}/g, ''), date = amz.slice(0, 8);
  const ph = 'UNSIGNED-PAYLOAD';
  const h = { host: ep.host, 'x-amz-content-sha256': ph, 'x-amz-date': amz };
  const sh = Object.keys(h).sort();
  const canon = ['PUT', path, '', sh.map(k => `${k}:${h[k]}\n`).join(''), sh.join(';'), ph].join('\n');
  const scope = `${date}/${region}/s3/aws4_request`;
  const sts = ['AWS4-HMAC-SHA256', amz, scope, await sha256hex(canon)].join('\n');
  let k = await hmac('AWS4' + cfg.s3_secret_key, date, true);
  for (const s of [region, 's3', 'aws4_request']) k = await hmac(k, s, true);
  const auth = `AWS4-HMAC-SHA256 Credential=${cfg.s3_access_key}/${scope}, SignedHeaders=${sh.join(';')}, Signature=${await hmac(k, sts)}`;
  const r = await fetch(ep.origin + path, { method: 'PUT', headers: { 'x-amz-content-sha256': ph, 'x-amz-date': amz, authorization: auth, 'content-type': type }, body });
  if (!r.ok) throw new Error('S3 上传失败: ' + r.status + ' ' + (await r.text()).slice(0, 200));
}
