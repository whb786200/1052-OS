import { createHash } from 'node:crypto'
import fs from 'node:fs/promises'
import {
  addMarketDemandCandidates,
  importMarketDemandObservations,
  listMarketDemandSources,
  promoteMarketDemandCandidates,
} from '../src/modules/market-demand/market-demand.service.js'
import type {
  MarketDemandCandidateInput,
  MarketDemandSource,
} from '../src/modules/market-demand/market-demand.types.js'

type Args = {
  videos: number
  queries: string[]
  pages: number
  pageSize: number
  target: number
  threshold: number
  delayMs: number
  dryRun: boolean
}

type BilibiliPopularResponse = {
  code?: number
  message?: string
  data?: {
    list?: BilibiliVideo[]
  }
}

type BilibiliVideo = {
  aid: number
  bvid: string
  title: string
  desc?: string
  rankingSource?: string
  rankingRank?: number
  heatScore?: number
  owner?: {
    name?: string
  }
  stat?: {
    view?: number
    reply?: number
    like?: number
    coin?: number
    share?: number
  }
}

type BilibiliSearchResponse = {
  code?: number
  message?: string
  data?: {
    result?: BilibiliSearchVideo[]
  }
}

type BilibiliSearchVideo = {
  aid?: number
  bvid?: string
  title?: string
  description?: string
  author?: string
  play?: number
  video_review?: number
  review?: number
  like?: number
  rank_index?: number
}

type BilibiliReplyResponse = {
  code?: number
  message?: string
  data?: {
    cursor?: {
      next?: number
      is_end?: boolean
    }
    replies?: BilibiliReply[] | null
  }
}

type BilibiliWbiKeys = {
  imgKey: string
  subKey: string
}

type BilibiliReply = {
  rpid: number
  ctime?: number
  like?: number
  member?: {
    uname?: string
  }
  content?: {
    message?: string
  }
  replies?: BilibiliReply[] | null
}

type CommentRow = {
  articleTitle: string
  articleUrl: string
  author: string
  content: string
  replyTo: string
  publishedAt: string
  rankingSource: string
  rank: string
  score: string
}

type ScoredRow = CommentRow & {
  signalScore: number
  signalReason: string
}

type LocalCategory =
  | 'feature'
  | 'price'
  | 'workflow'
  | 'quality'
  | 'service'
  | 'trust'
  | 'purchase'
  | 'unknown'

type LocalStage = 'awareness' | 'evaluation' | 'purchase' | 'retention' | 'unknown'

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126 Safari/537.36'
const BILIBILI_WBI_MIXIN_KEY_ENC_TAB = [
  46, 47, 18, 2, 53, 8, 23, 32, 15, 50, 10, 31, 58, 3, 45, 35,
  27, 43, 5, 49, 33, 9, 42, 19, 29, 28, 14, 39, 12, 38, 41, 13,
  37, 48, 7, 16, 24, 55, 40, 61, 26, 17, 0, 1, 60, 51, 30, 4,
  22, 25, 54, 21, 56, 59, 6, 63, 57, 62, 11, 36, 20, 34, 44, 52,
]
let bilibiliWbiKeysPromise: Promise<BilibiliWbiKeys> | undefined

const CATEGORY_RULES: Array<{ category: LocalCategory; keywords: string[] }> = [
  {
    category: 'feature',
    keywords: ['功能', '能不能', '增加', '适配', '接口', '能做什么'],
  },
  {
    category: 'price',
    keywords: ['多少钱', '价格', '报价', '收费', '太贵', '很贵', '贵吗', '贵不贵', '便宜', '预算', '付费', '套餐'],
  },
  {
    category: 'workflow',
    keywords: ['批量', '自动', '流程', '导入', '导出', '对接', '效率', '同步', '断点', '继续'],
  },
  {
    category: 'quality',
    keywords: ['卡住', '失败', '错误', '不准', '慢', '崩', '闪退', '稳定', '乱码', '丢失'],
  },
  {
    category: 'service',
    keywords: ['客服', '售后', '教程', '培训', '安装', '部署', '远程', '指导', '文档'],
  },
  {
    category: 'trust',
    keywords: ['安全', '隐私', '权限', '合规', '审计', '风控', '封号', '数据泄露', '本地', '版权'],
  },
  {
    category: 'purchase',
    keywords: ['购买', '采购', '求推荐', '推荐一下', '哪家', '对比', '试用', '合作', '咨询', '联系', '买什么'],
  },
]

