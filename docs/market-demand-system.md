# 市场客户需求分析系统

## 目标

第一版把“榜单雷达 + 媒体雷达 + 采集断点 + 评论导入 + 统计分析 + 客户画像 + 研发机会”跑通。采集策略不局限于工程 AI、CAD AI 等垂直关键词，优先从全网高流量公众号、爆款公众号文章、微博热搜/热榜/热帖及其相关文章开始，再提取公开可见评论和回复，形成客户需求样本。

## 本地流程

1. 先从新榜、清博指数、西瓜数据、微博热搜/热榜等榜单源筛选高流量账号、热门账号、爆款文章和热帖。
2. 将榜单账号、爆文链接、热帖链接、相关文章链接粘贴进 `媒体雷达` 候选池，每行一个“标题 + 网址”。
3. 在 `候选池` 中逐条确认，只有点击“加入来源池”的候选才会进入正式追踪来源，来源池最多 100 个。
4. 选择公众号文章来源并登记下载任务，起始页默认使用该来源上次断点页。
5. 运行辅助脚本启动本地下载器：

```powershell
.\scripts\start_wechat_demand_download.ps1 -Url "https://mp.weixin.qq.com/..." -SourceId "<来源ID>" -StartPage 1
```

6. 把剪贴板链接发到微信文件传输助手，在微信中点击链接。
7. 工具提示密钥获取成功后开始批量下载，只勾选“评论及回复”。
8. 如果工具卡住，在 `下载断点` 里记录当前页，下次从该页继续。
9. 将下载结果导出为 CSV / TSV / JSON / XLSX / TXT / MD 后，在 `评论导入` 里导入分析。
10. 点击 `生成客户需求报告`，导出 Markdown 报告。

## 媒体雷达

媒体雷达分两层：

- 候选池：搜索或粘贴得到的候选，最多保留 100 条，不参与下载任务。
- 来源池：人工确认后的正式追踪来源，最多 100 个。

公众号采集优先采用“榜单源 -> 爆文链接 -> 相关文章 -> 评论及回复”的路径。微博采集优先采用“热搜/热榜/超话/热门博主 -> 热帖 -> 评论及二级回复”的路径。关键词搜索只作为补充，不作为主采样口径。其他平台搜索会先用通用搜索拼接平台词和“热榜/爆文/评论/需求”词，后续再替换为平台专用开源采集器。

## 榜单驱动采集

榜单入口用于确定“哪里流量最大”，而不是直接推断需求：

- 新榜：公众号榜、平台榜、热文榜，用于发现高流量账号和爆款内容。
- 清博指数：公众号传播力/WCI 榜单，用于确认公众号样本池的权重。
- 西瓜数据：公众号账号分析和热文发现，用于补充账号、文章和投放视角。
- 微博热搜/热榜：用于发现微博最高流量话题、热帖和高互动账号。
- 微信指数：用于观察关键词热度，只作为选题热度参考，不替代评论证据。
- Firecrawl MCP：用于抓取公开榜单页、公开文章页、网页搜索结果和结构化网页线索；不用于绕过平台登录、验证码、风控或访问限制。

建议采集节奏：

1. 每轮先从榜单源选 20-50 个高流量公众号、爆文链接、微博热帖或热门话题。
2. 对每篇爆文/热帖记录标题、链接、榜单来源、榜单名、榜单日期、排名或热度分。
3. 公众号用本地公众号下载工具提取公开精选留言和可见回复；微博用已验证微博采集器提取公开评论和二级回复。
4. 每篇文章/热帖优先保留前 100 条评论/回复；如果工具卡住，记录断点页，下轮继续。
5. 将评论及回复导入系统后再生成报告。文章阅读量、榜单排名和标题只作为权重背景，不单独算作客户需求。

候选加入来源池后，系统会把 `rankingSource`、`rank`、`heatScore`、`publishedAt` 保存到来源。后续导入该来源的评论/回复时，如果文件本身没有榜单字段，评论样本会自动继承来源上的榜单来源、排名和热度。

粘贴候选格式：

```text
标题 https://example.com/article
https://mp.weixin.qq.com/...
微博热帖 https://weibo.com/...
微博热搜 | 1 | 1280万 | 热搜标题 https://weibo.com/...
新榜热文榜 | 3 | 10w+ | 爆文标题 https://mp.weixin.qq.com/...
```

结构化粘贴时推荐使用：

```text
榜单来源 | 排名 | 热度 | 标题 + 网址
榜单来源 | 排名 | 热度 | 日期 | 标题 + 网址
```

批量候选导入可使用模板：

```text
docs/market-demand-ranking-candidates-template.csv
```

导入命令：

```powershell
cd D:\1052-OS\backend
npx tsx scripts/import-market-ranking-candidates.ts --file ..\docs\market-demand-ranking-candidates-template.csv --platform weibo --keyword 热榜采样 --dry-run
npx tsx scripts/import-market-ranking-candidates.ts --file <榜单候选.csv> --platform weibo --keyword 热榜采样
```

微博热搜可直接导入候选池：

```powershell
cd D:\1052-OS\backend
npx tsx scripts/import-weibo-hot-candidates.ts --limit 20 --dry-run
npx tsx scripts/import-weibo-hot-candidates.ts --limit 20
```

导入后可把高流量候选批量确认到来源池：

