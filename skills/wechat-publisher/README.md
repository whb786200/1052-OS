# wechat-publisher

微信公众号文章自动化发布技能（WorkBuddy / Claude Code Skill）

## 功能介绍

- 📝 Markdown 文章一键发布到微信公众号草稿箱
- 🖼️ 封面图自动生成（900×500 蓝底白字，无需 PS）
- 🌐 云服务器 Web 管理界面，PC / 手机均可操作
- 📦 批量发布支持
- 📋 发布日志记录

## 文件说明

| 文件 | 说明 |
|------|------|
| `SKILL.md` | WorkBuddy Skill 配置文件（触发词 + 工作流） |
| `wx_server.py` | Web 服务主程序（Python，单文件，无框架依赖） |
| `deploy_to_server.bat` | Windows 云服务器一键启动脚本 |

## 快速开始

### 1. 安装依赖

```cmd
pip install Pillow
```

### 2. 配置账号

打开 `wx_server.py`，修改顶部配置：

```python
APP_ID = "你的微信公众号AppID"
APP_SECRET = "你的微信公众号AppSecret"
```

> ⚠️ 请勿将真实密钥提交到公开仓库

### 3. 启动服务

```cmd
python wx_server.py
```

或双击 `deploy_to_server.bat`

### 4. 访问管理界面

浏览器打开：`http://你的服务器IP:8899`

## 云服务器部署

详见 `SKILL.md` 中的"快速部署步骤"章节。

需要在云服务器上开放 **TCP 8899** 端口（安全组 + Windows防火墙各开一次）。

## 踩坑记录

- IP白名单必须用云服务器固定IP，本地IP会动态变化
- 封面上传接口返回 `thumb_media_id`，不是 `media_id`
- Windows 服务器字体路径：`C:\Windows\Fonts\msyh.ttc`
- 腾讯云安全组和Windows防火墙是两层，需都开放端口

## License

MIT