const STAGE_RULES: Array<{ stage: LocalStage; keywords: string[] }> = [
  { stage: 'purchase', keywords: ['购买', '采购', '报价', '多少钱', '联系', '试用', '合作', '买什么'] },
  { stage: 'evaluation', keywords: ['对比', '求推荐', '推荐一下', '哪家', '评测', '稳定吗', '好用吗', '能不能', '能做什么', '问题'] },
  { stage: 'retention', keywords: ['售后', '客服', '升级', '续费', '卡住', '失败', 'bug', '修复'] },
  { stage: 'awareness', keywords: ['是什么', '怎么用', '教程', '入门', '案例', '了解'] },
]

const DEMAND_INTENT_WORDS = [
  '需要',
  '能不能',
  '有没有',
  '怎么用',
  '怎么做',
  '怎么买',
  '怎么解决',
  '怎么办',
  '如何用',
  '如何买',
  '需要什么',
  '哪家',
  '求推荐',
  '推荐一下',
  '多少钱',
  '买什么',
  '好用吗',
  '稳定吗',
  '能做什么',
  '可以看看',
  '不准',
  '卡住',
  '失败',
  '麻烦',
  '太贵',
  '很贵',
  '贵吗',
  '贵不贵',
  '便宜',
  '预算',
  '采购',
  '试用',
  '部署',
  '安装',
  '增加',
  '对接',
  '批量',
  '自动',
  '导入',
  '导出',
  '隐私',
  '权限',
  '版权',
  '本地部署',
]

const STRONG_DEMAND_INTENT_WORDS = [
  '求推荐',
  '推荐一下',
  '哪家',
  '哪个',
  '哪款',
  '多少钱',
  '报价',
  '价格',
  '怎么买',
  '怎么用',
  '怎么解决',
  '有没有',
  '有无',
  '好用吗',
  '稳定吗',
  '靠谱吗',
  '贵吗',
  '贵不贵',
  '采购',
  '试用',
  '本地部署',
  '隐私',
  '权限',
  '版权',
  '售后',
  '客服',
  '安装',
  '部署',
  '对接',
  '批量',
  '导入',
  '导出',
  '报错',
  '卡住',
  '失败',
  '闪退',
  '乱码',
  '不准',
  '太贵',
  '预算',
]