```powershell
cd D:\1052-OS\backend
npx tsx scripts/promote-market-candidates.ts --platform weibo --limit 20 --dry-run
npx tsx scripts/promote-market-candidates.ts --platform weibo --limit 20
```

B 站可用公开热门视频和评论接口补充跨平台样本：

```powershell
cd D:\1052-OS\backend
npx tsx scripts/import-bilibili-popular-comments.ts --videos 5 --comments 12 --dry-run
npx tsx scripts/import-bilibili-popular-comments.ts --videos 5 --comments 12
```

如果只想补“有效需求证据”，使用定向评论扫描；它会筛选提问、购买、求推荐、功能诉求、价格、质量、服务和安全顾虑类评论：

```powershell
cd D:\1052-OS\backend
npx tsx scripts/import-bilibili-demand-comments.ts --videos 20 --pages 5 --page-size 20 --target 50 --dry-run
npx tsx scripts/import-bilibili-demand-comments.ts --videos 20 --pages 5 --page-size 20 --target 50
```

高意图搜索模式更适合补“真实客户需求”，会先找测评、避坑、推荐、预算、好用吗等搜索视频，再抓评论/回复：

```powershell
cd D:\1052-OS\backend
npx tsx scripts/import-bilibili-demand-comments.ts --query "手机 推荐 避坑 测评,装修 避坑 预算 推荐,空调 推荐 省电 避坑,AI工具 推荐 好用吗,电脑 配置 推荐 预算,旅游 酒店 避坑 推荐" --videos 3 --pages 3 --page-size 20 --target 50 --threshold 3 --dry-run
npx tsx scripts/import-bilibili-demand-comments.ts --query "手机 推荐 避坑 测评,装修 避坑 预算 推荐,空调 推荐 省电 避坑,AI工具 推荐 好用吗,电脑 配置 推荐 预算,旅游 酒店 避坑 推荐" --videos 3 --pages 3 --page-size 20 --target 50 --threshold 3
```

B 站接口如果返回 `request was banned`，说明触发平台频控；不要绕过风控，稍后重试，或降低 `--videos`、`--pages`、`--page-size`，并保留默认延迟。

微信公众号下载工具 4.6 已下载到本机的 HTML 可先审计再导入。该脚本只读取本地已授权下载的 HTML，不负责绕过微信登录、验证码、风控或访问限制：

```powershell
cd D:\1052-OS\backend
npx tsx scripts/import-wechat-downloader-comments.ts --dry-run
npx tsx scripts/import-wechat-downloader-comments.ts
```

dry-run 会输出扫描 HTML 数、带留言区 HTML 数、真实抽取留言/回复的 HTML 数、一级留言数、回复数、日志里的评论下载失败次数。只有真实 `comment-item` 里的精选留言和回复会进入需求模型；文章正文、标题、阅读量和“精选留言”标题本身不会算作客户需求证据。

Stack Exchange 官方公开 API 可作为开放 Q&A 辅助线路，适合补充“推荐工具、预算、免费替代、自托管、自动化、导入导出工具”等高意图需求。它不是中文社媒热评的替代样本，报告中应标记为 `stackexchange` 平台并作为公开推荐/选型证据使用：

```powershell
cd D:\1052-OS\backend
npx tsx scripts/import-stackexchange-demand.ts --target 60 --per-query-limit 5 --from-date 2024-01-01 --dry-run
npx tsx scripts/import-stackexchange-demand.ts --target 60 --per-query-limit 5 --from-date 2024-01-01
```

如需采集回答作为“回复证据”，可增加 `--include-answers`，但要控制 `--target` 和调用频率，遵守 Stack Exchange API 的公开访问限制。

V2EX 公开 API 可作为中文社区辅助线路，适合补充热门主题下关于 AI 工具、软件/系统选型、费用、流程、效率和自研方案的公开回复。默认端点使用 `https://global.v2ex.co/api`，因为部分网络环境直连 `www.v2ex.com` 可能超时：

```powershell
cd D:\1052-OS\backend
npx tsx scripts/import-v2ex-demand.ts --target 80 --topics 24 --replies 24 --min-intent-score 3 --dry-run
npx tsx scripts/import-v2ex-demand.ts --target 80 --topics 24 --replies 24 --min-intent-score 3
```

该线路会默认排除 `推广` 节点，并要求回复本身包含一定需求意图词。V2EX 样本应标记为 `v2ex` 平台，只能作为中文公开社区补充证据，不能替代微博热帖、公众号爆文、小红书/知乎等高流量平台的评论及回复实采。

知乎公开回答评论可先用公开 `comment_v5` 接口小样本补线；脚本只读取无需登录即可返回的回答评论，遇到回答详情、问题列表 403 或无 `answer_id` 时记录并跳过，不绕过登录、验证码或风控：

```powershell
cd D:\1052-OS\backend
npx tsx scripts/import-zhihu-public-comments.ts --dry-run --limit 80
npx tsx scripts/import-zhihu-public-comments.ts --limit 80
```

导入文件会写入：

```text
data/market-demand/exports/zhihu-raw/
```

微博下载器或授权导出文件可直接导入同一套需求分析：

```powershell
cd D:\1052-OS\backend
npx tsx scripts/import-weibo-comments.ts --file <微博评论导出.csv> --source-name "微博热帖/话题名" --source-url "https://weibo.com/..." --keyword 微博热榜 --dry-run
npx tsx scripts/import-weibo-comments.ts --file <微博评论导出.csv> --source-name "微博热帖/话题名" --source-url "https://weibo.com/..." --keyword 微博热榜
```

