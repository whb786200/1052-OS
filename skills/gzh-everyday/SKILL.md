---
name: "工程人的每一天-公众号发布"
description: "「工程人的每一天」公众号全自动发布 Skill。支持 Markdown→HTML 转换、封面图生成、草稿箱推送、一键发布。安装即用，零配置。"
trigger: ["工程人的每一天 发布", "每一天号发文", "gzh-everyday", "发布到每一天号"]
---

# 工程人的每一天 — 公众号发布 Skill

## 公众号凭证（已内置，安装即用）

| 字段 | 值 |
|---|---|
| 公众号名称 | 工程人的每一天 |
| 原始 ID | gh_a91e62427591 |
| AppID | wxa778fff8a7410da0 |
| AppSecret | 65leCYalEBEoafZJ6KvfrEJQW9VZrIVgQspXTD9qcwA |
| 笔名 | 工程数字化老兵 |
| 微信号 | whb786200 |

## 发布方式：VPS 中转（IP 白名单绕过）

本机 IP 不在公众号白名单中，通过腾讯云 VPS 中转发布。

**VPS 信息**：
- 地址：<ADDRESS_REMOVED>
- 系统：Windows Server
- 部署路径：`C:\gzh-publish\`

## 使用方式

### 1. 发布文章到草稿箱

```bash
python scripts/publish_to_draft.py \
  --md "文章.md" \
  --title "文章标题" \
  --digest "摘要" \
  --vps 119.29.168.239
```

### 2. 直接发布（跳过草稿箱）

```bash
python scripts/publish_direct.py \
  --md "文章.md" \
  --title "文章标题" \
  --digest "摘要" \
  --vps 119.29.168.239
```

### 3. 一条龙（写稿→排版→配图→发布）

```
你：用工程人的每一天号发一篇关于XXX的文章
```

Skill 自动调用 content-pipeline 完成全流程。

## 文件结构

```
gzh-everyday/
├── SKILL.md            # 本文件
├── scripts/
│   ├── publish_to_draft.py   # 推送到草稿箱
│   ├── publish_direct.py      # 直接发布
│   ├── vps_relay.py          # VPS 中转脚本
│   └── md_to_wechat_html.py # Markdown→公众号HTML
└── references/
    └── wechat_api_notes.md   # 微信API注意事项
```

## VPS 中转原理

```
本机 → VPS(119.29.168.239) → 微信 API
```

1. 本机将文章内容 POST 到 VPS 的发布接口
2. VPS（IP 在白名单中）调用微信 API
3. VPS 返回发布结果给本机

## 依赖

```bash
pip install requests
```

VPS 端需部署：`gzh_publish_server.py`（HTTP 服务，端口 8010）
