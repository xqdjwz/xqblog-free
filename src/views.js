import { esc } from './lib/seo.js';
import { BRAND } from './lib/brand.js';
import { popupHtml } from './lib/extras.js';

// ============ 全局 CSS ============
export const CSS = `
*{box-sizing:border-box}
html{scroll-behavior:smooth}
body{margin:0;font:15px/1.75 -apple-system,"PingFang SC","Microsoft YaHei",sans-serif;background:#f1f5f9;color:#1e293b}
a{color:#6d28d9;text-decoration:none}a:hover{text-decoration:underline}
.w{max-width:980px;margin:auto;padding:0 16px}
.w-wide{max-width:1200px;margin:auto;padding:0 16px}

/* 顶部导航 */
header{background:#1e1b4b;color:#fff;position:sticky;top:0;z-index:100;box-shadow:0 2px 8px #0003}
.nav-inner{display:flex;align-items:center;gap:0;min-height:56px;flex-wrap:nowrap}
.nav-logo{display:flex;align-items:center;gap:10px;text-decoration:none;color:#fff;font-weight:700;font-size:18px;flex-shrink:0;padding:8px 0}
.nav-logo img{width:36px;height:36px;border-radius:50%;object-fit:cover}
.nav-logo-txt{color:#fff}
.nav-links{display:flex;align-items:center;gap:0;flex:1;flex-wrap:wrap;overflow:visible}
.nav-links a{color:#c4b5fd;padding:16px 14px;white-space:nowrap;font-size:14px;display:block;line-height:1}
.nav-links a:hover{color:#fff;text-decoration:none;background:#2d2a6e}
.nav-dropdown{position:relative}
.nav-dropdown>a::after{content:"▾";margin-left:4px;font-size:11px}
.nav-dropdown-menu{display:none;position:absolute;top:100%;left:0;background:#2d2a6e;min-width:160px;border-radius:0 0 8px 8px;box-shadow:0 8px 24px #0003;z-index:200}
.nav-dropdown:hover .nav-dropdown-menu{display:block}
.nav-dropdown-menu a{display:block;padding:10px 18px;color:#e9d5ff;font-size:13px;border-top:1px solid #3730a3}
.nav-dropdown-menu a:hover{background:#3730a3;color:#fff}
.nav-dropdown.open .nav-dropdown-menu{display:block}
.nav-more{position:relative}
.nav-more-btn{color:#c4b5fd;padding:16px 14px;white-space:nowrap;font-size:14px;background:none;border:none;cursor:pointer;line-height:1;font-family:inherit}
.nav-more-btn:hover{color:#fff;background:#2d2a6e}
.nav-more-menu{display:none;position:absolute;top:100%;right:0;background:#2d2a6e;min-width:160px;border-radius:0 0 8px 8px;box-shadow:0 8px 24px #0003;z-index:200}
.nav-more-menu a{display:block;padding:10px 18px;color:#e9d5ff;font-size:13px;border-top:1px solid #3730a3}
.nav-more-menu a:hover{background:#3730a3;color:#fff}
.nav-more.open .nav-more-menu{display:block}
.nav-toggle{display:none;background:none;border:none;color:#fff;font-size:24px;cursor:pointer;padding:8px;line-height:1;flex-shrink:0}
.nav-search{margin-left:auto;padding:8px 0 8px 12px;flex-shrink:0}
.nav-search form{display:flex;align-items:center;gap:0}
.nav-search input{background:#2d2a6e;border:1px solid #4338ca;color:#fff;border-radius:20px 0 0 20px;padding:6px 14px;font-size:13px;width:160px;outline:none}
.nav-search input::placeholder{color:#8b81c3}
.nav-search input:focus{background:#3730a3;border-color:#7c3aed;width:200px;transition:width .2s}
.nav-search button{background:#7c3aed;border:none;color:#fff;padding:7px 14px;border-radius:0 20px 20px 0;cursor:pointer;font-size:13px}
.nav-search button:hover{background:#6d28d9}

/* Banner 轮播 */
.banner-wrap{width:100%;height:280px;position:relative;overflow:hidden;background:#1e1b4b}
.banner-slide{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;opacity:0;transition:opacity .6s;text-decoration:none}
.banner-slide.active{opacity:1}
.banner-slide img{width:100%;height:100%;object-fit:cover;position:absolute;inset:0}
.banner-caption{position:relative;z-index:1;text-align:center;color:#fff;padding:0 24px;text-shadow:0 2px 8px #0005}
.banner-caption h2{margin:0 0 12px;font-size:28px;font-weight:700}
.banner-dots{position:absolute;bottom:14px;left:50%;transform:translateX(-50%);display:flex;gap:8px;z-index:2}
.banner-dot{width:8px;height:8px;border-radius:50%;background:#ffffff88;border:none;cursor:pointer;padding:0;transition:background .2s}
.banner-dot.active{background:#fff}

/* 主内容 */
main{min-height:70vh}
.page-header{background:#fff;border-bottom:1px solid #e2e8f0;padding:28px 0 20px}
.page-header h1{margin:0 0 6px;font-size:26px}
.breadcrumb{font-size:13px;color:#64748b}
.breadcrumb a{color:#6d28d9}

/* 卡片 */
.card{background:#fff;border-radius:12px;padding:22px;margin:14px 0;box-shadow:0 1px 3px #0001;border:1px solid #f1f5f9}
.card:hover{box-shadow:0 4px 12px #0001;border-color:#e2e8f0}

/* 列表布局 */
.post-list .post-item{display:flex;gap:14px;background:#fff;border-radius:12px;padding:16px;margin:10px 0;border:1px solid #f1f5f9;box-shadow:0 1px 3px #0001}
.post-list .post-item:hover{box-shadow:0 4px 12px #0001;border-color:#e2e8f0}
.post-list .post-cover{width:120px;height:80px;object-fit:cover;border-radius:8px;flex-shrink:0}
.post-list .post-cover-ph{width:120px;height:80px;background:linear-gradient(135deg,#ede9fe,#ddd6fe);border-radius:8px;flex-shrink:0;display:flex;align-items:center;justify-content:center;font-size:28px}
.post-list .post-body{flex:1;min-width:0}
.post-list .post-title{margin:0 0 6px;font-size:16px;font-weight:600}
.post-list .post-title a{color:#1e293b}
.post-list .post-title a:hover{color:#6d28d9;text-decoration:none}
.post-list .post-meta{font-size:13px;color:#64748b;margin:0 0 6px;display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.post-list .post-excerpt{font-size:14px;color:#475569;margin:0;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}

/* 卡片布局 */
.post-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:16px;margin:16px 0}
.post-card{background:#fff;border-radius:12px;overflow:hidden;border:1px solid #f1f5f9;box-shadow:0 1px 3px #0001;transition:box-shadow .2s,transform .2s}
.post-card:hover{box-shadow:0 8px 24px #0002;transform:translateY(-2px)}
.post-card-img{width:100%;height:168px;object-fit:cover}
.post-card-img-ph{width:100%;height:168px;background:linear-gradient(135deg,#ede9fe,#ddd6fe);display:flex;align-items:center;justify-content:center;font-size:48px}
.post-card-body{padding:16px}
.post-card-title{margin:0 0 8px;font-size:16px;font-weight:600;line-height:1.4}
.post-card-title a{color:#1e293b}
.post-card-title a:hover{color:#6d28d9;text-decoration:none}
.post-card-meta{font-size:13px;color:#64748b;margin:0 0 8px;display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.post-card-excerpt{font-size:13px;color:#64748b;margin:0;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}

/* 徽章 */
.badge{display:inline-flex;align-items:center;gap:3px;font-size:11px;font-weight:600;padding:2px 8px;border-radius:99px;line-height:1.5}
.badge-free{background:#dcfce7;color:#15803d}
.badge-paid{background:#fef3c7;color:#b45309}
.badge-bought{background:#ede9fe;color:#6d28d9}
.badge-top{background:#fee2e2;color:#dc2626}
.tag{font-size:12px;background:#ede9fe;color:#6d28d9;padding:2px 8px;border-radius:99px}
.price{color:#dc2626;font-weight:700}
.views{color:#94a3b8;font-size:12px}

/* 分享栏 */
.share-bar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:16px 0;border-top:1px solid #e2e8f0;margin-top:24px}
.share-bar span{font-size:14px;color:#64748b;font-weight:600;margin-right:4px}
.share-btn{display:inline-flex;align-items:center;gap:4px;padding:6px 14px;border-radius:8px;font-size:13px;border:1px solid #e2e8f0;background:#fff;cursor:pointer;color:#475569;line-height:1;text-decoration:none;font-family:inherit;transition:background .15s,border-color .15s}
.share-btn:hover{background:#f1f5f9;text-decoration:none;color:#1e293b}
.share-btn-copy{border-color:#cbd5e1}
.share-btn-weibo{border-color:#e05244;color:#e05244}
.share-btn-weibo:hover{background:#fff5f5}
.share-btn-qq{border-color:#1890ff;color:#1890ff}
.share-btn-qq:hover{background:#eff6ff}
.share-btn-qzone{border-color:#f5a623;color:#f5a623}
.share-btn-qzone:hover{background:#fffbeb}
.share-btn-wechat{border-color:#07c160;color:#07c160}
.share-btn-wechat:hover{background:#f0fdf4}
#wechat-qr-modal{display:none;position:fixed;inset:0;background:#0007;z-index:9999;align-items:center;justify-content:center}
#wechat-qr-modal.open{display:flex}
.wechat-qr-box{background:#fff;border-radius:16px;padding:28px 32px;text-align:center;position:relative;min-width:220px}
.wechat-qr-box h4{margin:0 0 16px;font-size:16px;color:#1e293b}
.wechat-qr-box p{margin:12px 0 0;font-size:13px;color:#64748b}
.wechat-qr-close{position:absolute;top:10px;right:14px;background:none;border:none;font-size:20px;cursor:pointer;color:#94a3b8;line-height:1}

/* 分页 */
.pager{display:flex;gap:8px;justify-content:center;margin:24px 0}
.pager a,.pager span{padding:8px 16px;border-radius:8px;font-size:14px;border:1px solid #e2e8f0;background:#fff}
.pager a{color:#6d28d9}
.pager a:hover{background:#ede9fe;border-color:#c4b5fd;text-decoration:none}
.pager span{color:#94a3b8}

/* 文章页布局 */
.post-layout{display:grid;grid-template-columns:1fr 260px;gap:28px;align-items:start;margin:24px 0}
.post-content-wrap{min-width:0}
.post-toc{position:sticky;top:72px;background:#fff;border-radius:12px;padding:18px;border:1px solid #e2e8f0;max-height:calc(100vh - 100px);overflow-y:auto}
.post-toc h4{margin:0 0 12px;font-size:14px;color:#6d28d9;font-weight:600}
.toc-list{list-style:none;margin:0;padding:0;font-size:13px}
.toc-list li{padding:4px 0;border-bottom:1px solid #f1f5f9}
.toc-list a{color:#475569;display:block}
.toc-list a:hover{color:#6d28d9;text-decoration:none}
.toc-list .toc-h3{padding-left:14px}

/* 文章正文 */
.content img{max-width:100%;border-radius:8px}
.content h2,.content h3{scroll-margin-top:72px}
.content blockquote{margin:16px 0;padding:12px 20px;border-left:4px solid #7c3aed;background:#faf5ff;border-radius:0 8px 8px 0;color:#475569}
.content pre{background:#1e1b4b;color:#e9d5ff;padding:16px;border-radius:8px;overflow-x:auto}
.content code{background:#ede9fe;color:#6d28d9;padding:2px 6px;border-radius:4px;font-size:0.9em}
.content pre code{background:none;color:inherit;padding:0}
.content table{width:100%;border-collapse:collapse;margin:16px 0}
.content td,.content th{padding:10px;border:1px solid #e2e8f0;text-align:left}
.content th{background:#f8fafc;font-weight:600}

/* 付费墙 */
.lock{border:2px dashed #c4b5fd;text-align:center;padding:36px 24px;border-radius:12px;background:#faf5ff;margin:24px 0}
.lock h3{margin:0 0 10px;font-size:20px}

/* 按钮 */
.btn{display:inline-block;background:#6d28d9;color:#fff!important;border:0;padding:10px 20px;border-radius:8px;cursor:pointer;margin:4px;font-size:14px;font-weight:500;line-height:1}
.btn:hover{background:#5b21b6;text-decoration:none}
.btn-outline{background:#fff;color:#6d28d9!important;border:1px solid #6d28d9}
.btn-outline:hover{background:#ede9fe}
.btn-sm{padding:6px 14px;font-size:13px}
.btn-danger{background:#dc2626}
.btn-danger:hover{background:#b91c1c}

/* 表单 */
input,textarea,select{width:100%;padding:9px 12px;border:1px solid #cbd5e1;border-radius:8px;font:inherit;font-size:14px;outline:none;transition:border-color .15s}
input:focus,textarea:focus,select:focus{border-color:#7c3aed;box-shadow:0 0 0 3px #ede9fe}
label{display:block;margin:12px 0 4px;font-weight:600;font-size:13px;color:#374151}
.form-hint{font-size:12px;color:#94a3b8;margin-top:3px}
.form-row{display:grid;grid-template-columns:1fr 1fr;gap:16px}

/* 表格 */
table{width:100%;border-collapse:collapse}
td,th{padding:10px 12px;border-bottom:1px solid #f1f5f9;text-align:left;font-size:14px}
th{font-weight:600;color:#374151;background:#f8fafc;font-size:13px}
tr:hover td{background:#fafafa}

/* 工具类 */
.muted{color:#64748b;font-size:14px}
.err{color:#dc2626;font-size:14px}
.ok{color:#059669;font-size:14px}
.text-center{text-align:center}
mark{background:#fef08a;padding:1px 2px;border-radius:2px}

/* 页脚 */
footer{background:#1e1b4b;color:#94a3b8;padding:36px 0 24px;margin-top:48px}
.footer-links{display:flex;gap:16px;flex-wrap:wrap;justify-content:center;margin-bottom:16px}
.footer-links a{color:#94a3b8;font-size:13px}
.footer-links a:hover{color:#c4b5fd;text-decoration:none}
.footer-copy{text-align:center;font-size:12px;color:#64748b}

/* 响应式 */
@media(max-width:768px){
  .post-layout{grid-template-columns:1fr}
  .post-toc{position:static;order:-1;margin-bottom:16px;max-height:280px}
  .post-grid{grid-template-columns:1fr}
  .nav-search input{width:120px}
  .nav-search input:focus{width:150px}
  .form-row{grid-template-columns:1fr}
  .banner-wrap{height:200px}
  .banner-caption h2{font-size:20px}
}
@media(max-width:600px){
  .nav-toggle{display:block}
  .nav-links{display:none;flex-direction:column;width:100%;background:#2d2a6e;position:absolute;top:56px;left:0;right:0;z-index:99;padding:8px 0}
  .nav-links.open{display:flex}
  .nav-links a{padding:12px 20px;border-top:1px solid #3730a380}
  .nav-dropdown-menu{position:static;box-shadow:none;background:#3730a3;border-radius:0}
  .nav-more{display:none}
}
@media(max-width:480px){
  .nav-search{display:none}
}

/* 管理后台侧边栏布局 */
.admin-layout{display:grid;grid-template-columns:220px 1fr;min-height:calc(100vh - 56px);background:#f1f5f9}
.admin-sidebar{background:#1e1b4b;padding:0;position:sticky;top:56px;height:calc(100vh - 56px);overflow-y:auto}
.sidebar-section{padding:16px 0 8px}
.sidebar-label{padding:6px 20px;font-size:11px;font-weight:700;color:#6366f1;text-transform:uppercase;letter-spacing:.08em}
.sidebar-link{display:block;padding:9px 20px;color:#c4b5fd;font-size:14px;border-left:3px solid transparent;line-height:1.3}
.sidebar-link:hover{background:#2d2a6e;color:#fff;text-decoration:none}
.sidebar-link.active{background:#2d2a6e;color:#fff;border-left-color:#7c3aed}
.sidebar-link .icon{margin-right:7px;font-size:15px}
.admin-main{padding:28px;overflow-x:hidden}
.admin-title{font-size:22px;font-weight:700;margin:0 0 20px;color:#1e293b}
.admin-card{background:#fff;border-radius:12px;padding:22px;margin:0 0 20px;border:1px solid #e2e8f0}
.admin-card h3{margin:0 0 16px;font-size:16px;font-weight:600;color:#374151}

/* 仪表盘统计卡片 */
.stat-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:14px;margin-bottom:20px}
.stat-card{background:#fff;border-radius:12px;padding:18px;border:1px solid #e2e8f0;text-align:center}
.stat-card .stat-value{font-size:28px;font-weight:700;color:#6d28d9;line-height:1.2}
.stat-card .stat-label{font-size:12px;color:#64748b;margin-top:4px}

/* 媒体网格 */
.media-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:12px;margin:16px 0}
.media-item{position:relative;background:#f8fafc;border-radius:8px;overflow:hidden;border:2px solid transparent;cursor:pointer}
.media-item:hover{border-color:#7c3aed}
.media-item img{width:100%;height:100px;object-fit:cover;display:block}
.media-item-info{padding:6px 8px;font-size:11px;color:#64748b;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.media-item-actions{position:absolute;top:4px;right:4px;display:none;gap:4px}
.media-item:hover .media-item-actions{display:flex}

/* 趋势图 */
.chart-wrap{overflow-x:auto}
svg.chart{font-family:inherit}

@media(max-width:900px){
  .admin-layout{grid-template-columns:1fr}
  .admin-sidebar{position:static;height:auto;display:flex;flex-wrap:wrap;gap:0}
  .sidebar-section{padding:8px 0}
  .sidebar-link{padding:8px 14px;font-size:13px}
}
`;