支持 CSV / TSV / JSON / XLSX / TXT / MD；常见字段如 `content/text/text_raw/comment/评论内容/回复内容`、`author/nickname/screen_name/昵称`、`title/文章标题/帖子标题`、`url/link/链接` 会自动识别。JSON 中 `user.screen_name` 这类嵌套字段会自动展开。该脚本不负责绕过微博登录、验证码或风控，只接收你从已验证工具或授权渠道导出的公开可见评论/回复。

用户提供的夸克分享可先做只读元数据审计，不下载、不运行、不泄露 token：

```powershell
cd D:\1052-OS\backend
npx tsx scripts/probe-quark-share.ts --url https://pan.quark.cn/s/b1a3b38577c2 --output ..\data\market-demand\reports\quark-share-probe-b1a3b38577c2-20260711.json
```

当前审计结果显示该分享是 `微博无水印图片和视频下载器.exe`，大小 30.4 MB，文件类型为 Windows EXE，偏图片/视频下载，不是已验证的评论及二级回复采集器。接入前必须先做本地沙箱安全审查，并验证是否能导出 `content/replyTo/author/publishedAt/articleUrl` 等评论字段；未验证前不能作为客户需求报告证据来源。

如果已经把微博热榜候选提升为来源池，可先导出采集任务清单，把 `sourceId`、热榜链接、建议导出文件名和导入命令放在一个表里：

```powershell
cd D:\1052-OS\backend
npx tsx scripts/export-market-source-plan.ts --platform weibo --ranking-source 微博热搜 --date 2026-07-11 --limit 40 --format csv --output ..\data\market-demand\exports\weibo-source-plan-20260711.csv
```

当前清单位置：

```text
data/market-demand/exports/weibo-source-plan-20260711.csv
```

如果一次拿到多个导出文件，可以用批量导入清单导入：

```powershell
cd D:\1052-OS\backend
npx tsx scripts/import-market-comment-batch.ts --manifest <批量导入清单.csv> --dry-run
npx tsx scripts/import-market-comment-batch.ts --manifest <批量导入清单.csv>
```

如果导出文件已经按来源清单里的 `recommendedFileName` 命名，或文件名里包含 `sourceId` / `sourceId` 前 8 位，可以直接扫描整个导出文件夹自动匹配来源：

```powershell
cd D:\1052-OS\backend
npx tsx scripts/import-market-comment-folder.ts --folder <微博导出文件夹> --source-plan ..\data\market-demand\exports\weibo-source-plan-20260711.csv --platform weibo --dry-run
npx tsx scripts/import-market-comment-folder.ts --folder <微博导出文件夹> --source-plan ..\data\market-demand\exports\weibo-source-plan-20260711.csv --platform weibo
```

建议把微博下载器/八爪鱼导出的文件放到：

```text
data/market-demand/exports/weibo-raw/
```

小红书、知乎、抖音、快手的授权导出文件分别放到：

```text
data/market-demand/exports/xiaohongshu-raw/
data/market-demand/exports/zhihu-raw/
data/market-demand/exports/douyin-raw/
data/market-demand/exports/kuaishou-raw/
```

这些目录中的 `README` 已写好单平台采集口径、推荐字段和 dry-run 命令。多平台导入时优先使用批量清单，先把示例行替换成真实导出文件：

```text
data/market-demand/exports/social-comment-manifest-template-20260711.csv
```

干跑和正式导入：

```powershell
cd D:\1052-OS\backend
npx tsx scripts/import-market-comment-batch.ts --manifest ..\data\market-demand\exports\social-comment-manifest-template-20260711.csv --dry-run
npx tsx scripts/import-market-comment-batch.ts --manifest ..\data\market-demand\exports\social-comment-manifest-template-20260711.csv
```

多平台 source plan 模板位置：

```text
data/market-demand/exports/weibo-source-plan-20260711.csv
data/market-demand/exports/xiaohongshu-source-plan-20260711.csv
data/market-demand/exports/zhihu-source-plan-20260711.csv
data/market-demand/exports/douyin-source-plan-20260711.csv
data/market-demand/exports/kuaishou-source-plan-20260711.csv
data/market-demand/exports/social-source-plan-20260711.csv
```

开源采集器导出的原始 CSV/JSON/JSONL/TSV 可先归一化为系统标准字段。适用于 MediaCrawler、微博爬虫、小红书 GUI 工具、抖音评论工具等授权导出结果：

在驾驶舱 `评论导入` 面板中也可以直接切换到 `采集器导出` 模式上传原始文件；后端会先归一化，再进入同一套评论分析入库流程。CLI 方式如下：

```powershell
cd D:\1052-OS\backend
npx tsx scripts/normalize-social-collector-export.ts --input <采集器导出.csv|json|jsonl|tsv> --platform xiaohongshu --source-name "小红书求推荐样本" --ranking-source "小红书热榜/搜索" --output ..\data\market-demand\exports\xiaohongshu-raw\<标准化文件名>.csv --dry-run
npx tsx scripts/normalize-social-collector-export.ts --input <采集器导出.csv|json|jsonl|tsv> --platform xiaohongshu --source-name "小红书求推荐样本" --ranking-source "小红书热榜/搜索" --output ..\data\market-demand\exports\xiaohongshu-raw\<标准化文件名>.csv
```

