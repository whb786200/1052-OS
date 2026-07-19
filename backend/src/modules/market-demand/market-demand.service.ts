import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'
import unzipper from 'unzipper'
import { config } from '../../config.js'
import { HttpError } from '../../http-error.js'
import { readJson, writeJson } from '../../storage.js'
import { aggregateSearch } from '../websearch/websearch.service.js'
import {
  collectorContentWarnings,
  hasBlockingCollectorContentWarning,
  type NormalizedCollectorRow,
} from './market-demand.normalize.js'
import {
  getMarketDemandDropboxStatus,
  type MarketDemandDropboxTask,
} from './market-demand.dropbox.js'
import type {
  DemandCategory,
  DemandStage,
  MarketDemandAdapter,
  MarketDemandAuditTrail,
  MarketDemandBulkPromoteInput,
  MarketDemandBulkPromoteResult,
  MarketDemandDashboard,
  MarketDemandCandidateInput,
  MarketDemandCollectionLineInsight,
  MarketDemandDownloadSession,
  MarketDemandImportBatch,
  MarketDemandImportOptions,
  MarketDemandMetric,
  MarketDemandObservation,
  MarketDemandOpportunity,
  MarketDemandOctopusSynthesis,
  MarketDemandReadiness,
  MarketDemandReport,
  MarketDemandReportResult,
  MarketDemandRadarCandidate,
  MarketDemandRadarRun,
  MarketDemandRadarSearchInput,
  MarketDemandSessionInput,
  MarketDemandSource,
  MarketDemandSourceStatus,
  MarketDemandSourceInput,
  MarketDemandState,
  MarketDemandKeyStatus,
  MarketPlatform,
  MarketDemandSessionStatus,
} from './market-demand.types.js'

const STORE_FILE = 'market-demand/state.json'
const AUDIT_FILE = path.join(config.dataDir, 'market-demand', 'audit.log')
const REPORT_DIR = path.join(config.dataDir, 'market-demand', 'reports')
const MAX_SOURCES = 100
const MAX_CANDIDATES = 100
const MAX_OBSERVATIONS = 20000
const MAX_REPORTS = 30
const MIN_REPORT_OBSERVATIONS = 50
const RECOMMENDED_REPORT_OBSERVATIONS = 200
const MIN_RANKED_OBSERVATIONS = 50
const MIN_REPORT_PLATFORMS = 2
const MIN_SIGNAL_PLATFORMS = 3
const MAX_DOMINANT_SIGNAL_SHARE = 0.85
const MAX_STRONG_DOMINANT_SIGNAL_SHARE = 0.7
const MIN_PIPELINE_ITEMS = 20
const CHINESE_SOCIAL_SCORE_CAPS = [70, 80, 88]

const PLATFORMS = new Set<MarketPlatform>([
  'wechat',
  'xiaohongshu',
  'douyin',
  'kuaishou',
  'bilibili',
  'weibo',
  'zhihu',
  'v2ex',
  'stackexchange',
  'other',
])
const CHINESE_SOCIAL_EXPANSION_PLATFORMS = new Set<MarketPlatform>([
  'weibo',
  'xiaohongshu',
  'zhihu',
  'douyin',
  'kuaishou',
])
const MIN_CHINESE_SOCIAL_SIGNAL_PLATFORMS = 3

const SOURCE_STATUSES = new Set<MarketDemandSourceStatus>(['tracking', 'paused', 'completed'])
const SESSION_STATUSES = new Set<MarketDemandSessionStatus>([
  'queued',
  'waiting-wechat-click',
  'downloading',
  'stalled',
  'completed',
  'failed',
])
const KEY_STATUSES = new Set<MarketDemandKeyStatus>([
  'not-started',
  'waiting',
  'success',
  'failed',
])

const DEFAULT_STATE: MarketDemandState = {
  sources: [],
  sessions: [],
  observations: [],
  imports: [],
  candidates: [],
  radarRuns: [],
  reports: [],
  updatedAt: new Date(0).toISOString(),
}

const ADAPTER_CATALOG: MarketDemandAdapter[] = [
  {
    id: 'wechat-batch-tool-46',
    name: '微信公众号批量下载工具 4.6',
    platforms: ['wechat'],
    mode: 'local-tool',
    status: 'ready-local',
    url: 'D:\\ruanjian\\微信公众号文章批量下载工具\\微信公众号批量下载工具4.6\\微信公众号批量下载工具4.6.exe',
    notes: '适合先抓公众号评论及回复；系统记录来源、断点页和导入批次，微信内点击链接仍由人工确认。',
    environment: 'Windows local only',
  },
  {
    id: 'newrank-ranking',
    name: '新榜榜单 / 热文',
    platforms: ['wechat', 'xiaohongshu', 'douyin', 'kuaishou', 'bilibili', 'weibo'],
    mode: 'manual-import',
    status: 'candidate',
    url: 'https://www.newrank.cn/',
    notes: '用于发现高流量账号、平台榜、行业榜和热门内容；榜单结果进入候选池，评论及回复仍以公开可见内容为证据。',
    environment: 'Web ranking, login/export or manual copy',
  },
  {
    id: 'gsdata-ranking',
    name: '清博指数媒体榜单',
    platforms: ['wechat'],
    mode: 'manual-import',
    status: 'candidate',
    url: 'https://www.gsdata.cn/cooperate/cooperaterank',
    notes: '用于按传播力/WCI 等指标筛选公众号榜单账号和爆款文章，适合作为公众号来源池的榜单依据。',
    environment: 'Web ranking, manual review',
  },
  {
    id: 'xiguaji-ranking',
    name: '西瓜数据公众号榜单',
    platforms: ['wechat'],
    mode: 'manual-import',
    status: 'candidate',
    url: 'https://data.xiguaji.com/',
    notes: '用于公众号账号分析、热文发现和投放视角筛选；导出的账号/文章链接可粘贴进入媒体雷达候选池。',
    environment: 'Web ranking, account/login review',
  },
  {
    id: 'firecrawl-remote-mcp',
    name: 'Firecrawl Remote MCP',
    platforms: ['wechat', 'xiaohongshu', 'douyin', 'kuaishou', 'bilibili', 'weibo', 'zhihu', 'other'],
    mode: 'mcp',
    status: 'requires-review',
    url: 'https://mcp.firecrawl.dev/v2/mcp',
    notes: '通用网页抓取、搜索和结构化抽取候选，适合抓公开榜单页、公开文章页和网页线索；平台内评论/回复仍以公开可见且合规授权的专用采集器为准。',
    environment: 'Remote MCP, OAuth or Firecrawl API key',
  },
  {
    id: 'crawl4ai-local',
    name: 'Crawl4AI 本机公开网页雷达',
    platforms: ['wechat', 'xiaohongshu', 'douyin', 'kuaishou', 'bilibili', 'weibo', 'zhihu', 'v2ex', 'stackexchange', 'other'],
    mode: 'local-tool',
    status: 'ready-local',
    url: 'https://github.com/unclecode/crawl4ai',
    notes: 'Apache-2.0 的本机公开网页采集器，适合榜单、文章正文和公开链接发现；不处理登录态评论/回复，不接受 Cookie、代理或注入脚本，结果只进入候选池。',
    environment: 'Python 3.12, Crawl4AI 0.9.1, installed Edge channel',
  },
  {
    id: 'xpzouying-xiaohongshu-mcp',
    name: 'xpzouying/xiaohongshu-mcp',
    platforms: ['xiaohongshu'],
    mode: 'mcp',
    status: 'requires-review',
    url: 'https://github.com/xpzouying/xiaohongshu-mcp',
    notes: '支持搜索笔记、详情、评论和子评论，但同一服务也暴露发布、发表评论、回复、点赞和收藏等写操作。当前仓库未声明开源许可证，系统只考虑只读工具白名单，未经许可确认不进入商业生产。',
    environment: 'Go/Chrome, local HTTP MCP :18060, authorized login; read-only proxy required',
  },
  {
    id: 'panniantong-agent-reach',
    name: 'Panniantong/Agent-Reach',
    platforms: ['xiaohongshu', 'bilibili', 'weibo', 'other'],
    mode: 'open-source',
    status: 'requires-review',
    url: 'https://github.com/Panniantong/Agent-Reach',
    notes: 'MIT 多平台读取与搜索路由器，适合公开网页、B站、YouTube、Reddit 等候选发现。登录态平台必须使用 safe/dry-run 审核，Cookie 路线存在账号与凭据风险，不自动安装或启用。',
    environment: 'Python/Node/CLI bundle, safe mode only; explicit per-platform enablement',
  },
  {
    id: 'mvanhorn-last30days',
    name: 'mvanhorn/last30days-skill',
    platforms: ['xiaohongshu', 'bilibili', 'weibo', 'other'],
    mode: 'open-source',
    status: 'candidate',
    url: 'https://github.com/mvanhorn/last30days-skill',
    notes: 'MIT 的近30天多源趋势研究与热度综合层，可输出版本化 JSON 和研究简报。适合热点排序、群体观点和趋势交叉验证，不替代原始评论、回复关系与可追溯证据。',
    environment: 'Python 3.12+ skill/plugin; source keys and browser sessions are optional and must be separately approved',
  },
  {
    id: 'nanmicoder-mediacrawler',
    name: 'NanmiCoder/MediaCrawler',
    platforms: ['xiaohongshu', 'douyin', 'kuaishou', 'bilibili', 'weibo', 'zhihu'],
    mode: 'open-source',
    status: 'requires-review',
    url: 'https://github.com/NanmiCoder/MediaCrawler',
    notes: '多平台本地授权评估线路，可覆盖微博、小红书、抖音、快手等缺口平台；上游 README 存在学习/非商业限制声明，生产接入前必须完成许可、平台规则、账号授权、频控、评论/回复字段和审计确认。导出文件仍需通过回传质检后才能作为需求证据。',
    environment: 'Python/Playwright, browser cookies, license + platform review before production',
  },
  {
    id: 'dataabc-weibospider',
    name: 'dataabc/weiboSpider',
    platforms: ['weibo'],
    mode: 'open-source',
    status: 'candidate',
    url: 'https://github.com/dataabc/weiboSpider',
    notes: '微博内容与互动采集候选，适合作为微博专用适配器备选。',
    environment: 'Python, cookie-based collection',
  },
  {
    id: 'nghuyong-weibospider',
    name: 'nghuyong/WeiboSpider',
    platforms: ['weibo'],
    mode: 'open-source',
    status: 'requires-review',
    url: 'https://github.com/nghuyong/WeiboSpider',
    notes: '微博爬虫候选，仓库说明覆盖微博用户信息、微博内容、粉丝关注、转发、评论和关键词搜索等能力。接入前需验证当前微博访问限制、登录态、评论字段、二级回复和导出格式。',
    environment: 'Python/Scrapy, cookie or account review required',
  },
  {
    id: 'mashukui-xhs-one-spider',
    name: 'mashukui/xhs_one_spider',
    platforms: ['xiaohongshu'],
    mode: 'open-source',
    status: 'requires-review',
    url: 'https://github.com/mashukui/xhs_one_spider',
    notes: '小红书图形界面采集候选，适合优先评估笔记、评论、作者、发布时间和导出字段；必须使用授权登录态，不绕过平台限制。',
    environment: 'Windows/GUI, authorized account review required',
  },
  {
    id: 'crownoranges-douyin-comment',
    name: 'crownoranges/douyin_comment',
    platforms: ['douyin'],
    mode: 'open-source',
    status: 'requires-review',
    url: 'https://github.com/crownoranges/douyin_comment',
    notes: '抖音评论采集候选，适合评估视频评论和二级回复导出；接入前需验证登录态、频控、字段结构、断点续跑和平台合规边界。',
    environment: 'Python, browser/session review required',
  },
  {
    id: 'weibo-hot-ranking',
    name: '微博热搜 / 热榜',
    platforms: ['weibo'],
    mode: 'manual-import',
    status: 'candidate',
    url: 'https://s.weibo.com/top/summary',
    notes: '用于发现微博最高流量话题、热帖和高互动账号；热搜排名只作为采样权重，评论和回复才进入需求证据。',
    environment: 'Web ranking, manual review',
  },
  {
    id: 'quark-weibo-downloader',
    name: '微博无水印图片和视频下载器（夸克分享）',
    platforms: ['weibo'],
    mode: 'manual-import',
    status: 'requires-review',
    url: 'https://pan.quark.cn/s/b1a3b38577c2',
    notes: '只读审计显示该分享为单个 Windows EXE：微博无水印图片和视频下载器.exe，偏图片/视频下载，不是已验证评论/二级回复采集器。接入前必须先做本地沙箱安全审查，并验证是否能导出评论字段；未验证前不能作为客户需求报告证据来源。',
    environment: 'Quark share, Windows/local sandbox review; metadata-only probe available',
  },
  {
    id: 'bilibili-api-collect',
    name: 'SocialSisterYi/bilibili-API-collect',
    platforms: ['bilibili'],
    mode: 'open-source',
    status: 'requires-review',
    url: 'https://github.com/SocialSisterYi/bilibili-API-collect',
    notes: 'B 站 API 资料库，可用于实现更可控的 B 站评论适配器。',
    environment: 'API reference plus local collector',
  },
]

const CATEGORY_RULES: Array<{ category: DemandCategory; keywords: string[] }> = [
  {
    category: 'feature',
    keywords: [
      '功能',
      'feature',
      'features',
      '能不能',
      'can it',
      'can i',
      '增加',
      'add',
      '开发',
      'develop',
      '适配',
      'compatible',
      '接口',
      'api',
      'integration',
      'CAD',
      'cad',
      '天正',
      '中望',
      '浩辰',
      '能做什么',
    ],
  },
  {
    category: 'price',
    keywords: [
      '多少钱',
      '价格',
      '报价',
      '收费',
      '落地多少',
      '落地',
      '多钱',
      '多少公里',
      '太贵',
      '很贵',
      '贵吗',
      '贵不贵',
      '便宜',
      '预算',
      '付费',
      '套餐',
      '利润',
      '收入',
      'price',
      'pricing',
      'cost',
      'budget',
      'cheap',
      'cheaper',
      'affordable',
      'free',
      'paid',
      'subscription',
      'license',
    ],
  },
  {
    category: 'workflow',
    keywords: [
      '批量',
      'batch',
      '自动',
      'automatic',
      'automate',
      'automation',
      '流程',
      'workflow',
      '导入',
      'import',
      '导出',
      'export',
      '对接',
      'integrate',
      'integration',
      '效率',
      'efficient',
      'efficiency',
      '同步',
      'sync',
      '断点',
      'resume',
      '继续',
      '方案',
      'solution',
      '修改',
      '施工图',
      '第三方软件',
      '打开cad',
      '取代',
      '怎么换',
      '怎么充电',
      '设置',
      '保养',
      '维修',
      '快充',
      '慢充',
      '续航',
      '胎压',
      '雨刮器',
      '充电口',
      '刹车',
      '模板',
      '清单',
      '攻略',
      '抄作业',
      '作业',
      '流程表',
      '话术',
      '串词',
      '主持词',
      '仪式',
      '环节',
      '入场',
    ],
  },
  {
    category: 'quality',
    keywords: ['卡住', '失败', '错误', '不准', '慢', '崩', '闪退', '稳定', '乱码', '丢失', 'bug', 'error', 'issue', 'slow', 'crash', 'stable', 'reliable', 'broken'],
  },
  {
    category: 'service',
    keywords: [
      '客服',
      '售后',
      '教程',
      '培训',
      '安装',
      '部署',
      '远程',
      '指导',
      '文档',
      '司仪',
      '主持人',
      '主持词',
      '串词',
      '文案',
      '脚本',
      '方案',
      'support',
      'tutorial',
      'training',
      'install',
      'deploy',
      'documentation',
      'docs',
    ],
  },
  {
    category: 'trust',
    keywords: ['安全', '隐私', '权限', '合规', '审计', '风控', '封号', '数据泄露', '本地', '版权', '自主版权', 'security', 'privacy', 'permission', 'compliance', 'audit', 'self-hosted', 'local', 'copyright'],
  },
  {
    category: 'purchase',
    keywords: [
      '购买',
      '采购',
      '求推荐',
      '推荐一下',
      '哪家',
      '对比',
      '试用',
      '合作',
      '咨询',
      '联系',
      '求一下',
      '求一份',
      '同求',
      '礼貌求',
      '可以发',
      '发一下',
      '想要',
      '求链接',
      'buy',
      'purchase',
      'recommend',
      'recommendation',
      'alternative',
      'trial',
      'compare',
    ],
  },
]

