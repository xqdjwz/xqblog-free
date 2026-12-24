import { encrypt, decrypt } from './crypto.js';
import { EXTRA_FIELDS } from './extras.js';

export const SECRET_KEYS = [
  'alipay_private_key', 'alipay_public_key',
  'epay_key', 'epay_merchant_private_key', 'epay_platform_public_key',
  'bepusdt_token', 'hashpay_secret', 'hashpay_private_key',
  's3_secret_key', 'imgbed_token'
];

export const FIELDS = [
  ...EXTRA_FIELDS,
  ['站点基本', [
    ['site_name', '站点名称'],
    ['site_desc', '站点描述'],
    ['site_url', '网站地址（如 https://blog.example.com）'],
    ['site_keywords', '关键词（逗号分隔）'],
    ['site_avatar', '头像/Logo URL'],
    ['favicon_url', 'Favicon URL'],
    ['default_og_image', '默认分享图片 URL（1200×630）'],
    ['twitter_site', 'Twitter @账号'],
    ['contact_email', '联系邮箱（右侧悬浮栏显示邮件图标）'],
    ['contact_qq', 'QQ / QQ群（右侧悬浮栏显示 QQ 图标，可多行）'],
    ['contact_wechat', '微信号（右侧悬浮栏显示微信图标）'],
    ['contact_wechat_qr', '微信二维码图片地址（可选，点击微信图标时显示）'],
    ['contact_telegram', 'Telegram 用户名或链接（可选）'],
    ['icp_no', 'ICP 备案号（可选）'],
    ['copyright_template', '文章版权声明模板（变量：{标题}{链接}{作者}{站点}）'],
    ['site_author', '默认作者名'],
  ]],
  ['显示与分页', [
    ['default_layout', '默认布局（list 或 card）'],
    ['video_autoplay', '文章视频自动播放（1=静音自动播放，0=不自动播放；默认 1）'],
    ['per_page', '每页文章数（默认 10）'],
    ['nav_links', '顶部导航自定义链接（每行一个，格式：名称 | 链接，如 👑 会员 | /vip）'],
    ['footer_copyright', '页脚版权文字（留空则使用站点名称）'],
    ['footer_analytics', '统计代码（GA/百度等，原样插入 </body> 前）'],
  ]],
  ['广告与文章', [
    ['ad_top_list', '文章顶部广告（最多 2 张，并排显示）'],
    ['ad_side_list', '右侧边栏广告（最多 6 张，竖排显示）'],
    ['hot_count', '右侧热门文章数量（默认 8）'],
    ['article_notice', '文章末尾提示（每行一条，显示在版权声明下面）'],
    ['footer_ad_text', '页脚“广告合作”链接文字（默认：广告合作）'],
  ]],
  ['存储驱动', [
    ['storage_driver', '驱动：r2 / s3 / imgbed'],
    ['r2_public_url', 'R2 公开域名（留空则通过 /media/ 代理）'],
    ['s3_endpoint', 'S3 Endpoint'],
    ['s3_region', 'S3 Region'],
    ['s3_bucket', 'S3 Bucket'],
    ['s3_access_key', 'AccessKey'],
    ['s3_secret_key', 'SecretKey 🔐'],
    ['s3_public_url', 'S3 公开访问域名'],
    ['imgbed_api', '图床上传 API'],
    ['imgbed_token', '图床 Token 🔐'],
    ['imgbed_field', '文件字段名（默认 file）'],
    ['imgbed_url_path', 'JSON 路径（默认 data.links.url）'],
  ]],
  ['图片处理', [
    ['img_max_width', '最大宽度（像素）'],
    ['img_quality', '压缩质量'],
    ['img_format', '输出格式'],
    ['watermark_enabled', '启用水印'],
    ['watermark_type', '水印类型'],
    ['watermark_text', '水印文字'],
    ['watermark_image', '水印图片'],
    ['watermark_position', '水印位置'],
    ['watermark_opacity', '透明度'],
    ['watermark_size', '文字大小'],
    ['watermark_scale', '图片水印宽度占比'],
    ['watermark_min_width', '小于此宽度不加水印'],
  ]],
];

export async function getSettings(env) {
  const { results } = await env.DB.prepare('SELECT key,value FROM settings').all();
  const o = {};
  for (const r of results) {
    o[r.key] = SECRET_KEYS.includes(r.key)
      ? await decrypt(env.MASTER_KEY, r.value).catch(() => '')
      : r.value;
  }
  return o;
}

export async function setSetting(env, key, value) {
  const v = SECRET_KEYS.includes(key) && value
    ? await encrypt(env.MASTER_KEY, value)
    : value;
  await env.DB.prepare(
    'INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value'
  ).bind(key, v).run();
}