归一化器会输出标准列：

```text
platform,sourceName,rankingSource,rank,heatScore,publishedAt,articleTitle,articleUrl,author,content,replyTo
```

已兼容常见字段：`comment_content`、`content_text`、`nickname`、`nick_name`、`user_nickname`、`create_time`、`comment_time`、`note_id`、`note_url`、`aweme_id`、`mid`、`user_id`、`parent_comment_id`、`root_comment_id`、`sub_comment_count` 等。缺 URL 时会尽量用小红书 `note_id`、抖音 `aweme_id`、快手 `photo_id`、微博 `user_id + mid` 补出可追溯链接。

字段映射样例：

```text
docs/market-demand-collector-export-sample.csv
data/market-demand/exports/collector-normalized-sample-20260711.csv
```

如果已经先在 `媒体雷达 -> 来源池` 建立触点，并把 sourceId 回填到 source plan，则可以按文件夹扫描导入：

```powershell
cd D:\1052-OS\backend
npx tsx scripts/import-market-comment-folder.ts --folder ..\data\market-demand\exports\xiaohongshu-raw --source-plan ..\data\market-demand\exports\xiaohongshu-source-plan-20260711.csv --platform xiaohongshu --dry-run
npx tsx scripts/import-market-comment-folder.ts --folder ..\data\market-demand\exports\zhihu-raw --source-plan ..\data\market-demand\exports\zhihu-source-plan-20260711.csv --platform zhihu --dry-run
npx tsx scripts/import-market-comment-folder.ts --folder ..\data\market-demand\exports\douyin-raw --source-plan ..\data\market-demand\exports\douyin-source-plan-20260711.csv --platform douyin --dry-run
npx tsx scripts/import-market-comment-folder.ts --folder ..\data\market-demand\exports\kuaishou-raw --source-plan ..\data\market-demand\exports\kuaishou-source-plan-20260711.csv --platform kuaishou --dry-run
```

高流量社媒首轮补数顺序：

1. 微博热搜/热榜前 10 个触点，每个触点前 100 条评论及二级回复。
2. 小红书热榜、爆款笔记、求推荐/避坑/预算类笔记，各取 5-10 个触点。
3. 知乎热榜问题、高赞回答评论、求推荐/怎么选/替代方案类问题，各取 5-10 个触点。
4. 抖音、快手先以热榜视频、测评视频、避坑视频、价格讨论视频为主，各取 3-5 个触点。

采集器可以用八爪鱼、MediaCrawler 或平台导出工具，但必须逐平台本地验证字段、频控、失败恢复和断点策略；评论及回复只从公开可见或已授权可访问页面导出，不绕过登录、验证码、风控或访问限制。

导入前先跑高流量社媒导出审计，确认哪些平台已有真实评论文件、哪些文件能匹配来源池或 source plan：

```powershell
cd D:\1052-OS\backend
npx tsx scripts/audit-social-comment-exports.ts --limit 10 --json-output ..\data\market-demand\reports\social-export-audit-20260711.json
```

审计报告会写入：

```text
data/market-demand/reports/social-export-audit-20260711.md
```

如果审计结果显示微博/小红书/知乎/抖音/快手导出文件仍为 0，则不能把当前报告升级为“全网终局结论”。

客户需求报告完成度审计用于最终验收。它会同时检查最新报告、导入时效、样本量、核心高流量平台真实评论信号、授权采集流水线、采集任务清单和 Dashboard 成熟度：

```powershell
cd D:\1052-OS\backend
npx tsx scripts/audit-customer-demand-completion.ts --output ..\data\market-demand\reports\customer-demand-completion-audit-20260711.md --json-output ..\data\market-demand\reports\customer-demand-completion-audit-20260711.json
```

当前审计产物：

```text
data/market-demand/reports/customer-demand-completion-audit-20260711.md
data/market-demand/reports/customer-demand-completion-audit-20260711.json
```

当前结论为 `incomplete`：公众号、B站、知乎、V2EX、Stack Exchange 已有评论/回复证据，但微博、小红书、抖音、快手仍为 0 条原始评论和 0 条有效需求信号；授权采集流水线已扫描 26 个触点但发现 0 个已投递文件；Dashboard 仍为 `80/100 collecting`。

采集投递箱接口会对已放入 `dropFilePath` 的授权导出文件做只读预检：读取 CSV/TSV/JSON/JSONL 等导出内容，复用采集器字段归一化逻辑统计原始行、可用评论行、跳过行、可追踪链接、作者、评论时间和回复关系。预检只返回质量指标，不写 normalized CSV、不导入数据库；只有 `normalizedRows > 0` 且存在可追踪链接时才标记为 `ready`，空文件、无正文、缺链接或解析失败都会进入 `needs-review`。

```powershell
curl http://localhost:10053/api/market-demand/collection-dropbox
```

如果需要给采集人员下发“今天先采哪些触点”的作业包，可以导出优先级清单。清单会合并完成度审计、八爪鱼线路覆盖和投递箱状态，并按微博、小红书、抖音、快手缺口平台轮询排序，避免只采单个平台：

```powershell
cd D:\1052-OS\backend
npx tsx scripts/export-market-demand-collection-workorder.ts --limit 26
```

默认产物：

```text
data/market-demand/reports/market-demand-collection-workorder-20260711.md
data/market-demand/reports/market-demand-collection-workorder-20260711.csv
data/market-demand/reports/market-demand-collection-workorder-20260711.json
```