const STAGE_RULES: Array<{ stage: DemandStage; keywords: string[] }> = [
  { stage: 'purchase', keywords: ['购买', '采购', '报价', '多少钱', '联系', '试用', '合作', 'buy', 'purchase', 'pricing', 'price', 'trial'] },
  {
    stage: 'evaluation',
    keywords: [
      '对比',
      '求推荐',
      '推荐一下',
      '哪家',
      '评测',
      '稳定吗',
      '好用吗',
      '能不能',
      '可以看看',
      '能做什么',
      '问题',
      '求一下',
      '求一份',
      '同求',
      '礼貌求',
      '可以发',
      '发一下',
      '想要',
      '想问',
      '请问',
      'recommend',
      'recommendation',
      'alternative',
      'compare',
      'review',
      'best',
    ],
  },
  { stage: 'retention', keywords: ['售后', '客服', '升级', '续费', '卡住', '失败', 'bug', '修复', 'support', 'upgrade', 'renew', 'failed', 'error', 'fix'] },
  { stage: 'awareness', keywords: ['是什么', '怎么用', '教程', '入门', '案例', '了解', 'what is', 'how to', 'tutorial', 'example'] },
]

const DEMAND_INTENT_WORDS = [
  '需要',
  'need',
  'needs',
  'looking for',
  'i am looking',
  'i need',
  '能不能',
  'can i',
  'can it',
  '有没有',
  'is there',
  'are there',
  '怎么用',
  'how to',
  '怎么做',
  '怎么换',
  '怎么充电',
  '怎么买',
  '怎么解决',
  '怎么办',
  '如何用',
  '如何买',
  '有什么',
  '需要什么',
  '哪家',
  '求推荐',
  '求一下',
  '求一份',
  '同求',
  '礼貌求',
  '可以发',
  '发一下',
  '想要',
  '想问',
  '请问',
  '抄作业',
  '求链接',
  'recommend',
  'recommendation',
  'suggest',
  'suggestion',
  '推荐一下',
  '多少钱',
  '多钱',
  '落地多少',
  '多少公里',
  'how much',
  '买什么',
  'what should i buy',
  '好用吗',
  'worth it',
  '稳定吗',
  '能做什么',
  '可以看看',
  '不准',
  '卡住',
  '失败',
  '麻烦',
  '太贵',
  'too expensive',
  '很贵',
  '贵吗',
  '贵不贵',
  '便宜',
  'affordable',
  'cheap',
  '预算',
  'budget',
  '采购',
  '试用',
  'trial',
  '部署',
  'deploy',
  '安装',
  'install',
  '增加',
  'add',
  '对接',
  'integrate',
  '批量',
  'batch',
  '自动',
  'automate',
  'automation',
  '导入',
  'import',
  '导出',
  'export',
  '隐私',
  'privacy',
  '权限',
  'permission',
  '版权',
  'copyright',
  '本地部署',
  'self-hosted',
]

const STRONG_DEMAND_INTENT_WORDS = [
  '求推荐',
  '求一下',
  '求一份',
  '同求',
  '礼貌求',
  '可以发',
  '发一下',
  '想要',
  '想问',
  '请问',
  '抄作业',
  '求链接',
  'recommend',
  'recommendation',
  'suggest',
  'suggestion',
  '推荐一下',
  '哪家',
  '哪个',
  '哪款',
  '多少钱',
  '多钱',
  '落地多少',
  '多少公里',
  'how much',
  '报价',
  '价格',
  '落地',
  'price',
  'pricing',
  '怎么买',
  'how to buy',
  '怎么用',
  'how to',
  '怎么解决',
  '有没有',
  'is there',
  'are there',
  '有无',
  '好用吗',
  'worth it',
  '稳定吗',
  '靠谱吗',
  '贵吗',
  '贵不贵',
  '采购',
  'purchase',
  'buy',
  '试用',
  'trial',
  '本地部署',
  'self-hosted',
  '隐私',
  'privacy',
  '权限',
  'permission',
  '版权',
  'copyright',
  '售后',
  '客服',
  '安装',
  'install',
  '部署',
  'deploy',
  '对接',
  'integrate',
  '批量',
  'batch',
  '导入',
  'import',
  '导出',
  'export',
  '报错',
  '卡住',
  '失败',
  '闪退',
  '乱码',
  '不准',
  '太贵',
  'too expensive',
  '预算',
  'budget',
]

const DEMAND_CONTEXT_WORDS = [
  '工具',
  'tool',
  'tools',
  '软件',
  'software',
  '平台',
  'platform',
  '系统',
  'system',
  '产品',
  'product',
  '服务',
  'service',
  '功能',
  '版本',
  '接口',
  'api',
  '插件',
  'plugin',
  '账号',
  '模型',
  'AI',
  'ai',
  'CAD',
  'cad',
  'APP',
  'app',
  '小程序',
  '数据',
  'data',
  '文件',
  'file',
  '图片',
  '视频',
  '评论',
  'comment',
  'comments',
  '回复',
  'reply',
  'replies',
  '教程',
  '文档',
  '模板',
  '清单',
  '攻略',
  '方案',
  '作业',
  '链接',
  '笔记',
  '话术',
  '文案',
  '脚本',
  '司仪',
  '主持人',
  '主持词',
  '串词',
  '婚礼',
  '备婚',
  '仪式',
  '环节',
  '入场',
  '客服',
  '售后',
  '隐私',
  '权限',
  '版权',
  '风控',
  '封号',
  '价格',
  'price',
  '报价',
  '预算',
  'budget',
  '购买',
  'buy',
  '采购',
  'purchase',
  '试用',
  'trial',
  '安装',
  'install',
  '部署',
  'deploy',
  '对接',
  'integrate',
  '导入',
  'import',
  '导出',
  'export',
  '批量',
  'batch',
  '自动',
  'automate',
  'automation',
  '报错',
  '卡住',
  '失败',
  '闪退',
  '乱码',
  '解析',
  'parse',
  '维修',
  '门票',
  '酒店',
  '空调',
  '手机',
  '电脑',
  '游戏',
  '活动',
  '模式',
  '车',
  '汽车',
  '新能源汽车',
  '新能源车',
  '电车',
  '车型',
  '比亚迪',
  '续航',
  '快充',
  '慢充',
  '充电',
  '充电口',
  '胎压',
  '雨刮器',
  '刹车',
  '保养',
  '维修',
  '落地',
  '国补',
]

const BROAD_CONTEXT_NOISE_WORDS = [
  '世界更美好',
  '全球霸权',
  '美国衰落',
  '祖国',
  '人族',
  '打call',
  '笑死',
  '哈哈',
]

const LOW_DEMAND_SOCIAL_WORDS = [
  '加油',
  '平安',
  '注意安全',
  '保重',
  '哈哈',
  '笑死',
  '打call',
  '第一',
  '围观',
  '吃瓜',
  '泪目',
  '辛苦了',
  '太棒了',
  '支持一下',
  '以和为贵',
  '怎么看的',
]

const POSITIVE_WORDS = ['好用', '稳定', '准确', '省事', '推荐', '满意', '清晰', '方便']
const NEGATIVE_WORDS = [
  '卡住',
  '失败',
  '错误',
  '慢',
  '贵',
  '麻烦',
  '不准',
  '崩',
  '乱码',
  '封号',
  '忽悠',
  '没利润',
  '盲目',
  '抽象',
]

const KEYWORD_BANK = [
  '公众号',
  '评论回复',
  '批量下载',
  '断点续跑',
  '自动化',
  '客户画像',
  '群体分析',
  '驾驶舱',
  '数据分析',
  '小红书',
  '抖音',
  '快手',
  'B站',
  '微博',
  '知乎',
  '导入',
  '导出',
  '报表',
  '本地部署',
  '云端部署',
  '访问控制',
  '审计日志',
  '权限',
  '价格',
  '准确率',
  '稳定性',
  '教程',
  '售后',
  '接口',
  '采集器',
  'CAD',
  'cad',
  '天正',
  '中望',
  '浩辰',
  'CLI',
  '命令行接口',
  '设计院',
  '设计师',
  '建筑设计',
  '施工图',
  '方案推敲',
  '参数化设计',
  '自主版权',
]

const PERSONA_RULES: Array<{ signal: string; keywords: string[] }> = [
  { signal: '企业采购', keywords: ['公司', '企业', '采购', '预算', '合同', '发票'] },
  { signal: '运营人员', keywords: ['运营', '投放', '内容', '账号', '涨粉', '评论'] },
  { signal: '产品研发', keywords: ['产品', '研发', '功能', '需求', '迭代', '接口'] },
  {
    signal: '工程设计人员',
    keywords: ['设计院', '设计师', '建筑设计', '施工图', '天正', 'CAD', 'cad', '中望', '浩辰'],
  },
  { signal: '数据分析', keywords: ['数据', '分析', '报表', '画像', '指标', '统计'] },
  { signal: '个人用户', keywords: ['个人', '自己', '小白', '新手', '试用'] },
  { signal: '管理者', keywords: ['老板', '负责人', '管理', '团队', '驾驶舱'] },
]

const CATEGORY_LABELS: Record<DemandCategory, string> = {
  feature: '功能需求',
  price: '价格敏感',
  workflow: '流程效率',
  quality: '质量稳定',
  service: '服务交付',
  trust: '安全信任',
  purchase: '采购意向',
  unknown: '未归类',
}

const CATEGORY_RESEARCH_GUIDANCE: Record<
  DemandCategory,
  { route: string; questions: string[]; metric: string }
> = {
  feature: {
    route: '把评论中提到的具体能力拆成兼容清单、最短操作路径和可演示原型，优先验证是否真的能替代现有工具中的高频步骤。',
    questions: [
      '这个功能现在用什么工具完成',
      '必须兼容哪些文件格式或行业软件',
      '如果只先做 20% 能力，哪一步最值得替代',
    ],
    metric: '访谈中明确表示“愿意试用/愿意迁移”的样本占比，以及核心任务完成时间下降幅度。',
  },
  price: {
    route: '先做轻量版本和付费边界测算，明确节省的人力、返工或采购成本，避免只按技术完整度定价。',
    questions: [
      '现在为同类工具或人工流程付多少钱',
      '什么情况下觉得价格不值',
      '按项目、席位还是本地部署更容易接受',
    ],
    metric: '可接受价格区间、试用转付费意向，以及用户愿意替换现有方案的最低收益阈值。',
  },
  workflow: {
    route: '围绕“导入、处理、导出、断点续跑、人工确认”搭最小闭环，让用户少切工具、少重复劳动。',
    questions: [
      '当前流程最容易卡在哪一步',
      '哪些环节必须保留人工确认',
      '失败后需要从哪里继续才不丢数据',
    ],
    metric: '单批任务完成时间、失败恢复耗时、人工点击次数和重复录入次数。',
  },
  quality: {
    route: '先建立稳定性与准确性验收集，把卡住、失败、乱码、丢失等问题变成可复现用例。',
    questions: [
      '最不能接受的失败场景是什么',
      '出错后需要保留哪些日志',
      '准确率低到多少会放弃使用',
    ],
    metric: '连续任务成功率、重复导入去重率、错误恢复率和人工复核通过率。',
  },
  service: {
    route: '把部署、教程、远程协助和问题反馈做成标准交付包，降低非技术用户启动成本。',
    questions: [
      '第一次部署最担心什么',
      '需要视频教程、文档还是远程协助',
      '出现问题希望多久响应',
    ],
    metric: '首次部署成功率、从安装到首份报告的用时、售后问题关闭时长。',
  },
  trust: {
    route: '优先补齐本地化、权限、审计日志和数据可删除能力，先解决“敢不敢用”。',
    questions: [
      '哪些数据绝不能上传云端',
      '谁可以查看原始评论和分析结果',
      '是否需要导出审计记录给管理层',
    ],
    metric: '可接受的数据存放方式、权限配置完成率、审计日志覆盖率。',
  },
  purchase: {
    route: '把采购意向样本转成试点名单，提供对比表、试用方案和明确交付范围。',
    questions: [
      '采购前需要看哪些对比指标',
      '试用多长时间能判断是否采购',
      '谁是实际使用者和最终拍板人',
    ],
    metric: '试点报名数、试用完成率、采购推进阶段和明确预算样本数。',
  },
  unknown: {
    route: '先人工复核未归类样本，补充行业词库，再决定是否新增需求类型。',
    questions: [
      '这条评论是在质疑、吐槽还是提出需求',
      '是否缺少行业上下文',
      '应该归入现有类型还是新建类型',
    ],
    metric: '未归类比例下降幅度，以及人工复核后一致归类的样本占比。',
  },
}

const STAGE_LABELS: Record<DemandStage, string> = {
  awareness: '认知',
  evaluation: '评估',
  purchase: '购买',
  retention: '留存',
  unknown: '未知',
}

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

const READINESS_LABELS: Record<MarketDemandReadiness['status'], string> = {
  empty: '无证据',
  collecting: '采集中',
  usable: '可初判',
  strong: '较稳定',
}

export async function getMarketDemandDashboard(): Promise<MarketDemandDashboard> {
  const [state, dropbox] = await Promise.all([
    loadState(),
    getMarketDemandDropboxStatus().catch(() => undefined),
  ])
  const observations = state.observations
  const demandObservations = observations.filter((item) => item.isDemandSignal)
  const activeSources = state.sources.filter((source) => source.status === 'tracking')
  const stalledSessions = state.sessions.filter((session) => session.status === 'stalled')
  const completedSessions = state.sessions.filter((session) => session.status === 'completed')
  const readiness = buildReadiness(state)
  const collectionLineInsights = buildCollectionLineInsights(state, dropbox?.tasks ?? [])
  const octopusSynthesis = buildOctopusSynthesis(collectionLineInsights, demandObservations, readiness)

  return {
    generatedAt: new Date().toISOString(),
    sourceLimit: MAX_SOURCES,
    metrics: [
      { key: 'sources', label: '来源数量', value: state.sources.length },
      { key: 'activeSources', label: '追踪中', value: activeSources.length },
      { key: 'observations', label: '评论样本', value: observations.length },
      { key: 'demandSignals', label: '需求证据', value: demandObservations.length },
      { key: 'readinessScore', label: '成熟度', value: readiness.score },
      { key: 'observationGap', label: '样本缺口', value: readiness.observationGap },
      { key: 'rankedObservations', label: '榜单证据', value: readiness.rankedObservationCount },
      { key: 'stalledSessions', label: '卡住任务', value: stalledSessions.length },
      { key: 'completedSessions', label: '完成任务', value: completedSessions.length },
    ],
    sources: state.sources,
    recentSessions: [...state.sessions]
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .slice(0, 12),
    recentImports: [...state.imports]
      .sort((a, b) => b.importedAt.localeCompare(a.importedAt))
      .slice(0, 8),
    candidates: [...state.candidates]
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .slice(0, MAX_CANDIDATES),
    recentRadarRuns: [...state.radarRuns]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 8),
    recentReports: [...state.reports]
      .sort((a, b) => b.generatedAt.localeCompare(a.generatedAt))
      .slice(0, 8),
    adapterCatalog: ADAPTER_CATALOG,
    readiness,
    categoryDistribution: countBy(demandObservations, (item) => item.demandCategory, CATEGORY_LABELS),
    stageDistribution: countBy(demandObservations, (item) => item.demandStage, STAGE_LABELS),
    platformDistribution: countBy(observations, (item) => item.platform, PLATFORM_LABELS),
    signalPlatformDistribution: countBy(demandObservations, (item) => item.platform, PLATFORM_LABELS),
    topKeywords: topCounts(demandObservations.flatMap((item) => item.keywords), 16),
    personaSignals: topCounts(demandObservations.flatMap((item) => item.personaSignals), 12),
    opportunities: buildOpportunities(demandObservations),
    collectionLineInsights,
    octopusSynthesis,
    latestObservations: [...demandObservations]
      .sort((a, b) => b.importedAt.localeCompare(a.importedAt))
      .slice(0, 18),
  }
}