// ============ 前台布局 ============
const DARK_CSS = `
html[data-theme=dark] .page-header,html[data-theme=dark] .post-list .post-item,html[data-theme=dark] .stat-card{background:#181b24!important;border-color:#2a2f3c!important}
html[data-theme=dark] body,html[data-theme=dark] main,html[data-theme=dark] p,html[data-theme=dark] li,html[data-theme=dark] td,html[data-theme=dark] label,html[data-theme=dark] th{color:#d1d5db}
html[data-theme=dark] .post-list .post-title a,html[data-theme=dark] .post-card-title a,html[data-theme=dark] .post-title,html[data-theme=dark] .post-card-title,html[data-theme=dark] .page-header h1,html[data-theme=dark] .md-content h1,html[data-theme=dark] .md-content h2,html[data-theme=dark] .md-content h3,html[data-theme=dark] .md-content h4,html[data-theme=dark] .md-content strong{color:#f3f4f6!important}
html[data-theme=dark] .post-list .post-title a:hover,html[data-theme=dark] .post-card-title a:hover{color:#c4b5fd!important}
html[data-theme=dark] .post-excerpt,html[data-theme=dark] .post-meta,html[data-theme=dark] .post-card-excerpt,html[data-theme=dark] .post-card-meta,html[data-theme=dark] .views{color:#a3aab8!important}
html[data-theme=dark] [style*="color:#1e293b"],html[data-theme=dark] [style*="color:#0f172a"],html[data-theme=dark] [style*="color:#334155"],html[data-theme=dark] [style*="color:#374151"]{color:#e5e7eb!important}
html[data-theme=dark] [style*="color:#475569"],html[data-theme=dark] [style*="color:#64748b"]{color:#a3aab8!important}
html[data-theme=dark] [style*="background:#fff"],html[data-theme=dark] [style*="background:#f8fafc"],html[data-theme=dark] [style*="background:#faf5ff"]{background:#181b24!important}
html[data-theme=dark] .md-content a,html[data-theme=dark] .content a{color:#a78bfa!important}
html[data-theme=dark] .post-cover-ph{background:linear-gradient(135deg,#1f1b3a,#2a2550)!important}
html[data-theme=dark] .banner-caption h2{color:#fff!important}
html[data-theme=dark] footer{background:#0b0d13!important}

.tbl-wrap{overflow-x:auto}
@media(max-width:640px){
  .rtable thead{display:none}.rtable,.rtable tbody,.rtable tr,.rtable td{display:block;width:100%}
  .rtable tr{border:1px solid #e2e8f0;border-radius:10px;padding:8px 12px;margin-bottom:10px}
  .rtable td{border:0!important;padding:4px 0!important;display:flex;gap:10px;font-size:14px}
  .rtable td::before{content:attr(data-l);flex:0 0 64px;color:#94a3b8}
  html[data-theme=dark] .rtable tr{border-color:#2a2f3c}
}
.ct-sep{display:block;height:1px;background:#e2e8f0;margin:3px 6px}
.ct-btn{width:34px;height:34px;border:0;border-radius:50%;background:transparent;cursor:pointer;display:flex;align-items:center;justify-content:center}
.ct-btn:hover{background:#f1f5f9}
.ct-pop{display:none;position:fixed;inset:0;background:#0006;z-index:300;align-items:center;justify-content:center}.ct-pop.open{display:flex}
.ct-box{position:relative;background:#fff;border-radius:14px;padding:22px 26px;text-align:center;min-width:240px;max-width:90vw}
.ct-box h4{margin:0 0 10px}.ct-box p{margin:8px 0 0;font-size:15px;line-height:1.8}
.ct-x{position:absolute;top:8px;right:10px;border:0;background:none;font-size:16px;cursor:pointer;color:#94a3b8}

html[data-theme=dark] .ct-box{background:#181b24;color:#e5e7eb}html[data-theme=dark] .ct-sep{background:#2a2f3c}html[data-theme=dark] .ct-btn:hover{background:#232838}
.nav-user{color:#e9d5ff;font-size:18px;margin-left:auto;margin-right:10px;text-decoration:none}
.theme-sw{position:fixed;right:10px;top:45%;z-index:90;display:flex;flex-direction:column;gap:4px;background:#fff;border:1px solid #e2e8f0;border-radius:22px;padding:5px;box-shadow:0 4px 14px #0001}
.theme-sw button{width:34px;height:34px;border:0;border-radius:50%;background:transparent;cursor:pointer;font-size:16px;opacity:.55}
.theme-sw button.on{background:#ede9fe;opacity:1}
@media(max-width:768px){.theme-sw{top:auto;bottom:90px;right:6px;padding:3px}.theme-sw button,.ct-btn{width:30px!important;height:30px!important;font-size:14px}}
html[data-theme=dark]{color-scheme:dark}
html[data-theme=dark] body{background:#0f1117!important;color:#d1d5db!important}
html[data-theme=dark] .card,html[data-theme=dark] .side-box,html[data-theme=dark] .post-toc,html[data-theme=dark] .post-card,html[data-theme=dark] .ad-top,html[data-theme=dark] .ad-side,html[data-theme=dark] .theme-sw{background:#181b24!important;border-color:#2a2f3c!important;box-shadow:none!important}
html[data-theme=dark] h1,html[data-theme=dark] h2,html[data-theme=dark] h3,html[data-theme=dark] h4,html[data-theme=dark] strong,html[data-theme=dark] .post-nav a,html[data-theme=dark] .hot-list a,html[data-theme=dark] .card a:not(.btn):not(.tag){color:#e5e7eb!important}
html[data-theme=dark] a:hover{color:#c4b5fd!important}
html[data-theme=dark] .muted,html[data-theme=dark] .toc-list a,html[data-theme=dark] p[style*="color:#64748b"],html[data-theme=dark] p[style*="color:#475569"]{color:#9ca3af!important}
html[data-theme=dark] .copyright-box,html[data-theme=dark] .lock{background:#141722!important;color:#b6bcc8!important;border-color:#3b3470!important}
html[data-theme=dark] .tag{background:#2a2550!important;color:#c4b5fd!important}
html[data-theme=dark] .hot-n{background:#2a2f3c;color:#9ca3af}
html[data-theme=dark] .hot-n.top{background:#7c3aed;color:#fff}
html[data-theme=dark] .hot-list li,html[data-theme=dark] .toc-list li,html[data-theme=dark] .post-nav{border-color:#2a2f3c!important}
html[data-theme=dark] input,html[data-theme=dark] textarea,html[data-theme=dark] select{background:#0f1117!important;color:#e5e7eb!important;border-color:#2a2f3c!important}
html[data-theme=dark] .md-content pre,html[data-theme=dark] .md-content pre code{background:#0b0d13!important;color:#d1d5db}
html[data-theme=dark] .md-content code{background:#232838!important;color:#f0abfc}
html[data-theme=dark] .md-content blockquote{background:#141722!important;border-color:#4c1d95!important;color:#b6bcc8!important}
html[data-theme=dark] .md-content table th,html[data-theme=dark] .md-content table td{border-color:#2a2f3c!important}
html[data-theme=dark] .md-content table th{background:#141722!important}
html[data-theme=dark] .share-btn:not([style]){background:#232838!important;color:#d1d5db!important;border-color:#2a2f3c!important}
html[data-theme=dark] .pager a,html[data-theme=dark] .pager span{background:#181b24!important;border-color:#2a2f3c!important;color:#d1d5db!important}
html[data-theme=dark] .theme-sw button.on{background:#2a2550}
html[data-theme=dark] img{filter:brightness(.92)}
html[data-theme=dark] .post-card-title a,html[data-theme=dark] .post-list-item a,html[data-theme=dark] .post-title a,html[data-theme=dark] h2 a,html[data-theme=dark] h3 a{color:#e5e7eb!important}
html[data-theme=dark] .post-card-excerpt,html[data-theme=dark] .post-card-meta{color:#9ca3af!important}
html[data-theme=dark] .post-card-img-ph{background:linear-gradient(135deg,#1f1b3a,#2a2550)!important}
html[data-theme=dark] .post-card-img{background:#141722}
html[data-theme=dark] .badge-free{background:#14532d!important;color:#86efac!important}
html[data-theme=dark] .badge-paid{background:#422006!important;color:#fcd34d!important}
html[data-theme=dark] .badge-top{background:#450a0a!important;color:#fca5a5!important}
html[data-theme=dark] .badge-bought{background:#2a2550!important;color:#c4b5fd!important}
html[data-theme=dark] .nav-search input{background:#0b0d13!important}
html[data-theme=dark] .theme-sw button{opacity:.75}
html[data-theme=dark] .wechat-qr-box{background:#181b24!important;color:#e5e7eb}
`;

