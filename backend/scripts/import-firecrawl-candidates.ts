import fs from 'node:fs/promises'
import path from 'node:path'
import {
  addMarketDemandCandidates,
} from '../src/modules/market-demand/market-demand.service.js'
import type {
  MarketDemandCandidateInput,
  MarketPlatform,
} from '../src/modules/market-demand/market-demand.types.js'

type Args = {
  file: string
  platform: MarketPlatform
  keyword: string
  engine: string
  rankingSource: string
  publishedAt: string
  limit: number
  dryRun: boolean
}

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

const URL_FIELDS = [
  'url',
  'link',
  'href',
  'sourceUrl',
  'sourceURL',
  'articleUrl',
  'postUrl',
  'pageUrl',
]
const TITLE_FIELDS = ['title', 'name', 'heading', 'articleTitle', 'postTitle', 'query', 'word']
const SNIPPET_FIELDS = ['description', 'snippet', 'summary', 'excerpt', 'content', 'text', 'markdown']
const DATE_FIELDS = ['publishedAt', 'published_at', 'date', 'time', 'createdAt', 'created_at']
const SCORE_FIELDS = ['score', 'searchScore', 'rankingScore', 'heatScore']

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const text = (await fs.readFile(args.file, 'utf-8')).replace(/^\uFEFF/, '')
  const inputs = readCandidateInputs(text, args).slice(0, args.limit)

  if (args.dryRun) {
    console.log(
      JSON.stringify(
        {
          file: args.file,
          parsed: inputs.length,
          sample: inputs.slice(0, 10),
          dryRun: true,
        },
        null,
        2,
      ),
    )
    return
  }

  const candidates = await addMarketDemandCandidates(inputs)
  console.log(
    JSON.stringify(
      {
        file: args.file,
        parsed: inputs.length,
        imported: candidates.length,
        skipped: inputs.length - candidates.length,
        candidates: candidates.map((item) => ({
          id: item.id,
          platform: item.platform,
          title: item.title,
          url: item.url,
          rankingSource: item.rankingSource,
          publishedAt: item.publishedAt,
        })),
      },
      null,
      2,
    ),
  )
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

  const file = stringFlag(flags, 'file') || stringFlag(flags, 'input')
  if (!file) throw new Error('请提供 --file <Firecrawl 导出文件>')

  return {
    file: path.resolve(file),
    platform: parsePlatform(stringFlag(flags, 'platform')),
    keyword: stringFlag(flags, 'keyword'),
    engine: stringFlag(flags, 'engine') || 'firecrawl',
    rankingSource: stringFlag(flags, 'ranking-source') || stringFlag(flags, 'rankingSource') || 'Firecrawl 公开网页雷达',
    publishedAt: stringFlag(flags, 'published-at') || stringFlag(flags, 'publishedAt'),
    limit: clampLimit(flags.get('limit')),
    dryRun: flags.has('dry-run') || flags.has('dryRun'),
  }
}

function readCandidateInputs(text: string, args: Args): MarketDemandCandidateInput[] {
  const parsed = parseJson(text)
  if (parsed.ok) return candidatesFromJson(parsed.value, args)
  return candidatesFromText(text, args)
}

function candidatesFromJson(value: unknown, args: Args): MarketDemandCandidateInput[] {
  const records = collectCandidateRecords(value)
  const recordCandidates = records.map((record) => recordToCandidate(record, args))
  const textCandidates = candidatesFromText(collectTextBlocks(value).join('\n'), args)
  return uniqueCandidates([...recordCandidates, ...textCandidates])
}

function collectCandidateRecords(value: unknown, depth = 0): Record<string, unknown>[] {
  if (depth > 8 || value === null || typeof value !== 'object') return []
  if (Array.isArray(value)) {
    return value.flatMap((item) => collectCandidateRecords(item, depth + 1))
  }

  const record = value as Record<string, unknown>
  const current = firstValue(record, URL_FIELDS) ? [record] : []
  const nested = Object.values(record).flatMap((item) => collectCandidateRecords(item, depth + 1))
  return [...current, ...nested]
}

function recordToCandidate(
  record: Record<string, unknown>,
  args: Args,
): MarketDemandCandidateInput | undefined {
  const metadata = objectValue(record.metadata) ?? objectValue(record.meta) ?? {}
  const url = firstValue(record, URL_FIELDS) || firstValue(metadata, URL_FIELDS)
  if (!isHttpUrl(url)) return undefined

  const title = firstValue(record, TITLE_FIELDS) || firstValue(metadata, TITLE_FIELDS) || url
  const snippet = firstValue(record, SNIPPET_FIELDS) || firstValue(metadata, SNIPPET_FIELDS)
  const publishedAt =
    firstValue(record, DATE_FIELDS) || firstValue(metadata, DATE_FIELDS) || args.publishedAt
  const score = numberValue(firstValue(record, SCORE_FIELDS) || firstValue(metadata, SCORE_FIELDS))
  const platformValue = firstValue(record, ['platform', 'sourcePlatform'])

  return {
    platform: platformValue ? parsePlatform(platformValue) : args.platform,
    title: compactText(title, 160),
    url,
    snippet: compactText(snippet, 300),
    keyword: firstValue(record, ['keyword', 'query']) || args.keyword,
    engine: firstValue(record, ['engine', 'source', 'tool']) || args.engine,
    score,
    rankingSource: firstValue(record, ['rankingSource', 'ranking', 'sourceName']) || args.rankingSource,
    rank: firstValue(record, ['rank', 'position']),
    heatScore: firstValue(record, ['heatScore', 'heat', 'hotScore']),
    publishedAt,
  }
}