export async function listMarketDemandSources(): Promise<MarketDemandSource[]> {
  const state = await loadState()
  return state.sources
}

export async function generateMarketDemandReport(): Promise<MarketDemandReportResult> {
  const state = await loadState()
  reanalyzeObservations(state)
  await saveState(state)
  const dashboard = await getMarketDemandDashboard()
  const now = new Date().toISOString()
  const id = crypto.randomUUID()
  const fileName = `customer-demand-report-${compactDate(now)}.md`
  const summary = buildReportSummary(dashboard)
  const report: MarketDemandReport = {
    id,
    title: '客户需求报告',
    generatedAt: now,
    fileName,
    url: `/api/market-demand/reports/${id}/download`,
    summary,
    sourceCount: dashboard.sources.length,
    observationCount: metricValue(dashboard.metrics, 'observations'),
    opportunityCount: dashboard.opportunities.length,
  }
  const markdown = buildCustomerDemandMarkdown(report, dashboard)

  await fs.mkdir(REPORT_DIR, { recursive: true })
  await fs.writeFile(path.join(REPORT_DIR, fileName), markdown, 'utf-8')
  state.reports = [report, ...state.reports].slice(0, MAX_REPORTS)
  await saveState(state)
  return { report, markdown }
}

export async function readMarketDemandReport(id: string): Promise<{
  report: MarketDemandReport
  markdown: string
  filePath: string
}> {
  const state = await loadState()
  const report = state.reports.find((item) => item.id === id)
  if (!report) throw new HttpError(404, '未找到客户需求报告')
  const filePath = path.join(REPORT_DIR, report.fileName)
  const markdown = await fs.readFile(filePath, 'utf-8')
  return { report, markdown, filePath }
}

export async function searchMarketDemandCandidates(input: MarketDemandRadarSearchInput): Promise<{
  run: MarketDemandRadarRun
  candidates: MarketDemandRadarCandidate[]
}> {
  const query = requiredText(input.query, '搜索关键词')
  const platform = parsePlatform(input.platform)
  const limit = clampLimit(input.limit, 30)
  const state = await loadState()
  const searchResponse = await aggregateSearch({
    query: buildRadarQuery(query, platform),
    intent: platform === 'wechat' ? 'wechat' : 'general',
    engines: platform === 'wechat' ? ['wechat'] : undefined,
    limit,
  })
  const now = new Date().toISOString()
  const existingUrls = new Set([
    ...state.sources.map((source) => normalizeUrl(source.url)),
    ...state.candidates.map((candidate) => normalizeUrl(candidate.url)),
  ])
  const nextCandidates: MarketDemandRadarCandidate[] = []
  let skippedCount = 0

  for (const result of searchResponse.results) {
    const normalizedUrl = normalizeUrl(result.url)
    if (!normalizedUrl || existingUrls.has(normalizedUrl)) {
      skippedCount += 1
      continue
    }
    existingUrls.add(normalizedUrl)
    nextCandidates.push({
      id: crypto.randomUUID(),
      platform,
      title: cleanText(result.title) || result.url,
      url: result.url,
      snippet: cleanText(result.snippet),
      keyword: query,
      engine: result.engine,
      score: result.score,
      rankingSource: '',
      rank: '',
      heatScore: '',
      publishedAt: '',
      status: 'new',
      createdAt: now,
      updatedAt: now,
    })
  }

  const run: MarketDemandRadarRun = {
    id: crypto.randomUUID(),
    query,
    platform,
    limit,
    acceptedCount: nextCandidates.length,
    skippedCount,
    failedEngines: searchResponse.failedEngines.map((item) => `${item.engine}: ${item.error}`),
    createdAt: now,
  }

  state.candidates = [...nextCandidates, ...state.candidates].slice(0, MAX_CANDIDATES)
  state.radarRuns.unshift(run)
  await saveState(state)
  return { run, candidates: nextCandidates }
}

export async function addMarketDemandCandidates(
  inputs: MarketDemandCandidateInput[],
): Promise<MarketDemandRadarCandidate[]> {
  const state = await loadState()
  const now = new Date().toISOString()
  const existingUrls = new Set([
    ...state.sources.map((source) => normalizeUrl(source.url)),
    ...state.candidates.map((candidate) => normalizeUrl(candidate.url)),
  ])
  const candidates: MarketDemandRadarCandidate[] = []

  for (const input of inputs.slice(0, MAX_CANDIDATES)) {
    const url = requiredText(input.url, '候选网址')
    const normalizedUrl = normalizeUrl(url)
    if (!normalizedUrl || existingUrls.has(normalizedUrl)) continue
    existingUrls.add(normalizedUrl)
    candidates.push({
      id: crypto.randomUUID(),
      platform: parsePlatform(input.platform),
      title: cleanText(input.title) || url,
      url,
      snippet: cleanText(input.snippet),
      keyword: cleanText(input.keyword),
      engine: cleanText(input.engine) || 'manual',
      score: typeof input.score === 'number' && Number.isFinite(input.score) ? input.score : 0,
      rankingSource: cleanText(input.rankingSource),
      rank: cleanText(input.rank),
      heatScore: cleanText(input.heatScore),
      publishedAt: cleanText(input.publishedAt),
      status: 'new',
      createdAt: now,
      updatedAt: now,
    })
  }

  state.candidates = [...candidates, ...state.candidates].slice(0, MAX_CANDIDATES)
  await saveState(state)
  return candidates
}

export async function promoteMarketDemandCandidate(id: string): Promise<MarketDemandSource> {
  const state = await loadState()
  const candidate = state.candidates.find((item) => item.id === id)
  if (!candidate) throw new HttpError(404, '未找到雷达候选')
  if (candidate.status === 'accepted' && candidate.acceptedSourceId) {
    const source = state.sources.find((item) => item.id === candidate.acceptedSourceId)
    if (source) return source
  }
  if (state.sources.length >= MAX_SOURCES) {
    throw new HttpError(400, `最多只能追踪 ${MAX_SOURCES} 个媒体来源`)
  }

  const now = new Date().toISOString()
  const source = sourceFromCandidate(candidate, now)

  state.sources.unshift(source)
  candidate.status = 'accepted'
  candidate.acceptedSourceId = source.id
  candidate.updatedAt = now
  await saveState(state)
  return source
}

export async function promoteMarketDemandCandidates(
  input: MarketDemandBulkPromoteInput,
): Promise<MarketDemandBulkPromoteResult> {
  const state = await loadState()
  const ids = Array.isArray(input.ids)
    ? new Set(input.ids.map((item) => String(item).trim()).filter(Boolean))
    : undefined
  const platform = input.platform ? parsePlatform(input.platform) : undefined
  const limit = clampLimit(input.limit, MAX_CANDIDATES)
  const now = new Date().toISOString()
  const sources: MarketDemandSource[] = []
  let skippedCount = 0

  for (const candidate of state.candidates) {
    if (sources.length >= limit) break
    if (ids && !ids.has(candidate.id)) continue
    if (platform && candidate.platform !== platform) continue
    if (candidate.status !== 'new') {
      skippedCount += 1
      continue
    }
    if (state.sources.length + sources.length >= MAX_SOURCES) break

    const source = sourceFromCandidate(candidate, now)
    sources.push(source)
    candidate.status = 'accepted'
    candidate.acceptedSourceId = source.id
    candidate.updatedAt = now
  }

  state.sources = [...sources, ...state.sources].slice(0, MAX_SOURCES)
  await saveState(state)
  return {
    sources,
    promotedCount: sources.length,
    skippedCount,
  }
}

export async function ignoreMarketDemandCandidate(id: string): Promise<MarketDemandRadarCandidate> {
  const state = await loadState()
  const candidate = state.candidates.find((item) => item.id === id)
  if (!candidate) throw new HttpError(404, '未找到雷达候选')
  candidate.status = 'ignored'
  candidate.updatedAt = new Date().toISOString()
  await saveState(state)
  return candidate
}

export async function createMarketDemandSource(
  input: MarketDemandSourceInput,
): Promise<MarketDemandSource> {
  const state = await loadState()
  if (state.sources.length >= MAX_SOURCES) {
    throw new HttpError(400, `最多只能追踪 ${MAX_SOURCES} 个媒体来源`)
  }

  const now = new Date().toISOString()
  const source: MarketDemandSource = {
    id: crypto.randomUUID(),
    platform: parsePlatform(input.platform),
    name: requiredText(input.name, '来源名称'),
    url: requiredText(input.url, '来源网址'),
    keyword: cleanText(input.keyword),
    priority: clampPriority(input.priority),
    status: parseSourceStatus(input.status),
    tags: normalizeTags(input.tags),
    notes: cleanText(input.notes),
    rankingSource: '',
    rank: '',
    heatScore: '',
    rankingPublishedAt: '',
    createdAt: now,
    updatedAt: now,
    totalImported: 0,
  }

  state.sources.unshift(source)
  await saveState(state)
  return source
}

export async function updateMarketDemandSource(
  id: string,
  input: MarketDemandSourceInput,
): Promise<MarketDemandSource> {
  const state = await loadState()
  const source = state.sources.find((item) => item.id === id)
  if (!source) throw new HttpError(404, '未找到媒体来源')

  if (input.platform) source.platform = parsePlatform(input.platform)
  if (input.name !== undefined) source.name = requiredText(input.name, '来源名称')
  if (input.url !== undefined) source.url = requiredText(input.url, '来源网址')
  if (input.keyword !== undefined) source.keyword = cleanText(input.keyword)
  if (input.priority !== undefined) source.priority = clampPriority(input.priority)
  if (input.status !== undefined) source.status = parseSourceStatus(input.status)
  if (input.tags !== undefined) source.tags = normalizeTags(input.tags)
  if (input.notes !== undefined) source.notes = cleanText(input.notes)
  source.updatedAt = new Date().toISOString()

  await saveState(state)
  return source
}

export async function createMarketDemandSession(
  input: MarketDemandSessionInput,
): Promise<MarketDemandDownloadSession> {
  const state = await loadState()
  const source = state.sources.find((item) => item.id === input.sourceId)
  if (!source) throw new HttpError(404, '请先选择媒体来源')

  const startPage = normalizePage(input.startPage ?? source.lastCheckpointPage ?? 1)
  const now = new Date().toISOString()
  const session: MarketDemandDownloadSession = {
    id: crypto.randomUUID(),
    sourceId: source.id,
    sourceName: source.name,
    platform: source.platform,
    url: source.url,
    downloader: cleanText(input.downloader) || 'wechat-batch-tool-46',
    startPage,
    currentPage: normalizePage(input.currentPage ?? startPage),
    status: input.status
      ? parseSessionStatus(input.status)
      : source.platform === 'wechat'
        ? 'waiting-wechat-click'
        : 'queued',
    keyStatus: input.keyStatus
      ? parseKeyStatus(input.keyStatus)
      : source.platform === 'wechat'
        ? 'waiting'
        : 'not-started',
    onlyCommentsAndReplies: true,
    operatorHint:
      source.platform === 'wechat'
        ? '复制链接到文件传输助手，在微信中点击后等待工具提示密钥获取成功。'
        : '按适配器说明完成登录、频控和评论字段验证后再启动采集。',
    notes: cleanText(input.notes),
    createdAt: now,
    updatedAt: now,
  }

  state.sessions.unshift(session)
  source.lastCheckpointPage = startPage
  source.updatedAt = now
  await saveState(state)
  return session
}

export async function updateMarketDemandSession(
  id: string,
  input: MarketDemandSessionInput,
): Promise<MarketDemandDownloadSession> {
  const state = await loadState()
  const session = state.sessions.find((item) => item.id === id)
  if (!session) throw new HttpError(404, '未找到下载任务')

  if (input.currentPage !== undefined) session.currentPage = normalizePage(input.currentPage)
  if (input.startPage !== undefined) session.startPage = normalizePage(input.startPage)
  if (input.status !== undefined) session.status = parseSessionStatus(input.status)
  if (input.keyStatus !== undefined) session.keyStatus = parseKeyStatus(input.keyStatus)
  if (input.downloader !== undefined) session.downloader = cleanText(input.downloader)
  if (input.notes !== undefined) session.notes = cleanText(input.notes)
  session.updatedAt = new Date().toISOString()

  const source = state.sources.find((item) => item.id === session.sourceId)
  if (source) {
    source.lastCheckpointPage = session.currentPage
    source.lastRunAt = session.updatedAt
    source.updatedAt = session.updatedAt
    if (session.status === 'completed') source.status = 'completed'
  }

  await saveState(state)
  return session
}