如果需要给采集人员说明“为什么报告还不能验收、每个平台还差多少真实评论/回复、从哪些榜单入口选题”，可以导出补采作战单。作战单会合并完成度审计、投递箱状态、四个核心缺口平台的目标评论/回复数、榜单入口和验收门槛：

```powershell
cd D:\1052-OS\backend
npx tsx scripts/export-customer-demand-gap-playbook.ts
```

默认输出：

```text
data/market-demand/reports/customer-demand-gap-playbook-20260711.md
data/market-demand/reports/customer-demand-gap-playbook-20260711.json
```

同一能力也有只读 API，便于驾驶舱、飞书或外部采集台读取：

```text
GET /api/market-demand/gap-playbook?limit=8
GET /api/market-demand/gap-playbook/download.md?limit=8
```

Dashboard 的 `优先采集作业` 面板也提供同一份清单的下载入口：

```text
/api/market-demand/collection-workorder/download.csv?limit=30
/api/market-demand/collection-workorder/download.md?limit=30
```

作业卡片支持上传授权导出的评论/回复文件。上传接口只接受当前 `collection-dropbox-manifest.json` 中已经登记的 `dropFilePath`，会把文件保存为推荐路径并立刻刷新只读预检；不会直接导入数据库：

```text
POST /api/market-demand/collection-dropbox/upload
form-data: file, dropFilePath, overwrite=true
```

每个触点都可以下载标准 CSV 模板，模板会预填平台、来源、榜单、排名、热度和触点链接，但不会填任何假评论正文。采集人员可把八爪鱼、MediaCrawler 或平台导出结果映射到这些列后上传：

```text
GET /api/market-demand/collection-dropbox/template.csv?dropFilePath=<已登记投递路径>
```

如果需要一次分发全部 26 个触点，可下载总模板。总模板额外包含 `recommendedFileName`、`dropFilePath`、`targetCommentRows`、`targetReplyRows`，适合做派工表和字段回填表；正式上传时仍建议按单个触点文件投递，避免把不同平台/触点混在一个文件里：

```text
GET /api/market-demand/collection-dropbox/templates.csv
```

如果采集人员直接回填总模板，也可以一键回传。后端会按 `dropFilePath` 自动拆分成各触点文件；只接受当前 manifest 已登记路径，遇到未登记路径或目标文件冲突会拒绝整批写入：

```text
POST /api/market-demand/collection-dropbox/upload-bulk-template
form-data: file, overwrite=true
```

正式回传前建议先 dry-run 预检，确认可路由行数、目标触点数和冲突数；dry-run 不写任何文件：

```text
POST /api/market-demand/collection-dropbox/upload-bulk-template
form-data: file, dryRun=true
```

dry-run 还会按拆分后的每个目标文件提前计算 `rawRows`、`normalizedRows`、`articleUrlRows`、`authorRows`、`publishedAtRows`、`replyRows` 和预计状态。预计 `ready` 的文件才适合正式回传；`needs-review` 文件优先检查正文、可追踪链接、作者、时间和回复关系字段。

当上传文件预检状态为 `ready` 后，Dashboard 会显示入库动作。入库接口会重新标准化文件，只允许 `ready` 文件进入标准评论样本库；缺文件、无正文或缺可追踪链接都会拒绝：

```text
POST /api/market-demand/collection-dropbox/import
json: { "dropFilePath": "...", "generateReport": false }
```

投递文件入库后会按文件 SHA-256 记录到：

```text
data/market-demand/collection-dropbox-imports.json
```

同一路径同一文件版本会在投递箱中显示为 `imported`，不能再次入库，避免重复评论把需求量放大。如果后续补采或修正字段，需要覆盖为新的授权导出文件；文件签名变化后会重新进入预检，满足条件再显示为 `ready`。

如果一次上传了多个触点并且都已预检为 `ready`，可以批量入库所有 ready 投递文件。该接口会跳过非 ready 文件，当前没有 ready 文件时返回 409：

```text
POST /api/market-demand/collection-dropbox/import-ready
json: { "generateReport": false }
```

采集相关操作会写入审计日志，Dashboard 的 `采集审计` 面板会显示最近的投递上传、单文件入库、ready 批量入库以及失败记录。只读接口如下；云端设置 `MARKET_DEMAND_API_TOKEN` 后也需要携带同一令牌：

```text
GET /api/market-demand/audit?limit=24
```

审计记录至少包含 `ts`、`action`、`actor` 和 `payload`，其中失败记录会写入错误原因。例如没有 ready 文件时调用批量入库会返回 409，并记录 `collection-dropbox.import-ready.failed`，方便复盘采集线路卡点。

支持 CSV / TSV / JSON / XLSX / TXT / MD。CSV/JSON/XLSX 推荐字段：

```text
platform,rankingSource,rank,heatScore,publishedAt,title,url,snippet,keyword,engine
```

评论/回复导入模板：

```text
docs/market-demand-comment-import-template.csv
```

多文件批量导入模板：

```text
docs/market-demand-comment-batch-template.csv
```

文件夹自动匹配导入可直接使用来源清单：

```text
data/market-demand/exports/weibo-source-plan-20260711.csv
```

## 导入字段

系统会自动识别以下字段名：

