import type { MarketPlatform } from './market-demand.types.js'

export type MarketDemandTrafficRadarAccessMode =
  | 'public-page'
  | 'authorized-console'
  | 'manual-app'
  | 'third-party-index'
  | 'aggregator'

export type MarketDemandTrafficRadarSource = {
  id: string
  platform: MarketPlatform
  label: string
  name: string
  url: string
  accessMode: MarketDemandTrafficRadarAccessMode
  priority: number
  updateCadence: string
  targetTouchpoints: number
  targetCommentRows: number
  targetReplyRows: number
  selectionRule: string
  captureRoute: string
  exportExpectation: string
  evidenceUse: string
  complianceNote: string
  caveats: string[]
}

export type MarketDemandTrafficRadarPlatformPlan = {
  platform: MarketPlatform
  label: string
  requiredForCompletion: boolean
  sourceCount: number
  targetTouchpoints: number
  targetCommentRows: number
  targetReplyRows: number
  primarySources: string[]
  collectionInstruction: string
}

export type MarketDemandTrafficRadar = {
  generatedAt: string
  objective: '客户需求报告'
  stance: string
  summary: {
    sourceCount: number
    platformCount: number
    requiredPlatformCount: number
    targetTouchpoints: number
    targetCommentRows: number
    targetReplyRows: number
    authorizedOrManualSources: number
    publicReferenceSources: number
  }
  platformPlans: MarketDemandTrafficRadarPlatformPlan[]
  sources: MarketDemandTrafficRadarSource[]
  operatorChecklist: string[]
}

const REQUIRED_PLATFORMS: MarketPlatform[] = ['wechat', 'weibo', 'xiaohongshu', 'douyin', 'kuaishou']

const PLATFORM_LABELS: Record<MarketPlatform, string> = {
  wechat: '公众号',
  xiaohongshu: '小红书',
  douyin: '抖音',
  kuaishou: '快手',
  bilibili: 'B站',
  weibo: '微博',
  zhihu: '知乎',
  v2ex: 'V2EX',
  stackexchange: 'Stack Exchange',
  other: '其他',
}