export const APP_VERSION = '1.7.0';
export const APP_EDITION = '免费版';
export const UPGRADE_CONTACT = '微信 quanqiu09 · QQ群 861661915 / 237644861';
export const UPGRADE_TO = '付费版（游客付费阅读）或 Pro 版（会员 + 用户中心）';
export const APP_DATE = '2026-12-12';
export const GITHUB_REPO = 'https://github.com/xqdjwz/xqblog-free';
let SITE_CFG = {};
let CUR_PATH = '';
export function setCurPath(p) { CUR_PATH = p || ''; }
export function setSiteCfg(c) { if (c) SITE_CFG = c; }
function contactBtns(cfg) {
  const items = [];
  const pop = (icon, title, body) => items.push(`<button type="button" class="ct-btn" title="${esc(title)}" data-ct="${esc(body)}">${icon}</button>`);
  if (cfg.contact_qq) pop('<svg viewBox="0 0 24 24" width="18" height="18"><path fill="#12b7f5" d="M12 2c-3.3 0-6 2.7-6 6.3 0 .5 0 1 .1 1.4-.8.9-1.6 2.3-1.6 3.6 0 .7.2 1.1.5 1.1.4 0 .8-.6 1.2-1.3.2 1 .7 1.9 1.4 2.7-1 .4-1.7 1-1.7 1.6 0 .9 1.9 1.6 4.2 1.6 1 0 1.9-.1 2.6-.4h.6c.7.3 1.6.4 2.6.4 2.3 0 4.2-.7 4.2-1.6 0-.6-.7-1.2-1.7-1.6.7-.8 1.2-1.7 1.4-2.7.4.7.8 1.3 1.2 1.3.3 0 .5-.4.5-1.1 0-1.3-.8-2.7-1.6-3.6.1-.4.1-.9.1-1.4C18 4.7 15.3 2 12 2Z"/></svg>', 'QQ / QQ群', '<h4>QQ 联系</h4><p>' + esc(cfg.contact_qq).replace(/\n/g, '<br>') + '</p>');
  if (cfg.contact_wechat || cfg.contact_wechat_qr) pop('<svg viewBox="0 0 24 24" width="18" height="18"><path fill="#07c160" d="M9 4C5.1 4 2 6.6 2 9.9c0 1.9 1 3.5 2.6 4.6L4 16.6l2.4-1.3c.8.2 1.7.4 2.6.4h.5a5.4 5.4 0 0 1-.2-1.5c0-3.2 3-5.8 6.8-5.8h.5C16 5.7 12.8 4 9 4Zm-2.4 3.3a.9.9 0 1 1 0 1.8.9.9 0 0 1 0-1.8Zm4.8 0a.9.9 0 1 1 0 1.8.9.9 0 0 1 0-1.8ZM16 9.4c-3.3 0-6 2.2-6 4.9s2.7 4.9 6 4.9c.7 0 1.4-.1 2-.3l1.9 1-.5-1.7c1.4-.9 2.6-2.3 2.6-3.9 0-2.7-2.7-4.9-6-4.9Zm-2 2.5a.8.8 0 1 1 0 1.6.8.8 0 0 1 0-1.6Zm4 0a.8.8 0 1 1 0 1.6.8.8 0 0 1 0-1.6Z"/></svg>', '微信', '<h4>微信联系</h4>' + (cfg.contact_wechat_qr ? `<img src="${esc(cfg.contact_wechat_qr)}" alt="微信二维码" style="width:180px;border-radius:8px">` : '') + (cfg.contact_wechat ? '<p>微信号：<b>' + esc(cfg.contact_wechat) + '</b></p>' : ''));
  if (cfg.contact_telegram) items.push(`<a class="ct-btn" title="Telegram" href="${esc(/^https?:/.test(cfg.contact_telegram) ? cfg.contact_telegram : 'https://t.me/' + String(cfg.contact_telegram).replace(/^@/, ''))}" target="_blank" rel="noopener"><svg viewBox="0 0 24 24" width="18" height="18"><path fill="#229ed9" d="M21.9 4.3 18.7 19c-.2 1-.9 1.3-1.7.8l-4.8-3.5-2.3 2.2c-.3.3-.5.5-1 .5l.3-4.9 8.9-8c.4-.3-.1-.5-.6-.2L6.6 12.8 1.9 11.4c-1-.3-1-1 .2-1.5L20.6 3c.8-.3 1.6.2 1.3 1.3Z"/></svg></a>`);
  if (cfg.contact_email) items.push(`<a class="ct-btn" title="发邮件" href="mailto:${esc(cfg.contact_email)}"><svg viewBox="0 0 24 24" width="18" height="18"><path fill="#ea580c" d="M3 5h18a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Zm9 7.6L4 7.3V17h16V7.3Z"/></svg></a>`);
  if (!items.length) return '';
  return '<span class="ct-sep"></span>' + items.join('') + `<script>document.addEventListener('click',function(e){var b=e.target.closest('.ct-btn[data-ct]');if(!b)return;document.getElementById('ct-body').innerHTML=b.dataset.ct;document.getElementById('ct-pop').classList.add('open');});</script>`;
}