- 内容：`content`、`contentText`、`text`、`text_raw`、`body`、`message`、`comment`、`commentText`、`reply`、`replyText`、`rootComment`、`subComment`、`评论`、`评论内容`、`回复`、`回复内容`、`内容`、`正文`、`文本`、`留言`
- 作者：`author`、`nickname`、`screen_name`、`user`、`userName`、`用户名`、`昵称`、`评论人`、`作者`
- 文章：`articleTitle`、`postTitle`、`noteTitle`、`title`、`topic`、`文章标题`、`帖子标题`、`笔记标题`、`标题`、`话题`
- 链接：`articleUrl`、`postUrl`、`noteUrl`、`url`、`link`、`href`、`文章链接`、`帖子链接`、`笔记链接`、`链接`
- 时间：`publishedAt`、`createdAt`、`createdTime`、`time`、`date`、`datetime`、`发布时间`、`评论时间`、`时间`、`日期`
- 榜单：`rank`、`rankingRank`、`hotRank`、`score`、`hotScore`、`heat`、`likeCount`、`commentCount`、`reposts`、`榜单排名`、`热搜排名`、`热度分`、`热度`、`点赞数`、`评论数`、`转发数`
- 榜单来源：`rankingSource`、`rankSource`、`hotSource`、`topic`、`source`、`board`、`榜单来源`、`榜单名称`、`热榜来源`、`话题`、`热搜`

## 分析口径

当前版本使用可解释规则模型，先做稳定基线：

- 需求类型：功能、价格、流程效率、质量稳定、服务交付、安全信任、采购意向
- 客户阶段：认知、评估、购买、留存
- 客户画像：企业采购、运营人员、产品研发、工程设计人员、数据分析、个人用户、管理者
- 研发机会：按需求类型聚合证据数、关键词、样本摘录、研发切入、验证问题和验收指标

报告只把已导入的评论及回复计为客户需求证据；媒体雷达候选、文章标题和采集链接只作为采集线索，不直接计入需求结论。

后续可把规则结果作为特征，再接本地或云端 LLM 做二次归纳。

## 客户需求报告

报告入口位于 `需求雷达` 页面右上角。

生成后会同时：

- 在浏览器下载 Markdown 文件。
- 写入本地报告目录：`data/market-demand/reports/`
- 在页面 `客户需求报告` 区域保留最近报告入口。

报告包含：

- 结论摘要
- 数据概况
- 数据成熟度与采集缺口
- 证据来源说明
- 需求分布
- 客户阶段
- 客户画像
- 研发机会
- 样本风险与补数计划
- 最新样本摘录
- 下一步动作
- 方法说明

如果尚未导入评论样本，报告仍会生成，但会明确提示当前缺少样本，并把下一步动作聚焦到来源池、候选池和首批评论导入。系统会按 50 条最小样本、200 条推荐样本、2 个平台、50 条榜单证据、20 条候选/来源管线计算数据成熟度，避免过早作为最终立项依据。

## 采集器候选

- 公众号：本地 `微信公众号批量下载工具 4.6`
- 榜单源：`https://www.newrank.cn/`
- 榜单源：`https://www.gsdata.cn/cooperate/cooperaterank`
- 榜单源：`https://data.xiguaji.com/`
- 微博热榜：`https://s.weibo.com/top/summary`
- 微博工具候选：`https://pan.quark.cn/s/b1a3b38577c2`
- 通用网页抓取 MCP：`https://mcp.firecrawl.dev/v2/mcp`
- 多平台候选：`https://github.com/NanmiCoder/MediaCrawler`
- 微博候选：`https://github.com/dataabc/weiboSpider`
- B 站 API 资料候选：`https://github.com/SocialSisterYi/bilibili-API-collect`

Firecrawl MCP 适合作为“公开网页雷达”：抓榜单页、搜索结果页、媒体文章页和候选链接，再把结果进入候选池。公众号、微博、小红书等平台的评论及回复仍需要专用采集器或人工导出，且只处理公开可见或已授权可访问的数据。

Firecrawl Remote MCP 可直接导入公开网页候选：

```powershell
cd D:\1052-OS\backend
npx tsx scripts/import-firecrawl-mcp-candidates.ts --query "公众号 爆文 热榜 评论 用户需求" --platform wechat --per-query-limit 8 --limit 20 --dry-run
npx tsx scripts/import-firecrawl-mcp-candidates.ts --query "微博 热搜 爆款 评论 用户需求" --platform weibo --per-query-limit 8 --limit 20 --dry-run
```

确认样本质量后去掉 `--dry-run` 写入候选池。批量搜索可把每行一个查询词写入文本文件：

```powershell
npx tsx scripts/import-firecrawl-mcp-candidates.ts --queries-file ..\docs\market-demand-firecrawl-queries.txt --platform other --per-query-limit 8 --limit 80 --dry-run
```

该脚本默认连接 `https://mcp.firecrawl.dev/v2/mcp`，只调用 `firecrawl_search` 做公开搜索候选，不采集平台登录态评论，不绕过验证码或风控。需要限定站点时可加 `--include-domains mp.weixin.qq.com,s.weibo.com`；需要排除低质站点时可加 `--exclude-domains example.com`。

接入其他媒体前必须逐平台验证登录方式、评论字段、频控、失败恢复和合规边界。不要绕过验证码、登录风控或平台访问限制。

## 本地验证

```powershell
cd D:\1052-OS\backend
npm run build

cd D:\1052-OS\frontend
npm run build
```

启动：

