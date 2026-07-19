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

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const inputs = await readCandidateInputs(args)

  if (args.dryRun) {
    console.log(
      JSON.stringify(
        {
          file: args.file,
          parsed: inputs.length,
          sample: inputs.slice(0, 5),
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
          rank: item.rank,
          heatScore: item.heatScore,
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
  if (!file) throw new Error('请提供 --file <榜单候选文件>')

  return {
    file: path.resolve(file),
    platform: parsePlatform(stringFlag(flags, 'platform')),
    keyword: stringFlag(flags, 'keyword'),
    engine: stringFlag(flags, 'engine') || 'ranking-import',
    dryRun: flags.has('dry-run') || flags.has('dryRun'),
  }
}

async function readCandidateInputs(args: Args): Promise<MarketDemandCandidateInput[]> {
  const text = (await fs.readFile(args.file, 'utf-8')).replace(/^\uFEFF/, '')
  const ext = path.extname(args.file).toLowerCase()
  const rows =
    ext === '.json'
      ? parseJsonRows(text)
      : ext === '.txt' || ext === '.md' || ext === '.markdown'
        ? parseTextLines(text)
        : parseDelimitedRows(text, ext === '.tsv' ? '\t' : detectDelimiter(text))

  return rows
    .map((row) => rowToCandidate(row, args))
    .filter((item): item is MarketDemandCandidateInput => Boolean(item?.url))
}

function rowToCandidate(
  row: Record<string, string>,
  args: Args,
): MarketDemandCandidateInput | undefined {
  const line = firstValue(row, ['line', 'raw', 'text', '内容'])
  if (line) return candidateFromLine(line, args)

  const url = firstValue(row, ['url', 'link', 'articleUrl', 'postUrl', '文章链接', '链接', '网址'])
  if (!url) return undefined

  const rankingSource = firstValue(row, [
    'rankingSource',
    'ranking',
    'rankSource',
    'source',
    '榜单来源',
    '榜单名称',
    '热榜来源',
  ])
  const rank = firstValue(row, ['rank', 'rankingRank', 'position', '榜单排名', '排名', '热搜排名'])
  const heatScore = firstValue(row, [
    'heatScore',
    'score',
    'hotScore',
    'heat',
    '榜单分数',
    '热度分',
    '热度',
  ])

  return {
    platform: parsePlatform(firstValue(row, ['platform', '平台']) || args.platform),
    title: firstValue(row, ['title', 'articleTitle', 'postTitle', '文章标题', '标题', '热搜词']) || url,
    url,
    snippet: firstValue(row, ['snippet', 'summary', '摘要', '简介']),
    keyword: firstValue(row, ['keyword', '关键词']) || args.keyword,
    engine: firstValue(row, ['engine', '来源工具']) || args.engine,
    score: numberValue(firstValue(row, ['searchScore', '搜索分'])),
    rankingSource,
    rank,
    heatScore,
    publishedAt: firstValue(row, ['publishedAt', 'date', 'time', '日期', '发布时间', '榜单日期']),
  }
}

function candidateFromLine(line: string, args: Args): MarketDemandCandidateInput | undefined {
  const urlMatch = line.match(/https?:\/\/\S+/i)
  const url = urlMatch?.[0] ?? ''
  if (!url) return undefined
  const prefix = line.replace(url, '').trim()
  const parts = prefix
    .split(/\t|\s*\|\s*/g)
    .map((item) => clean(item))
    .filter(Boolean)

  if (parts.length >= 5) {
    return {
      platform: args.platform,
      rankingSource: parts[0],
      rank: parts[1],
      heatScore: parts[2],
      publishedAt: parts[3],
      title: parts.slice(4).join(' | '),
      url,
      keyword: args.keyword,
      engine: args.engine,
    }
  }
  if (parts.length >= 4) {
    return {
      platform: args.platform,
      rankingSource: parts[0],
      rank: parts[1],
      heatScore: parts[2],
      title: parts.slice(3).join(' | '),
      url,
      keyword: args.keyword,
      engine: args.engine,
    }
  }
  return {
    platform: args.platform,
    title: prefix || url,
    url,
    keyword: args.keyword,
    engine: args.engine,
  }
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
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object')
    .map((item) => Object.fromEntries(
      Object.entries(item).map(([key, value]) => [key, clean(String(value ?? ''))]),
    ))
}

function parseTextLines(text: string): Record<string, string>[] {
  return text
    .split(/\r?\n/)
    .map((line) => clean(line))
    .filter(Boolean)
    .map((line) => ({ line }))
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

function detectDelimiter(text: string): string {
  const firstLine = text.split(/\r?\n/, 1)[0] ?? ''
  return (firstLine.match(/\t/g) ?? []).length > (firstLine.match(/,/g) ?? []).length ? '\t' : ','
}

function firstValue(row: Record<string, string>, aliases: string[]): string {
  const normalized = new Map(
    Object.entries(row).map(([key, value]) => [normalizeKey(key), clean(value)]),
  )
  for (const alias of aliases) {
    const value = normalized.get(normalizeKey(alias))
    if (value) return value
  }
  return ''
}

function normalizeKey(value: string): string {
  return value.toLowerCase().replace(/[\s_-]/g, '')
}

function parsePlatform(value: unknown): MarketPlatform {
  const platform = clean(value)
  return PLATFORMS.has(platform as MarketPlatform) ? (platform as MarketPlatform) : 'wechat'
}

function stringFlag(flags: Map<string, string | boolean>, key: string): string {
  const value = flags.get(key)
  return typeof value === 'string' ? clean(value) : ''
}

function numberValue(value: string): number | undefined {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : undefined
}

function clean(value: unknown): string {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
