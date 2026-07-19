import fs from 'node:fs/promises'
import path from 'node:path'
import {
  createMarketDemandSource,
  importMarketDemandObservations,
  listMarketDemandSources,
} from '../src/modules/market-demand/market-demand.service.js'
import type { MarketDemandSource } from '../src/modules/market-demand/market-demand.types.js'

type Args = {
  sourcePlan: string
  outputDir: string
  limitPerSource: number
  dryRun: boolean
}

type SourcePlanRow = {
  sourceId: string
  name: string
  url: string
  snippet: string
  rankingSource: string
  rank: string
  heatScore: string
  rankingPublishedAt: string
  recommendedFileName: string
}

type ZhihuCommentResponse = {
  counts?: {
    total_counts?: number
  }
  data?: ZhihuComment[]
  paging?: {
    is_end?: boolean
    next?: string
  }
  error?: {
    message?: string
    code?: number
  }
}

type ZhihuComment = {
  id?: string
  content?: string
  created_time?: number
  author?: {
    member?: {
      name?: string
    }
  }
  reply_to_author?: {
    member?: {
      name?: string
    }
  }
  child_comments?: ZhihuComment[]
}

type CommentRow = {
  platform: 'zhihu'
  sourceName: string
  rankingSource: string
  rank: string
  heatScore: string
  publishedAt: string
  articleTitle: string
  articleUrl: string
  author: string
  content: string
  replyTo: string
}

const DEFAULT_PLAN = '../data/market-demand/exports/zhihu-source-plan-20260711.csv'
const DEFAULT_OUTPUT_DIR = '../data/market-demand/exports/zhihu-raw'

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const [planRows, sources] = await Promise.all([
    readSourcePlan(args.sourcePlan),
    listMarketDemandSources(),
  ])
  const sourceById = new Map(sources.map((source) => [source.id, source]))
  const sourceByUrl = new Map(sources.map((source) => [source.url, source]))
  const results: Array<Record<string, unknown>> = []
  let importedTotal = 0
  let acceptedTotal = 0

  for (const row of planRows) {
    let source = (row.sourceId ? sourceById.get(row.sourceId) : undefined) ?? sourceByUrl.get(row.url)
    const answerId = answerIdFromUrl(row.url)
    if (!answerId) {
      results.push({
        sourceId: row.sourceId,
        sourceName: row.name,
        url: row.url,
        status: 'skipped-no-answer-id',
      })
      continue
    }

    try {
      const comments = await fetchAnswerComments(answerId, args.limitPerSource)
      const rows = commentsToRows(comments, row, source)
      if (!rows.length) {
        results.push({
          sourceId: row.sourceId,
          sourceName: row.name,
          answerId,
          status: 'no-comments',
          comments: 0,
        })
        continue
      }

      const fileName = row.recommendedFileName || recommendedFileName(row)
      const filePath = path.resolve(args.outputDir, fileName)
      const csv = renderCsv(rows)
      if (args.dryRun) {
        results.push({
          sourceId: row.sourceId,
          sourceName: row.name,
          answerId,
          file: filePath,
          status: 'ready',
          comments: rows.length,
          wouldCreateSource: !source,
        })
        continue
      }

      if (!source) {
        source = await createMarketDemandSource({
          platform: 'zhihu',
          name: row.name || `知乎公开回答评论样本 answer-${answerId}`,
          url: row.url,
          keyword: '知乎公开评论',
          priority: 4,
          tags: ['知乎', '公开评论', '评论', '回复'],
          notes: [
            '由知乎 comment_v5 公开接口读取；只处理无需登录、无需验证码即可访问的评论及回复。',
            row.snippet,
          ].filter(Boolean).join(' '),
        })
        sourceById.set(source.id, source)
        sourceByUrl.set(source.url, source)
      }

      await fs.mkdir(path.dirname(filePath), { recursive: true })
      await fs.writeFile(filePath, csv, 'utf-8')
      const batch = await importMarketDemandObservations({
        platform: 'zhihu',
        sourceId: source?.id ?? row.sourceId,
        sourceName: source?.name ?? row.name,
        fileName,
        buffer: Buffer.from(csv, 'utf-8'),
      })
      importedTotal += batch.rowCount
      acceptedTotal += batch.acceptedCount
      results.push({
        sourceId: row.sourceId,
        sourceName: row.name,
        resolvedSourceId: source.id,
        answerId,
        file: filePath,
        status: 'imported',
        rowCount: batch.rowCount,
        accepted: batch.acceptedCount,
        skipped: batch.skippedCount,
      })
    } catch (error) {
      results.push({
        sourceId: row.sourceId,
        sourceName: row.name,
        answerId,
        status: 'failed',
        error: error instanceof Error ? error.message : String(error),
      })
    }

    await sleep(700)
  }

  console.log(
    JSON.stringify(
      {
        sourcePlan: path.resolve(args.sourcePlan),
        outputDir: path.resolve(args.outputDir),
        dryRun: args.dryRun,
        sources: planRows.length,
        importedRows: importedTotal,
        acceptedRows: acceptedTotal,
        results,
      },
      null,
      2,
    ),
  )
}

