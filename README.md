<p align="center">
<img src="https://cdn.jsdelivr.net/gh/xqdjwz/xqblog-free@main/src/logo.svg" width="200" alt="XQBLOG 博客 Logo">
</p>

<h1 align="center">XQBLOG 免费版</h1>

<p align="center">基于 Cloudflare Workers + D1 + R2 的知识博客系统 · 纯内容博客 · 无支付 · 零交易</p>

<p align="center">
<a href="https://github.com/xqdjwz/xqblog-free/stargazers"><img src="https://img.shields.io/github/stars/xqdjwz/xqblog-free?style=flat-square&label=Stars&color=yellow" alt="Stars"></a>
<img src="https://img.shields.io/badge/license-MIT-blue?style=flat-square&logo=opensourceinitiative&logoColor=white" alt="license">
<img src="https://img.shields.io/badge/Cloudflare-Workers-orange?style=flat-square&logo=cloudflare&logoColor=white" alt="Cloudflare Workers">
<img src="https://img.shields.io/badge/数据库-D1-38bdf8?style=flat-square" alt="D1">
<img src="https://img.shields.io/badge/对象存储-R2-10b981?style=flat-square" alt="R2">
<img src="https://img.shields.io/badge/版本-v1.7.0-7c3aed?style=flat-square" alt="版本 v1.7.0">
</p>

<p align="center"><b>零服务器 · 零数据库费用 · 一条网址搞定前台和后台 · 黑夜模式 / SEO / 一键采集导入</b></p>

<p align="center">
🍴 <a href="./部署教程.md"><b>Fork 本仓库一键部署</b></a> ·
📄 <a href="#常见问题">常见问题</a>
</p>

---

> ⭐ **如果这个项目帮到你，点个 Star 支持一下。**
> 不用装软件、不用敲命令行，**Fork 仓库 + 在 GitHub Actions 里跑一次部署**就能上线，详细步骤见 [部署教程.md](./部署教程.md)。
>
> ⚠️ **项目声明**：本项目为开源博客系统，仅供学习、研究与合法内容发布使用。请遵守所在地法律法规；项目作者及贡献者不对使用本项目发布的内容或开展的业务承担责任。遇到问题请提交 Issue，请勿将本项目用于违法违规用途。

---

## ✨ 这是什么

一个运行在 Cloudflare 生态上的轻量化博客系统：
分类（支持父子分类）、全文搜索、自动文章目录、Markdown 编辑器（代码高亮带复制按钮、哔哩哔哩/YouTube 视频嵌入、资源下载卡片）、图片上传自动压缩和水印、首页轮播图、广告弹窗、广告位、热门文章、上一篇/下一篇、文章采集、WordPress / 子比 / Typecho 一键导入、博客备份与恢复、自定义页面、白天黑夜模式、联系方式悬浮栏、完整 SEO（canonical / Open Graph / Twitter Card / 站点地图）、随机后台地址、敏感配置加密保存。

本版本（**免费版**）所有文章公开免费，**不含任何支付、交易或会员功能**。想要游客付费阅读、或全站会员体系，见下方版本对比。

## 🖼️ 项目预览

<p align="center">
<img src="https://cdn.jsdelivr.net/gh/xqdjwz/xqblog-free@main/src/popup.jpg" width="360" alt="弹窗广告效果">
<br/>
<sub>弹窗广告效果</sub>
</p>

<p align="center">
<img src="https://cdn.jsdelivr.net/gh/xqdjwz/xqblog-free@main/src/login.jpg" width="360" alt="管理员登录页">
<br/>
<sub>管理员登录页</sub>
</p>

<p align="center">
<img src="https://cdn.jsdelivr.net/gh/xqdjwz/xqblog-free@main/src/admin.jpg" width="700" alt="后台管理面板">
<br/>
<sub>后台管理面板</sub>
</p>

## 🚀 快速开始

- 不会写代码、只想用浏览器搭一个自己的博客 → **[部署教程.md](./部署教程.md)**（推荐，Fork 本仓库 + 几次点击即可上线）

## 📊 版本对比

| 版本 | 名称 | 卖点 | 适合人群 |
|---|---|---|---|
| ① 纯内容博客（本仓库） | **XQBLOG 免费版** | 纯内容博客 · 无支付 · 零交易 | 只想写文章、分享内容 |
| ② 游客付费阅读 | **XQBLOG 付费版** | 游客直接付款阅读/下载 · 无需注册 · 即买即看 | 单篇资源收费、不想做会员体系 |
| ③ 全站会员 | **XQBLOG Pro版** | 会员注册登录 · 全站畅读 · 订单 / 推广返利 | 做订阅制、长期运营的知识付费站 |

> 三个版本数据库结构兼容，**升级时文章、分类、设置都会保留**，不用重新搭建。
>
> 👉 **升级到付费版 / Pro版，联系作者：微信 quanqiu09 · QQ群 861661915 / 237644861**

## 🛠 技术栈

| 模块 | 技术 |
|---|---|
| 运行环境 | Cloudflare Workers |
| 数据库 | Cloudflare D1 |
| 图片存储 | Cloudflare R2 |
| 自动部署 | GitHub Actions |
| 前端渲染 | 服务端渲染 + 原生 JS，无需打包构建 |

## ❓ 常见问题

遇到报错、搭建卡住，请看 [部署教程.md](./部署教程.md) 最后的常见问题对照表，或直接提交 [Issue](https://github.com/xqdjwz/xqblog-free/issues)。

---

<p align="center">当前版本：v1.7.0　·　升级到更高版本（付费版 / Pro版），联系作者：微信 quanqiu09 · QQ群 861661915 / 237644861</p>