const DEMAND_CONTEXT_WORDS = [
  '工具',
  '软件',
  '平台',
  '系统',
  '产品',
  '服务',
  '功能',
  '版本',
  '接口',
  '插件',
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
  '文件',
  '图片',
  '视频',
  '评论',
  '回复',
  '教程',
  '文档',
  '客服',
  '售后',
  '隐私',
  '权限',
  '版权',
  '风控',
  '封号',
  '价格',
  '报价',
  '预算',
  '购买',
  '采购',
  '试用',
  '安装',
  '部署',
  '对接',
  '导入',
  '导出',
  '批量',
  '自动',
  '报错',
  '卡住',
  '失败',
  '闪退',
  '乱码',
  '解析',
  '维修',
  '门票',
  '酒店',
  '空调',
  '手机',
  '电脑',
  '游戏',
  '活动',
  '模式',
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

async function main() {
  const args = await parseArgs(process.argv.slice(2))
  const videos = await fetchInputVideos(args)
  const sourceByAid = args.dryRun
    ? sourceMapByAid(await listMarketDemandSources())
    : await ensureSources(videos)
  const rowsByAid = new Map<number, ScoredRow[]>()
  let scannedRows = 0

  for (let index = 0; index < videos.length; index += 1) {
    const video = videos[index]
    const rows = await fetchDemandRows(video, video.rankingRank ?? index + 1, args)
    scannedRows += rows.scanned
    rowsByAid.set(video.aid, rows.matched)
    if (totalRows(rowsByAid) >= args.target) break
  }

  const matchedRows = [...rowsByAid.values()].flat().slice(0, args.target)
  if (args.dryRun) {
    console.log(
      JSON.stringify(
        {
          videos: videos.length,
          queries: args.queries,
          scannedRows,
          matchedRows: matchedRows.length,
          sample: matchedRows.slice(0, 12),
          dryRun: true,
        },
        null,
        2,
      ),
    )
    return
  }

  const imports = []
  for (const video of videos) {
    const source = sourceByAid.get(video.aid)
    if (!source) continue
    const rows = (rowsByAid.get(video.aid) ?? []).slice(0, args.target)
    if (!rows.length) continue
    const batch = await importMarketDemandObservations({
      platform: 'bilibili',
      sourceId: source.id,
      sourceName: source.name,
      fileName: `bilibili-${video.aid}-demand-comments.json`,
      buffer: Buffer.from(JSON.stringify(rows.map(stripScore)), 'utf-8'),
    })
    imports.push(batch)
  }

  console.log(
    JSON.stringify(
      {
        videos: videos.length,
        scannedRows,
        matchedRows: matchedRows.length,
        importedBatches: imports.length,
        importedComments: imports.reduce((sum, batch) => sum + batch.acceptedCount, 0),
        skippedComments: imports.reduce((sum, batch) => sum + batch.skippedCount, 0),
      },
      null,
      2,
    ),
  )
}

async function ensureSources(videos: BilibiliVideo[]): Promise<Map<number, MarketDemandSource>> {
  const existing = await listMarketDemandSources()
  const sourceByAid = sourceMapByAid(existing)
  const missing = videos.filter((video) => !sourceByAid.has(video.aid))
  if (missing.length > 0) {
    const candidates = await addMarketDemandCandidates(missing.map(videoToCandidate))
    if (candidates.length > 0) {
      await promoteMarketDemandCandidates({
        ids: candidates.map((candidate) => candidate.id),
        limit: candidates.length,
      })
    }
  }

  return sourceMapByAid(await listMarketDemandSources())
}

function sourceMapByAid(sources: MarketDemandSource[]): Map<number, MarketDemandSource> {
  const result = new Map<number, MarketDemandSource>()
  for (const source of sources) {
    if (source.platform !== 'bilibili') continue
    const aid = aidFromUrl(source.url)
    if (aid) result.set(aid, source)
  }
  return result
}

async function fetchPopularVideos(limit: number): Promise<BilibiliVideo[]> {
  const response = await fetch(`https://api.bilibili.com/x/web-interface/popular?ps=${limit}&pn=1`, {
    headers: requestHeaders('https://www.bilibili.com/v/popular/all'),
  })
  if (!response.ok) throw new Error(`B站热门接口请求失败：HTTP ${response.status}`)
  const parsed = (await response.json()) as BilibiliPopularResponse
  if (parsed.code !== 0 || !Array.isArray(parsed.data?.list)) {
    throw new Error(`B站热门接口返回异常：${parsed.message ?? parsed.code ?? 'unknown'}`)
  }
  return parsed.data.list.filter((video) => video.aid && video.bvid && video.title).slice(0, limit)
}

async function fetchInputVideos(args: Args): Promise<BilibiliVideo[]> {
  if (args.queries.length === 0) {
    return fetchPopularVideos(args.videos)
  }

  const keys = await fetchBilibiliWbiKeys()
  const videos: BilibiliVideo[] = []
  const seen = new Set<number>()
  for (const query of args.queries) {
    const searchVideos = await fetchSearchVideos(query, args.videos, keys)
    for (const video of searchVideos) {
      if (seen.has(video.aid)) continue
      seen.add(video.aid)
      videos.push(video)
    }
  }
  return videos
}

async function fetchSearchVideos(
  query: string,
  limit: number,
  keys: BilibiliWbiKeys,
): Promise<BilibiliVideo[]> {
  const searchQuery = signBilibiliWbiParams(
    {
      search_type: 'video',
      keyword: query,
      page: 1,
      page_size: limit,
    },
    keys,
  )
  const response = await fetch(`https://api.bilibili.com/x/web-interface/wbi/search/type?${searchQuery}`, {
    headers: requestHeaders(`https://search.bilibili.com/all?keyword=${encodeURIComponent(query)}`),
  })
  if (!response.ok) throw new Error(`B站搜索接口请求失败：HTTP ${response.status}`)
  const parsed = await response.json() as BilibiliSearchResponse
  if (parsed.code !== 0 || !Array.isArray(parsed.data?.result)) {
    throw new Error(`B站搜索接口返回异常：${parsed.message ?? parsed.code ?? 'unknown'}`)
  }
  return parsed.data.result
    .filter((item) => item.aid && item.bvid && item.title)
    .map((item, index) => ({
      aid: Number(item.aid),
      bvid: clean(item.bvid),
      title: stripHtml(clean(item.title)),
      desc: stripHtml(clean(item.description)),
      owner: {
        name: clean(item.author),
      },
      stat: {
        view: Number(item.play) || 0,
        reply: Number(item.review) || Number(item.video_review) || 0,
        like: Number(item.like) || 0,
      },
      rankingSource: `B站搜索：${query}`,
      rankingRank: Number(item.rank_index) || index + 1,
      heatScore: Number(item.play) || Number(item.review) || 0,
    }))
    .slice(0, limit)
}

async function fetchDemandRows(
  video: BilibiliVideo,
  rank: number,
  args: Args,
): Promise<{ scanned: number; matched: ScoredRow[] }> {
  const matched: ScoredRow[] = []
  let scanned = 0
  let nextCursor = 0
  const wbiKeys = await fetchBilibiliWbiKeys()

  for (let page = 1; page <= args.pages; page += 1) {
    const response = await fetch(
      bilibiliReplyUrl(video.aid, args.pageSize, nextCursor, wbiKeys),
      { headers: requestHeaders(videoUrl(video)) },
    )
    if (response.status === 412) {
      throw new Error('B站评论接口返回 request was banned，当前 IP/会话触发频控；请稍后重试或降低 videos/pages/page-size。')
    }
    if (!response.ok) throw new Error(`B站评论接口请求失败：HTTP ${response.status}`)
    const parsed = (await response.json()) as BilibiliReplyResponse
    if (parsed.code === -412) {
      throw new Error('B站评论接口返回 request was banned，当前 IP/会话触发频控；请稍后重试或降低 videos/pages/page-size。')
    }
    if (parsed.code !== 0) throw new Error(`B站评论接口返回异常：${parsed.message ?? parsed.code ?? 'unknown'}`)
    if (!Array.isArray(parsed.data?.replies) || parsed.data.replies.length === 0) break

    for (const reply of parsed.data.replies) {
      for (const row of flattenReplyRows(video, reply, rank)) {
        scanned += 1
        const score = scoreDemand(row.content)
        if (score.score >= args.threshold && score.isDemandSignal) {
          matched.push({
            ...row,
            signalScore: score.score,
            signalReason: score.reason,
          })
        }
      }
      if (matched.length >= args.target) break
    }
    if (matched.length >= args.target) break
    if (parsed.data.cursor?.is_end) break
    const next = parsed.data.cursor?.next
    if (typeof next !== 'number' || !Number.isFinite(next) || next === nextCursor) break
    nextCursor = next
    await sleep(args.delayMs)
  }

  return { scanned, matched: dedupeRows(matched).slice(0, args.target) }
}

function flattenReplyRows(video: BilibiliVideo, reply: BilibiliReply, rank: number): CommentRow[] {
  const rows = [replyToRow(video, reply, rank, '')]
  for (const child of reply.replies ?? []) {
    rows.push(replyToRow(video, child, rank, clean(reply.member?.uname)))
  }
  return rows.filter((row) => row.content)
}

function scoreDemand(content: string): { isDemandSignal: boolean; score: number; reason: string } {
  const category = chooseCategory(content)
  const stage = chooseStage(content)
  const intentHits = countHits(content, DEMAND_INTENT_WORDS)
  const strongIntentHits =
    countHits(content, STRONG_DEMAND_INTENT_WORDS) + (hasStrongDemandPattern(content) ? 1 : 0)
  const socialHits = countHits(content, LOW_DEMAND_SOCIAL_WORDS)
  const noiseHits = countHits(content, BROAD_CONTEXT_NOISE_WORDS)
  const hasQuestion = /[?？]/.test(content)
  const hasContext = hasDemandContext(content)
  const concise = clean(content).length <= 8
  const reasons: string[] = []
  let score = 0

  if (category !== 'unknown') {
    score += category === 'feature' || category === 'workflow' ? 1 : 2
    reasons.push(category)
  }
  if (stage !== 'unknown') {
    score += 1
    reasons.push(stage)
  }
  if (hasContext) {
    score += 1
    reasons.push('context')
  }
  if (strongIntentHits > 0) {
    score += Math.min(3, strongIntentHits + 1)
    reasons.push('strong-intent')
  }
  if (intentHits > 0) {
    score += Math.min(2, intentHits)
    reasons.push('intent')
  }
  if (hasQuestion) {
    score += 1
    reasons.push('question')
  }
  if (socialHits > 0) {
    score -= Math.min(4, socialHits * 2)
    reasons.push('social-noise')
  }
  if (!hasContext) {
    score -= 2
    reasons.push('no-context')
  }
  if (noiseHits > 0 && !hasContext) {
    score -= Math.min(4, noiseHits * 2)
    reasons.push('topic-noise')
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
    reason: [...new Set(reasons)].join(',') || 'none',
  }
}

function chooseCategory(content: string): LocalCategory {
  const scored = CATEGORY_RULES.map((rule) => ({
    category: rule.category,
    score: countHits(content, rule.keywords),
  })).sort((a, b) => b.score - a.score)
  return scored[0]?.score ? scored[0].category : 'unknown'
}

function chooseStage(content: string): LocalStage {
  const scored = STAGE_RULES.map((rule) => ({
    stage: rule.stage,
    score: countHits(content, rule.keywords),
  })).sort((a, b) => b.score - a.score)
  return scored[0]?.score ? scored[0].stage : 'unknown'
}

function countHits(content: string, keywords: string[]): number {
  return keywords.reduce((sum, keyword) => sum + (content.includes(keyword) ? 1 : 0), 0)
}

function hasDemandContext(content: string): boolean {
  return countHits(content, DEMAND_CONTEXT_WORDS) > 0
}

function hasStrongDemandPattern(content: string): boolean {
  return /(?:求|麻烦|希望|建议|能不能|可不可以|有没有|有无|怎么|如何).{0,24}(?:推荐|增加|支持|适配|教程|工具|软件|功能|接口|版本|模式|小游戏|活动|服务|报价|购买|试用|安装|部署|对接|导入|导出|批量|自动|修复|解决)/.test(content)
}

function isConcreteDemandCategory(category: LocalCategory): boolean {
  return (
    category === 'price' ||
    category === 'workflow' ||
    category === 'quality' ||
    category === 'service' ||
    category === 'trust' ||
    category === 'purchase'
  )
}

function dedupeRows(rows: ScoredRow[]): ScoredRow[] {
  const seen = new Set<string>()
  const result: ScoredRow[] = []
  for (const row of rows) {
    const key = `${row.articleUrl}|${row.author}|${row.content}`
    if (seen.has(key)) continue
    seen.add(key)
    result.push(row)
  }
  return result
}

function stripScore(row: ScoredRow): CommentRow {
  return {
    articleTitle: row.articleTitle,
    articleUrl: row.articleUrl,
    author: row.author,
    content: row.content,
    replyTo: row.replyTo,
    publishedAt: row.publishedAt,
    rankingSource: row.rankingSource,
    rank: row.rank,
    score: row.score,
  }
}

function videoToCandidate(video: BilibiliVideo, index: number): MarketDemandCandidateInput {
  const rankingSource = video.rankingSource || 'B站热门'
  const rank = video.rankingRank ?? index + 1
  return {
    platform: 'bilibili',
    title: video.title,
    url: videoUrl(video),
    snippet: [
      video.owner?.name ? `UP：${video.owner.name}` : '',
      video.desc ? clean(video.desc).slice(0, 120) : '',
      `播放：${video.stat?.view ?? 0}`,
      `评论：${video.stat?.reply ?? 0}`,
      `点赞：${video.stat?.like ?? 0}`,
    ].filter(Boolean).join('；'),
    keyword: rankingSource,
    engine: 'bilibili-demand-comments',
    rankingSource,
    rank: String(rank),
    heatScore: String(video.heatScore ?? video.stat?.view ?? video.stat?.reply ?? 0),
    publishedAt: new Date().toISOString().slice(0, 10),
  }
}

function replyToRow(video: BilibiliVideo, reply: BilibiliReply, rank: number, replyTo: string): CommentRow {
  return {
    articleTitle: video.title,
    articleUrl: videoUrl(video),
    author: clean(reply.member?.uname),
    content: clean(reply.content?.message),
    replyTo,
    publishedAt: formatUnixDate(reply.ctime),
    rankingSource: video.rankingSource || 'B站热门',
    rank: String(rank),
    score: String(video.heatScore ?? video.stat?.view ?? ''),
  }
}

async function parseArgs(argv: string[]): Promise<Args> {
  const flags = new Map<string, string | boolean>()
  for (let index = 0; index < argv.length; index += 1) {
    const value = argv[index]
    if (!value.startsWith('--')) continue
    const key = value.slice(2)
    const next = argv[index + 1]
    if (!next || next.startsWith('--')) {
      flags.set(key, true)
    } else {
      flags.set(key, next)
      index += 1
    }
  }

  return {
    videos: clampNumber(flags.get('videos'), 20, 1, 50),
    queries: await parseQueries(flags),
    pages: clampNumber(flags.get('pages'), 5, 1, 20),
    pageSize: clampNumber(flags.get('page-size') ?? flags.get('pageSize'), 30, 1, 50),
    target: clampNumber(flags.get('target'), 60, 1, 300),
    threshold: clampNumber(flags.get('threshold'), 2, 1, 8),
    delayMs: clampNumber(flags.get('delay-ms') ?? flags.get('delayMs'), 1000, 0, 10000),
    dryRun: flags.has('dry-run') || flags.has('dryRun'),
  }
}

async function parseQueries(flags: Map<string, string | boolean>): Promise<string[]> {
  const queries = [
    ...splitList(stringFlag(flags, 'query')),
    ...splitList(stringFlag(flags, 'queries')),
    ...splitList(stringFlag(flags, 'q')),
  ]
  const queriesFile = stringFlag(flags, 'queries-file') || stringFlag(flags, 'queriesFile')
  if (queriesFile) {
    const text = await fs.readFile(queriesFile, 'utf-8')
    queries.push(
      ...text
        .split(/\r?\n/g)
        .map((line) => clean(line))
        .filter((line) => line && !line.startsWith('#')),
    )
  }
  return [...new Set(queries.map((item) => clean(item)).filter(Boolean))]
}

function stringFlag(flags: Map<string, string | boolean>, key: string): string {
  const value = flags.get(key)
  return typeof value === 'string' ? clean(value) : ''
}

function splitList(value: string): string[] {
  return value
    .split(/[,\n]/g)
    .map((item) => clean(item))
    .filter(Boolean)
}

function clampNumber(value: unknown, fallback: number, min: number, max: number): number {
  const parsed = typeof value === 'string' ? Number(value) : NaN
  if (!Number.isFinite(parsed)) return fallback
  return Math.max(min, Math.min(max, Math.floor(parsed)))
}

function requestHeaders(referer: string): HeadersInit {
  return {
    'user-agent': USER_AGENT,
    accept: 'application/json,text/plain,*/*',
    'accept-language': 'zh-CN,zh;q=0.9,en;q=0.8',
    referer,
  }
}

function fetchBilibiliWbiKeys(): Promise<BilibiliWbiKeys> {
  bilibiliWbiKeysPromise ??= fetchBilibiliWbiKeysUncached()
  return bilibiliWbiKeysPromise
}

async function fetchBilibiliWbiKeysUncached(): Promise<BilibiliWbiKeys> {
  const response = await fetch('https://api.bilibili.com/x/web-interface/nav', {
    headers: requestHeaders('https://www.bilibili.com/'),
  })
  if (!response.ok) throw new Error(`B站 WBI key 请求失败：HTTP ${response.status}`)
  const parsed = await response.json() as {
    data?: {
      wbi_img?: {
        img_url?: string
        sub_url?: string
      }
    }
  }
  const imgKey = keyFromBilibiliImageUrl(parsed.data?.wbi_img?.img_url)
  const subKey = keyFromBilibiliImageUrl(parsed.data?.wbi_img?.sub_url)
  if (!imgKey || !subKey) throw new Error('B站 WBI key 返回结构异常')
  return { imgKey, subKey }
}

function bilibiliReplyUrl(
  aid: number,
  pageSize: number,
  nextCursor: number,
  keys: BilibiliWbiKeys,
): string {
  const query = signBilibiliWbiParams(
    {
      oid: aid,
      type: 1,
      mode: 3,
      ps: pageSize,
      next: nextCursor,
    },
    keys,
  )
  return `https://api.bilibili.com/x/v2/reply/wbi/main?${query}`
}

function signBilibiliWbiParams(
  params: Record<string, string | number>,
  keys: BilibiliWbiKeys,
): string {
  const mixinKey = BILIBILI_WBI_MIXIN_KEY_ENC_TAB
    .map((index) => `${keys.imgKey}${keys.subKey}`[index])
    .join('')
    .slice(0, 32)
  const signedParams: Record<string, string | number> = {
    ...params,
    wts: Math.round(Date.now() / 1000),
  }
  const query = Object.keys(signedParams)
    .sort()
    .map((key) => {
      const value = String(signedParams[key]).replace(/[!'()*]/g, '')
      return `${encodeURIComponent(key)}=${encodeURIComponent(value)}`
    })
    .join('&')
  const wRid = createHash('md5').update(`${query}${mixinKey}`).digest('hex')
  return `${query}&w_rid=${wRid}`
}

function keyFromBilibiliImageUrl(value: unknown): string {
  if (typeof value !== 'string') return ''
  const fileName = value.split('/').pop() ?? ''
  return fileName.split('.')[0] ?? ''
}

function videoUrl(video: BilibiliVideo): string {
  return `https://www.bilibili.com/video/${video.bvid}?aid=${video.aid}`
}

function aidFromUrl(url: string): number | undefined {
  try {
    const parsed = new URL(url)
    const aid = Number(parsed.searchParams.get('aid'))
    return Number.isFinite(aid) ? aid : undefined
  } catch {
    return undefined
  }
}

function totalRows(rowsByAid: Map<number, ScoredRow[]>): number {
  return [...rowsByAid.values()].reduce((sum, rows) => sum + rows.length, 0)
}

function formatUnixDate(value: unknown): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return ''
  const date = new Date(value * 1000)
  return Number.isNaN(date.getTime()) ? '' : date.toISOString()
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function clean(value: unknown): string {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''
}

function stripHtml(value: string): string {
  return value
    .replace(/<[^>]+>/g, '')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