async function fetchAnswerComments(answerId: string, limit: number): Promise<ZhihuComment[]> {
  const comments: ZhihuComment[] = []
  let nextUrl =
    `https://www.zhihu.com/api/v4/comment_v5/answers/${answerId}/root_comment?order_by=score&limit=20&offset=`

  while (nextUrl && comments.length < limit) {
    const response = await fetch(nextUrl, {
      headers: {
        accept: 'application/json, text/plain, */*',
        referer: `https://www.zhihu.com/answer/${answerId}`,
        'user-agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126 Safari/537.36',
      },
    })
    const text = await response.text()
    if (!response.ok) throw new Error(`知乎评论接口请求失败：HTTP ${response.status} ${text.slice(0, 200)}`)
    const parsed = JSON.parse(text) as ZhihuCommentResponse
    if (parsed.error) throw new Error(parsed.error.message || `知乎评论接口错误：${parsed.error.code}`)
    const pageComments = Array.isArray(parsed.data) ? parsed.data : []
    comments.push(...pageComments)
    if (parsed.paging?.is_end || !parsed.paging?.next || !pageComments.length) break
    nextUrl = parsed.paging.next
  }

  return comments.slice(0, limit)
}

function commentsToRows(
  comments: ZhihuComment[],
  row: SourcePlanRow,
  source?: MarketDemandSource,
): CommentRow[] {
  const rows: CommentRow[] = []
  for (const comment of comments) {
    const rootAuthor = clean(comment.author?.member?.name) || '知乎用户'
    const rootContent = stripHtml(comment.content)
    if (rootContent) {
      rows.push({
        platform: 'zhihu',
        sourceName: source?.name ?? row.name,
        rankingSource: source?.rankingSource ?? row.rankingSource,
        rank: source?.rank ?? row.rank,
        heatScore: source?.heatScore ?? row.heatScore,
        publishedAt: formatUnixDate(comment.created_time) || row.rankingPublishedAt,
        articleTitle: source?.name ?? row.name,
        articleUrl: source?.url ?? row.url,
        author: rootAuthor,
        content: rootContent,
        replyTo: '',
      })
    }

    for (const child of Array.isArray(comment.child_comments) ? comment.child_comments : []) {
      const childContent = stripHtml(child.content)
      if (!childContent) continue
      rows.push({
        platform: 'zhihu',
        sourceName: source?.name ?? row.name,
        rankingSource: source?.rankingSource ?? row.rankingSource,
        rank: source?.rank ?? row.rank,
        heatScore: source?.heatScore ?? row.heatScore,
        publishedAt: formatUnixDate(child.created_time) || row.rankingPublishedAt,
        articleTitle: source?.name ?? row.name,
        articleUrl: source?.url ?? row.url,
        author: clean(child.author?.member?.name) || '知乎用户',
        content: childContent,
        replyTo: clean(child.reply_to_author?.member?.name) || rootAuthor,
      })
    }
  }
  return rows
}

