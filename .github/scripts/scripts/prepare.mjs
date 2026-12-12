// 在 GitHub Actions 里自动准备 Cloudflare 资源：数据库（D1）和图片存储（R2）
// 已存在就直接使用，不会重复创建，也不会删除任何数据
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const run = (cmd, allowFail = false) => {
  try { return execSync(cmd, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }); }
  catch (e) { if (allowFail) return (e.stdout || '') + (e.stderr || ''); throw new Error((e.stdout || '') + (e.stderr || '')); }
};
let toml = readFileSync('wrangler.toml', 'utf8');
const dbName = toml.match(/database_name\s*=\s*"([^"]+)"/)[1];
const bucket = toml.match(/bucket_name\s*=\s*"([^"]+)"/)[1];
const uuid = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

// 1. 数据库
let id = (toml.match(/database_id\s*=\s*"([^"]*)"/) || [])[1] || '';
if (!uuid.test(id)) {
  let list = [];
  try { list = JSON.parse(run('npx wrangler d1 list --json')); } catch (e) { console.log('读取数据库列表失败：', e.message); }
  const hit = list.find(d => d.name === dbName);
  if (hit) { id = hit.uuid; console.log(`✅ 已找到数据库 ${dbName}`); }
  else {
    console.log(`正在创建数据库 ${dbName} …`);
    const out = run(`npx wrangler d1 create ${dbName}`, true);
    const m = out.match(uuid);
    if (!m) { console.log(out); console.log('::error::创建数据库失败。请检查 CLOUDFLARE_API_TOKEN 是否有「D1 编辑」权限'); process.exit(1); }
    id = m[0]; console.log(`✅ 数据库已创建`);
  }
  toml = toml.replace(/database_id\s*=\s*"[^"]*"/, `database_id = "${id}"`);
  writeFileSync('wrangler.toml', toml);
} else console.log('✅ 使用 wrangler.toml 里填写的数据库 ID');

// 2. 图片存储
const r2 = run(`npx wrangler r2 bucket create ${bucket}`, true);
if (/already exists|exists already|409|10004/i.test(r2)) console.log(`✅ 已找到图片存储 ${bucket}`);
else if (/Created bucket|created|success/i.test(r2)) console.log(`✅ 图片存储 ${bucket} 已创建`);
else if (/enable R2|R2.*(not|purchase|subscribe)|10042/i.test(r2)) {
  console.log(r2);
  console.log('::error::你的 Cloudflare 账号还没开通 R2。请到 Cloudflare 后台左侧「R2 对象存储」点开通（免费额度内不扣费），然后回 GitHub 重新运行部署');
  process.exit(1);
} else { console.log(r2); console.log('::warning::图片存储状态未知，继续部署。如果后台上传图片失败，请检查 R2 是否开通、Token 是否有「R2 编辑」权限'); }
