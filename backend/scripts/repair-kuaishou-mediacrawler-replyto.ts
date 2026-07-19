import fs from 'node:fs/promises'
import path from 'node:path'
import { config } from '../src/config.js'
import { normalizeCollectorExport, renderNormalizedCollectorCsv, type NormalizedCollectorRow } from '../src/modules/market-demand/market-demand.normalize.js'

type Args = {
  jsonl: string
  log: string
  output: string
  sourceName: string
  rankingSource: string
  rank: string
  heatScore: string
}

type KuaishouLogComment = {
  content?: string
  timestamp?: number
  author_id?: string
  author_name?: string
  reply_to?: string
  replyToUserName?: string
  comment_id?: string | number
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const base = await normalizeCollectorExport(path.basename(args.jsonl), await fs.readFile(args.jsonl), {
    platform: 'kuaishou',
    sourceName: args.sourceName,
    rankingSource: args.rankingSource,
    rank: args.rank,
    heatScore: args.heatScore,
  })
  const logText = await readLogText(args.log)
  const replyRows = extractReplyRows(logText, args)
  const rows = mergeRows(base.rows, replyRows)
  await fs.mkdir(path.dirname(path.resolve(args.output)), { recursive: true })
  await fs.writeFile(args.output, renderNormalizedCollectorCsv(rows), 'utf-8')
  console.log(
    JSON.stringify(
      {
        output: path.resolve(args.output),
        baseRows: base.rows.length,
        logReplyRows: replyRows.length,
        mergedRows: rows.length,
        mergedReplyRows: rows.filter((row) => row.replyTo).length,
      },
      null,
      2,
    ),
  )
}

function extractReplyRows(logText: string, args: Args): NormalizedCollectorRow[] {
  const rows: NormalizedCollectorRow[] = []
  const normalizedLogText = unwrapCollectorLog(logText)
  let cursor = 0
  while (cursor < normalizedLogText.length) {
    const marker = normalizedLogText.indexOf('video_id:', cursor)
    if (marker < 0) break
    const commentsMarker = normalizedLogText.indexOf('comments:', marker)
    if (commentsMarker < 0) break
    const videoId = clean(normalizedLogText.slice(marker + 'video_id:'.length, commentsMarker)).replace(/,$/, '')
    const listStart = normalizedLogText.indexOf('[', commentsMarker)
    if (listStart < 0) {
      cursor = commentsMarker + 'comments:'.length
      continue
    }
    const listEnd = findMatchingListEnd(normalizedLogText, listStart)
    if (listEnd < 0) {
      cursor = listStart + 1
      continue
    }
    const listText = normalizedLogText.slice(listStart, listEnd + 1)
    const comments = parsePythonLikeList(listText)
    for (const comment of comments) {
      const replyTo = clean(comment.replyToUserName) || normalizeReplyTo(clean(comment.reply_to))
      if (!replyTo) continue
      const content = clean(comment.content)
      if (!content) continue
      rows.push({
        platform: 'kuaishou',
        sourceName: args.sourceName,
        rankingSource: args.rankingSource,
        rank: args.rank,
        heatScore: args.heatScore,
        publishedAt: normalizeTimestamp(comment.timestamp),
        articleTitle: '',
        articleUrl: videoId ? `https://www.kuaishou.com/short-video/${videoId}` : '',
        author: clean(comment.author_name),
        content,
        replyTo,
      })
    }
    cursor = listEnd + 1
  }
  return rows
}

function unwrapCollectorLog(text: string): string {
  return text.replace(/\r?\n(?!\d{4}-\d{2}-\d{2} )/g, '')
}

function findMatchingListEnd(text: string, start: number): number {
  let depth = 0
  let quote: '"' | "'" | '' = ''
  let escaped = false
  for (let index = start; index < text.length; index += 1) {
    const char = text[index]
    if (quote) {
      if (escaped) {
        escaped = false
      } else if (char === '\\') {
        escaped = true
      } else if (char === quote) {
        quote = ''
      }
      continue
    }
    if (char === '"' || char === "'") {
      quote = char
      continue
    }
    if (char === '[') depth += 1
    if (char === ']') {
      depth -= 1
      if (depth === 0) return index
    }
  }
  return -1
}