const TRAFFIC_RADAR_SOURCES: MarketDemandTrafficRadarSource[] = [
  {
    id: 'wechat-newrank-top',
    platform: 'wechat',
    label: '公众号',
    name: '新榜公众号影响力榜 / 热文洞察',
    url: 'https://www.newrank.cn/',
    accessMode: 'third-party-index',
    priority: 1,
    updateCadence: '日榜 / 周榜 / 月榜',
    targetTouchpoints: 12,
    targetCommentRows: 600,
    targetReplyRows: 120,
    selectionRule: '优先选微信500强、全行业榜和近7日热文；不再只看工程 AI / CAD AI。',
    captureRoute: '用授权账号查看榜单，取头部账号和爆文链接，再用微信公众号批量下载工具只勾选评论及回复。',
    exportExpectation: 'CSV/TSV/JSON，必须含 platform/sourceName/articleTitle/articleUrl/author/content/replyTo/publishedAt。',
    evidenceUse: '定位高阅读公众号的共性诉求、反对意见和购买/服务线索。',
    complianceNote: '仅使用已授权可见的文章、留言和回复；不得绕过登录、验证码或阅读权限。',
    caveats: ['第三方榜单可能需要登录或会员权限。', '微信前台阅读数存在 10W+ 截断。'],
  },
  {
    id: 'wechat-gsdata-index',
    platform: 'wechat',
    label: '公众号',
    name: '清博指数公众号榜单',
    url: 'https://www.gsdata.cn/cooperate/cooperaterank',
    accessMode: 'third-party-index',
    priority: 2,
    updateCadence: '日榜 / 周榜 / 月榜',
    targetTouchpoints: 8,
    targetCommentRows: 400,
    targetReplyRows: 80,
    selectionRule: '选综合榜、政务榜、行业榜中持续高 WCI 的账号和爆文。',
    captureRoute: '人工打开榜单和原文，复制到微信文件助手后进入文章，再触发本地下载工具获取评论及回复。',
    exportExpectation: '每个账号至少 3 篇爆文，每篇保留榜单来源、排名和热度字段。',
    evidenceUse: '补充政务、财经、民生、消费等大流量公共议题需求。',
    complianceNote: '仅采集操作员账号正常可访问内容，不采集后台私域用户信息。',
    caveats: ['指数规则会调整，榜单只能作为选题入口。'],
  },
  {
    id: 'weibo-hot-summary',
    platform: 'weibo',
    label: '微博',
    name: '微博热搜榜 / 实时热点',
    url: 'https://s.weibo.com/top/summary',
    accessMode: 'public-page',
    priority: 1,
    updateCadence: '分钟级',
    targetTouchpoints: 10,
    targetCommentRows: 800,
    targetReplyRows: 160,
    selectionRule: '取热搜榜 Top 20 中评论量高、用户表达强的词条，优先社会、消费、工具、职场和服务场景。',
    captureRoute: '打开热搜词条，选代表性微博正文；使用授权导出工具导出评论和二级回复。',
    exportExpectation: '每个热搜词至少 2 条高互动微博，保留热搜排名、热度、正文链接和评论链。',
    evidenceUse: '捕捉大众情绪、即时痛点、价格/服务不满和替代方案呼声。',
    complianceNote: '遵守微博访问控制和频率限制，不抓取登录后不可导出的隐私数据。',
    caveats: ['部分页面会要求登录。', '热搜词传播快，需记录采集时间。'],
  },
  {
    id: 'weibo-realtime-hot',
    platform: 'weibo',
    label: '微博',
    name: '微博实时热点',
    url: 'https://weibo.com/a/hot/realtime',
    accessMode: 'authorized-console',
    priority: 2,
    updateCadence: '实时',
    targetTouchpoints: 6,
    targetCommentRows: 360,
    targetReplyRows: 80,
    selectionRule: '用实时热点补充热搜榜遗漏的大 V 讨论和长尾爆发话题。',
    captureRoute: '登录后人工选择可访问正文，导出评论及回复文件投递到微博任务目录。',
    exportExpectation: '保留正文作者、发布时间、互动量和评论回复层级。',
    evidenceUse: '识别高影响力账号带动的需求扩散路径。',
    complianceNote: '必须由已登录授权账号手动导出，不绕过平台风控。',
    caveats: ['登录态和账号权限会影响可见内容。'],
  },
  {
    id: 'xiaohongshu-hot-app',
    platform: 'xiaohongshu',
    label: '小红书',
    name: '小红书站内热点 / 搜索热点',
    url: 'https://www.xiaohongshu.com/',
    accessMode: 'manual-app',
    priority: 1,
    updateCadence: '实时 / 日内更新',
    targetTouchpoints: 8,
    targetCommentRows: 480,
    targetReplyRows: 120,
    selectionRule: '从站内热点、搜索热点和热门笔记中选评论密集内容，重点关注种草、避坑、价格、替代品和真实体验。',
    captureRoute: '用已登录 App 或网页打开笔记，使用授权导出工具或人工模板回填评论及回复。',
    exportExpectation: '每条笔记保留标题/链接/作者/点赞收藏评论量/评论内容/replyTo。',
    evidenceUse: '形成消费画像、使用场景、预算区间和决策阻力。',
    complianceNote: '只处理账号正常可见内容；不绕过签名、接口加密、登录或反爬限制。',
    caveats: ['站内热点入口可能仅在 App 显示。', '网页可见性受登录态影响。'],
  },
  {
    id: 'xiaohongshu-newrank',
    platform: 'xiaohongshu',
    label: '小红书',
    name: '新榜小红书数据',
    url: 'https://xh.newrank.cn/',
    accessMode: 'third-party-index',
    priority: 2,
    updateCadence: '日榜 / 周榜',
    targetTouchpoints: 6,
    targetCommentRows: 360,
    targetReplyRows: 90,
    selectionRule: '按达人、行业和热门笔记榜选取高互动内容，再回到原平台采集评论。',
    captureRoute: '榜单只做选题定位；评论与回复必须来自授权可访问的原笔记。',
    exportExpectation: '保留榜单来源、行业分类、排名和原笔记 URL。',
    evidenceUse: '补齐垂类消费趋势和达人带动的需求表达。',
    complianceNote: '不得把第三方聚合摘要当作评论证据；评论必须来自授权导出。',
    caveats: ['可能需要登录或会员。'],
  },
  {
    id: 'douyin-hot-official',
    platform: 'douyin',
    label: '抖音',
    name: '抖音热榜',
    url: 'https://www.douyin.com/hot',
    accessMode: 'public-page',
    priority: 1,
    updateCadence: '实时',
    targetTouchpoints: 8,
    targetCommentRows: 400,
    targetReplyRows: 80,
    selectionRule: '取热榜话题页中评论量高、问题密集的视频或图文，优先非纯娱乐、可提炼需求的内容。',
    captureRoute: '打开话题页和代表视频，使用授权工具导出评论及回复。',
    exportExpectation: '保留话题、热度、视频链接、作者、评论内容、回复对象。',
    evidenceUse: '发现短视频场景下的即时需求、使用障碍和情绪强度。',
    complianceNote: '不调用非公开接口，不绕过签名或验证码。',
    caveats: ['部分详情和评论需要登录态。'],
  },
  {
    id: 'douyin-hotspot-tool',
    platform: 'douyin',
    label: '抖音',
    name: '抖音热点宝 / 抖音指数',
    url: 'https://douhot.douyin.com/',
    accessMode: 'authorized-console',
    priority: 2,
    updateCadence: '分钟级 / 周期总结',
    targetTouchpoints: 6,
    targetCommentRows: 300,
    targetReplyRows: 60,
    selectionRule: '按上升热点、垂类热点和城市热点挑选可形成产品需求的内容。',
    captureRoute: '用热点宝定位话题，再回到抖音正文页导出评论回复。',
    exportExpectation: '保留热点生命周期、上升榜类别和对应原视频链接。',
    evidenceUse: '判断需求急迫程度和地域/人群差异。',
    complianceNote: '工具页只用于授权查看和选题，不抓取受限后台数据。',
    caveats: ['可能需要创作者/机构账号登录。'],
  },
  {
    id: 'kuaishou-brilliant',
    platform: 'kuaishou',
    label: '快手',
    name: '快手短视频热榜',
    url: 'https://www.kuaishou.com/brilliant',
    accessMode: 'public-page',
    priority: 1,
    updateCadence: '实时',
    targetTouchpoints: 6,
    targetCommentRows: 300,
    targetReplyRows: 60,
    selectionRule: '选热榜中生活、消费、职业、工具、服务相关内容，避开难以转化为需求的纯娱乐话题。',
    captureRoute: '打开热榜内容，使用授权导出工具或投递箱模板导入评论链。',
    exportExpectation: '保留热榜标题、热度、作品链接、作者、评论和回复。',
    evidenceUse: '补齐下沉市场、真实生活场景和服务付费阻力。',
    complianceNote: '不绕过登录、验证码和频率限制。',
    caveats: ['评论可见性受客户端和登录态影响。'],
  },
  {
    id: 'kuaishou-creator-index',
    platform: 'kuaishou',
    label: '快手',
    name: '快手创作者服务平台 / 快手指数',
    url: 'https://cp.kuaishou.com/',
    accessMode: 'authorized-console',
    priority: 2,
    updateCadence: '日内 / 周期',
    targetTouchpoints: 5,
    targetCommentRows: 250,
    targetReplyRows: 50,
    selectionRule: '通过创作者服务平台和指数工具定位热点趋势、关键词和达人内容。',
    captureRoute: '平台工具只用于选题；评论回复从快手作品页授权导出。',
    exportExpectation: '保留关键词、达人或话题路径、作品链接和评论链。',
    evidenceUse: '分析需求在不同人群和地域里的表达差异。',
    complianceNote: '仅使用有权限账号正常可见的分析能力和作品评论。',
    caveats: ['需要账号权限。'],
  },
  {
    id: 'cross-platform-tophub',
    platform: 'other',
    label: '全网聚合',
    name: '今日热榜 / 跨平台热点索引',
    url: 'https://tophub.today/',
    accessMode: 'aggregator',
    priority: 3,
    updateCadence: '分钟级 / 小时级',
    targetTouchpoints: 8,
    targetCommentRows: 0,
    targetReplyRows: 0,
    selectionRule: '用于发现跨平台同时升温的话题，再回到原平台做授权评论采集。',
    captureRoute: '只保存话题和原平台链接，不把聚合榜单摘要当作评论证据。',
    exportExpectation: '输出候选话题、平台、排名和原链接。',
    evidenceUse: '判断话题是否跨平台扩散，辅助优先级排序。',
    complianceNote: '聚合页只做公开索引；评论必须回源授权采集。',
    caveats: ['聚合数据与原平台可能存在延迟或偏差。'],
  },
]

