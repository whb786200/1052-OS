# 多平台开源触点评估

评估时间：2026-07-15。

## 结论

| 项目 | 适合位置 | 许可证 | 当前决定 |
| --- | --- | --- | --- |
| unclecode/Crawl4AI 0.9.1 | 公开榜单、文章和链接发现 | Apache-2.0 | 已建立本机公开网页雷达运行器 |
| xpzouying/xiaohongshu-mcp | 小红书搜索、详情、评论和子评论 | 仓库未声明 | 只登记为待审核，只允许未来的只读工具白名单 |
| Panniantong/Agent-Reach | 多平台公开内容读取和后端路由 | MIT | 仅允许 safe/dry-run 评估，登录态平台逐个启用 |
| mvanhorn/last30days-skill | 近30天趋势、热度和跨平台观点综合 | MIT | 作为分析层候选，不直接写入评论证据库 |

## 小红书 MCP

可用只读工具：

- `check_login_status`
- `search_feeds`
- `get_feed_detail`

禁止系统自动调用：

- `publish_content`
- `publish_with_video`
- `post_comment_to_feed`
- `reply_comment_in_feed`
- `like_feed`
- `favorite_feed`
- `delete_cookies`

原因：同一 MCP 服务同时拥有读取和账号写权限，且默认本机 HTTP 服务没有形成我们的访问控制与审计边界。正式接入前需要增加只读代理、工具 allowlist、操作者身份、调用审计和速率限制。仓库当前没有 LICENSE 文件或 GitHub 许可证声明，商业使用必须先获得明确授权。

## Agent-Reach

可优先评估的零配置公开源：

- 公开网页/Jina Reader
- GitHub 公共仓库
- YouTube 字幕与搜索
- B站公开搜索与详情
- Hacker News 等公开讨论源

登录态平台不自动配置。若以后启用，只能执行：

```text
agent-reach install --env=auto --dry-run
agent-reach install --env=auto --safe
```

不得让安装器自动导出浏览器 Cookie、修改全局 MCP 配置或启用平台账号，除非操作者明确批准具体平台和专用账号。

## last30days

它的价值在分析层，而不是采集器层：

1. 按最近 30 天筛选信息。
2. 使用点赞、评论、播放、投票等互动指标排序。
3. 跨 Reddit、X、YouTube、HN、GitHub、网页等来源聚类。
4. 输出版本化 JSON，适合进入趋势雷达和群体观点分析。

接入时只接收它的结构化 JSON，不把简报中的二次概括当作原始评论。每条关键结论仍需回指原始 URL、平台、作者、时间和互动指标。

## 系统分层

```text
Crawl4AI / Firecrawl / Agent-Reach
        -> 公开候选与热点发现

MediaCrawler / 八爪鱼 / 只读小红书 MCP
        -> 授权评论与回复采集

last30days / WHB 分析引擎
        -> 趋势、画像、需求量、急迫度和预算线索综合
```

任何线路都不得绕过登录、验证码、风控、签名、访问限制或平台速率限制。