function parsePythonLikeList(text: string): KuaishouLogComment[] {
  const normalized = text
    .replace(/\bFalse\b/g, 'false')
    .replace(/\bTrue\b/g, 'true')
    .replace(/\bNone\b/g, 'null')
    .replace(/'/g, '"')
  try {
    const parsed = JSON.parse(normalized) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed.filter((item): item is KuaishouLogComment => Boolean(item) && typeof item === 'object')
  } catch {
    return []
  }
}

function mergeRows(baseRows: NormalizedCollectorRow[], replyRows: NormalizedCollectorRow[]): NormalizedCollectorRow[] {
  const rows: NormalizedCollectorRow[] = []
  const seen = new Set<string>()
  for (const row of [...baseRows, ...replyRows]) {
    const key = [row.platform, row.articleUrl, row.author, row.content, row.replyTo].join('\u0001')
    if (seen.has(key)) continue
    seen.add(key)
    rows.push(row)
  }
  return rows
}

async function readLogText(filePath: string): Promise<string> {
  const buffer = await fs.readFile(filePath)
  if (buffer.length >= 2 && buffer[0] === 0xff && buffer[1] === 0xfe) return buffer.toString('utf16le')
  const utf16Start = findUtf16SegmentStart(buffer)
  if (utf16Start >= 0) {
    const utf8Prefix = buffer.subarray(0, utf16Start).toString('utf8').replace(/^\uFEFF/, '').replace(/\u0000/g, '')
    const utf16Suffix = buffer.subarray(utf16Start).toString('utf16le')
    return `${utf8Prefix}\n${utf16Suffix}`
  }
  const utf8 = buffer.toString('utf8').replace(/\u0000/g, '')
  const utf16 = buffer.toString('utf16le')
  return [utf8, utf16].sort((left, right) => scoreDecodedLog(right) - scoreDecodedLog(left))[0] ?? utf8
}

function findUtf16SegmentStart(buffer: Buffer): number {
  const markers = ['MediaCrawler INFO', 'MediaCrawler WARNING', 'MediaCrawler ERROR', 'uv.exe :']
  const offsets = markers
    .map((marker) => buffer.indexOf(Buffer.from(marker, 'utf16le')))
    .filter((offset) => offset > 0)
  return offsets.length ? Math.min(...offsets) : -1
}

function scoreDecodedLog(text: string): number {
  const commentMarkers = text.match(/comments:/g)?.length ?? 0
  const cjkChars = text.match(/[\u4e00-\u9fff]/g)?.length ?? 0
  const replacementChars = text.match(/\ufffd/g)?.length ?? 0
  return commentMarkers * 10_000 + cjkChars - replacementChars * 5
}

function normalizeReplyTo(value: string): string {
  if (!value || value === '0' || value === 'null' || value === 'undefined') return ''
  return value
}

function normalizeTimestamp(value: unknown): string {
  const num = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(num) || num <= 0) return ''
  const millis = num > 10_000_000_000 ? num : num * 1000
  return new Date(millis).toISOString().slice(0, 10)
}

function clean(value: unknown): string {
  return String(value ?? '').replace(/\s+/g, ' ').trim()
}

function parseArgs(argv: string[]): Args {
  const flags = new Map<string, string>()
  for (let index = 0; index < argv.length; index += 1) {
    const value = argv[index]
    if (!value.startsWith('--')) continue
    flags.set(value.slice(2), argv[index + 1] ?? '')
    index += 1
  }
  const root = path.join(config.dataDir, 'market-demand', 'collector-return-inbox', 'mediacrawler-output', 'kuaishou-01')
  const output = path.join(config.dataDir, 'market-demand', 'exports', 'kuaishou-raw', 'kuaishou-rank-1-新能源汽车暴雨安全指南-a2wnxt.csv')
  return {
    jsonl: flags.get('jsonl') || path.join(root, 'kuaishou', 'jsonl', 'search_comments_2026-07-14.jsonl'),
    log: flags.get('log') || path.join(root, 'run-kuaishou-01.log'),
    output: flags.get('output') || output,
    sourceName: flags.get('source-name') || '新能源汽车暴雨安全指南',
    rankingSource: flags.get('ranking-source') || '快手热榜',
    rank: flags.get('rank') || '1',
    heatScore: flags.get('heat-score') || '1155.7万',
  }
}

void main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