export async function importMarketDemandObservations(
  options: MarketDemandImportOptions,
): Promise<MarketDemandImportBatch> {
  const state = await loadState()
  const source = options.sourceId
    ? state.sources.find((item) => item.id === options.sourceId)
    : undefined
  const platform = source?.platform ?? options.platform
  const sourceName = source?.name ?? (cleanText(options.sourceName) || '未指定来源')
  const rows = await parseImportRows(options.fileName, options.buffer)
  const now = new Date().toISOString()
  const seen = new Set(state.observations.map((item) => observationFingerprint(item)))
  const nextObservations: MarketDemandObservation[] = []
  let skippedCount = 0
  let blockedCount = 0
  const blockingWarnings = new Set<string>()

  for (const row of rows) {
    const content = firstValue(row, [
      'content',
      'contentText',
      'content_text',
      'text',
      'textRaw',
      'text_raw',
      'body',
      'message',
      'comment',
      'comment_content',
      'commentContent',
      'comment_text',
      'commentText',
      'reply',
      'reply_content',
      'replyContent',
      'reply_text',
      'replyText',
      'rootComment',
      'root_comment',
      'subComment',
      'sub_comment',
      'noteDesc',
      'desc',
      '评论',
      '评论内容',
      '回复',
      '回复内容',
      '内容',
      '正文',
      '文本',
      '留言',
      '笔记内容',
    ])
    if (!content) {
      skippedCount += 1
      continue
    }

    const contentWarnings = collectorContentWarnings([{
      platform,
      sourceName,
      rankingSource: '',
      rank: '',
      heatScore: '',
      publishedAt: '',
      articleTitle: '',
      articleUrl: '',
      author: '',
      content,
      replyTo: '',
    } satisfies NormalizedCollectorRow])
    if (hasBlockingCollectorContentWarning(contentWarnings)) {
      blockedCount += 1
      skippedCount += 1
      for (const warning of contentWarnings) blockingWarnings.add(warning)
      continue
    }

    const analysis = analyzeContent(content)
    const rankingSource = firstValue(row, [
      'rankingSource',
      'ranking',
      'rankSource',
      'rank_source',
      'hotSource',
      'hot_source',
      'topic',
      'topicName',
      'topic_name',
      'source',
      'board',
      '榜单来源',
      '榜单名称',
      '热榜来源',
      '话题',
      '热搜',
    ]) || source?.rankingSource || ''
    const rank = firstValue(row, [
      'rank',
      'rankingRank',
      'ranking_rank',
      'hotRank',
      'hot_rank',
      'index',
      'position',
      '榜单排名',
      '排名',
      '热搜排名',
    ]) || source?.rank || ''
    const score = firstValue(row, [
      'score',
      'hotScore',
      'hot_score',
      'heat',
      'heatScore',
      'heat_score',
      'likeCount',
      'like_count',
      'likes',
      'commentCount',
      'comment_count',
      'subCommentCount',
      'sub_comment_count',
      'reposts',
      'repostsCount',
      'reposts_count',
      'shares',
      'shareCount',
      'share_count',
      'attitudesCount',
      'attitudes_count',
      '榜单分数',
      '热度分',
      '热度',
      '点赞数',
      '评论数',
      '转发数',
    ]) || source?.heatScore || ''
    const observation: MarketDemandObservation = {
      id: crypto.randomUUID(),
      sourceId: source?.id ?? options.sourceId,
      sourceName,
      platform,
      articleTitle: firstValue(row, [
        'articleTitle',
        'article_title',
        'postTitle',
        'post_title',
        'noteTitle',
        'note_title',
        'videoTitle',
        'video_title',
        'awemeDesc',
        'aweme_desc',
        'title',
        'topic',
        '文章标题',
        '标题',
        '帖子标题',
        '笔记标题',
        '话题',
      ]),
      articleUrl: firstValue(row, [
        'articleUrl',
        'article_url',
        'postUrl',
        'post_url',
        'noteUrl',
        'note_url',
        'note_url_h5',
        'shareUrl',
        'share_url',
        'videoUrl',
        'video_url',
        'url',
        'link',
        'href',
        'mid',
        '文章链接',
        '链接',
        '帖子链接',
        '笔记链接',
      ]),
      author: firstValue(row, [
        'author',
        'nickname',
        'nickName',
        'nick_name',
        'userNickname',
        'user_nickname',
        'screenName',
        'screen_name',
        'user',
        'userName',
        'user_name',
        'name',
        'owner',
        '用户名',
        '昵称',
        '评论人',
        '作者',
      ]),
      content,
      replyTo: firstValue(row, [
        'replyTo',
        'reply_to',
        'parent',
        'parentUser',
        'parent_user',
        'parentCommentId',
        'parent_comment_id',
        'rootCommentId',
        'root_comment_id',
        'targetCommentId',
        'target_comment_id',
        'target',
        '回复对象',
        '被回复人',
        '父评论',
      ]),
      publishedAt: firstValue(row, [
        'publishedAt',
        'published_at',
        'createdAt',
        'created_at',
        'createdTime',
        'created_time',
        'createTime',
        'create_time',
        'commentTime',
        'comment_time',
        'lastModifyTs',
        'last_modify_ts',
        'time',
        'date',
        'datetime',
        '发布时间',
        '评论时间',
        '时间',
        '日期',
      ]),
      rankingSource,
      rank,
      score,
      importedAt: now,
      demandCategory: analysis.category,
      demandStage: analysis.stage,
      isDemandSignal: analysis.isDemandSignal,
      demandSignalScore: analysis.demandSignalScore,
      demandSignalReason: analysis.demandSignalReason,
      sentimentScore: analysis.sentimentScore,
      keywords: analysis.keywords,
      personaSignals: analysis.personaSignals,
    }

    const fingerprint = observationFingerprint(observation)
    if (seen.has(fingerprint)) {
      skippedCount += 1
      continue
    }
    seen.add(fingerprint)
    nextObservations.push(observation)
  }

  if (!nextObservations.length && blockedCount > 0) {
    throw new HttpError(
      422,
      `导入文件只包含占位、模板提示或登录/验证码错误页：${[...blockingWarnings].join('；')}`,
    )
  }

  const batch: MarketDemandImportBatch = {
    id: crypto.randomUUID(),
    fileName: options.fileName,
    platform,
    sourceId: source?.id ?? options.sourceId,
    sourceName,
    importedAt: now,
    rowCount: rows.length,
    acceptedCount: nextObservations.length,
    skippedCount,
  }

  state.observations = [...nextObservations, ...state.observations].slice(0, MAX_OBSERVATIONS)
  state.imports.unshift(batch)
  if (source) {
    source.totalImported += nextObservations.length
    source.lastRunAt = now
    source.updatedAt = now
  }
  await saveState(state)
  return batch
}

export async function writeMarketDemandAudit(
  action: string,
  actor: string,
  payload: unknown,
): Promise<void> {
  await fs.mkdir(path.dirname(AUDIT_FILE), { recursive: true })
  const line = JSON.stringify({
    ts: new Date().toISOString(),
    action,
    actor,
    payload,
  })
  await fs.appendFile(AUDIT_FILE, `${line}\n`, 'utf-8')
}

export async function listMarketDemandAudit(limit = 50): Promise<MarketDemandAuditTrail> {
  const normalizedLimit = Math.min(200, Math.max(1, Math.floor(limit)))
  const text = await fs.readFile(AUDIT_FILE, 'utf-8').catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') return ''
    throw error
  })
  const entries = text
    .split(/\r?\n/)
    .map((line, index) => parseAuditLine(line, index))
    .filter((entry): entry is MarketDemandAuditTrail['entries'][number] => Boolean(entry))
  const counts = new Map<string, number>()
  for (const entry of entries) counts.set(entry.action, (counts.get(entry.action) ?? 0) + 1)
  return {
    generatedAt: new Date().toISOString(),
    file: AUDIT_FILE,
    total: entries.length,
    entries: [...entries].reverse().slice(0, normalizedLimit),
    actions: [...counts.entries()]
      .map(([action, count]) => ({ action, count }))
      .sort((a, b) => b.count - a.count || a.action.localeCompare(b.action)),
  }
}

export function getMarketDemandAdapters(): MarketDemandAdapter[] {
  return ADAPTER_CATALOG
}

function parseAuditLine(
  line: string,
  index: number,
): MarketDemandAuditTrail['entries'][number] | undefined {
  const trimmed = line.trim()
  if (!trimmed) return undefined
  try {
    const parsed = JSON.parse(trimmed) as Record<string, unknown>
    const ts = typeof parsed.ts === 'string' ? parsed.ts : ''
    const action = typeof parsed.action === 'string' ? parsed.action : 'unknown'
    const actor = typeof parsed.actor === 'string' ? parsed.actor : 'unknown'
    return {
      id: `${ts || 'audit'}-${index}`,
      ts: ts || new Date(0).toISOString(),
      action,
      actor,
      payload: parsed.payload,
    }
  } catch {
    return {
      id: `unparsed-${index}`,
      ts: new Date(0).toISOString(),
      action: 'audit.unparsed',
      actor: 'unknown',
      payload: { line: trimmed.slice(0, 500) },
    }
  }
}

function loadState(): Promise<MarketDemandState> {
  return readJson<MarketDemandState>(STORE_FILE, DEFAULT_STATE).then(normalizeState)
}

function saveState(state: MarketDemandState): Promise<void> {
  state.updatedAt = new Date().toISOString()
  return writeJson(STORE_FILE, state)
}

function normalizeState(state: MarketDemandState): MarketDemandState {
  return {
    sources: Array.isArray(state.sources)
      ? state.sources.map((item) => ({
          ...item,
          platform: inferOpenCommunityPlatform(item.platform, item.name, item.url, item.rankingSource),
          rankingSource: item.rankingSource ?? '',
          rank: item.rank ?? '',
          heatScore: item.heatScore ?? '',
          rankingPublishedAt: item.rankingPublishedAt ?? '',
        }))
      : [],
    sessions: Array.isArray(state.sessions) ? state.sessions : [],
    observations: Array.isArray(state.observations)
      ? state.observations.map((item) => {
          const analysis = analyzeContent(item.content ?? '')
          return {
            ...item,
            platform: inferOpenCommunityPlatform(
              item.platform,
              item.sourceName,
              item.articleUrl,
              item.rankingSource,
            ),
            rankingSource: item.rankingSource ?? '',
            rank: item.rank ?? '',
            score: item.score ?? '',
            isDemandSignal: item.isDemandSignal ?? analysis.isDemandSignal,
            demandSignalScore: item.demandSignalScore ?? analysis.demandSignalScore,
            demandSignalReason: item.demandSignalReason ?? analysis.demandSignalReason,
          }
        })
      : [],
    imports: Array.isArray(state.imports)
      ? state.imports.map((item) => ({
          ...item,
          platform: inferOpenCommunityPlatform(item.platform, item.sourceName, item.fileName),
        }))
      : [],
    candidates: Array.isArray(state.candidates)
      ? state.candidates.map((item) => ({
          ...item,
          rankingSource: item.rankingSource ?? '',
          rank: item.rank ?? '',
          heatScore: item.heatScore ?? '',
          publishedAt: item.publishedAt ?? '',
        }))
      : [],
    radarRuns: Array.isArray(state.radarRuns) ? state.radarRuns : [],
    reports: Array.isArray(state.reports) ? state.reports : [],
    updatedAt: state.updatedAt || new Date(0).toISOString(),
  }
}

function inferOpenCommunityPlatform(
  platform: MarketPlatform,
  ...signals: Array<string | undefined>
): MarketPlatform {
  if (platform && platform !== 'other') return platform
  const text = signals.filter(Boolean).join(' ').toLowerCase()
  if (text.includes('v2ex')) return 'v2ex'
  if (text.includes('stack exchange') || text.includes('stackexchange')) return 'stackexchange'
  return platform || 'other'
}

function parsePlatform(value: unknown): MarketPlatform {
  if (typeof value === 'string' && PLATFORMS.has(value as MarketPlatform)) {
    return value as MarketPlatform
  }
  return 'wechat'
}

function parseSourceStatus(value: unknown): MarketDemandSourceStatus {
  if (typeof value === 'string' && SOURCE_STATUSES.has(value as MarketDemandSourceStatus)) {
    return value as MarketDemandSourceStatus
  }
  return 'tracking'
}

function parseSessionStatus(value: unknown): MarketDemandSessionStatus {
  if (typeof value === 'string' && SESSION_STATUSES.has(value as MarketDemandSessionStatus)) {
    return value as MarketDemandSessionStatus
  }
  return 'queued'
}

function parseKeyStatus(value: unknown): MarketDemandKeyStatus {
  if (typeof value === 'string' && KEY_STATUSES.has(value as MarketDemandKeyStatus)) {
    return value as MarketDemandKeyStatus
  }
  return 'not-started'
}

function requiredText(value: unknown, label: string): string {
  const text = cleanText(value)
  if (!text) throw new HttpError(400, `${label}必填`)
  return text
}

function cleanText(value: unknown): string {
  return typeof value === 'string' ? value.trim().slice(0, 2000) : ''
}

function clampPriority(value: unknown): number {
  const parsed = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(parsed)) return 3
  return Math.min(5, Math.max(1, Math.round(parsed)))
}

function clampLimit(value: unknown, max: number): number {
  const parsed = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(parsed)) return 10
  return Math.min(max, Math.max(1, Math.floor(parsed)))
}

function compactDate(value: string): string {
  return value.replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z').replace('T', '-')
}

function metricValue(metrics: MarketDemandMetric[], key: string): number {
  return metrics.find((item) => item.key === key)?.value ?? 0
}

function buildReadiness(state: MarketDemandState): MarketDemandReadiness {
  const observations = state.observations
  const demandObservations = observations.filter((item) => item.isDemandSignal)
  const observationCount = observations.length
  const classifiedObservationCount = demandObservations.length
  const rankedObservationCount = observations.filter(
    (item) => item.rankingSource || item.rank || item.score,
  ).length
  const platformCount = new Set(observations.map((item) => item.platform)).size
  const signalPlatformCounts = countPlatformValues(demandObservations)
  const signalPlatformCount = signalPlatformCounts.length
  const dominantSignal = signalPlatformCounts[0]
  const dominantSignalPlatform = dominantSignal ? PLATFORM_LABELS[dominantSignal.platform] : ''
  const dominantSignalPlatformShare =
    classifiedObservationCount > 0 && dominantSignal
      ? dominantSignal.value / classifiedObservationCount
      : 0
  const openCandidateCount = state.candidates.filter((item) => item.status === 'new').length
  const activeSourceCount = state.sources.filter((item) => item.status === 'tracking').length
  const pipelineCount = openCandidateCount + activeSourceCount
  const chineseExpansionSignalPlatforms = new Set(
    demandObservations
      .filter((item) => CHINESE_SOCIAL_EXPANSION_PLATFORMS.has(item.platform))
      .map((item) => item.platform),
  )
  const missingChineseExpansionPlatforms = [...CHINESE_SOCIAL_EXPANSION_PLATFORMS].filter(
    (platform) => !chineseExpansionSignalPlatforms.has(platform),
  )
  const chineseExpansionSignalGap = Math.max(
    0,
    MIN_CHINESE_SOCIAL_SIGNAL_PLATFORMS - chineseExpansionSignalPlatforms.size,
  )

  const observationGap = Math.max(0, MIN_REPORT_OBSERVATIONS - observationCount)
  const recommendedObservationGap = Math.max(0, RECOMMENDED_REPORT_OBSERVATIONS - observationCount)
  const classifiedObservationGap = Math.max(0, MIN_REPORT_OBSERVATIONS - classifiedObservationCount)
  const rankedObservationGap = Math.max(0, MIN_RANKED_OBSERVATIONS - rankedObservationCount)
  const platformGap = Math.max(0, MIN_REPORT_PLATFORMS - platformCount)
  const signalPlatformGap = Math.max(0, MIN_SIGNAL_PLATFORMS - signalPlatformCount)
  const candidateGap = Math.max(0, MIN_PIPELINE_ITEMS - pipelineCount)
  const signalBalanceProgress =
    dominantSignalPlatformShare === 0
      ? 0
      : Math.max(
          0,
          Math.min(
            1,
            1 -
              Math.max(0, dominantSignalPlatformShare - MAX_DOMINANT_SIGNAL_SHARE) /
                (1 - MAX_DOMINANT_SIGNAL_SHARE),
          ),
        )
  const baseScore = Math.round(
    progress(observationCount, MIN_REPORT_OBSERVATIONS) * 15 +
      progress(rankedObservationCount, MIN_RANKED_OBSERVATIONS) * 15 +
      progress(platformCount, MIN_REPORT_PLATFORMS) * 5 +
      progress(signalPlatformCount, MIN_SIGNAL_PLATFORMS) * 15 +
      progress(pipelineCount, MIN_PIPELINE_ITEMS) * 10 +
      progress(observationCount, RECOMMENDED_REPORT_OBSERVATIONS) * 15 +
      progress(classifiedObservationCount, MIN_REPORT_OBSERVATIONS) * 15 +
      signalBalanceProgress * 10,
  )
  const chineseExpansionScoreCap =
    chineseExpansionSignalGap > 0
      ? CHINESE_SOCIAL_SCORE_CAPS[
          Math.min(chineseExpansionSignalPlatforms.size, CHINESE_SOCIAL_SCORE_CAPS.length - 1)
        ]
      : 100
  const score = Math.min(baseScore, chineseExpansionScoreCap)
  const signalBalanceOk =
    classifiedObservationCount === 0 || dominantSignalPlatformShare <= MAX_DOMINANT_SIGNAL_SHARE
  const strongSignalBalanceOk =
    classifiedObservationCount === 0 || dominantSignalPlatformShare <= MAX_STRONG_DOMINANT_SIGNAL_SHARE
  const status =
    observationCount === 0
      ? 'empty'
      : observationCount >= RECOMMENDED_REPORT_OBSERVATIONS &&
          rankedObservationGap === 0 &&
          classifiedObservationGap === 0 &&
          platformGap === 0 &&
          signalPlatformGap === 0 &&
          strongSignalBalanceOk &&
          candidateGap === 0 &&
          chineseExpansionSignalGap === 0
        ? 'strong'
        : observationGap === 0 &&
            rankedObservationGap === 0 &&
            platformGap === 0 &&
            classifiedObservationGap === 0 &&
            signalPlatformGap === 0 &&
            chineseExpansionSignalGap === 0 &&
            signalBalanceOk
          ? 'usable'
          : 'collecting'
  const checklist: string[] = []

  if (candidateGap > 0) {
    checklist.push(`先补 ${candidateGap} 条榜单候选或追踪来源，优先来自新榜热文、微博热搜和高流量账号。`)
  }
  if (observationGap > 0) {
    checklist.push(`继续导入 ${observationGap} 条评论/回复，达到 ${MIN_REPORT_OBSERVATIONS} 条最小报告样本。`)
  }
  if (rankedObservationGap > 0) {
    checklist.push(`补 ${rankedObservationGap} 条带榜单来源/排名/热度的评论证据，确保报告能追溯到高流量入口。`)
  }
  if (classifiedObservationGap > 0) {
    checklist.push(`补 ${classifiedObservationGap} 条有效需求证据，优先采集提问、购买、求推荐、功能诉求、价格和质量反馈类评论。`)
  }
  if (platformGap > 0) {
    checklist.push(`至少再覆盖 ${platformGap} 个平台，建议优先补微博热帖评论或公众号爆文留言。`)
  }
  if (signalPlatformGap > 0) {
    checklist.push(`再补 ${signalPlatformGap} 个有有效需求证据的平台，优先补微博热帖评论、公众号爆文留言、小红书/知乎求推荐评论。`)
  }
  if (classifiedObservationCount > 0 && dominantSignalPlatformShare > MAX_DOMINANT_SIGNAL_SHARE) {
    checklist.push(`有效需求证据过度集中在${dominantSignalPlatform}（${Math.round(dominantSignalPlatformShare * 100)}%），需要补其他平台后再作为全网结论。`)
  }
  if (classifiedObservationCount > 0 && chineseExpansionSignalGap > 0) {
    const missingLabels = missingChineseExpansionPlatforms.map((platform) => PLATFORM_LABELS[platform]).join('、')
    checklist.push(
      `中文高流量社媒有效评论信号还只覆盖 ${chineseExpansionSignalPlatforms.size}/${MIN_CHINESE_SOCIAL_SIGNAL_PLATFORMS} 个关键平台，仍缺 ${missingLabels}；V2EX、Stack Exchange 等开放社区只能作为辅助线路。`,
    )
  }
  if (observationGap === 0 && recommendedObservationGap > 0) {
    checklist.push(`已过最小门槛，但还差 ${recommendedObservationGap} 条达到 ${RECOMMENDED_REPORT_OBSERVATIONS} 条推荐样本。`)
  }
  if (state.sessions.some((item) => item.status === 'stalled')) {
    checklist.push('处理已卡住的下载任务，记录断点页后继续采集。')
  }
  if (checklist.length === 0) {
    checklist.push('样本基础已达到最小门槛，可进入周度趋势报告和研发优先级排序。')
  }

  return {
    status,
    score,
    summary: readinessSummary(status, score),
    minObservationTarget: MIN_REPORT_OBSERVATIONS,
    recommendedObservationTarget: RECOMMENDED_REPORT_OBSERVATIONS,
    observationGap,
    recommendedObservationGap,
    classifiedObservationCount,
    classifiedObservationGap,
    rankedObservationCount,
    rankedObservationGap,
    platformCount,
    platformGap,
    signalPlatformCount,
    signalPlatformGap,
    dominantSignalPlatform,
    dominantSignalPlatformShare,
    openCandidateCount,
    candidateGap,
    checklist,
  }
}