function candidatesFromText(text: string, args: Args): MarketDemandCandidateInput[] {
  const markdownCandidates = [...text.matchAll(/\[([^\]\r\n]{2,180})\]\((https?:\/\/[^)\s]+)\)/gi)]
    .map((match) => ({
      platform: args.platform,
      title: compactText(match[1] ?? '', 160),
      url: cleanUrl(match[2] ?? ''),
      snippet: '',
      keyword: args.keyword,
      engine: args.engine,
      rankingSource: args.rankingSource,
      publishedAt: args.publishedAt,
    }))
    .filter((item) => isHttpUrl(item.url))

  const plainUrlCandidates = [...text.matchAll(/https?:\/\/[^\s"'`<>）)】\]]+/gi)]
    .map((match) => {
      const url = cleanUrl(match[0] ?? '')
      return {
        platform: args.platform,
        title: nearbyTitle(text, match.index ?? 0) || url,
        url,
        snippet: '',
        keyword: args.keyword,
        engine: args.engine,
        rankingSource: args.rankingSource,
        publishedAt: args.publishedAt,
      }
    })
    .filter((item) => isHttpUrl(item.url))

  return uniqueCandidates([...markdownCandidates, ...plainUrlCandidates])
}

function collectTextBlocks(value: unknown, depth = 0): string[] {
  if (depth > 8 || value === null || value === undefined) return []
  if (typeof value === 'string') return value.includes('http') ? [value] : []
  if (typeof value !== 'object') return []
  if (Array.isArray(value)) return value.flatMap((item) => collectTextBlocks(item, depth + 1))
  return Object.values(value).flatMap((item) => collectTextBlocks(item, depth + 1))
}

function nearbyTitle(text: string, index: number): string {
  const start = Math.max(0, text.lastIndexOf('\n', index - 1))
  const line = text.slice(start, index).replace(/[#>*\-[\]()]/g, ' ')
  return compactText(line, 120)
}

function uniqueCandidates(
  inputs: Array<MarketDemandCandidateInput | undefined>,
): MarketDemandCandidateInput[] {
  const seen = new Set<string>()
  const candidates: MarketDemandCandidateInput[] = []
  for (const input of inputs) {
    if (!input?.url) continue
    const key = normalizeUrl(input.url)
    if (!key || seen.has(key)) continue
    seen.add(key)
    candidates.push(input)
  }
  return candidates
}

function parseJson(text: string): { ok: true; value: unknown } | { ok: false } {
  try {
    return { ok: true, value: JSON.parse(text) as unknown }
  } catch {}

  const rows = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
  if (!rows.length || rows.some((line) => !line.startsWith('{'))) return { ok: false }
  try {
    return { ok: true, value: rows.map((line) => JSON.parse(line) as unknown) }
  } catch {
    return { ok: false }
  }
}

function objectValue(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined
}

function firstValue(record: Record<string, unknown>, aliases: string[]): string {
  const normalized = new Map(
    Object.entries(record).map(([key, value]) => [normalizeKey(key), value]),
  )
  for (const alias of aliases) {
    const value = normalized.get(normalizeKey(alias))
    if (typeof value === 'string' && clean(value)) return clean(value)
    if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  }
  return ''
}

function normalizeKey(value: string): string {
  return value.toLowerCase().replace(/[\s_-]/g, '')
}

function parsePlatform(value: unknown): MarketPlatform {
  const platform = clean(String(value ?? ''))
  return PLATFORMS.has(platform as MarketPlatform) ? (platform as MarketPlatform) : 'other'
}

function stringFlag(flags: Map<string, string | boolean>, key: string): string {
  const value = flags.get(key)
  return typeof value === 'string' ? clean(value) : ''
}

function clampLimit(value: unknown): number {
  const parsed = typeof value === 'string' ? Number(value) : NaN
  if (!Number.isFinite(parsed)) return 100
  return Math.max(1, Math.min(100, Math.floor(parsed)))
}

function numberValue(value: string): number | undefined {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : undefined
}

function compactText(value: string, maxLength: number): string {
  const cleaned = clean(value)
  return cleaned.length > maxLength ? `${cleaned.slice(0, maxLength - 3)}...` : cleaned
}

function clean(value: string): string {
  return value.replace(/\s+/g, ' ').trim()
}

function cleanUrl(value: string): string {
  return value.replace(/[),.;，。；、`]+$/g, '').trim()
}

function isHttpUrl(value: string): boolean {
  return /^https?:\/\//i.test(value)
}

function normalizeUrl(value: string): string {
  try {
    const parsed = new URL(value)
    parsed.hash = ''
    return parsed.toString()
  } catch {
    return ''
  }
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
