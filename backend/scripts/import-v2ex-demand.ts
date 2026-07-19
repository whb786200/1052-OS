import {
  createMarketDemandSource,
  importMarketDemandObservations,
  listMarketDemandSources,
} from '../src/modules/market-demand/market-demand.service.js'

type Args = {
  endpoint: string
  feeds: Array<'hot' | 'latest'>
  topicLimit: number
  repliesPerTopic: number
  target: number
  minIntentScore: number
  excludeNodes: string[]
  includeTopicPosts: boolean
  noDemandFilter: boolean
  dryRun: boolean
}

type V2exTopic = {
  id: number
  title?: string
  url?: string
  content?: string
  content_rendered?: string
  created?: number
  replies?: number
  member?: {
    username?: string
  }
  node?: {
    title?: string
    name?: string
  }
}

type V2exReply = {
  id: number
  topic_id: number
  content?: string
  content_rendered?: string
  created?: number
  member?: {
    username?: string
  }
}

type Row = {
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

const DEFAULT_ENDPOINT = 'https://global.v2ex.co/api'
const REQUEST_DELAY_MS = 260

const DEMAND_TERMS = [
  '求推荐',
  '推荐',
  '有没有',
  '有无',
  '怎么',
  '如何',
  '哪款',
  '哪个',
  '预算',
  '费用',
  '价格',
  '收费',
  '付费',
  '贵',
  '便宜',
  '买',
  '购买',
  '选',
  '选择',
  '方案',
  '工具',
  '软件',
  '系统',
  '平台',
  '插件',
  '开源',
  '自建',
  '部署',
  '替代',
  '自动化',
  '效率',
  '流程',
  '需求',
  '痛点',
  '问题',
  '卡',
  '稳定',
  '性能',
  '坑',
  'ai',
  'erp',
  'api',
  'recommend',
  'looking for',
  'alternative',
  'budget',
  'tool',
  'software',
  'self-hosted',
  'open source',
  'automation',
]

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const topics = await collectTopics(args)
  const rows: Row[] = []

  for (const [topicIndex, topic] of topics.entries()) {
    if (rows.length >= args.target) break
    const rankingSource = `V2EX ${topic.node?.title || topic.node?.name || 'public'} / ${args.feeds.join('+')}`

    if (args.includeTopicPosts) {
      const row = topicToRow(topic, rankingSource, topicIndex + 1)
      if (row && shouldKeep(`${topic.title}\n${topic.content}`, args)) rows.push(row)
    }

    const replies = await fetchReplies(args, topic.id)
    for (const [replyIndex, reply] of replies.slice(0, args.repliesPerTopic).entries()) {
      if (rows.length >= args.target) break
      const text = cleanHtml(reply.content_rendered || reply.content || '')
      if (!shouldKeepReply(text, topic.title || '', args)) continue
      rows.push(replyToRow(topic, reply, rankingSource, `${topicIndex + 1}.${replyIndex + 1}`))
    }
    await sleep(REQUEST_DELAY_MS)
  }

  const uniqueRows = uniqueByUrl(rows).slice(0, args.target)

  if (args.dryRun) {
    console.log(
      JSON.stringify(
        {
          endpoint: args.endpoint,
          feeds: args.feeds,
          topics: topics.length,
          rows: uniqueRows.length,
          sample: uniqueRows.slice(0, 8),
          dryRun: true,
        },
        null,
        2,
      ),
    )
    return
  }

  const source = await resolveSource(args)
  const batch = await importMarketDemandObservations({
    platform: 'v2ex',
    sourceId: source.id,
    sourceName: source.name,
    fileName: 'v2ex-public-demand.json',
    buffer: Buffer.from(JSON.stringify(uniqueRows), 'utf-8'),
  })

  console.log(
    JSON.stringify(
      {
        sourceId: source.id,
        sourceName: source.name,
        rows: uniqueRows.length,
        accepted: batch.acceptedCount,
        skipped: batch.skippedCount,
        rowCount: batch.rowCount,
      },
      null,
      2,
    ),
  )
}

async function resolveSource(args: Args) {
  const name = 'V2EX public hot topics and replies'
  const sources = await listMarketDemandSources()
  const existing = sources.find((source) => source.name === name)
  if (existing) return existing

  return createMarketDemandSource({
    platform: 'v2ex',
    name,
    url: args.endpoint,
    keyword: `V2EX ${args.feeds.join(', ')}`,
    priority: 3,
    tags: ['V2EX', 'public-api', 'chinese-community', 'comments-and-replies'],
    notes:
      'Collects public V2EX hot/latest topics and visible replies through the public API endpoint. This is a Chinese community discussion route, not a replacement for Weibo, WeChat, Xiaohongshu, or Zhihu exports.',
  })
}

async function collectTopics(args: Args): Promise<V2exTopic[]> {
  const seen = new Set<number>()
  const topics: V2exTopic[] = []
  for (const feed of args.feeds) {
    const url = `${args.endpoint.replace(/\/$/, '')}/topics/${feed}.json`
    const items = await fetchJson<V2exTopic[]>(url)
    for (const item of items) {
      if (!item.id || seen.has(item.id)) continue
      if (isExcludedNode(item, args.excludeNodes)) continue
      seen.add(item.id)
      topics.push(item)
      if (topics.length >= args.topicLimit) break
    }
    if (topics.length >= args.topicLimit) break
    await sleep(REQUEST_DELAY_MS)
  }
  return topics
}