function countPlatformValues(observations: MarketDemandObservation[]): Array<{
  platform: MarketPlatform
  value: number
}> {
  const counts = new Map<MarketPlatform, number>()
  for (const observation of observations) {
    counts.set(observation.platform, (counts.get(observation.platform) ?? 0) + 1)
  }
  return [...counts.entries()]
    .map(([platform, value]) => ({ platform, value }))
    .sort((a, b) => b.value - a.value)
}

function progress(value: number, target: number): number {
  if (target <= 0) return 1
  return Math.max(0, Math.min(1, value / target))
}

function readinessSummary(status: MarketDemandReadiness['status'], score: number): string {
  if (status === 'empty') return '尚未形成需求证据，只能作为采集任务清单。'
  if (status === 'collecting') return `采集中，成熟度 ${score}/100，适合生成假设和补采清单。`
  if (status === 'usable') return `可初步研判，成熟度 ${score}/100；已过最小门槛，但仍建议补到推荐样本量。`
  return `样本较稳，成熟度 ${score}/100，可进入研发优先级排序和趋势追踪。`
}

function buildReportSummary(dashboard: MarketDemandDashboard): string {
  const observations = metricValue(dashboard.metrics, 'observations')
  const demandSignals = metricValue(dashboard.metrics, 'demandSignals')
  if (observations === 0) {
    return '当前尚未导入评论样本，报告用于记录来源池、采集断点和下一步数据补齐动作。'
  }
  const topCategory = dashboard.categoryDistribution
    .filter((item) => item.value > 0)
    .sort((a, b) => b.value - a.value)[0]
  const targetCustomer = dashboard.octopusSynthesis.targetCustomer
  const parts = [
    `已分析 ${observations} 条评论样本，其中 ${demandSignals} 条为有效需求证据`,
    topCategory ? `最高频需求为「${topCategory.label}」` : '',
    targetCustomer ? `主要目标画像为「${targetCustomer}」` : '',
  ].filter(Boolean)
  const base = `${parts.join('，')}。`
  if (dashboard.readiness.status !== 'strong') return `${base} ${dashboard.readiness.summary}`
  return base
}

function buildCustomerDemandMarkdown(
  report: MarketDemandReport,
  dashboard: MarketDemandDashboard,
): string {
  const observations = metricValue(dashboard.metrics, 'observations')
  const demandSignals = metricValue(dashboard.metrics, 'demandSignals')
  const activeSources = metricValue(dashboard.metrics, 'activeSources')
  const stalledSessions = metricValue(dashboard.metrics, 'stalledSessions')
  const completedSessions = metricValue(dashboard.metrics, 'completedSessions')

  return [
    '# 客户需求报告',
    '',
    `生成时间：${formatDateTime(report.generatedAt)}`,
    '',
    '## 一、结论摘要',
    '',
    report.summary,
    '',
    '## 二、数据概况',
    '',
    `- 媒体来源：${dashboard.sources.length} 个`,
    `- 追踪中来源：${activeSources} 个`,
    `- 评论样本：${observations} 条`,
    `- 有效需求证据：${demandSignals} 条`,
    `- 数据成熟度：${dashboard.readiness.score}/100（${READINESS_LABELS[dashboard.readiness.status]}）`,
    `- 最小样本缺口：${dashboard.readiness.observationGap} 条`,
    `- 榜单证据：${dashboard.readiness.rankedObservationCount} 条`,
    `- 卡住任务：${stalledSessions} 个`,
    `- 完成任务：${completedSessions} 个`,
    `- 待确认候选：${dashboard.candidates.filter((item) => item.status === 'new').length} 条`,
    '',
    '## 三、数据成熟度与采集缺口',
    '',
    readinessMarkdown(dashboard),
    '',
    '## 四、证据来源说明',
    '',
    evidenceScopeNotes(dashboard).map((item) => `- ${item}`).join('\n'),
    '',
    '## 五、八爪鱼线路分析',
    '',
    octopusAnalysisMarkdown(dashboard),
    '',
    '## 六、需求分布',
    '',
    metricTable(['需求类型', '证据数'], dashboard.categoryDistribution),
    '',
    '## 七、客户阶段',
    '',
    metricTable(['客户阶段', '证据数'], dashboard.stageDistribution),
    '',
    '## 八、客户画像',
    '',
    dashboard.personaSignals.length
      ? metricTable(['画像信号', '证据数'], dashboard.personaSignals)
      : '暂无画像信号。请继续导入评论及回复样本。',
    '',
    '## 九、研发机会',
    '',
    dashboard.opportunities.length
      ? dashboard.opportunities.map((item, index) => opportunityMarkdown(item, index, observations)).join('\n\n')
      : '暂无研发机会。请先导入评论及回复样本。',
    '',
    '## 十、样本风险与补数计划',
    '',
    sampleRiskNotes(dashboard).map((item) => `- ${item}`).join('\n'),
    '',
    '## 十一、最新需求证据摘录',
    '',
    dashboard.latestObservations.length
      ? dashboard.latestObservations
          .slice(0, 10)
          .map((item, index) => [
            `${index + 1}. ${item.content}`,
            `   - 来源：${item.sourceName} / ${PLATFORM_LABELS[item.platform]}`,
            item.rankingSource || item.rank || item.score
              ? `   - 榜单：${rankingSummary(item)}`
              : '',
            `   - 分类：${CATEGORY_LABELS[item.demandCategory]} / ${STAGE_LABELS[item.demandStage]}`,
            `   - 信号：${item.demandSignalReason}（${item.demandSignalScore}分）`,
          ].filter(Boolean).join('\n'))
          .join('\n')
      : '暂无有效需求证据。',
    '',
    '## 十二、下一步动作',
    '',
    nextActionList(dashboard).map((item) => `- ${item}`).join('\n'),
    '',
    '## 十三、方法说明',
    '',
    '- 当前报告由本地市场客户需求雷达生成。',
    '- 本报告只把已导入的评论及回复作为原始样本；媒体来源、候选池和文章链接只作为采集线索，不直接计入需求结论。',
    '- 评论及回复导入后，系统使用可解释规则模型进行需求信号评分、需求类型、客户阶段、关键词和画像信号归类。',
    '- 八爪鱼线路分析把每个雷达采集入口视为触点，把平台和榜单/搜索入口聚合为采集线路；先做线路粗分析，再汇总到高维分析层。',
    '- MediaCrawler 等开源采集器只作为本地授权评估线路；在许可、平台规则和账号授权未确认前，不能作为商业生产采集器或直接证据来源。',
    '- 只有带有明确诉求、问题、购买、价格、功能、流程、质量、服务或安全顾虑的评论进入需求分布和研发机会统计；普通寒暄、围观和情绪评论保留为原始样本但不计入需求结论。',
    '- 公众号流程保留人工微信点击和本地下载器操作，系统负责来源、断点、导入、统计和报告沉淀。',
    '- 云端部署时必须配置访问控制令牌，并保留审计日志。',
    '',
  ].join('\n')
}

function evidenceScopeNotes(dashboard: MarketDemandDashboard): string[] {
  const observations = metricValue(dashboard.metrics, 'observations')
  const demandSignals = metricValue(dashboard.metrics, 'demandSignals')
  const platformSummary = dashboard.platformDistribution
    .filter((item) => item.value > 0)
    .map((item) => `${item.label} ${item.value} 条`)
    .join('、')
  const signalPlatformSummary = dashboard.signalPlatformDistribution
    .filter((item) => item.value > 0)
    .map((item) => `${item.label} ${item.value} 条`)
    .join('、')
  const sourceSummary =
    dashboard.sources.length > 0
      ? dashboard.sources
          .slice(0, 8)
          .map((source) => `${source.name}（${PLATFORM_LABELS[source.platform]}）`)
          .join('、')
      : '暂无'

  return [
    `原始评论/回复样本共 ${observations} 条，其中通过需求信号评分进入分析的有效需求证据 ${demandSignals} 条。`,
    `平台分布：${platformSummary || '暂无评论样本'}。`,
    `有效需求证据平台分布：${signalPlatformSummary || '暂无有效需求证据'}。`,
    `当前来源池：${sourceSummary}${dashboard.sources.length > 8 ? '等' : ''}。`,
    '媒体雷达候选、文章标题和普通围观评论只用于发现线索，不直接推断客户需求，避免把话题热度误判为真实需求。',
  ]
}

function readinessMarkdown(dashboard: MarketDemandDashboard): string {
  const readiness = dashboard.readiness
  return [
    `- 状态：${READINESS_LABELS[readiness.status]}（${readiness.score}/100）`,
    `- 最小有效样本：${readiness.minObservationTarget} 条；推荐样本：${readiness.recommendedObservationTarget} 条`,
    `- 当前缺口：最小样本 ${readiness.observationGap} 条，推荐样本 ${readiness.recommendedObservationGap} 条，有效需求证据 ${readiness.classifiedObservationGap} 条，榜单证据 ${readiness.rankedObservationGap} 条，原始平台覆盖 ${readiness.platformGap} 个，有效证据平台 ${readiness.signalPlatformGap} 个，候选/来源 ${readiness.candidateGap} 条`,
    readiness.dominantSignalPlatform
      ? `- 主平台集中度：${readiness.dominantSignalPlatform}占有效需求证据 ${Math.round(readiness.dominantSignalPlatformShare * 100)}%`
      : '- 主平台集中度：暂无有效需求证据',
    '- 补采清单：',
    ...readiness.checklist.map((item) => `  - ${item}`),
  ].join('\n')
}

function octopusAnalysisMarkdown(dashboard: MarketDemandDashboard): string {
  const synthesis = dashboard.octopusSynthesis
  const lines = dashboard.collectionLineInsights
  const lineRows = lines.length
      ? [
        '| 采集线路 | 状态 | 触点覆盖 | 投递箱 | 目标评论/回复 | 来源/候选 | 样本 | 有效证据 | 信号率 | 主需求 | 需求量 | 急迫度 | 预算信号 | 下一步 |',
        '| --- | --- | --- | --- | ---: | --- | ---: | ---: | ---: | --- | --- | --- | --- | --- |',
        ...lines.slice(0, 8).map((line) =>
          [
            line.lineName,
            line.lineStatusLabel,
            line.coverageLabel,
            `${line.dropboxTaskCount} 任务 / ready ${line.dropboxReadyCount} / 入库 ${line.dropboxImportedCount}`,
            `${line.targetCommentRows}/${line.targetReplyRows}`,
            `${line.sourceCount}/${line.candidateCount}`,
            String(line.sampleCount),
            String(line.demandSignalCount),
            `${Math.round(line.signalRate * 100)}%`,
            line.topDemandLabel,
            line.demandVolumeLabel,
            line.urgencyLabel,
            line.budgetLabel,
            line.nextAction,
          ].map(escapeMarkdownCell).join(' | '),
        ).map((row) => `| ${row} |`),
      ].join('\n')
    : '暂无采集线路。'

  return [
    '### 1. 线路粗分析',
    '',
    lineRows,
    '',
    '### 2. 高维分析层汇总',
    '',
    `- 采集触点：${synthesis.touchpointCount} 个；采集线路：${synthesis.lineCount} 条`,
    `- 最强线路：${synthesis.strongestLineName || '暂无'}`,
    `- 精准客户画像：${synthesis.targetCustomer}`,
    `- 优先需求：${synthesis.priorityDemand}`,
    `- 需求量判断：${synthesis.demandVolumeLabel}`,
    `- 需求急迫程度：${synthesis.urgencyLabel}`,
    `- 费用/预算依据：${synthesis.budgetEvidenceLabel}`,
    `- 产品针对性方向：${synthesis.productDirection}`,
    synthesis.caveats.length ? `- 注意事项：${synthesis.caveats.join('；')}` : '',
    '',
    '### 3. 代表线路证据',
    '',
    lines.length
      ? lines
          .slice(0, 5)
          .map((line, index) => `${index + 1}. ${line.lineName}：${line.evidenceSummary}`)
          .join('\n')
      : '暂无代表证据。',
  ].filter(Boolean).join('\n')
}

function rankingSummary(item: MarketDemandObservation): string {
  const parts = [
    item.rankingSource || '未注明榜单',
    item.rank ? `排名 ${item.rank}` : '',
    item.score ? `热度 ${item.score}` : '',
  ].filter(Boolean)
  return parts.join(' / ')
}