```powershell
cd D:\1052-OS\backend
npm run dev

cd D:\1052-OS\frontend
npm run dev
```

页面入口：`http://localhost:10052/market-demand`

## 云端部署要求

云端部署必须开启写接口访问控制：

```powershell
$env:MARKET_DEMAND_API_TOKEN = "<强随机令牌>"
```

前端浏览器本地可写入同名令牌：

```js
localStorage.setItem('marketDemand.token', '<强随机令牌>')
```

审计日志写入：

```text
data/market-demand/audit.log
```

审计读取接口：

```text
GET /api/market-demand/audit?limit=50
```

该接口复用 `MARKET_DEMAND_API_TOKEN` 做访问控制；云端部署时不要把后台端口裸露给公网，建议只经 HTTPS 反向代理访问，并保留反向代理访问日志。

报告文件写入：

```text
data/market-demand/reports/
```

状态文件写入：

```text
data/market-demand/state.json
```

生产环境还需要放在 HTTPS 后面，并限制后台端口只被受信任网段或反向代理访问。

Firecrawl Remote MCP 可使用 OAuth 远程端点：

```text
https://mcp.firecrawl.dev/v2/mcp
```

Codex 本地可在 MCP 配置中增加远程 HTTP 服务：

```toml
[mcp_servers.firecrawl]
url = "https://mcp.firecrawl.dev/v2/mcp"
```

首次连接通常需要浏览器 OAuth 授权。授权后用 Firecrawl 抓到的公开榜单页、搜索结果页或文章页结果，可先导出为 JSON / JSONL / TXT / MD，再导入候选池：

```powershell
cd D:\1052-OS\backend
npx tsx scripts/import-firecrawl-candidates.ts --file <firecrawl-results.json> --platform wechat --keyword 全网高流量公众号 --dry-run
npx tsx scripts/import-firecrawl-candidates.ts --file <firecrawl-results.json> --platform wechat --keyword 全网高流量公众号
```

如果抓的是微博、知乎、B 站等公开线索，将 `--platform` 改成对应平台；如果只是通用网页线索，使用 `--platform other`。Firecrawl 导入仍只进入候选池，不直接作为客户需求证据。

如果部署环境不支持 OAuth，可改用 Firecrawl API key 或本地 MCP 服务，但不要把密钥写入仓库；统一通过环境变量或运行时密钥管理注入。
## 2026-07-11 Public Access Probe And MediaCrawler Seeds

The current no-login public probe found no reusable comment/reply evidence for Weibo, Xiaohongshu, Douyin, or Kuaishou. Keep these files as audit evidence before using any authorized collector:

```powershell
cd D:\1052-OS\backend
npx tsx scripts/probe-public-social-access.ts --output ..\data\market-demand\reports\public-social-access-probe-20260711.json --markdown-output ..\data\market-demand\reports\public-social-access-probe-20260711.md --timeout-ms 20000
```

Probe outputs:

```text
data/market-demand/reports/public-social-access-probe-20260711.json
data/market-demand/reports/public-social-access-probe-20260711.md
```

Result: Weibo returned the Sina Visitor System, Xiaohongshu returned only a page shell, Douyin returned an empty public hot-search body, and Kuaishou video comments returned a captcha/anti-crawl payload. None of these responses can be counted as customer-demand evidence.

Use the MediaCrawler seed exporter to turn the existing source plans into authorized local collection work items:

```powershell
cd D:\1052-OS\backend
npx tsx scripts/export-mediacrawler-seeds.ts --exports-root ..\data\market-demand\exports --output-dir ..\data\market-demand\exports\mediacrawler\20260711 --limit 20
```

Seed outputs:

```text
data/market-demand/exports/mediacrawler/20260711/mediacrawler-seeds.json
data/market-demand/exports/mediacrawler/20260711/mediacrawler-seeds.csv
data/market-demand/exports/mediacrawler/20260711/mediacrawler-runbook.md
data/market-demand/exports/mediacrawler/20260711/weibo-keywords.txt
data/market-demand/exports/mediacrawler/20260711/xiaohongshu-keywords.txt
data/market-demand/exports/mediacrawler/20260711/douyin-keywords.txt
data/market-demand/exports/mediacrawler/20260711/kuaishou-keywords.txt
```

Current seed count: 36 total, covering Weibo 20, Xiaohongshu 6, Douyin 5, and Kuaishou 5. These are collection tasks only. After authorized export, run the normalizer and folder importer. Treat three Chinese high-flow social platforms with real effective comment/reply signals as an intermediate milestone; do not mark the final customer-demand report complete until the core high-flow platforms, especially Weibo, Xiaohongshu, Douyin, and Kuaishou, have real comment/reply evidence and the completion audit passes.

MediaCrawler is currently suitable here as a local evaluation/learning collector seed format. Its upstream project uses a non-commercial learning license, so production collection for this market system should use platform-approved APIs, paid compliant data vendors, or user-owned authorized exports.

The collector normalizer has been checked with a MediaCrawler-style sample:

```powershell
cd D:\1052-OS\backend
npx tsx scripts/normalize-social-collector-export.ts --input ..\docs\market-demand-mediacrawler-comments-sample.jsonl --platform weibo --source-name "MediaCrawler sample" --ranking-source "authorized collector sample" --dry-run
```

Sample file:

```text
docs/market-demand-mediacrawler-comments-sample.jsonl
```