export function getMarketDemandTrafficRadar(): MarketDemandTrafficRadar {
  const platformPlans = REQUIRED_PLATFORMS.map((platform) => {
    const sources = TRAFFIC_RADAR_SOURCES.filter((source) => source.platform === platform)
    return {
      platform,
      label: PLATFORM_LABELS[platform],
      requiredForCompletion: true,
      sourceCount: sources.length,
      targetTouchpoints: sum(sources, 'targetTouchpoints'),
      targetCommentRows: sum(sources, 'targetCommentRows'),
      targetReplyRows: sum(sources, 'targetReplyRows'),
      primarySources: sources.slice(0, 2).map((source) => source.name),
      collectionInstruction: collectionInstruction(platform),
    }
  })

  return {
    generatedAt: new Date().toISOString(),
    objective: '客户需求报告',
    stance: '按高流量榜单和爆款内容布点；榜单只负责选题，评论和回复必须来自授权可访问的原平台导出。',
    summary: {
      sourceCount: TRAFFIC_RADAR_SOURCES.length,
      platformCount: new Set(TRAFFIC_RADAR_SOURCES.map((source) => source.platform)).size,
      requiredPlatformCount: REQUIRED_PLATFORMS.length,
      targetTouchpoints: sum(TRAFFIC_RADAR_SOURCES, 'targetTouchpoints'),
      targetCommentRows: sum(TRAFFIC_RADAR_SOURCES, 'targetCommentRows'),
      targetReplyRows: sum(TRAFFIC_RADAR_SOURCES, 'targetReplyRows'),
      authorizedOrManualSources: TRAFFIC_RADAR_SOURCES.filter((source) =>
        ['authorized-console', 'manual-app', 'third-party-index'].includes(source.accessMode),
      ).length,
      publicReferenceSources: TRAFFIC_RADAR_SOURCES.filter((source) =>
        ['public-page', 'aggregator'].includes(source.accessMode),
      ).length,
    },
    platformPlans,
    sources: TRAFFIC_RADAR_SOURCES,
    operatorChecklist: [
      '先从流量榜单选题，不限定工程 AI / CAD AI；优先覆盖大众消费、职场效率、生活服务、工具软件、教育培训和政务民生。',
      '每个平台至少选择 5-10 个高互动触点，每个触点保留榜单来源、排名、热度、原文链接和采集时间。',
      '评论及回复只能通过平台正常可见页面、授权导出工具或人工模板采集，不绕过登录、验证码、签名或频率限制。',
      'MediaCrawler 等开源线路只处理派发包里的授权触点；先做每平台 1-2 个小样本验证，未通过许可、字段、追溯和质检前不得扩大采集。',
      '投递前检查字段：platform、sourceName、articleTitle、articleUrl、author、content、replyTo、publishedAt。',
      '入库后重新运行完成度审计；只有微博、小红书、抖音、快手都出现真实需求信号后，报告才可声明完整。',
    ],
  }
}