function candidateRankingSummary(item: MarketDemandRadarCandidate): string {
  const parts = [
    item.rankingSource ? `榜单来源：${item.rankingSource}` : '',
    item.rank ? `榜单排名：${item.rank}` : '',
    item.heatScore ? `热度分：${item.heatScore}` : '',
    item.publishedAt ? `榜单/发布时间：${item.publishedAt}` : '',
  ].filter(Boolean)
  return parts.join('；')
}

function sourceFromCandidate(candidate: MarketDemandRadarCandidate, now: string): MarketDemandSource {
  return {
    id: crypto.randomUUID(),
    platform: candidate.platform,
    name: candidate.title.slice(0, 120),
    url: candidate.url,
    keyword: candidate.keyword,
    priority: candidate.platform === 'wechat' ? 4 : 3,
    status: 'tracking',
    tags: [
      candidate.keyword,
      candidate.rankingSource,
      candidate.rank ? `排名${candidate.rank}` : '',
    ].filter(Boolean).slice(0, 12),
    notes: [candidate.snippet, candidateRankingSummary(candidate)].filter(Boolean).join('\n'),
    rankingSource: candidate.rankingSource,
    rank: candidate.rank,
    heatScore: candidate.heatScore,
    rankingPublishedAt: candidate.publishedAt,
    createdAt: now,
    updatedAt: now,
    totalImported: 0,
  }
}

function opportunityMarkdown(
  item: MarketDemandOpportunity,
  index: number,
  totalObservations: number,
): string {
  const guidance = CATEGORY_RESEARCH_GUIDANCE[item.category]
  return [
    `### ${index + 1}. ${item.title}`,
    '',
    `- 证据数：${item.evidenceCount}`,
    `- 置信度：${confidenceLabel(item.evidenceCount, totalObservations)}`,
    `- 关键词：${item.topKeywords.join('、') || '暂无'}`,
    `- 样本摘录：${item.sample || '暂无'}`,
    `- 研发切入：${guidance.route}`,
    `- 验证问题：${guidance.questions.join('；')}`,
    `- 验收指标：${guidance.metric}`,
  ].join('\n')
}

function confidenceLabel(evidenceCount: number, totalObservations: number): string {
  if (totalObservations < 50 || evidenceCount < 5) return '低，适合作为访谈假设'
  if (evidenceCount < 15) return '中，需要继续补样本验证'
  return '高，可进入方案拆解和试点验证'
}

function sampleRiskNotes(dashboard: MarketDemandDashboard): string[] {
  const notes: string[] = []
  const observations = metricValue(dashboard.metrics, 'observations')
  const demandSignals = metricValue(dashboard.metrics, 'demandSignals')
  const unknownCategory = metricValue(dashboard.categoryDistribution, 'unknown')
  const weiboSignals = metricValue(dashboard.signalPlatformDistribution, 'weibo')
  const wechatSignals = metricValue(dashboard.signalPlatformDistribution, 'wechat')
  const chineseHighFlowSignals = dashboard.signalPlatformDistribution
    .filter((item) => CHINESE_SOCIAL_EXPANSION_PLATFORMS.has(item.key as MarketPlatform))
    .reduce((sum, item) => sum + item.value, 0)
  const missingChineseHighFlowLabels = [...CHINESE_SOCIAL_EXPANSION_PLATFORMS]
    .filter((platform) => metricValue(dashboard.signalPlatformDistribution, platform) === 0)
    .map((platform) => PLATFORM_LABELS[platform])
  const openCommunitySignals =
    metricValue(dashboard.signalPlatformDistribution, 'other') +
    metricValue(dashboard.signalPlatformDistribution, 'v2ex') +
    metricValue(dashboard.signalPlatformDistribution, 'stackexchange')
  const nonWechatSamples = dashboard.platformDistribution
    .filter((item) => item.key !== 'wechat')
    .reduce((sum, item) => sum + item.value, 0)

  if (dashboard.readiness.status !== 'strong') notes.push(dashboard.readiness.summary)
  if (observations === 0) {
    notes.push('尚无评论及回复样本，当前报告只能作为采集任务清单。')
  } else if (dashboard.readiness.observationGap > 0) {
    notes.push(`当前只有 ${observations} 条样本，还差 ${dashboard.readiness.observationGap} 条达到最小报告门槛。`)
  }
  if (observations > 0 && nonWechatSamples === 0) {
    notes.push('当前样本全部来自公众号，其他媒体平台暂未进入需求统计，跨平台结论需要补采。')
  }
  if (demandSignals > 0 && dashboard.readiness.signalPlatformGap > 0) {
    notes.push(`有效需求证据只覆盖 ${dashboard.readiness.signalPlatformCount} 个平台，还差 ${dashboard.readiness.signalPlatformGap} 个平台达到全网初判口径。`)
  }
  if (demandSignals > 0 && dashboard.readiness.dominantSignalPlatformShare > MAX_DOMINANT_SIGNAL_SHARE) {
    notes.push(`有效需求证据集中在${dashboard.readiness.dominantSignalPlatform}（${Math.round(dashboard.readiness.dominantSignalPlatformShare * 100)}%），当前结论更接近该平台用户需求，不能直接外推为全网需求。`)
  }
  if (
    demandSignals > 0 &&
    wechatSignals > 0 &&
    dashboard.readiness.dominantSignalPlatform === PLATFORM_LABELS.wechat &&
    chineseHighFlowSignals === 0
  ) {
    notes.push('公众号已形成大样本真实留言证据，但微博/小红书/知乎/抖音/快手仍无有效评论信号；当前更适合判断公众号圈层需求，不能作为中文高流量社媒终局结论。')
  } else if (demandSignals > 0 && missingChineseHighFlowLabels.length > 0) {
    notes.push(`中文高流量社媒已补到部分评论信号，但仍缺 ${missingChineseHighFlowLabels.join('、')} 的有效评论证据，不能作为中文全网终局结论。`)
  }
  if (openCommunitySignals > 0 && weiboSignals === 0) {
    notes.push('V2EX、Stack Exchange 等开放社区样本只能作为公开讨论/推荐/选型需求的补充证据，不能替代微博热帖、公众号爆文、小红书/知乎等中文高流量社媒评论及回复实采。当前微博来源池已有触点，但尚未形成微博评论有效需求证据。')
  }
  if (observations > 0 && demandSignals / observations < 0.4) {
    notes.push(`有效需求证据占比 ${Math.round((demandSignals / observations) * 100)}%，说明当前泛流量样本中围观评论较多，需要提高采集问题型、购买型、求推荐型评论的比例。`)
  }
  if (observations > 0 && dashboard.personaSignals.length === 0) {
    notes.push('当前缺少明确角色画像信号，后续导入时可保留昵称、认证信息、评论上下文或人工标注角色。')
  }
  if (observations > 0 && unknownCategory / observations > 0.25) {
    notes.push(`未归类样本占比 ${Math.round((unknownCategory / observations) * 100)}%，建议人工复核后补充行业词库。`)
  }
  if (notes.length === 0) notes.push('当前样本基础可用于周度趋势观察，仍建议持续补充评论及回复。')
  return notes
}

function metricTable(headers: [string, string], metrics: MarketDemandMetric[]): string {
  const rows = metrics.filter((item) => item.value > 0)
  if (rows.length === 0) return '暂无数据。'
  return [
    `| ${headers[0]} | ${headers[1]} |`,
    '| --- | ---: |',
    ...rows.map((item) => `| ${escapeMarkdownCell(item.label)} | ${item.value} |`),
  ].join('\n')
}

function nextActionList(dashboard: MarketDemandDashboard): string[] {
  const actions: string[] = []
  const observations = metricValue(dashboard.metrics, 'observations')
  const stalledSessions = metricValue(dashboard.metrics, 'stalledSessions')
  const weiboSignals = metricValue(dashboard.signalPlatformDistribution, 'weibo')
  const xiaohongshuSignals = metricValue(dashboard.signalPlatformDistribution, 'xiaohongshu')
  const douyinSignals = metricValue(dashboard.signalPlatformDistribution, 'douyin')
  const kuaishouSignals = metricValue(dashboard.signalPlatformDistribution, 'kuaishou')
  const wechatSignals = metricValue(dashboard.signalPlatformDistribution, 'wechat')
  const openCommunitySignals =
    metricValue(dashboard.signalPlatformDistribution, 'other') +
    metricValue(dashboard.signalPlatformDistribution, 'v2ex') +
    metricValue(dashboard.signalPlatformDistribution, 'stackexchange')
  const openCandidates = dashboard.candidates.filter((item) => item.status === 'new').length
  const topOpportunity = dashboard.opportunities[0]

  actions.push(...dashboard.readiness.checklist)
  if (weiboSignals === 0) {
    actions.push('优先把微博下载器/八爪鱼导出的热帖评论及二级回复放入 data/market-demand/exports/weibo-raw/，用来源清单自动匹配导入，形成微博有效需求证据。')
  }
  if (xiaohongshuSignals === 0) {
    actions.push('把小红书求推荐/避坑/预算类笔记评论导出到 data/market-demand/exports/xiaohongshu-raw/，用小红书 source plan 干跑后导入。')
  }
  if (douyinSignals === 0 || kuaishouSignals === 0) {
    actions.push('短视频平台仍缺评论证据，优先补抖音/快手测评、避坑、预算类视频评论小样本。')
  }
  if (weiboSignals === 0 || xiaohongshuSignals === 0 || douyinSignals === 0 || kuaishouSignals === 0) {
    actions.push('可把 NanmiCoder/MediaCrawler 作为本地授权评估线路处理派发包触点；先每个平台跑 1-2 个合法可见小样本，导出后走“上传回传”质检，不通过许可/字段/追溯检查不得入库。')
  }
  if (openCommunitySignals > 0) {
    actions.push('把 V2EX、Stack Exchange 线路标记为开放社区辅助证据，下一轮用微博、小红书/知乎真实评论校准中文社媒需求量级。')
  }
  if (wechatSignals > 0 && weiboSignals === 0) {
    actions.push('公众号精选留言已经形成可分析样本，下一步不要继续只堆公众号；优先补微博热帖、小红书/知乎求推荐评论，降低单圈层偏倚。')
  }
  if (openCandidates > 0) actions.push(`确认候选池中的 ${openCandidates} 条媒体候选，筛选可采集来源。`)
  if (dashboard.sources.length === 0) actions.push('先登记或确认媒体来源，建立最小来源池。')
  if (observations === 0) actions.push('完成至少一批公众号评论及回复导入，形成第一批需求证据。')
  if (stalledSessions > 0) actions.push(`处理 ${stalledSessions} 个卡住下载任务，记录断点页后续跑。`)
  if (topOpportunity) {
    actions.push(`围绕「${topOpportunity.title}」整理功能清单，先访谈 5-10 个相同场景用户验证。`)
  }
  if (actions.length === 0) actions.push('持续扩充样本，并按周生成客户需求报告追踪变化。')
  return actions
}

function formatDateTime(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(date)
}

function escapeMarkdownCell(value: string): string {
  return value.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ')
}

function buildRadarQuery(query: string, platform: MarketPlatform): string {
  if (platform === 'wechat') return query
  const platformLabel = PLATFORM_LABELS[platform] ?? ''
  return platformLabel ? `${query} ${platformLabel} 评论 需求` : query
}

function normalizeUrl(value: string): string {
  const text = cleanText(value)
  if (!/^https?:\/\//i.test(text)) return ''
  try {
    const url = new URL(text)
    url.hash = ''
    return url.toString().replace(/\/$/, '')
  } catch {
    return text.toLowerCase()
  }
}

function normalizeTags(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value
    .map((item) => cleanText(item))
    .filter(Boolean)
    .slice(0, 12)
}

function normalizePage(value: unknown): number {
  const parsed = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(parsed)) return 1
  return Math.max(1, Math.floor(parsed))
}

async function parseImportRows(fileName: string, buffer: Buffer): Promise<Record<string, string>[]> {
  const ext = path.extname(fileName).toLowerCase()
  if (ext === '.xlsx') return parseXlsxRows(buffer)
  const text = buffer.toString('utf-8').replace(/^\uFEFF/, '')
  if (ext === '.json') return parseJsonRows(text)
  if (ext === '.txt' || ext === '.md' || ext === '.markdown') {
    return text
      .split(/\r?\n/)
      .map((line) => cleanText(line))
      .filter(Boolean)
      .map((content) => ({ content }))
  }
  return parseDelimitedRows(text, ext === '.tsv' ? '\t' : detectDelimiter(text))
}

function parseJsonRows(text: string): Record<string, string>[] {
  const parsed = JSON.parse(text) as unknown
  const rows = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === 'object'
      ? Object.values(parsed).find((value) => Array.isArray(value))
      : []
  if (!Array.isArray(rows)) return []
  return rows
    .filter((row): row is Record<string, unknown> => Boolean(row) && typeof row === 'object')
    .map((row) => mapObjectToStrings(row))
}

function parseDelimitedRows(text: string, delimiter: string): Record<string, string>[] {
  const records = parseCsvLike(text, delimiter)
  if (records.length < 2) return []
  const headers = records[0].map((header, index) => cleanText(header) || `column_${index + 1}`)
  return records.slice(1).map((cells) => {
    const row: Record<string, string> = {}
    headers.forEach((header, index) => {
      row[header] = cleanText(cells[index] ?? '')
    })
    return row
  })
}

async function parseXlsxRows(buffer: Buffer): Promise<Record<string, string>[]> {
  const directory = await unzipper.Open.buffer(buffer)
  const readEntry = async (entryPath: string) => {
    const normalizedPath = normalizeZipPath(entryPath)
    const entry = directory.files.find((item) => normalizeZipPath(item.path) === normalizedPath)
    return entry ? (await entry.buffer()).toString('utf8') : ''
  }
  const sharedStrings = parseXlsxSharedStrings(await readEntry('xl/sharedStrings.xml'))
  const sheetPath = (await findFirstXlsxWorksheetPath(readEntry)) ?? 'xl/worksheets/sheet1.xml'
  const sheetXml = await readEntry(sheetPath)
  if (!sheetXml) throw new HttpError(400, 'XLSX 中没有可读取的工作表')

  const grid = parseXlsxWorksheetGrid(sheetXml, sharedStrings)
  const rows = [...grid.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([, values]) => values.map((value) => cleanText(value)))
    .filter((values) => values.some(Boolean))
  if (rows.length < 2) return []

  const headers = rows[0].map((header, index) => cleanText(header) || `column_${index + 1}`)
  return rows.slice(1).map((cells) => {
    const row: Record<string, string> = {}
    headers.forEach((header, index) => {
      row[header] = cleanText(cells[index] ?? '')
    })
    return row
  })
}

