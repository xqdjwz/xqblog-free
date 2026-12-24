# 用 XQBLOG 免费版，3 分钟搭一个自己的博客

> 全程只用**浏览器**，不用装软件、不用敲命令。
> 用 Cloudflare Workers + D1 + R2 搭建，**完全免费**，自己的域名、自己的数据，不用求人。

这是开源项目 [xqdjwz/xqblog-free](https://github.com/xqdjwz/xqblog-free) 的免费版。喜欢的话欢迎去仓库点个 ⭐ **Star**。

---

## 这是什么

一个运行在 Cloudflare 上的博客系统：有分类、搜索、文章目录、Markdown 编辑器（代码高亮、视频嵌入、资源下载卡片）、图片上传压缩和水印、首页轮播图、广告位、热门文章、文章采集、WordPress/Typecho 一键导入、博客备份、黑夜模式……所有文章都是公开免费的，没有付费和会员功能。

想要游客付费阅读单篇文章，或者更进一步的全站会员、用户中心，看文末「三个版本有什么不同」。

---

## 开始之前

你需要两个免费账号：
- **Cloudflare**：https://dash.cloudflare.com/sign-up
- **GitHub**：https://github.com/signup

整个过程大约 **10 个步骤**，花不了多久。

---

## 第 1 步：Fork 这个仓库

1. 打开 **https://github.com/xqdjwz/xqblog-free**
2. 右上角点 **Fork**（叉子图标）
3. 选你自己的账号，**不要**去掉「Copy the main branch only」前的勾
4. 点 **Create fork**

几秒后，你自己的账号下就有了一份一模一样的代码，地址类似 `github.com/你的用户名/xqblog-free`。以后你改的、原作者更新的，都互不影响。

> 想设成私有：Fork 完成后，去 Settings → General → Danger Zone → Change visibility。公开仓库别人也能看代码，但看不到你的数据和密钥。

---

## 第 2 步：Cloudflare 准备工作

登录 https://dash.cloudflare.com：

1. 左侧 **Workers 和 Pages**：第一次进入会让你设置一个 `workers.dev` 子域名（比如 `xiaoming`），随便起，以后网站地址就是 `xxx.xiaoming.workers.dev`
2. 左侧 **R2 对象存储**：点开通（需要绑卡验证身份，**免费额度内不扣费**，用来存文章图片）

---

## 第 3 步：拿到 Account ID 和 API 令牌

**Account ID**：在「Workers 和 Pages」页面右侧，点旁边的复制按钮，存到记事本。

**API 令牌**：
1. 打开 https://dash.cloudflare.com/profile/api-tokens → **创建令牌**
2. 模板选 **编辑 Cloudflare Workers** → 使用模板
3. 权限里 **+ 添加更多**，加上：`帐户 → D1 → 编辑`、`帐户 → Workers R2 存储 → 编辑`
4. 帐户资源选你的账号，区域资源选 **所有区域**
5. 继续 → 创建令牌，**复制保存**（只显示一次）

---

## 第 4 步：编两个密钥

自己编两串随机字符，存到记事本（可以用 https://www.uuidgenerator.net/ 生成一串再去掉横线）：

| 名称 | 要求 | 作用 |
|---|---|---|
| `MASTER_KEY` | 至少 32 位 | 加密后台的敏感设置，**定好就别再改** |
| `SETUP_TOKEN` | 至少 16 位 | 第一次创建管理员要用的口令 |

---

## 第 5 步：在你 Fork 的仓库里填密钥

1. 打开你 Fork 出来的仓库 → **Settings → Secrets and variables → Actions**
2. 点 **New repository secret**，依次添加 4 个（名字必须完全一样，大写）：

| Name | 值 |
|---|---|
| `CLOUDFLARE_API_TOKEN` | 第 3 步的令牌 |
| `CLOUDFLARE_ACCOUNT_ID` | 第 3 步的 Account ID |
| `MASTER_KEY` | 第 4 步 |
| `SETUP_TOKEN` | 第 4 步 |

---

## 第 6 步：打开自动部署开关

Fork 出来的仓库默认不会自动跑 Actions。打开仓库上方 **Actions** 标签页，如果看到提示「Workflows aren't being run on this forked repository」，点绿色按钮 **I understand my workflows, go ahead and enable them**。

---

## 第 7 步：触发部署

左侧点 **部署到 Cloudflare** → 右上角 **Run workflow** → 再点一次绿色的 **Run workflow**。

等 1～3 分钟，刷新页面看到 **绿色 ✓** 就成功了。
- 它会自动创建数据库和图片存储、建好表、部署网站
- 红色 ✗：点进去展开报错的那一步，看中文提示；改好后再 **Run workflow** 一次

---

## 第 8 步：找到网站地址

Cloudflare 后台 → **Workers 和 Pages** → 点你的 Worker → 页面上的 **访问** 链接，或者直接拼：
`https://xqblog-free.你的子域名.workers.dev`（Worker 名字以 Fork 出来的仓库里 `wrangler.toml` 为准）

---

## 第 9 步：创建管理员

1. 浏览器打开 `你的网站地址/setup`
2. 填入第 4 步的 **SETUP_TOKEN**，设置管理员用户名和密码（至少 10 位）
3. 页面会显示一个**随机后台地址**，长这样：`你的网站地址/m-xxxxxxxxxxxx/login`

> ⚠️ **这个地址只显示一次，马上存到浏览器书签！** 为了安全，后台不在 `/admin`，别人猜不到。

---

## 第 10 步：后台基础设置

登录后台，依次填：
1. **站点配置 → 站点基本**：站点名称、描述、头像、网站地址（填第 8 步的网址）、联系方式
2. **存储配置**：默认用 R2，点「测试上传」确认能用
3. **分类管理** → 建几个分类；**写新文章** → 发一篇试试
4. **页面管理**：改「关于我们」「隐私政策」这些

搞定，你的博客上线了 🎉

---

## 以后怎么更新

- **跟着原作者更新**：你仓库页面上方有 **Sync fork** 按钮，点一下同步最新代码，会自动触发重新部署
- **自己改代码**：在 GitHub 网页上直接改文件，或者本地改好后 `Upload files` 上传，保存后自动部署
- **遇到报错**：看 Actions 页面红色步骤的中文提示；数据库、设置都不会因为更新代码而丢失

---

## 三个版本有什么不同

| | 免费版（本教程） | 付费版 | Pro 版 |
|---|---|---|---|
| 写文章、分类、搜索、采集、导入、备份 | ✅ | ✅ | ✅ |
| 游客单篇付费阅读 / 下载（不用注册） | ❌ | ✅ | ✅ |
| 支付宝 / 易支付 / USDT / HashPay / 收款码 | ❌ | ✅ | ✅ |
| 全站会员套餐（月卡 / 年卡 / 永久） | ❌ | ❌ | ✅ |
| 用户注册登录、个人中心 | ❌ | ❌ | ✅ |
| 邮箱验证码、人机验证、推广返利 | ❌ | ❌ | ✅ |

三个版本代码结构相同，数据库表也兼容，**升级时数据不会丢**。

**想升级到付费版或 Pro 版，联系作者：微信 quanqiu09 · QQ群 861661915 / 237644861**

---

## 常见问题

| 现象 | 解决 |
|---|---|
| Actions 页面提示要手动启用 workflow | 第 6 步，Fork 的仓库首次要手动允许 |
| `MASTER_KEY 至少要 32 位` | Secrets 里更新 `MASTER_KEY`，换更长的 |
| `创建数据库失败` / `Authentication error` | 令牌权限不够，检查有没有勾 D1 编辑；或令牌本身填错了 |
| `还没开通 R2` | 回 Cloudflare 后台开通 R2，再 Run workflow 一次 |
| 打开 `/setup` 提示令牌无效 | 和 Secrets 里的 `SETUP_TOKEN` 不一致，注意别多打空格 |
| `/setup` 显示 404 | 管理员已创建过，用后台地址登录 |
| 忘记后台地址 / 密码 | Cloudflare 后台 → D1 数据库 → 控制台，执行 `SELECT value FROM settings WHERE key='admin_path';` 查地址；或下载仓库里的 `reset-password.mjs` 说明重置 |

费用：Cloudflare 免费额度（每天 10 万次访问、R2 每月 10GB）个人博客完全够用；GitHub 私有/公开仓库的 Actions 每月 2000 分钟免费。

---

喜欢这个项目的话，欢迎到 [xqdjwz/xqblog-free](https://github.com/xqdjwz/xqblog-free) 点个 ⭐，也欢迎提 Issue 或 PR。
升级到付费版 / Pro 版，或有定制需求，联系作者：**微信 quanqiu09 · QQ群 861661915 / 237644861**