export function renderMarketDemandTrafficRadarMarkdown(result: MarketDemandTrafficRadar): string {
  return [
    '# 全网流量雷达源清单',
    '',
    `生成时间：${result.generatedAt}`,
    `目标：${result.objective}`,
    '',
    '## 策略',
    '',
    result.stance,
    '',
    '## 总览',
    '',
    `- 雷达源：${result.summary.sourceCount}`,
    `- 覆盖平台：${result.summary.platformCount}`,
    `- 必需平台：${result.summary.requiredPlatformCount}`,
    `- 目标触点：${result.summary.targetTouchpoints}`,
    `- 目标评论/回复：${result.summary.targetCommentRows} / ${result.summary.targetReplyRows}`,
    `- 授权/人工入口：${result.summary.authorizedOrManualSources}`,
    `- 公开参考入口：${result.summary.publicReferenceSources}`,
    '',
    '## 平台采集计划',
    '',
    '| 平台 | 雷达源 | 目标触点 | 目标评论 | 目标回复 | 主入口 | 操作说明 |',
    '| --- | ---: | ---: | ---: | ---: | --- | --- |',
    ...result.platformPlans.map((plan) =>
      [
        plan.label,
        plan.sourceCount,
        plan.targetTouchpoints,
        plan.targetCommentRows,
        plan.targetReplyRows,
        escapePipe(plan.primarySources.join(' / ')),
        escapePipe(plan.collectionInstruction),
      ].join(' | '),
    ).map((row) => `| ${row} |`),
    '',
    '## 雷达源',
    '',
    ...result.sources.flatMap((source) => [
      `### ${source.label} · ${source.name}`,
      '',
      `- 地址：${source.url}`,
      `- 入口类型：${accessModeLabel(source.accessMode)}`,
      `- 更新频率：${source.updateCadence}`,
      `- 目标触点：${source.targetTouchpoints}`,
      `- 目标评论/回复：${source.targetCommentRows} / ${source.targetReplyRows}`,
      `- 选题规则：${source.selectionRule}`,
      `- 采集路径：${source.captureRoute}`,
      `- 导出要求：${source.exportExpectation}`,
      `- 证据用途：${source.evidenceUse}`,
      `- 合规要求：${source.complianceNote}`,
      ...(source.caveats.length ? [`- 注意：${source.caveats.join('；')}`] : []),
      '',
    ]),
    '## 操作检查',
    '',
    ...result.operatorChecklist.map((item) => `- ${item}`),
    '',
  ].join('\n')
}