async function fetchReplies(args: Args, topicId: number): Promise<V2exReply[]> {
  const url = `${args.endpoint.replace(/\/$/, '')}/replies/show.json?topic_id=${encodeURIComponent(String(topicId))}`
  return fetchJson<V2exReply[]>(url)
}

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url, {
    headers: {
      accept: 'application/json',
      'user-agent': 'market-demand-system/0.1',
    },
    signal: AbortSignal.timeout(45_000),
  })
  if (!response.ok) throw new Error(`V2EX API failed: HTTP ${response.status} ${url}`)
  return (await response.json()) as T
}

function topicToRow(topic: V2exTopic, rankingSource: string, rank: number): Row | undefined {
  const content = cleanHtml(topic.content_rendered || topic.content || '')
  if (content.length < 16) return undefined
  const title = cleanText(topic.title || `V2EX topic ${topic.id}`)
  return {
    articleTitle: title,
    articleUrl: topic.url || `https://www.v2ex.com/t/${topic.id}`,
    author: cleanText(topic.member?.username || 'V2EX user'),
    content: `${title}\n${content}`,
    replyTo: '',
    publishedAt: formatUnixDate(topic.created),
    rankingSource,
    rank: String(rank),
    score: String((topic.replies ?? 0) * 100 + rank),
  }
}

function replyToRow(topic: V2exTopic, reply: V2exReply, rankingSource: string, rank: string): Row {
  const title = cleanText(topic.title || `V2EX topic ${topic.id}`)
  const content = cleanHtml(reply.content_rendered || reply.content || '')
  return {
    articleTitle: title,
    articleUrl: `${topic.url || `https://www.v2ex.com/t/${topic.id}`}#reply${reply.id}`,
    author: cleanText(reply.member?.username || 'V2EX user'),
    content,
    replyTo: cleanText(topic.member?.username || ''),
    publishedAt: formatUnixDate(reply.created),
    rankingSource,
    rank,
    score: String((topic.replies ?? 0) * 100),
  }
}

function shouldKeep(text: string, args: Args): boolean {
  if (args.noDemandFilter) return cleanText(text).length >= 8
  return demandIntentScore(text) >= args.minIntentScore
}

function shouldKeepReply(content: string, topicTitle: string, args: Args): boolean {
  if (args.noDemandFilter) return cleanText(content).length >= 8
  const contentScore = demandIntentScore(content)
  if (contentScore < 1) return false
  return demandIntentScore(`${topicTitle}\n${content}`) >= args.minIntentScore
}

function demandIntentScore(text: string): number {
  const normalized = cleanText(text).toLowerCase()
  if (normalized.length < 8) return 0
  let score = 0
  for (const term of DEMAND_TERMS) {
    if (normalized.includes(term.toLowerCase())) score += 1
  }
  if (/[?？]/.test(normalized)) score += 1
  if (/(求|想|需要|希望|准备|打算|计划).{0,10}(买|做|用|找|选|换|部署|开发)/.test(normalized)) score += 2
  if (/(太贵|便宜|预算|收费|付费|价格|每年|每月|省下)/.test(normalized)) score += 1
  return score
}

function isExcludedNode(topic: V2exTopic, excludeNodes: string[]): boolean {
  const labels = [topic.node?.title, topic.node?.name].map((item) => cleanText(item).toLowerCase())
  return excludeNodes.some((node) => labels.includes(node.toLowerCase()))
}

function uniqueByUrl(rows: Row[]): Row[] {
  const seen = new Set<string>()
  const output: Row[] = []
  for (const row of rows) {
    const key = row.articleUrl.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    output.push(row)
  }
  return output
}

function parseArgs(argv: string[]): Args {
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
    endpoint: stringFlag(flags, 'endpoint') || DEFAULT_ENDPOINT,
    feeds: parseFeeds(stringFlag(flags, 'feeds') || stringFlag(flags, 'feed') || 'hot,latest'),
    topicLimit: clampNumber(flags.get('topics') ?? flags.get('topic-limit') ?? flags.get('topicLimit'), 1, 50, 12),
    repliesPerTopic: clampNumber(
      flags.get('replies') ?? flags.get('replies-per-topic') ?? flags.get('repliesPerTopic'),
      1,
      50,
      12,
    ),
    target: clampNumber(flags.get('target'), 1, 200, 60),
    minIntentScore: clampNumber(flags.get('min-intent-score') ?? flags.get('minIntentScore'), 0, 10, 2),
    excludeNodes: splitList(stringFlag(flags, 'exclude-nodes') || stringFlag(flags, 'excludeNodes') || '推广'),
    includeTopicPosts: !flags.has('no-topic-posts') && !flags.has('noTopicPosts'),
    noDemandFilter: flags.has('no-demand-filter') || flags.has('noDemandFilter'),
    dryRun: flags.has('dry-run') || flags.has('dryRun'),
  }
}

function splitList(value: string): string[] {
  return value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
}

function parseFeeds(value: string): Array<'hot' | 'latest'> {
  const feeds = value
    .split(',')
    .map((item) => item.trim())
    .filter((item): item is 'hot' | 'latest' => item === 'hot' || item === 'latest')
  return feeds.length ? feeds : ['hot', 'latest']
}

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const parsed = typeof value === 'string' ? Number(value) : NaN
  if (!Number.isFinite(parsed)) return fallback
  return Math.max(min, Math.min(max, Math.floor(parsed)))
}

function stringFlag(flags: Map<string, string | boolean>, key: string): string {
  const value = flags.get(key)
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''
}

function cleanHtml(value: string): string {
  return decodeEntities(stripTags(value)).replace(/\s+/g, ' ').trim()
}

function stripTags(value: string): string {
  return value
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
}

function decodeEntities(value: string): string {
  return value
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
}

function cleanText(value: unknown): string {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''
}

function formatUnixDate(value: unknown): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return new Date().toISOString()
  return new Date(value * 1000).toISOString()
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