async function readSourcePlan(filePath: string): Promise<SourcePlanRow[]> {
  const text = (await fs.readFile(path.resolve(filePath), 'utf-8')).replace(/^\uFEFF/, '')
  return parseDelimitedRows(text, detectDelimiter(text))
    .map((row) => ({
      sourceId: firstValue(row, ['sourceId', 'source_id', '来源ID', '来源id']),
      name: firstValue(row, [
        'name',
        'sourceName',
        'source_name',
        'title',
        'articleTitle',
        'postTitle',
        '来源',
        '来源名称',
        '触点',
        '标题',
      ]),
      url: firstValue(row, ['url', 'link', '链接']),
      snippet: firstValue(row, ['snippet', 'summary', '摘要', '简介']),
      rankingSource: firstValue(row, ['rankingSource', 'ranking_source', '榜单来源']),
      rank: firstValue(row, ['rank', 'rankingRank', '排名']),
      heatScore: firstValue(row, ['heatScore', 'heat_score', '热度']),
      rankingPublishedAt: firstValue(row, [
        'rankingPublishedAt',
        'ranking_published_at',
        'publishedAt',
        'date',
        '榜单日期',
        '日期',
      ]),
      recommendedFileName: firstValue(row, ['recommendedFileName', 'recommended_file_name', 'file', '建议文件名']),
    }))
    .filter((row) => row.url)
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
    sourcePlan: stringFlag(flags, 'source-plan') || stringFlag(flags, 'sourcePlan') || DEFAULT_PLAN,
    outputDir: stringFlag(flags, 'output-dir') || stringFlag(flags, 'outputDir') || DEFAULT_OUTPUT_DIR,
    limitPerSource: clampLimit(flags.get('limit')),
    dryRun: flags.has('dry-run') || flags.has('dryRun'),
  }
}

function parseDelimitedRows(text: string, delimiter: string): Record<string, string>[] {
  const records = parseCsvLike(text, delimiter)
  if (records.length < 2) return []
  const headers = records[0].map((header, index) => clean(header) || `column_${index + 1}`)
  return records.slice(1).map((cells) => {
    const row: Record<string, string> = {}
    headers.forEach((header, index) => {
      row[header] = clean(cells[index] ?? '')
    })
    return row
  })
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
  return rows.filter((item) => item.some((cellValue) => clean(cellValue)))
}

function renderCsv(rows: CommentRow[]): string {
  const headers = [
    'platform',
    'sourceName',
    'rankingSource',
    'rank',
    'heatScore',
    'publishedAt',
    'articleTitle',
    'articleUrl',
    'author',
    'content',
    'replyTo',
  ]
  const body = rows.map((row) => headers.map((header) => csvCell(row[header as keyof CommentRow])).join(','))
  return [headers.join(','), ...body].join('\n') + '\n'
}

function detectDelimiter(text: string): string {
  const firstLine = text.split(/\r?\n/, 1)[0] ?? ''
  return (firstLine.match(/\t/g) ?? []).length > (firstLine.match(/,/g) ?? []).length ? '\t' : ','
}

function firstValue(row: Record<string, string>, aliases: string[]): string {
  const normalized = new Map(Object.entries(row).map(([key, value]) => [normalizeKey(key), clean(value)]))
  for (const alias of aliases) {
    const value = normalized.get(normalizeKey(alias))
    if (value) return value
  }
  return ''
}

function answerIdFromUrl(url: string): string {
  return url.match(/\/answer\/(\d+)/)?.[1] ?? ''
}

function stripHtml(value: unknown): string {
  if (typeof value !== 'string') return ''
  return value
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim()
}

function formatUnixDate(value: unknown): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return ''
  const date = new Date(value * 1000)
  if (Number.isNaN(date.getTime())) return ''
  return date.toISOString().slice(0, 10)
}

function recommendedFileName(row: SourcePlanRow): string {
  const answerId = answerIdFromUrl(row.url)
  if (answerId) return `zhihu-answer-${answerId}.csv`
  if (row.sourceId) return `zhihu-${row.sourceId.slice(0, 8)}.csv`
  return `zhihu-public-comments-${hashText(row.url)}.csv`
}

function hashText(value: string): string {
  let hash = 0
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) >>> 0
  }
  return hash.toString(16).padStart(8, '0').slice(0, 8)
}

function normalizeKey(value: string): string {
  return value.toLowerCase().replace(/[\s_-]/g, '')
}

function stringFlag(flags: Map<string, string | boolean>, key: string): string {
  const value = flags.get(key)
  return typeof value === 'string' ? value.trim() : ''
}

function clean(value: unknown): string {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''
}

function csvCell(value: unknown): string {
  const text = String(value ?? '')
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

function clampLimit(value: unknown): number {
  const parsed = typeof value === 'string' ? Number(value) : NaN
  if (!Number.isFinite(parsed)) return 60
  return Math.max(1, Math.min(200, Math.floor(parsed)))
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