function collectionInstruction(platform: MarketPlatform): string {
  if (platform === 'wechat') return '从公众号影响力榜和热文榜选账号/爆文，用本地公众号下载工具只勾选评论及回复。'
  if (platform === 'weibo') return '从热搜词条选择高互动微博正文，导出一级评论和二级回复。'
  if (platform === 'xiaohongshu') return '从站内热点和热门笔记榜选择评论密集笔记，导出评论链或按模板回填。'
  if (platform === 'douyin') return '从抖音热榜和热点宝定位话题，回到原视频导出评论及回复。'
  if (platform === 'kuaishou') return '从快手热榜和创作者/指数工具定位作品，回到原作品导出评论及回复。'
  return '按授权可见范围采集评论和回复。'
}

function accessModeLabel(value: MarketDemandTrafficRadarAccessMode): string {
  if (value === 'public-page') return '公开页面'
  if (value === 'authorized-console') return '授权后台'
  if (value === 'manual-app') return '人工 App 流程'
  if (value === 'third-party-index') return '第三方指数/榜单'
  return '聚合索引'
}

function sum<T extends Record<string, unknown>>(items: T[], key: keyof T): number {
  return items.reduce((total, item) => total + (typeof item[key] === 'number' ? item[key] : 0), 0)
}

function escapePipe(value: string): string {
  return value.replace(/\|/g, '\\|')
}
