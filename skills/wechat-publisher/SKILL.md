---
name: wechat-publisher
version: 1.0.0
description: >
  微信公众号文章自动化发布技能。
  当用户提到以下任意场景时触发：
  - 发布/推送文章到公众号
  - 公众号草稿箱
  - 写公众号文章
  - 自动发布内容
  - 工程人的智库 公众号
  - 批量发布文章
  - 公众号排版
  - 微信公众号 API
  - wx_server / 发布系统
author: 工程人的智库
---

# 微信公众号自动化发布 SKILL

## 能力概览

本技能提供完整的微信公众号文章自动化发布能力：

- ✅ Markdown 转微信格式 HTML（适配移动端排版）
- ✅ 封面图自动生成（Pillow，900×500，蓝底白字）
- ✅ 通过微信公众号 API 提交草稿箱
- ✅ 云服务器 Web 管理界面（多端访问）
- ✅ 批量发布支持
- ✅ 发布状态日志记录

---

## 账号配置

> ⚠️ 敏感信息请勿提交到公开仓库，请在本地 `.env` 文件或环境变量中配置。

| 参数 | 值 |
|------|----|
| 公众号名称 | 工程人的智库 |
| AppID | `YOUR_APPID` |
| AppSecret | `YOUR_APP_SECRET` |
| IP白名单 | 云服务器固定IP（需在微信公众平台配置） |

**微信公众平台**：https://mp.weixin.qq.com

### 配置方式

在 `wx_server.py` 同级目录创建 `.env` 文件：

```env
WX_APP_ID=你的AppID
WX_APP_SECRET=你的AppSecret
```

或直接在 `wx_server.py` 顶部修改：

```python
APP_ID = "你的AppID"
APP_SECRET = "你的AppSecret"
```

---

## 云服务器部署信息

| 项目 | 值 |
|------|----|
| 操作系统 | Windows Server（推荐）/ Linux |
| 服务端口 | `8899` |
| 管理界面 | `http://你的服务器IP:8899` |
| 主程序 | `wx_server.py` |
| 启动脚本 | `deploy_to_server.bat`（Windows） |
| 文章目录 | `articles/`（与 wx_server.py 同级） |
| 发布日志 | `publish_log.json` |

---

## 快速部署步骤

### 1. 上传文件

将以下文件上传到云服务器同一目录：

```
wx_server.py
deploy_to_server.bat
articles/（文章目录，可为空）
```

### 2. 安装依赖

```cmd
pip install Pillow
```

### 3. 配置账号

修改 `wx_server.py` 顶部的 `APP_ID` 和 `APP_SECRET`。

### 4. 开放端口

- 腾讯云安全组：入站规则 → TCP 8899，来源 `0.0.0.0/0`
- Windows 防火墙：入站规则 → 新建 → TCP 8899

### 5. 启动服务

双击 `deploy_to_server.bat`，或：

```cmd
python wx_server.py
```

### 6. 访问管理界面

浏览器打开：`http://你的服务器IP:8899`

---

## 文章格式规范

文章使用 Markdown 格式，支持以下规范：

### Frontmatter（可选）
```markdown
---
title: 文章标题
---
```

### 支持的 Markdown 元素

| 元素 | 写法 | 微信效果 |
|------|------|---------|
| 一级标题 | `# 标题` | 自动忽略（用 frontmatter title） |
| 二级标题 | `## 标题` | 绿色下划线大标题 |
| 三级标题 | `### 标题` | 绿色左边框小标题 |
| 加粗 | `**文字**` | 深色加粗 |
| 引用 | `> 文字` | 绿色左边框卡片 |
| 无序列表 | `- 项目` | 绿色圆点 |
| 有序列表 | `1. 项目` | 数字列表 |
| 表格 | 标准 Markdown 表格 | 带边框表格 |
| 代码块 | ` ```代码``` ` | 灰底代码框 |
| 分割线 | `---` | 渐变绿色分割线 |

---

## API 接口说明

Web 服务提供以下 REST 接口：

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/` | 管理界面首页 |
| GET | `/api/articles` | 获取文章列表和发布日志 |
| POST | `/api/upload` | 上传新文章（JSON: title, content） |
| POST | `/api/publish` | 发布单篇（JSON: file） |
| POST | `/api/publish_all` | 批量发布所有未发布文章 |
| POST | `/api/batch_upload` | 批量上传 .md 文件（multipart） |

---

## 踩坑经验

- **IP白名单**：本地IP动态变化，必须用云服务器固定IP调用微信API。白名单只需配置云服务器IP一个即可。
- **封面图接口**：用 `media/upload?type=thumb` 上传，返回字段是 `thumb_media_id`，不是 `media_id`，两者不可混用。
- **草稿接口**：`draft/add` 需要 `thumb_media_id`，不接受永久素材的 `media_id`。
- **Windows字体路径**：Windows下Pillow使用 `C:\Windows\Fonts\msyh.ttc`（微软雅黑）。
- **端口开放**：腾讯云安全组和Windows防火墙是两层，都要开放8899端口。
- **字符编码**：所有文件和API请求均使用UTF-8编码，Windows下注意 `chcp 65001`。

---

## 新增文章工作流（AI辅助）

当用户要求发布新文章时，按以下流程操作：

### Step 1 - 确认主题
询问或推断文章主题、目标读者、核心内容要点。

### Step 2 - 生成文章
按以下模板生成高质量 Markdown 文章：

```markdown
---
title: [文章标题]
---

[引言：2-3句话点出读者痛点或文章价值]

## [第一个核心观点/方法]

[具体内容，200-400字]

### [子要点一]
[具体说明，配合实例]

### [子要点二]
[具体说明，配合实例]

## [第二个核心观点/方法]

[具体内容]

## [总结/行动建议]

[2-3条可操作的建议]

---

*[互动话术：引导读者留言/转发]*
```

### Step 3 - 保存文章
将文章保存到 `articles/` 目录，文件名格式：`NNN_文章标题缩写.md`

### Step 4 - 发布
通过以下任一方式发布：
- 访问 `http://你的服务器IP:8899` 通过Web界面发布
- 将文件传至云服务器后运行 `python wx_server.py`

---

## 计划中的功能（待开发）

- [ ] 接入 IMA 知识库，AI 自动生成文章内容
- [ ] 定时自动发布（每天9点/12点/18点）
- [ ] 公众号数据统计（阅读量、转发量）
- [ ] 多公众号账号支持
- [ ] 文章预览功能（发布前查看渲染效果）
