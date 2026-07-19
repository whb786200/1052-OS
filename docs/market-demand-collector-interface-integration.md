# 市场需求雷达接口接入方案

更新时间：2026-07-14

运行报告与机器可读矩阵已生成到：

- `data/market-demand/reports/market-demand-collector-interface-integration-20260714.md`
- `data/market-demand/reports/market-demand-collector-interface-integration-20260714.json`

注意：`data/` 被 `.gitignore` 忽略，因此本文件保留可提交的核心接入方案。

## 核心判断

榜单、热榜、Firecrawl、搜索接口只能帮助找到高流量种子；客户需求证据必须来自真实评论及回复链，并能追溯到原始 URL、采集任务和原始记录。

不能绕过登录、验证码、风控、签名、付费权限或访问控制。官方 API 只能用于自有账号、授权账号或已申请 scope 的场景，不能替代任意热门内容评论采集。

## 优先级

1. P0：MediaCrawler 作为微博、小红书、抖音、快手的主采集路线，复用已授权浏览器 CDP 登录态。
2. P0：微信公众号批量下载工具继续作为公众号文章评论路线，只接收正常授权下载的评论及回复文件。
3. P1：八爪鱼/Octoparse 作为可视化采集触点，每个平台一个任务模板，导出后进入 `collector-return-inbox`。
4. P1：Firecrawl MCP 只用于公开榜单、公开网页、搜索结果、文章正文和种子发现。
5. P2：官方开放平台 API 只接自有/授权账号评论能力。
6. P2：Apify、TikHub、JustOneAPI 等第三方 API 只能在条款、费用、授权、数据来源审查通过后补充。

## 路线矩阵

| 路线 | 能做什么 | 评论/回复能力 | 适合阶段 | 风险边界 | 优先级 |
| --- | --- | --- | --- | --- | --- |
| MediaCrawler | 微博、小红书、抖音、快手、B站、知乎等内容与评论采集 | 支持多平台评论；回复能力按平台验证 | 主采集 | 必须正常登录、正常可见、遵守频率 | P0 |
| 公众号批量下载工具 | 公众号文章精选留言和回复导出 | 支持已下载文章的留言/回复 | 公众号线 | 不自动绕过微信限制 | P0 |
| 八爪鱼/Octoparse | 可视化网页采集任务和 API 导出 | 取决于页面可见性和模板 | 低代码补线 | 不处理验证码/风控绕过 | P1 |
| Firecrawl MCP | 搜索、抓取公开网页、map/crawl、结构化抽取 | 不适合登录态社交评论 | 种子发现 | 不能绕过登录墙或动态接口权限 | P1 |
| 官方开放平台 API | 自有/授权账号的数据读取或管理 | 抖音/公众号有评论相关接口；其他平台受限 | 授权账号线 | scope、账号授权、应用审核限制明显 | P2 |
| 第三方数据 API | 现成平台 Actor/API | 部分支持评论/回复 | 合规补充 | 非官方，需审查条款与来源 | P2 |

## 平台建议

| 平台 | 推荐主路线 | 官方 API 判断 | 评论证据要求 | 下一步 |
| --- | --- | --- | --- | --- |
| 微信公众号 | 公众号批量下载工具 | 官方留言管理接口只适合自有/授权公众号 | 文章 URL、页码断点、评论、回复、原始文件 | 继续现有断点下载和导入流程 |
| 微博 | MediaCrawler | 开放平台评论接口权限受限，不当主路线 | 热搜/热帖评论，回复需保留父评论关系 | CDP 登录确认后跑热搜 seed |
| 小红书 | MediaCrawler，八爪鱼补充 | 未确认通用笔记评论官方 API | noteUrl、commentId、replyTo/subComment | CDP 登录确认后跑笔记 seed |
| 抖音 | MediaCrawler，授权视频可试官方 API | 评论列表需 `item.comment` scope 和用户授权 | videoUrl/awemeId、commentId、reply count/reply chain | 全网爆款走 MediaCrawler，自有视频走官方 API |
| 快手 | MediaCrawler，八爪鱼补充 | 未确认通用评论列表官方 API | videoUrl、commentId、replyTo | CDP 登录确认后跑视频 seed |
| B站 | 现有脚本或 MediaCrawler 辅助 | 本轮未确认官方通用评论接口 | 作为跨平台补充证据 | 遇到 banned 降频或暂停 |
| 知乎 | MediaCrawler 或合规数据路线 | 公开信息偏搜索、热榜、问答 | 作为高意图问答/评论补充 | 搜索/热榜只当 seed |

