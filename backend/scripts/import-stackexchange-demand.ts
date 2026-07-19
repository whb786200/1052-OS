import {
  createMarketDemandSource,
  importMarketDemandObservations,
  listMarketDemandSources,
} from '../src/modules/market-demand/market-demand.service.js'

type Args = {
  sites: string[]
  queries: string[]
  perQueryLimit: number
  target: number
  fromDate: string
  includeAnswers: boolean
  dryRun: boolean
}

type StackQuestion = {
  question_id: number
  title?: string
  body?: string
  link?: string
  score?: number
  view_count?: number
  answer_count?: number
  creation_date?: number
  content_license?: string
  tags?: string[]
  owner?: {
    display_name?: string
  }
}

type StackAnswer = {
  answer_id: number
  question_id: number
  body?: string
  score?: number
  is_accepted?: boolean
  creation_date?: number
  owner?: {
    display_name?: string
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

const DEFAULT_SITES = ['softwarerecs', 'hardwarerecs', 'webapps']
const DEFAULT_QUERIES = [
  'recommend budget',
  'looking for software',
  'free alternative',
  'self hosted tool',
  'open source alternative',
  'automation tool',
  'export import tool',
]

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const rows: Row[] = []

  for (const site of args.sites) {
    for (const query of args.queries) {
      if (rows.length >= args.target) break
      const questions = await fetchQuestions(site, query, args.perQueryLimit, args.fromDate)
      for (const question of questions) {
        if (rows.length >= args.target) break
        rows.push(questionToRow(site, query, question, rows.length + 1))
        if (args.includeAnswers) {
          const answers = await fetchAnswers(site, question.question_id, 2)
          for (const answer of answers) {
            if (rows.length >= args.target) break
            rows.push(answerToRow(site, query, question, answer, rows.length + 1))
          }
          await sleep(180)
        }
      }
      await sleep(220)
    }
  }

  if (args.dryRun) {
    console.log(
      JSON.stringify(
        {
          sites: args.sites,
          queries: args.queries,
          fromDate: args.fromDate,
          rows: rows.length,
          sample: rows.slice(0, 8),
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
    platform: 'stackexchange',
    sourceId: source.id,
    sourceName: source.name,
    fileName: 'stackexchange-demand.json',
    buffer: Buffer.from(JSON.stringify(rows), 'utf-8'),
  })

  console.log(
    JSON.stringify(
      {
        sourceId: source.id,
        sourceName: source.name,
        rows: rows.length,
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
  const name = 'Stack Exchange public recommendation Q&A'
  const sources = await listMarketDemandSources()
  const existing = sources.find((source) => source.name === name)
  if (existing) return existing

  return createMarketDemandSource({
    platform: 'stackexchange',
    name,
    url: 'https://api.stackexchange.com/',
    keyword: args.queries.join(', '),
    priority: 3,
    tags: ['StackExchange', 'public-api', 'recommendation', 'comments-and-replies'],
    notes:
      '通过 Stack Exchange 官方公开 API 采集高意图推荐/预算/替代方案问答；问题正文视为客户需求，回答视为公开回复证据。',
  })
}

async function fetchQuestions(site: string, query: string, limit: number, fromDate: string): Promise<StackQuestion[]> {
  const params = new URLSearchParams({
    order: 'desc',
    sort: 'activity',
    q: query,
    site,
    pagesize: String(limit),
    filter: 'withbody',
  })
  const fromDateUnix = parseDateToUnix(fromDate)
  if (fromDateUnix) params.set('fromdate', String(fromDateUnix))
  const url = `https://api.stackexchange.com/2.3/search/advanced?${params}`
  const parsed = await fetchJson<{ items?: StackQuestion[] }>(url)
  return (parsed.items ?? []).filter((item) => item.question_id && cleanHtml(item.body).length >= 24)
}

async function fetchAnswers(site: string, questionId: number, limit: number): Promise<StackAnswer[]> {
  const params = new URLSearchParams({
    order: 'desc',
    sort: 'votes',
    site,
    pagesize: String(limit),
    filter: 'withbody',
  })
  const url = `https://api.stackexchange.com/2.3/questions/${questionId}/answers?${params}`
  const parsed = await fetchJson<{ items?: StackAnswer[] }>(url)
  return (parsed.items ?? []).filter((item) => item.answer_id && cleanHtml(item.body).length >= 24)
}

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url, {
    headers: {
      accept: 'application/json',
      'user-agent': 'market-demand-system/0.1',
    },
  })
  if (!response.ok) throw new Error(`Stack Exchange API failed: HTTP ${response.status} ${url}`)
  return (await response.json()) as T
}

function questionToRow(site: string, query: string, question: StackQuestion, rank: number): Row {
  const title = decodeEntities(stripTags(question.title ?? 'Stack Exchange question'))
  const body = cleanHtml(question.body)
  const content = [
    title,
    body,
    question.tags?.length ? `Tags: ${question.tags.join(', ')}` : '',
  ]
    .filter(Boolean)
    .join('\n')
  return {
    articleTitle: title,
    articleUrl: question.link ?? `https://${site}.stackexchange.com/questions/${question.question_id}`,
    author: decodeEntities(question.owner?.display_name ?? 'Stack Exchange user'),
    content,
    replyTo: '',
    publishedAt: formatUnixDate(question.creation_date),
    rankingSource: `Stack Exchange ${site} / ${query}`,
    rank: String(rank),
    score: String((question.score ?? 0) * 1000 + (question.answer_count ?? 0) * 100 + (question.view_count ?? 0)),
  }
}

function answerToRow(site: string, query: string, question: StackQuestion, answer: StackAnswer, rank: number): Row {
  const title = decodeEntities(stripTags(question.title ?? 'Stack Exchange question'))
  const body = cleanHtml(answer.body)
  return {
    articleTitle: title,
    articleUrl: `${question.link ?? `https://${site}.stackexchange.com/questions/${question.question_id}`}#answer-${answer.answer_id}`,
    author: decodeEntities(answer.owner?.display_name ?? 'Stack Exchange user'),
    content: `Reply to recommendation request: ${body}`,
    replyTo: decodeEntities(question.owner?.display_name ?? ''),
    publishedAt: formatUnixDate(answer.creation_date),
    rankingSource: `Stack Exchange ${site} / ${query}`,
    rank: String(rank),
    score: String((answer.score ?? 0) * 1000 + (answer.is_accepted ? 500 : 0)),
  }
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
    sites: splitList(stringFlag(flags, 'sites')) || DEFAULT_SITES,
    queries: splitList(stringFlag(flags, 'queries') || stringFlag(flags, 'query')) || DEFAULT_QUERIES,
    perQueryLimit: clampNumber(flags.get('per-query-limit') ?? flags.get('perQueryLimit'), 1, 10, 3),
    target: clampNumber(flags.get('target'), 1, 100, 40),
    fromDate: stringFlag(flags, 'from-date') || stringFlag(flags, 'fromDate') || '2024-01-01',
    includeAnswers: flags.has('include-answers') || flags.has('includeAnswers'),
    dryRun: flags.has('dry-run') || flags.has('dryRun'),
  }
}

function parseDateToUnix(value: string): number {
  if (!value) return 0
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 0
  return Math.floor(date.getTime() / 1000)
}

function splitList(value: string): string[] | undefined {
  const items = value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
  return items.length ? items : undefined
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

function cleanHtml(value: unknown): string {
  return decodeEntities(stripTags(typeof value === 'string' ? value : ''))
    .replace(/\s+/g, ' ')
    .trim()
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