async function findFirstXlsxWorksheetPath(readEntry: (entryPath: string) => Promise<string>) {
  const workbookXml = await readEntry('xl/workbook.xml')
  const relsXml = await readEntry('xl/_rels/workbook.xml.rels')
  const sheetMatch = workbookXml.match(/<sheet\b[^>]*r:id="([^"]+)"/)
  if (!sheetMatch) return null

  const relRegex = /<Relationship\b[^>]*Id="([^"]+)"[^>]*Target="([^"]+)"/g
  let match: RegExpExecArray | null
  while ((match = relRegex.exec(relsXml))) {
    if (match[1] === sheetMatch[1]) {
      const target = match[2].replace(/^\/+/, '')
      return target.startsWith('xl/') ? target : `xl/${target}`
    }
  }
  return null
}

function parseXlsxSharedStrings(xml: string) {
  const strings: string[] = []
  const siRegex = /<si\b[\s\S]*?<\/si>/g
  const tRegex = /<t\b[^>]*>([\s\S]*?)<\/t>/g
  let siMatch: RegExpExecArray | null
  while ((siMatch = siRegex.exec(xml))) {
    const parts: string[] = []
    let tMatch: RegExpExecArray | null
    while ((tMatch = tRegex.exec(siMatch[0]))) parts.push(decodeXmlText(tMatch[1]))
    strings.push(parts.join(''))
  }
  return strings
}

function parseXlsxWorksheetGrid(xml: string, sharedStrings: string[]) {
  const grid = new Map<number, string[]>()
  const rowRegex = /<row\b[^>]*r="(\d+)"[^>]*>([\s\S]*?)<\/row>/g
  let rowMatch: RegExpExecArray | null
  while ((rowMatch = rowRegex.exec(xml))) {
    const rowNumber = Number(rowMatch[1])
    const values: string[] = []
    const cellRegex = /<c\b([^>]*)>([\s\S]*?)<\/c>/g
    let cellMatch: RegExpExecArray | null
    while ((cellMatch = cellRegex.exec(rowMatch[2]))) {
      const attrs = cellMatch[1]
      const body = cellMatch[2]
      const ref = attrs.match(/\br="([A-Z]+\d+)"/)?.[1]
      const colIndex = ref ? columnNameToIndex(ref.replace(/\d+/g, '')) : values.length
      values[colIndex] = readXlsxCellValue(attrs, body, sharedStrings)
    }
    grid.set(rowNumber, values.map((value) => value ?? ''))
  }
  return grid
}

function readXlsxCellValue(attrs: string, body: string, sharedStrings: string[]) {
  const type = attrs.match(/\bt="([^"]+)"/)?.[1]
  if (type === 'inlineStr') {
    return [...body.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)]
      .map((match) => decodeXmlText(match[1]))
      .join('')
  }
  const value = body.match(/<v>([\s\S]*?)<\/v>/)?.[1] ?? ''
  if (type === 's') return sharedStrings[Number(value)] ?? ''
  return decodeXmlText(value)
}

function parseCsvLike(text: string, delimiter: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]
    const next = text[index + 1]
    if (char === '"' && quoted && next === '"') {
      cell += '"'
      index += 1
    } else if (char === '"') {
      quoted = !quoted
    } else if (char === delimiter && !quoted) {
      row.push(cell)
      cell = ''
    } else if ((char === '\n' || char === '\r') && !quoted) {
      if (char === '\r' && next === '\n') index += 1
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
    } else {
      cell += char
    }
  }

  if (cell || row.length) {
    row.push(cell)
    rows.push(row)
  }
  return rows.filter((item) => item.some((cellValue) => cleanText(cellValue)))
}

function detectDelimiter(text: string): string {
  const firstLine = text.split(/\r?\n/, 1)[0] ?? ''
  const commaCount = (firstLine.match(/,/g) ?? []).length
  const tabCount = (firstLine.match(/\t/g) ?? []).length
  return tabCount > commaCount ? '\t' : ','
}

function mapObjectToStrings(row: Record<string, unknown>): Record<string, string> {
  const mapped: Record<string, string> = {}
  const visit = (key: string, value: unknown, depth: number) => {
    if (value && typeof value === 'object' && !Array.isArray(value) && depth < 4) {
      for (const [childKey, childValue] of Object.entries(value)) {
        visit(key ? `${key}.${childKey}` : childKey, childValue, depth + 1)
      }
      return
    }
    if (!key) return
    mapped[key] = cleanText(stringifyImportCell(value))
  }

  for (const [key, value] of Object.entries(row)) visit(key, value, 0)
  return mapped
}

function firstValue(row: Record<string, string>, aliases: string[]): string {
  const entries = Object.entries(row).map(([key, value]) => ({
    key: normalizeKey(key),
    value: cleanText(value),
  }))
  const normalized = new Map(entries.map((entry) => [entry.key, entry.value]))
  const normalizedAliases = aliases.map((alias) => normalizeKey(alias)).filter(Boolean)
  for (const alias of aliases) {
    const value = normalized.get(normalizeKey(alias))
    if (value) return value
  }
  for (const alias of normalizedAliases.filter((item) => item.length >= 3)) {
    const match = entries.find((entry) => entry.value && entry.key.includes(alias))
    if (match) return match.value
  }
  return ''
}

function normalizeKey(key: string): string {
  return toHalfWidth(key).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')
}

function stringifyImportCell(value: unknown): string {
  if (value == null) return ''
  if (typeof value === 'string') return value
  if (typeof value === 'number' || typeof value === 'boolean') return String(value)
  return JSON.stringify(value)
}

function toHalfWidth(value: string): string {
  return value
    .replace(/[\uFF01-\uFF5E]/g, (char) => String.fromCharCode(char.charCodeAt(0) - 0xfee0))
    .replace(/\u3000/g, ' ')
}

function decodeXmlText(value: string): string {
  return value
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
}

function columnNameToIndex(name: string): number {
  return [...name].reduce((sum, char) => sum * 26 + char.charCodeAt(0) - 64, 0) - 1
}

function normalizeZipPath(value: string): string {
  return value.replace(/\\/g, '/').replace(/^\/+/, '')
}

function analyzeContent(content: string): {
  category: DemandCategory
  stage: DemandStage
  isDemandSignal: boolean
  demandSignalScore: number
  demandSignalReason: string
  sentimentScore: number
  keywords: string[]
  personaSignals: string[]
} {
  const category = chooseCategory(content)
  const stage = chooseStage(content)
  const demandSignal = scoreDemandSignal(content, category, stage)
  return {
    category,
    stage,
    isDemandSignal: demandSignal.isDemandSignal,
    demandSignalScore: demandSignal.score,
    demandSignalReason: demandSignal.reason,
    sentimentScore: scoreSentiment(content),
    keywords: extractKeywords(content),
    personaSignals: extractPersonaSignals(content),
  }
}

function reanalyzeObservations(state: MarketDemandState) {
  for (const observation of state.observations) {
    const analysis = analyzeContent(observation.content)
    observation.demandCategory = analysis.category
    observation.demandStage = analysis.stage
    observation.isDemandSignal = analysis.isDemandSignal
    observation.demandSignalScore = analysis.demandSignalScore
    observation.demandSignalReason = analysis.demandSignalReason
    observation.sentimentScore = analysis.sentimentScore
    observation.keywords = analysis.keywords
    observation.personaSignals = analysis.personaSignals
  }
}

function chooseCategory(content: string): DemandCategory {
  const scored = CATEGORY_RULES.map((rule) => ({
    category: rule.category,
    score: countKeywordHits(content, rule.keywords),
  })).sort((a, b) => b.score - a.score)
  return scored[0]?.score ? scored[0].category : 'unknown'
}

function chooseStage(content: string): DemandStage {
  const scored = STAGE_RULES.map((rule) => ({
    stage: rule.stage,
    score: countKeywordHits(content, rule.keywords),
  })).sort((a, b) => b.score - a.score)
  return scored[0]?.score ? scored[0].stage : 'unknown'
}

function scoreDemandSignal(
  content: string,
  category: DemandCategory,
  stage: DemandStage,
): { isDemandSignal: boolean; score: number; reason: string } {
  const reasons: string[] = []
  let score = 0
  const intentHits = countKeywordHits(content, DEMAND_INTENT_WORDS)
  const strongIntentHits =
    countKeywordHits(content, STRONG_DEMAND_INTENT_WORDS) + (hasStrongDemandPattern(content) ? 1 : 0)
  const socialHits = countKeywordHits(content, LOW_DEMAND_SOCIAL_WORDS)
  const noiseHits = countKeywordHits(content, BROAD_CONTEXT_NOISE_WORDS)
  const hasQuestion = /[?？]/.test(content)
  const hasContext = hasDemandContext(content)
  const concise = cleanText(content).length <= 8

  if (category !== 'unknown') {
    score += category === 'feature' || category === 'workflow' ? 1 : 2
    reasons.push(CATEGORY_LABELS[category])
  }
  if (stage !== 'unknown') {
    score += 1
    reasons.push(STAGE_LABELS[stage])
  }
  if (hasContext) {
    score += 1
    reasons.push('需求对象')
  }
  if (strongIntentHits > 0) {
    score += Math.min(3, strongIntentHits + 1)
    reasons.push('强诉求词')
  }
  if (intentHits > 0) {
    score += Math.min(2, intentHits)
    reasons.push('显式诉求词')
  }
  if (hasQuestion) {
    score += 1
    reasons.push('提问')
  }
  if (socialHits > 0) {
    score -= Math.min(4, socialHits * 2)
    reasons.push('社交/围观噪声')
  }
  if (!hasContext) {
    score -= 2
    reasons.push('缺少需求对象')
  }
  if (noiseHits > 0 && !hasContext) {
    score -= Math.min(4, noiseHits * 2)
    reasons.push('泛话题噪声')
  }
  if (concise && intentHits === 0 && hasQuestion === false) score -= 1

  return {
    isDemandSignal:
      score >= 3 &&
      hasContext &&
      (
        strongIntentHits > 0 ||
        (hasQuestion && category !== 'unknown') ||
        isConcreteDemandCategory(category)
      ),
    score,
    reason: reasons.length ? unique(reasons).join('、') : '未发现明确诉求',
  }
}

function countKeywordHits(content: string, keywords: string[]): number {
  return keywords.reduce((sum, keyword) => sum + (content.includes(keyword) ? 1 : 0), 0)
}

function hasDemandContext(content: string): boolean {
  return countKeywordHits(content, DEMAND_CONTEXT_WORDS) > 0
}

function hasStrongDemandPattern(content: string): boolean {
  return /(?:求|同求|礼貌求|麻烦|希望|建议|想要|想问|请问|能不能|可不可以|可以|有没有|有无|怎么|如何|多少|多钱).{0,24}(?:推荐|增加|支持|适配|教程|工具|软件|功能|接口|版本|模式|小游戏|活动|服务|报价|购买|试用|安装|部署|对接|导入|导出|批量|自动|修复|解决|模板|清单|攻略|作业|链接|笔记|话术|文案|脚本|司仪|主持人|主持词|串词|婚礼|备婚|仪式|环节|入场|方案|车|车型|汽车|新能源车|新能源汽车|电车|续航|快充|慢充|充电|充电口|胎压|雨刮器|刹车|保养|维修|落地|国补|公里|钱|价格)/.test(content)
}

function isConcreteDemandCategory(category: DemandCategory): boolean {
  return (
    category === 'price' ||
    category === 'workflow' ||
    category === 'quality' ||
    category === 'service' ||
    category === 'trust' ||
    category === 'purchase'
  )
}

function scoreSentiment(content: string): number {
  const positive = countKeywordHits(content, POSITIVE_WORDS)
  const negative = countKeywordHits(content, NEGATIVE_WORDS)
  return Math.max(-1, Math.min(1, (positive - negative) / 3))
}