## 统一证据字段

所有路线最终必须归一到同一合同：

```json
{
  "platform": "weibo",
  "collector": "mediacrawler",
  "collectorVendor": "self_hosted",
  "collectorRunId": "20260714-weibo-01-001",
  "seedId": "weibo-01",
  "rankingSource": "weibo_hot_search",
  "rank": 1,
  "sourceTitle": "original post title",
  "sourceUrl": "https://...",
  "contentId": "post/note/video/article id",
  "commentId": "comment id",
  "replyTo": "parent comment id or empty",
  "depth": 0,
  "authorName": "visible display name",
  "authorIdHash": "hash or empty",
  "text": "comment or reply text",
  "likeCount": 0,
  "replyCount": 0,
  "createdAt": "source timestamp",
  "collectedAt": "2026-07-14T00:00:00+08:00",
  "rawRecordRef": "raw/collector/run/file#line",
  "visibility": "public_or_authorized_visible",
  "termsClass": "official_authorized | self_hosted_visible | visual_export | third_party"
}
```

硬规则：

- 没有 `text` 的行不入库。
- 没有 `sourceUrl/postUrl/noteUrl/videoUrl/articleUrl` 的行不入库。
- 回复行没有 `replyTo` 或等价父评论关系，不计入“回复证据”。
- 榜单、搜索结果、文章正文、阅读量、点赞数不算评论证据。
- 登录页、验证码页、错误页、空模板、工具日志不入库。

## 接入任务

1. 新增 `collector_interface_registry`：读取 JSON 矩阵，决定每个平台优先走哪条路线。
2. 新增 `mediacrawler_adapter`：把 MediaCrawler 输出转换为统一证据合同。
3. 新增 `octoparse_adapter`：从八爪鱼 OpenAPI 或导出文件读取结果并转换。
4. 新增 `firecrawl_seed_discovery`：只写候选池，不直接写证据库。
5. 新增 `third_party_vendor_adapter`：先支持 Apify Dataset 导出，默认关闭，需显式配置 token 和合规确认。
6. 更新审计：把 `termsClass`、`collectorVendor`、`rawRecordRef` 纳入报告。

## 当前执行顺序

用户在 CDP 浏览器完成正常登录后执行：

```bat
cd /d D:\1052-OS
tools\market-demand-confirm-platform-logins.cmd all
tools\market-demand-after-login-safe-collect.cmd
```

如果仍缺平台，按顺序补：微博 MediaCrawler、小红书 MediaCrawler/八爪鱼、抖音 MediaCrawler/官方授权 API、快手 MediaCrawler/八爪鱼。

## 参考来源

- MediaCrawler：https://github.com/NanmiCoder/MediaCrawler
- MediaCrawler 文档：https://nanmicoder.github.io/MediaCrawler/
- 抖音开放平台评论列表：https://open.douyin.com/platform/resource/docs/openapi/interaction-management/comment-management-user/comment-list
- 微信公众号留言管理接口：https://developers.weixin.qq.com/doc/offiaccount/Comments_management/Image_Comments_Management_Interface.html
- fastwego 公众号 comment SDK：https://pkg.go.dev/github.com/fastwego/offiaccount/apis/comment
- 小红书开放平台文档镜像：https://xiaohongshu.apifox.cn/
- 快手开放平台文档镜像：https://kuaishou.apifox.cn/
- 哔哩哔哩开放平台：https://openhome.bilibili.com/doc
- Firecrawl MCP：https://docs.firecrawl.dev/use-cases/developers-mcp
- Octoparse OpenAPI：https://www.octoparse.com/docs/en/api-reference
- Apify Douyin Comments Scraper：https://apify.com/zen-studio/douyin-comments-scraper
- Apify Xiaohongshu Comments Scraper：https://apify.com/ethereal_wool/xiaohongshu-comments-scraper
- Apify Kuaishou comments example：https://apify.com/socialdatax/socialdatax-kuaishou-data-api/examples/kuaishou-video-comments
- Apify Zhihu Question Answers Scraper：https://apify.com/ethereal_wool/zhihu-question-answers-scraper