export function layout(headTags, body, cats = [], cfg = {}, banners = []) {
  if (!cfg || !Object.keys(cfg).length) cfg = SITE_CFG;
  const siteName = cfg.site_name || 'XQBLOG博客';
  const avatar = cfg.site_avatar;
  const footerCopy = cfg.footer_copyright || `© ${new Date().getFullYear()} ${siteName}`;
  const icp = cfg.icp_no;
  const analytics = cfg.footer_analytics || '';

  // 构建导航分类（支持父子层级）
  const parentCats = cats.filter(c => !c.parent_id);
  const childMap = {};
  cats.filter(c => c.parent_id).forEach(c => {
    if (!childMap[c.parent_id]) childMap[c.parent_id] = [];
    childMap[c.parent_id].push(c);
  });

  const allNavItems = [
    { type: 'link', href: '/', label: '首页', children: [] },
    ...parentCats.map(c => ({
      type: childMap[c.id] ? 'dropdown' : 'link',
      href: `/category/${esc(c.slug)}`,
      label: esc(c.name),
      children: (childMap[c.id] || []).map(ch => ({
        href: `/category/${esc(ch.slug)}`,
        label: esc(ch.name),
      })),
    })),
    ...String(cfg.nav_links || '').split(/\r?\n/).map(l => l.split('|').map(x => x.trim())).filter(a => a[0] && a[1] && /^(https?:\/\/|\/)/.test(a[1])).map(([t, h]) => ({ type: 'link', href: esc(h), label: esc(t), children: [], ext: /^https?:/.test(h) })),
  ];

  // 前 6 项直接展示，其余折叠进"更多▾"
  const SHOW_MAX = 6;
  const mainItems = allNavItems.slice(0, SHOW_MAX);
  const moreItems = allNavItems.slice(SHOW_MAX);

  const renderItem = item => {
    if (item.type === 'dropdown' && item.children.length) {
      const submenu = item.children.map(ch =>
        `<a href="${ch.href}">${ch.label}</a>`
      ).join('');
      return `<div class="nav-dropdown"><a href="${item.href}">${item.label}</a><div class="nav-dropdown-menu">${submenu}</div></div>`;
    }
    return `<a href="${item.href}"${item.ext ? ' target="_blank" rel="noopener"' : ''}>${item.label}</a>`;
  };

  const navMainHtml = mainItems.map(renderItem).join('');
  const navMoreHtml = moreItems.length
    ? `<div class="nav-more">
        <button class="nav-more-btn" aria-label="更多菜单">更多▾</button>
        <div class="nav-more-menu">
          ${moreItems.map(item => `<a href="${item.href}">${item.label}</a>`).join('')}
        </div>
      </div>`
    : '';

  // Banner 轮播 HTML
  let bannerHtml = '';
  if (banners && banners.length > 0) {
    const slides = banners.map((b, i) => {
      const imgTag = b.image ? `<img src="${esc(b.image)}" alt="${esc(b.title || '')}" loading="eager">` : '';
      const caption = b.title ? `<div class="banner-caption"><h2>${esc(b.title)}</h2></div>` : '';
      return `<a class="banner-slide${i === 0 ? ' active' : ''}" href="${esc(b.url || '/')}" ${b.url && b.url.startsWith('http') ? 'target="_blank" rel="noopener"' : ''}>${imgTag}${caption}</a>`;
    }).join('');
    const dots = banners.length > 1
      ? `<div class="banner-dots">${banners.map((_, i) => `<button class="banner-dot${i === 0 ? ' active' : ''}" data-idx="${i}" aria-label="第${i + 1}张"></button>`).join('')}</div>`
      : '';
    bannerHtml = `<div class="banner-wrap" id="site-banner">
  ${slides}
  ${dots}
</div>
<script>
(function(){
  var wrap=document.getElementById('site-banner');
  if(!wrap)return;
  var slides=wrap.querySelectorAll('.banner-slide');
  var dots=wrap.querySelectorAll('.banner-dot');
  if(slides.length<2)return;
  var cur=0;
  function goTo(n){
    slides[cur].classList.remove('active');
    dots[cur]&&dots[cur].classList.remove('active');
    cur=(n+slides.length)%slides.length;
    slides[cur].classList.add('active');
    dots[cur]&&dots[cur].classList.add('active');
  }
  var timer=setInterval(function(){goTo(cur+1);},4000);
  dots.forEach(function(d){d.addEventListener('click',function(){clearInterval(timer);goTo(+this.dataset.idx);timer=setInterval(function(){goTo(cur+1);},4000);});});
})();
</script>`;
  }

  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
${headTags}
<style>${CSS}${DARK_CSS}</style>
<script>(function(){try{var m=localStorage.getItem('theme')||'auto';var d=m==='dark'||(m==='auto'&&matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.dataset.theme=d?'dark':'light';document.documentElement.dataset.mode=m;}catch(e){}})();</script>
</head>
<body>
<header style="position:sticky;top:0;z-index:100">
  <div class="w nav-inner" style="position:relative">
    <a class="nav-logo" href="/">
      ${avatar ? `<img src="${esc(avatar)}" alt="${esc(siteName)}">` : '<span style="font-size:28px">📚</span>'}
      <span class="nav-logo-txt">${esc(siteName)}</span>
    </a>
    <button class="nav-toggle" id="nav-toggle" aria-label="展开菜单" aria-expanded="false">☰</button>
    <div class="nav-links" id="nav-links">
      ${navMainHtml}
      ${navMoreHtml}
    </div>
    <span class="nav-user"></span>
    <div class="nav-search">
      <form action="/search" method="get">
        <input name="q" placeholder="搜索文章…" autocomplete="off">
        <button type="submit">🔍</button>
      </form>
    </div>
  </div>
</header>
${bannerHtml}
<main>${body}</main>
${popupHtml(cfg, (typeof CUR_PATH === 'string' ? CUR_PATH : ''))}
<div class="theme-sw" role="group" aria-label="显示模式">
  <button data-m="dark" title="黑夜模式">🌙</button><button data-m="light" title="白天模式">☀️</button><button data-m="auto" title="跟随系统">🖥</button>
  ${contactBtns(cfg)}
</div>
<div id="ct-pop" class="ct-pop" onclick="if(event.target===this)this.classList.remove('open')"><div class="ct-box"><button class="ct-x" onclick="this.closest('.ct-pop').classList.remove('open')">✕</button><div id="ct-body"></div></div></div>
<script>(function(){var r=document.documentElement,mq=matchMedia('(prefers-color-scheme: dark)');
function ap(m){r.dataset.mode=m;r.dataset.theme=(m==='dark'||(m==='auto'&&mq.matches))?'dark':'light';document.querySelectorAll('.theme-sw button[data-m]').forEach(function(b){b.classList.toggle('on',b.dataset.m===m);});}
document.querySelectorAll('.theme-sw button[data-m]').forEach(function(b){b.onclick=function(){try{localStorage.setItem('theme',b.dataset.m);}catch(e){}ap(b.dataset.m);};});
mq.addEventListener&&mq.addEventListener('change',function(){if((r.dataset.mode||'auto')==='auto')ap('auto');});ap(r.dataset.mode||'auto');})();</script>
<footer>
  <div class="w">
    <div class="footer-links">
      <a href="/">首页</a>
      <a href="/page/about">关于我们</a>
      <a href="/page/contact">联系我们</a>
      <a href="/page/privacy">隐私政策</a>
      <a href="/page/disclaimer">免责声明</a>
      <a href="/page/refund">退款政策</a>
      <a href="/sitemap.xml">站点地图</a>
      <a href="/page/ads">${esc((cfg && cfg.footer_ad_text) || '广告合作')}</a>
    </div>
    <p class="footer-copy">${esc(footerCopy)}${icp ? ` &nbsp;|&nbsp; <a href="https://beian.miit.gov.cn/" target="_blank" rel="noopener" style="color:#64748b">${esc(icp)}</a>` : ''}</p>
  </div>
</footer>
${analytics}
<script>
// 汉堡菜单切换
(function(){
  var btn=document.getElementById('nav-toggle');
  var links=document.getElementById('nav-links');
  if(!btn||!links)return;
  btn.addEventListener('click',function(){
    var open=links.classList.toggle('open');
    btn.setAttribute('aria-expanded',open);
    btn.textContent=open?'✕':'☰';
  });
  // 移动端父分类点击展开子菜单
  links.querySelectorAll('.nav-dropdown>a').forEach(function(a){
    a.addEventListener('click',function(e){
      if(window.innerWidth<=600){
        e.preventDefault();
        var dd=this.closest('.nav-dropdown');
        dd.classList.toggle('open');
      }
    });
  });
  // 更多▾ 点击切换
  var moreWrap=links.querySelector('.nav-more');
  if(moreWrap){
    moreWrap.querySelector('.nav-more-btn').addEventListener('click',function(e){
      e.stopPropagation();
      moreWrap.classList.toggle('open');
    });
    document.addEventListener('click',function(){moreWrap.classList.remove('open');});
  }
})();
</script>
</body>
</html>`;
}

// ============ 文章卡片（列表布局） ============
export function postListItem(p, boughtIds = [], accessType = '') {
  const bought = boughtIds.includes(p.id);
  const badge = bought
    ? '' : false
      ? `<span class="badge badge-paid">¥${(p.price_cents / 100).toFixed(2)}</span>`
      : '';
  const pinBadge = p.pinned ? '<span class="badge badge-top">📌 置顶</span>' : '';
  return `<div class="post-item">
    ${p.cover
      ? `<img class="post-cover" src="${esc(p.cover)}" alt="${esc(p.title)}" loading="lazy">`
      : `<div class="post-cover-ph">📄</div>`}
    <div class="post-body">
      <h2 class="post-title"><a href="/p/${esc(p.slug)}">${esc(p.title)}</a></h2>
      <p class="post-meta">
        ${pinBadge}${badge}
        ${p.cat_name ? `<a class="tag" href="/category/${esc(p.cat_slug || '')}">${esc(p.cat_name)}</a>` : ''}
        <span>${new Date(p.created_at).toLocaleDateString('zh-CN')}</span>
        ${p.views > 0 ? `<span class="views">👁 ${p.views}</span>` : ''}
      </p>
      <p class="post-excerpt">${esc(p.excerpt || '')}</p>
    </div>
  </div>`;
}

// ============ 文章卡片（卡片布局） ============
export function postCard(p, boughtIds = [], accessType = '') {
  const bought = boughtIds.includes(p.id);
  const badge = bought
    ? '' : false
      ? `<span class="badge badge-paid">¥${(p.price_cents / 100).toFixed(2)}</span>`
      : '';
  const pinBadge = p.pinned ? '<span class="badge badge-top">📌</span>' : '';
  return `<div class="post-card">
    ${p.cover
      ? `<img class="post-card-img" src="${esc(p.cover)}" alt="${esc(p.title)}" loading="lazy">`
      : `<div class="post-card-img-ph">📄</div>`}
    <div class="post-card-body">
      <h2 class="post-card-title"><a href="/p/${esc(p.slug)}">${esc(p.title)}</a></h2>
      <p class="post-card-meta">
        ${pinBadge}${badge}
        ${p.cat_name ? `<a class="tag" href="/category/${esc(p.cat_slug || '')}">${esc(p.cat_name)}</a>` : ''}
        <span>${new Date(p.created_at).toLocaleDateString('zh-CN')}</span>
        ${p.views > 0 ? `<span class="views">👁 ${p.views}</span>` : ''}
      </p>
      <p class="post-card-excerpt">${esc(p.excerpt || '')}</p>
    </div>
  </div>`;
}

// ============ 分享栏 ============
export function shareBar(url, title, cfg = {}) {
  const encUrl = encodeURIComponent(url);
  const encTitle = encodeURIComponent(title);
  const weiboUrl = `https://service.weibo.com/share/share.php?url=${encUrl}&title=${encTitle}`;
  const qqUrl = `https://connect.qq.com/widget/shareqq/index.html?url=${encUrl}&title=${encTitle}`;
  const qzoneUrl = `https://sns.qzone.qq.com/cgi-bin/qzshare/cgi_qzshare_onekey?url=${encUrl}&title=${encTitle}`;
  return `<div class="share-bar">
  <span>分享：</span>
  <button class="share-btn share-btn-copy" onclick="(function(btn){navigator.clipboard&&navigator.clipboard.writeText('${url.replace(/'/g,"\\'")}').then(function(){var t=btn.textContent;btn.textContent='✓ 已复制';setTimeout(function(){btn.textContent=t;},2000);});})(this)">🔗 复制链接</button>
  <a class="share-btn share-btn-weibo" href="${weiboUrl}" target="_blank" rel="noopener">微博</a>
  <a class="share-btn share-btn-qq" href="${qqUrl}" target="_blank" rel="noopener">QQ</a>
  <a class="share-btn share-btn-qzone" href="${qzoneUrl}" target="_blank" rel="noopener">QQ空间</a>
  <button class="share-btn share-btn-wechat" onclick="document.getElementById('wechat-qr-modal').classList.add('open')">微信</button>
  <a class="share-btn" style="background:#000;color:#fff" href="https://twitter.com/intent/tweet?url=${encUrl}&text=${encTitle}${cfg.twitter_site ? '&via=' + encodeURIComponent(String(cfg.twitter_site).replace(/^@/, '')) : ''}" target="_blank" rel="noopener">𝕏 推特</a>
</div>
<div id="wechat-qr-modal" onclick="if(event.target===this)this.classList.remove('open')">
  <div class="wechat-qr-box">
    <button class="wechat-qr-close" onclick="document.getElementById('wechat-qr-modal').classList.remove('open')" aria-label="关闭">✕</button>
    <h4>微信扫码分享</h4>
    <div id="wechat-qr-code"></div>
    <p>用微信扫描二维码分享</p>
  </div>
</div>
<script>
(function(){
  var modal=document.getElementById('wechat-qr-modal');
  if(!modal)return;
  var rendered=false;
  modal.addEventListener('click',function(){});
  document.querySelector('.share-btn-wechat')&&document.querySelector('.share-btn-wechat').addEventListener('click',function(){
    if(rendered)return;
    rendered=true;
    var s=document.createElement('script');
    s.src='https://cdn.jsdelivr.net/npm/qrcodejs@1.0.0/qrcode.min.js';
    s.onload=function(){
      new QRCode(document.getElementById('wechat-qr-code'),{text:'${url.replace(/'/g,"\\'")}',width:160,height:160,colorDark:'#1e293b',colorLight:'#ffffff'});
    };
    document.head.appendChild(s);
  });
})();
</script>`;
}

// ============ 分页 ============
export function pager(page, more, base, extraQuery = '') {
  const q = extraQuery ? '&' + extraQuery : '';
  return `<div class="pager">
    ${page > 1 ? `<a href="${base}?page=${page - 1}${q}">← 上一页</a>` : '<span>← 上一页</span>'}
    <span>第 ${page} 页</span>
    ${more ? `<a href="${base}?page=${page + 1}${q}">下一页 →</a>` : '<span>下一页 →</span>'}
  </div>`;
}

// ============ 后台导航侧边栏 ============
export function adminSidebar(ap, activePath = '') {
  const link = (href, icon, text) => {
    const active = activePath === href || (href !== '/' && activePath.startsWith(href)) ? ' active' : '';
    return `<a href="/${ap}${href}" class="sidebar-link${active}"><span class="icon">${icon}</span>${text}</a>`;
  };
  return `<aside class="admin-sidebar">
    <div class="sidebar-section">
      <div class="sidebar-label">内容管理</div>
      ${link('/', '📊', '仪表盘')}
      ${link('/posts', '📝', '文章管理')}
      ${link('/post/new', '✏', '写新文章')}
      ${link('/categories', '📁', '分类管理')}
      ${link('/pages', '📄', '页面管理')}
      ${link('/media', '🖼', '媒体管理')}
      ${link('/banners', '🖼️', 'Banner 管理')}
      ${link('/scrape', '🕷', '文章采集')}
    </div>
    <div class="sidebar-section">
      <div class="sidebar-label">运营</div>
      ${link('/backup', '💾', '博客备份')}
      ${link('/import', '📦', '数据导入')}
    </div>
    <div class="sidebar-section">
      <div class="sidebar-label">系统设置</div>
      ${link('/settings/site', '⚙', '站点配置')}
      ${link('/settings/storage', '☁', '存储配置')}
      ${link('/settings/security', '🔒', '账号安全')}
    </div>
    <div class="sidebar-section" style="border-top:1px solid #2d2a6e;margin-top:8px;padding-top:8px">
      <form method="post" action="/${ap}/logout" style="padding:0 12px">
        <button type="submit" class="btn btn-sm" style="width:100%;background:#374151">退出登录</button>
      </form>
    </div>
  </aside>`;
}

// ============ 后台页面包装 ============
export function adminLayout(title, sidebar, content, headExtra = '') {
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} - ${BRAND.name}</title>
<meta name="robots" content="noindex,nofollow">
${headExtra}
<style>${CSS}</style>
</head>
<body>
<header class="admin-top">
  <div class="nav-inner" style="min-height:56px">
    <details class="sys-about">
      <summary><span class="sys-logo">${BRAND.logo}</span><span class="sys-txt"><b>${BRAND.name}</b><small>${BRAND.sub} · ${APP_EDITION}</small></span><span class="sys-arr">⌃⌄</span></summary>
      <div class="sys-pop">
        <div class="sys-pop-h">关于 ${BRAND.name} <span style="font-size:12px;color:#7c3aed;font-weight:600">${APP_EDITION}</span></div>
        <div class="sys-row">ⓘ 当前版本 <b>v${APP_VERSION}</b>&nbsp;<span style="font-size:12px;color:#7c3aed">${APP_EDITION}</span><button type="button" class="sys-chk" onclick="chkUpd(this)">检查更新</button></div>
        <a class="sys-row" href="${GITHUB_REPO}" target="_blank" rel="noopener">↗ GitHub 仓库</a>
        <a class="sys-row" href="/" target="_blank">↗ 打开前台网站</a>
        <div class="sys-up"><b>⬆ 升级版本</b><br>可升级到 ${UPGRADE_TO}<br>请联系作者：${UPGRADE_CONTACT}</div>
      </div>
    </details>
    <script>
    function chkUpd(b){b.textContent='检查中…';fetch(location.pathname.replace(/^(\/m-[a-f0-9]+).*/,'$1')+'/check-update').then(function(r){return r.json()}).then(function(j){b.textContent=j.msg||'检查失败';if(j.url)b.onclick=function(){open(j.url,'_blank')};}).catch(function(){b.textContent='检查失败';});}
    </script>
    <style>
    .admin-top{position:sticky;top:0;z-index:150}
    .admin-top .nav-inner{max-width:none!important;margin:0!important;padding:0 16px!important;justify-content:flex-start}
    .sys-about{position:relative;flex-shrink:0}.sys-about summary{list-style:none;display:flex;align-items:center;gap:10px;cursor:pointer;padding:6px 10px;border-radius:10px;color:#fff;white-space:nowrap}
    .sys-about summary::-webkit-details-marker{display:none}.sys-about summary:hover{background:#ffffff14}
    .sys-logo{font-size:26px}.sys-txt b{display:block;font-size:15px;line-height:1.3}.sys-txt small{display:block;font-size:12px;color:#a5b4fc;line-height:1.3}
    .sys-arr{font-size:10px;color:#a5b4fc;margin-left:4px;line-height:.7;writing-mode:vertical-lr}
    .sys-pop{position:absolute;top:110%;left:0;width:290px;background:#fff;color:#1e293b;border-radius:12px;box-shadow:0 12px 32px #0003;z-index:200;overflow:hidden}
    .sys-pop-h{padding:12px 16px;font-weight:700;border-bottom:1px solid #e2e8f0}
    .sys-row{display:flex;gap:6px;align-items:center;padding:11px 16px;color:#334155;font-size:14px;text-decoration:none}
    a.sys-row:hover{background:#f1f5f9;text-decoration:none}
    .sys-up{margin:6px 10px 10px;padding:10px 12px;background:#faf5ff;border:1px solid #e9d5ff;border-radius:10px;font-size:12.5px;line-height:1.8;color:#4c1d95}
    .sys-chk{margin-left:auto;border:0;background:none;color:#7c3aed;font-size:12px;cursor:pointer;padding:0}
    </style>
  </div>
</header>
<div class="admin-layout">
  ${sidebar}
  <div class="admin-main">
    <h1 class="admin-title">${esc(title)}</h1>
    ${content}
  </div>
</div>
</body>
</html>`;
}