function extractKeywords(content: string): string[] {
  const matched = KEYWORD_BANK.filter((keyword) => content.includes(keyword))
  const asciiTerms = content.match(/[A-Za-z][A-Za-z0-9+#.-]{1,24}/g) ?? []
  return unique([...matched, ...asciiTerms.map((term) => term.slice(0, 32))]).slice(0, 12)
}

function extractPersonaSignals(content: string): string[] {
  return PERSONA_RULES.filter((rule) => countKeywordHits(content, rule.keywords) > 0)
    .map((rule) => rule.signal)
    .slice(0, 6)
}

function unique(values: string[]): string[] {
  return [...new Set(values.map((item) => cleanText(item)).filter(Boolean))]
}

function observationFingerprint(observation: MarketDemandObservation): string {
  return [
    observation.platform,
    observation.sourceName,
    observation.articleUrl,
    observation.author,
    observation.content,
  ].join('|')
}

function countBy<T extends string>(
  observations: MarketDemandObservation[],
  pick: (item: MarketDemandObservation) => T,
  labels: Record<T, string>,
): MarketDemandMetric[] {
  const counts = new Map<T, number>()
  for (const observation of observations) {
    const key = pick(observation)
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  return Object.entries(labels).map(([key, label]) => ({
    key,
    label: String(label),
    value: counts.get(key as T) ?? 0,
  }))
}

function topCounts(values: string[], limit: number): MarketDemandMetric[] {
  const counts = new Map<string, number>()
  for (const value of values) {
    if (!value) continue
    counts.set(value, (counts.get(value) ?? 0) + 1)
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([key, value]) => ({ key, label: key, value }))
}

const URGENCY_WORDS = [
  '急',
  '马上',
  '现在',
  '立刻',
  '尽快',
  '双十一',
  '618',
  '高考',
  '毕业',
  '预算',
  '决赛圈',
  '想买',
  '要买',
  '卡住',
  '报错',
  '失败',
  '求',
  '怎么办',
]

const BUDGET_WORDS = [
  '预算',
  '价格',
  '多少钱',
  '报价',
  '收费',
  '便宜',
  '太贵',
  '很贵',
  '贵吗',
  '元',
  '块',
  '万',
  'k',
  'K',
  '国补',
  '补贴',
  '套餐',
  '付费',
]

function buildCollectionLineInsights(
  state: MarketDemandState,
  dropboxTasks: MarketDemandDropboxTask[] = [],
): MarketDemandCollectionLineInsight[] {
  type LineGroup = {
    platform: MarketPlatform
    lineName: string
    observations: MarketDemandObservation[]
    sources: MarketDemandSource[]
    candidates: MarketDemandRadarCandidate[]
    dropboxTasks: MarketDemandDropboxTask[]
  }
  const groups = new Map<string, LineGroup>()
  const groupFor = (platform: MarketPlatform, lineNameValue: string): LineGroup => {
    const lineName = lineNameValue || PLATFORM_LABELS[platform]
    const key = `${platform}\u0001${lineName}`
    const existing = groups.get(key)
    if (existing) return existing
    const created = {
      platform,
      lineName,
      observations: [],
      sources: [],
      candidates: [],
      dropboxTasks: [],
    }
    groups.set(key, created)
    return created
  }

  for (const observation of state.observations) {
    groupFor(observation.platform, collectionLineName(observation)).observations.push(observation)
  }
  for (const source of state.sources) {
    groupFor(source.platform, collectionLineNameFromSource(source)).sources.push(source)
  }
  for (const candidate of state.candidates.filter((item) => item.status !== 'ignored')) {
    groupFor(candidate.platform, collectionLineNameFromCandidate(candidate)).candidates.push(candidate)
  }
  for (const task of dropboxTasks) {
    groupFor(task.platform, collectionLineNameFromDropboxTask(task)).dropboxTasks.push(task)
  }

  return [...groups.values()]
    .map((group) => {
      const rows = group.observations
      const signals = rows.filter((item) => item.isDemandSignal)
      const signalRate = rows.length > 0 ? signals.length / rows.length : 0
      const topCategory = topDemandCategory(signals)
      const urgencyScore = lineUrgencyScore(signals)
      const budgetScore = lineBudgetScore(signals)
      const topPersonaSignals = topCounts(signals.flatMap((item) => item.personaSignals), 3).map(
        (item) => item.label,
      )
      const observedTouchpoints = new Set(
        rows.map((item) => item.articleUrl || item.sourceName).filter(Boolean),
      )
      const plannedTouchpoints = new Set([
        ...group.sources.map((item) => item.url || item.name).filter(Boolean),
        ...group.candidates.map((item) => item.url || item.title).filter(Boolean),
        ...group.dropboxTasks.map((item) => item.url || item.name || item.dropFilePath).filter(Boolean),
      ])
      const allTouchpoints = new Set([...observedTouchpoints, ...plannedTouchpoints])
      const pendingTouchpointCount = [...plannedTouchpoints].filter(
        (item) => !observedTouchpoints.has(item),
      ).length
      const touchpointCount = allTouchpoints.size
      const status = lineCollectionStatus({
        sampleCount: rows.length,
        demandSignalCount: signals.length,
        sourceCount: group.sources.length,
        candidateCount: group.candidates.length + group.dropboxTasks.length,
      })
      const dropboxStats = lineDropboxStats(group.dropboxTasks)

      return {
        id: stableId(`${group.platform}:${group.lineName}`),
        lineName: group.lineName,
        platform: group.platform,
        lineStatus: status.lineStatus,
        lineStatusLabel: status.lineStatusLabel,
        touchpointCount,
        sourceCount: group.sources.length,
        candidateCount: group.candidates.length,
        dropboxTaskCount: group.dropboxTasks.length,
        dropboxReadyCount: dropboxStats.ready,
        dropboxImportedCount: dropboxStats.imported,
        dropboxMissingCount: dropboxStats.missing,
        dropboxNeedsReviewCount: dropboxStats.needsReview,
        targetCommentRows: dropboxStats.targetCommentRows,
        targetReplyRows: dropboxStats.targetReplyRows,
        pendingTouchpointCount,
        coverageLabel: lineCoverageLabel(observedTouchpoints.size, touchpointCount),
        collectionPlanLabel: lineCollectionPlanLabel(dropboxStats),
        sampleCount: rows.length,
        demandSignalCount: signals.length,
        signalRate,
        topDemandCategory: topCategory,
        topDemandLabel: CATEGORY_LABELS[topCategory],
        topPersonaSignals,
        urgencyScore,
        urgencyLabel: urgencyLabel(urgencyScore),
        budgetScore,
        budgetLabel: budgetLabel(budgetScore),
        demandVolumeLabel: demandVolumeLabel(signals.length, signalRate, touchpointCount),
        evidenceSummary: lineEvidenceSummary(signals, rows, group.sources.length, group.candidates.length),
        productHint: productHintForCategory(topCategory),
        nextAction: lineNextAction(status.lineStatus, group.platform, pendingTouchpointCount),
      }
    })
    .filter((item) => item.touchpointCount > 0 || item.sampleCount > 0)
    .sort((a, b) => collectionLineScore(b) - collectionLineScore(a))
    .slice(0, 16)
}

function buildOctopusSynthesis(
  lines: MarketDemandCollectionLineInsight[],
  demandObservations: MarketDemandObservation[],
  readiness: MarketDemandReadiness,
): MarketDemandOctopusSynthesis {
  const strongestLine = lines[0]
  const topCategory = topDemandCategory(demandObservations)
  const topPersona = topCounts(demandObservations.flatMap((item) => item.personaSignals), 1)[0]
  const avgUrgency = lines.length
    ? Math.round(lines.reduce((sum, line) => sum + line.urgencyScore, 0) / lines.length)
    : 0
  const avgBudget = lines.length
    ? Math.round(lines.reduce((sum, line) => sum + line.budgetScore, 0) / lines.length)
    : 0
  const caveats: string[] = []
  const openCommunitySignals = demandObservations.filter((item) =>
    item.platform === 'other' || item.platform === 'v2ex' || item.platform === 'stackexchange',
  ).length
  const weiboSignals = demandObservations.filter((item) => item.platform === 'weibo').length
  const wechatSignals = demandObservations.filter((item) => item.platform === 'wechat').length
  const chineseHighFlowSignals = demandObservations.filter((item) =>
    CHINESE_SOCIAL_EXPANSION_PLATFORMS.has(item.platform),
  ).length
  const missingChineseHighFlowLabels = [...CHINESE_SOCIAL_EXPANSION_PLATFORMS]
    .filter((platform) => !demandObservations.some((item) => item.platform === platform))
    .map((platform) => PLATFORM_LABELS[platform])
  if (readiness.signalPlatformGap > 0) {
    caveats.push(`有效需求证据还差 ${readiness.signalPlatformGap} 个平台，微博/公众号/小红书等线路需继续补数。`)
  }
  if (readiness.dominantSignalPlatformShare > MAX_DOMINANT_SIGNAL_SHARE) {
    caveats.push(`有效需求证据集中在${readiness.dominantSignalPlatform}，当前更适合做该平台用户假设。`)
  }
  if (readiness.recommendedObservationGap > 0) {
    caveats.push(`推荐样本量还差 ${readiness.recommendedObservationGap} 条，需求量级仍需持续校准。`)
  }
  if (
    wechatSignals > 0 &&
    readiness.dominantSignalPlatform === PLATFORM_LABELS.wechat &&
    chineseHighFlowSignals === 0
  ) {
    caveats.push('公众号精选留言已形成大样本，但微博/小红书/知乎/抖音/快手评论信号仍为 0，结论不能直接外推为中文高流量社媒全网需求')
  } else if (missingChineseHighFlowLabels.length > 0) {
    caveats.push(`中文高流量社媒已补到部分评论信号，但仍缺 ${missingChineseHighFlowLabels.join('、')} 的有效评论证据`)
  }
  if (openCommunitySignals > 0 && weiboSignals === 0) {
    caveats.push('开放社区线路已补充有效需求，但微博热帖评论/回复仍为 0，不能作为中文全网终局结论')
  }

  return {
    touchpointCount: lines.reduce((sum, line) => sum + line.touchpointCount, 0),
    lineCount: lines.length,
    strongestLineName: strongestLine?.lineName ?? '',
    targetCustomer: targetCustomerLabel(topPersona?.label, topCategory),
    priorityDemand: CATEGORY_LABELS[topCategory],
    demandVolumeLabel: overallDemandVolumeLabel(demandObservations.length, lines),
    urgencyLabel: urgencyLabel(avgUrgency),
    budgetEvidenceLabel: budgetLabel(avgBudget),
    productDirection: productHintForCategory(topCategory),
    caveats,
  }
}

function collectionLineName(observation: MarketDemandObservation): string {
  return (
    cleanText(observation.rankingSource) ||
    cleanText(observation.sourceName) ||
    PLATFORM_LABELS[observation.platform]
  )
}

function collectionLineNameFromSource(source: MarketDemandSource): string {
  return (
    cleanText(source.rankingSource) ||
    cleanText(source.keyword) ||
    cleanText(source.name) ||
    PLATFORM_LABELS[source.platform]
  )
}

function collectionLineNameFromCandidate(candidate: MarketDemandRadarCandidate): string {
  return (
    cleanText(candidate.rankingSource) ||
    cleanText(candidate.keyword) ||
    cleanText(candidate.title) ||
    PLATFORM_LABELS[candidate.platform]
  )
}

function collectionLineNameFromDropboxTask(task: MarketDemandDropboxTask): string {
  return (
    cleanText(task.rankingSource) ||
    cleanText(task.name) ||
    cleanText(task.url) ||
    PLATFORM_LABELS[task.platform]
  )
}

function lineDropboxStats(tasks: MarketDemandDropboxTask[]): {
  ready: number
  imported: number
  missing: number
  needsReview: number
  targetCommentRows: number
  targetReplyRows: number
} {
  return {
    ready: tasks.filter((task) => task.status === 'ready').length,
    imported: tasks.filter((task) => task.status === 'imported').length,
    missing: tasks.filter((task) => task.status === 'missing').length,
    needsReview: tasks.filter((task) => task.status === 'needs-review').length,
    targetCommentRows: tasks.reduce((sum, task) => sum + task.targetCommentRows, 0),
    targetReplyRows: tasks.reduce((sum, task) => sum + task.targetReplyRows, 0),
  }
}

function lineCollectionStatus(input: {
  sampleCount: number
  demandSignalCount: number
  sourceCount: number
  candidateCount: number
}): Pick<MarketDemandCollectionLineInsight, 'lineStatus' | 'lineStatusLabel'> {
  if (input.demandSignalCount >= 12) {
    return { lineStatus: 'evidence-ready', lineStatusLabel: '已有证据' }
  }
  if (input.sampleCount > 0) {
    return { lineStatus: 'collecting', lineStatusLabel: '采集中' }
  }
  if (input.sourceCount > 0 || input.candidateCount > 0) {
    return { lineStatus: 'ready-to-collect', lineStatusLabel: '待采集' }
  }
  return { lineStatus: 'needs-touchpoints', lineStatusLabel: '待找触点' }
}

function lineCoverageLabel(sampledTouchpoints: number, touchpointCount: number): string {
  if (touchpointCount <= 0) return '0/0 触点'
  return `${sampledTouchpoints}/${touchpointCount} 触点已采样`
}

function lineCollectionPlanLabel(input: ReturnType<typeof lineDropboxStats>): string {
  if (input.targetCommentRows <= 0 && input.targetReplyRows <= 0) return '暂无投递箱目标'
  return [
    `目标评论 ${input.targetCommentRows}`,
    `回复 ${input.targetReplyRows}`,
    input.ready ? `ready ${input.ready}` : '',
    input.imported ? `已入库 ${input.imported}` : '',
    input.needsReview ? `复核 ${input.needsReview}` : '',
    input.missing ? `缺文件 ${input.missing}` : '',
  ].filter(Boolean).join(' · ')
}

function lineNextAction(
  status: MarketDemandCollectionLineInsight['lineStatus'],
  platform: MarketPlatform,
  pendingTouchpointCount: number,
): string {
  if (status === 'evidence-ready') return '进入高维汇总，结合画像、预算和急迫度做产品优先级排序。'
  if (status === 'collecting') return '继续补同线路评论及二级回复，优先补足作者、时间、链接和回复关系。'
  if (status === 'ready-to-collect') {
    const platformLabel = PLATFORM_LABELS[platform]
    const count = pendingTouchpointCount > 0 ? ` ${pendingTouchpointCount} 个` : ''
    return `按投递箱或来源池导出${platformLabel}${count}触点的评论及回复，先走只读预检再入库。`
  }
  return '先从热榜、爆款文章、搜索结果或人工线索补充雷达触点。'
}

function collectionLineScore(line: MarketDemandCollectionLineInsight): number {
  const highFlowBoost = CHINESE_SOCIAL_EXPANSION_PLATFORMS.has(line.platform) ? 35 : 0
  const evidenceScore = line.demandSignalCount * 3 + line.sampleCount / 80
  const pipelineScore =
    line.sourceCount * 0.8 +
    line.candidateCount * 0.25 +
    line.dropboxTaskCount * 0.7 +
    line.dropboxReadyCount * 1.5 +
    line.dropboxImportedCount * 2 +
    line.pendingTouchpointCount * 0.4
  return evidenceScore + pipelineScore + line.touchpointCount + line.urgencyScore / 20 + highFlowBoost
}

function topDemandCategory(observations: MarketDemandObservation[]): DemandCategory {
  const counts = new Map<DemandCategory, number>()
  for (const observation of observations) {
    counts.set(observation.demandCategory, (counts.get(observation.demandCategory) ?? 0) + 1)
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'unknown'
}

function lineUrgencyScore(observations: MarketDemandObservation[]): number {
  if (!observations.length) return 0
  const urgentHits = observations.reduce(
    (sum, item) => sum + countKeywordHits(item.content, URGENCY_WORDS),
    0,
  )
  const questionRate =
    observations.filter((item) => /[?？]/.test(item.content)).length / observations.length
  const qualityPain = observations.filter((item) => item.demandCategory === 'quality').length
  const purchaseIntent = observations.filter((item) => item.demandStage === 'purchase').length
  return clampScore(
    urgentHits * 12 + questionRate * 20 + qualityPain * 8 + purchaseIntent * 5,
  )
}

function lineBudgetScore(observations: MarketDemandObservation[]): number {
  if (!observations.length) return 0
  const budgetHits = observations.reduce(
    (sum, item) => sum + countKeywordHits(item.content, BUDGET_WORDS),
    0,
  )
  const priceCategory = observations.filter((item) => item.demandCategory === 'price').length
  const explicitAmount = observations.filter((item) => /\d+\s*(?:元|块|万|k|K|w|W)/.test(item.content)).length
  return clampScore(budgetHits * 10 + priceCategory * 9 + explicitAmount * 16)
}

function lineEvidenceSummary(
  signals: MarketDemandObservation[],
  rows: MarketDemandObservation[],
  sourceCount: number,
  candidateCount: number,
): string {
  const sample = signals[0]?.content ?? rows[0]?.content ?? ''
  const compact = sample.length > 90 ? `${sample.slice(0, 90)}...` : sample
  if (rows.length === 0) {
    return `尚未入库评论；已有 ${sourceCount} 个来源触点、${candidateCount} 个雷达候选等待授权导出。`
  }
  return `${signals.length}/${rows.length} 条为有效需求；代表证据：${compact || '暂无'}`
}

function urgencyLabel(score: number): string {
  if (score >= 70) return '高，适合立即验证'
  if (score >= 40) return '中，适合进入优先级池'
  if (score > 0) return '低到中，需继续观察'
  return '暂无明确急迫信号'
}

function budgetLabel(score: number): string {
  if (score >= 70) return '强，已有明确预算/价格锚点'
  if (score >= 40) return '中，存在价格比较和预算线索'
  if (score > 0) return '弱，需访谈补充付费意愿'
  return '暂无预算证据'
}

function demandVolumeLabel(signalCount: number, signalRate: number, touchpointCount: number): string {
  if (signalCount >= 30 && signalRate >= 0.4) return '高'
  if (signalCount >= 12 || (signalRate >= 0.35 && touchpointCount >= 2)) return '中'
  if (signalCount > 0) return '低'
  return '暂无'
}

function overallDemandVolumeLabel(
  signalCount: number,
  lines: MarketDemandCollectionLineInsight[],
): string {
  const activeLines = lines.filter((line) => line.demandSignalCount > 0).length
  if (signalCount >= 120 && activeLines >= 4) return '高'
  if (signalCount >= 50 && activeLines >= 2) return '中偏高'
  if (signalCount >= 20) return '中'
  if (signalCount > 0) return '低'
  return '暂无'
}

function targetCustomerLabel(persona: string | undefined, category: DemandCategory): string {
  if (category === 'price' || category === 'purchase') return '预算明确、正在评估购买的用户/家庭消费决策者'
  if (persona) return persona
  if (category === 'workflow') return '追求效率和自动化的业务/运营人员'
  if (category === 'quality') return '对稳定性和交付质量敏感的使用者'
  if (category === 'trust') return '关注权限、隐私和合规风险的决策者'
  if (category === 'service') return '需要教程、部署和售后支持的落地用户'
  if (category === 'feature') return '有具体功能适配诉求的深度用户'
  return '待画像补充的潜在用户'
}

function productHintForCategory(category: DemandCategory): string {
  if (category === 'price') return '先设计价格锚点、套餐分层和 ROI 说明，再验证付费转化。'
  if (category === 'purchase') return '提供对比选型、试用入口和购买咨询链路。'
  if (category === 'workflow') return '优先做批量、导入导出、断点续采和自动化对接。'
  if (category === 'quality') return '优先解决稳定性、错误恢复、性能和结果可解释性。'
  if (category === 'service') return '补齐教程、部署指引、客服响应和交付 SOP。'
  if (category === 'trust') return '强化本地化、权限、审计、合规和数据安全说明。'
  if (category === 'feature') return '围绕高频场景做最小可用功能和插件化扩展。'
  return '继续补样本和访谈，先不要立刻定产品方向。'
}

function clampScore(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)))
}

function stableId(value: string): string {
  return crypto.createHash('sha1').update(value).digest('hex').slice(0, 12)
}

function buildOpportunities(observations: MarketDemandObservation[]): MarketDemandOpportunity[] {
  return CATEGORY_RULES.map((rule) => {
    const scoped = observations.filter((item) => item.demandCategory === rule.category)
    const topKeywords = topCounts(scoped.flatMap((item) => item.keywords), 4).map((item) => item.label)
    const sample = scoped[0]?.content ?? ''
    return {
      id: rule.category,
      title: `${CATEGORY_LABELS[rule.category]}方向`,
      category: rule.category,
      evidenceCount: scoped.length,
      topKeywords,
      sample: sample.length > 120 ? `${sample.slice(0, 120)}...` : sample,
    }
  })
    .filter((item) => item.evidenceCount > 0)
    .sort((a, b) => b.evidenceCount - a.evidenceCount)
    .slice(0, 8)
}