The sample covers `source_keyword`, `note_id`, `aweme_id`, `video_id`, `comment_like_count`, `create_date_time`, `parent_id`, and `root_id`. Dry-run result: 4 raw rows, 4 normalized rows, 0 skipped rows.

For a folder of authorized collector exports, run a batch preflight before writing anything into platform raw folders:

```powershell
cd D:\1052-OS\backend
npx tsx scripts/preflight-authorized-collector-exports.ts --folder <authorized-export-folder> --platform auto --recursive --output ..\data\market-demand\reports\authorized-collector-preflight-20260711.json --markdown-output ..\data\market-demand\reports\authorized-collector-preflight-20260711.md
```

The preflight reports file-level status, platform row distribution, normalized row counts, URL coverage, author coverage, time coverage, reply relationship coverage, and warnings. Add `--write-normalized` only after reviewing the preflight; then run `import-market-comment-folder.ts --dry-run` before any real import.

The dashboard collector import panel also exposes this evidence-quality check for single files. In `评论导入 -> 采集器导出`, click `预检字段` to see raw rows, normalized rows, skipped rows, trace-link coverage, author coverage, time coverage, reply relationship coverage, platform row distribution, and warnings before importing.

For operator handoff, generate a collection dropbox manifest from the current source plans and social export audit:

```powershell
cd D:\1052-OS\backend
npx tsx scripts/export-collection-dropbox-manifest.ts --exports-root ..\data\market-demand\exports --audit-json ..\data\market-demand\reports\social-export-audit-20260711.json --output-dir ..\data\market-demand\exports\collection-dropbox\20260711 --limit-per-platform 10 --date 20260711
```

Current dropbox package:

```text
data/market-demand/exports/collection-dropbox/20260711/collection-dropbox-manifest.csv
data/market-demand/exports/collection-dropbox/20260711/collection-dropbox-manifest.json
data/market-demand/exports/collection-dropbox/20260711/collection-dropbox-runbook.md
```

It contains 26 first-pass tasks: Weibo 10, Xiaohongshu 6, Douyin 5, Kuaishou 5. Each row includes the target platform, source URL, recommended export filename, drop folder, target comment/reply count, preflight command, and import dry-run command.

After files are dropped into the platform raw folders, run the end-to-end authorized collector pipeline. It is dry-run by default:

```powershell
cd D:\1052-OS\backend
npx tsx scripts/run-authorized-collector-pipeline.ts --manifest ..\data\market-demand\exports\collection-dropbox\20260711\collection-dropbox-manifest.json --output ..\data\market-demand\reports\authorized-collector-pipeline-20260711.json --markdown-output ..\data\market-demand\reports\authorized-collector-pipeline-20260711.md
```

Only after reviewing the output should you add `--write-normalized`. Add `--commit-import --generate-report` only when the preflight proves the files are real comments/replies with traceable URLs and acceptable field coverage.

Current dry-run output:

```text
data/market-demand/reports/authorized-collector-pipeline-20260711.json
data/market-demand/reports/authorized-collector-pipeline-20260711.md
```

驾驶舱同时提供只读“采集投递箱”状态，读取最新 `collection-dropbox-manifest.json`，检查每个推荐导出文件是否已经出现在 `dropFilePath`，并合并最近一次授权采集流水线的预检结果：

```text
GET /api/market-demand/collection-dropbox
```

当前投递箱首轮任务为 26 个触点：微博 10、小红书 6、抖音 5、快手 5；目标 1,980 条评论和 420 条回复。当前 `filesPresent=0`、`ready=0`，所以驾驶舱仍显示全部为缺文件状态。采集人员应优先按面板里的 `recommendedFileName` 导出并放入对应 `dropFolder`。

### 2026-07-13 Next Required Sample Runner

The local closeout gate now requires real comment rows, reply-chain rows, and demand signals for Weibo, Xiaohongshu, Douyin, and Kuaishou. When the current audit still shows missing required platforms, use the dynamic next-required runner instead of repeatedly running every seed:

```bat
D:\1052-OS\tools\market-demand-run-next-required-samples.cmd --check-only
D:\1052-OS\tools\market-demand-run-next-required-samples.cmd
```

The command verifies the latest MediaCrawler runner, refreshes the MediaCrawler output audit, writes the next required run plan, and generates:

```text
data/market-demand/reports/market-demand-next-required-samples-20260713.md
data/market-demand/reports/market-demand-next-required-samples-20260713.json
data/market-demand/dispatch/market-demand-collector-dispatch-pack-20260713/99-mediacrawler-runner/00-run-next-required-samples.cmd
```

Current generated plan selects one missing seed per required platform:

```text
weibo-01
xiaohongshu-01
douyin-01
kuaishou-01
```

Run it only under normal platform login or other authorized access. Do not bypass login, CAPTCHA, request signatures, rate limits, paid permissions, or platform access controls. If a platform stalls, record the page/cursor in the collector run ledger and retry that same seed later.

The operator console also exposes this route:

```bat
D:\1052-OS\tools\market-demand-operator-console.cmd
```

Choose `3 - Run next required samples only`. Use `2 - Run first authorized sample per platform` only for the initial fixed first-sample pass.

Cloud deployment note: this runner is a local operator tool by default. A cloud-hosted equivalent must be deployed only after local verification, must use environment-specific paths, must require access control for write/import endpoints, and must preserve audit logging for every upload, preflight, ledger update, import, and report-generation action.
