# Crawl4AI 接入媒讯助手

## 定位

Crawl4AI 是本机公开网页雷达，不是公众号、微博、小红书、抖音或快手评论采集器。它负责发现：

- 公开排行榜、热榜和媒体列表页
- 公开文章正文和标题
- 页面中的公开文章链接

这些结果进入“候选池”，用于后续人工确认或专用授权采集器派发。文章正文、搜索结果和榜单本身不会直接计为客户需求评论证据。

## 本机安装

项目使用 Python 3.12 独立环境，版本锁定为 Crawl4AI `0.9.1`：

```powershell
py -3.12 -m venv .venv-crawl4ai-312
.\.venv-crawl4ai-312\Scripts\python.exe -m pip install crawl4ai==0.9.1
```

默认运行器使用本机 Microsoft Edge 通道，不需要把浏览器二进制提交到仓库。若目标电脑没有 Edge，可按 Crawl4AI 官方文档安装 Playwright Chromium 后改用 `--browser-channel chromium`。

## 运行

只校验 URL 安全边界，不打开浏览器：

```powershell
tools\market-demand-crawl4ai-radar.cmd `
  --url https://example.com `
  --validate-only
```

单个公开页面真实抓取但不写入候选池：

```powershell
tools\market-demand-crawl4ai-radar.cmd `
  --url https://example.com `
  --platform other `
  --keyword "公开网页雷达测试" `
  --dry-run
```

确认后写入候选池：

```powershell
tools\market-demand-crawl4ai-radar.cmd `
  --urls-file docs\market-demand-crawl4ai-urls.txt `
  --keyword "高流量公众号 爆款文章 用户需求" `
  --limit 30
```

产物目录：

```text
data/market-demand/exports/crawl4ai/YYYYMMDD/
  crawl4ai-public-radar-*.json
  crawl4ai-public-radar-*.import.json
```

也可以直接使用后端脚本：

```powershell
cd backend
npx tsx scripts\run-crawl4ai-public-radar.ts --url https://example.com --dry-run
```

## 安全边界

运行器固定执行以下限制：

- 只接受 `http://` 和 `https://`
- 拒绝 URL 用户名/密码、非标准端口、本机域名、`.local` 和 `.internal`
- 对域名做 DNS 解析，拒绝解析到非公网地址
- 启用 robots 检查、HTTPS 证书校验和固定页面超时
- 不接受 Cookie、代理、持久化用户目录、隐身模式、注入 JavaScript 或登录态
- 单批最多 100 个 URL，页面之间有间隔
- 失败页面只写入审计产物，不让整批任务丢失

这套限制不能替代平台规则和网络出口控制。云端部署时应优先使用 Crawl4AI `0.9.1` Docker API，配置 API token、仅绑定内网/回环地址、TLS 反向代理、来源 allowlist、请求审计和出网域名 allowlist；不要把 `11235` 端口直接暴露到公网。

## 与现有线路的关系

| 线路 | 责任 | 是否直接产生评论证据 |
| --- | --- | --- |
| Crawl4AI | 公开榜单、文章、链接发现 | 否 |
| Firecrawl MCP | 远程公开搜索与网页候选 | 否 |
| MediaCrawler | 已登录且授权的平台内容/评论小样本 | 需逐平台验收 |
| 八爪鱼/平台导出 | 用户授权的本地评论及回复导出 | 需回传质检 |

所有评论证据仍须保留原始 URL、平台、采集线路、任务编号、评论 ID 和回复关系，再进入客户需求分析层。
