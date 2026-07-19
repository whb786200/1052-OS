import fs from 'node:fs/promises'
import path from 'node:path'
import type { MarketPlatform } from '../src/modules/market-demand/market-demand.types.js'

type Args = {
  exportsRoot: string
  outputDir: string
  date: string
  limit: number
}

type SourcePlanRow = {
  sourceId: string
  platform: MarketPlatform
  name: string
  url: string
  rankingSource: string
  rank: string
  heatScore: string
  rankingPublishedAt: string
  recommendedFileName: string
}

type SeedRow = SourcePlanRow & {
  keyword: string
  outputFolder: string
  normalizedOutput: string
}

const DEFAULT_DATE = localDateStamp()
const TARGET_PLATFORMS: MarketPlatform[] = ['weibo', 'xiaohongshu', 'douyin', 'kuaishou']
const PLAN_FILE_NAMES = [
  'weibo-source-plan-20260711.csv',
  'xiaohongshu-source-plan-20260711.csv',
  'douyin-source-plan-20260711.csv',
  'kuaishou-source-plan-20260711.csv',
  'social-source-plan-20260711.csv',
]

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const plans = await readSourcePlans(args.exportsRoot)
  const seeds = TARGET_PLATFORMS.flatMap((platform) =>
    plans
      .filter((row) => row.platform === platform)
      .map((row) => toSeed(row, args.exportsRoot))
      .filter((row) => row.keyword)
      .slice(0, args.limit),
  )

  const outputDir = path.resolve(args.outputDir)
  await fs.mkdir(outputDir, { recursive: true })

  const byPlatform = groupByPlatform(seeds)
  await fs.writeFile(path.join(outputDir, 'mediacrawler-seeds.json'), `${JSON.stringify({ generatedAt: new Date().toISOString(), seeds }, null, 2)}\n`, 'utf-8')
  await fs.writeFile(path.join(outputDir, 'mediacrawler-seeds.csv'), renderSeedCsv(seeds), 'utf-8')

  for (const platform of TARGET_PLATFORMS) {
    const keywords = unique((byPlatform.get(platform) ?? []).map((row) => row.keyword))
    await fs.writeFile(path.join(outputDir, `${platform}-keywords.txt`), `${keywords.join('\n')}${keywords.length ? '\n' : ''}`, 'utf-8')
  }

  await fs.writeFile(path.join(outputDir, 'mediacrawler-runbook.md'), renderRunbook(outputDir, byPlatform), 'utf-8')

  console.log(
    JSON.stringify(
      {
        outputDir,
        seedCount: seeds.length,
        platforms: TARGET_PLATFORMS.map((platform) => ({
          platform,
          keywords: unique((byPlatform.get(platform) ?? []).map((row) => row.keyword)).length,
          seeds: byPlatform.get(platform)?.length ?? 0,
        })),
      },
      null,
      2,
    ),
  )
}

function toSeed(row: SourcePlanRow, exportsRoot: string): SeedRow {
  const keyword = extractKeyword(row)
  const outputFolder = path.resolve(exportsRoot, `${row.platform}-raw`)
  const fileBase = row.recommendedFileName || `${row.platform}-${safeFileName(keyword || row.name || row.sourceId)}.csv`
  return {
    ...row,
    keyword,
    outputFolder,
    normalizedOutput: path.join(outputFolder, fileBase),
  }
}

function extractKeyword(row: SourcePlanRow): string {
  const fromUrl = keywordFromUrl(row.platform, row.url)
  if (fromUrl) return fromUrl
  return cleanKeyword(row.name)
}

function keywordFromUrl(platform: MarketPlatform, rawUrl: string): string {
  try {
    const url = new URL(rawUrl)
    if (platform === 'weibo') return cleanKeyword(url.searchParams.get('q') ?? '')
    if (platform === 'xiaohongshu') return cleanKeyword(url.searchParams.get('keyword') ?? '')
    if (platform === 'kuaishou') return cleanKeyword(url.searchParams.get('searchKey') ?? '')
    if (platform === 'douyin') {
      const [, encoded] = url.pathname.match(/\/search\/([^/?#]+)/) ?? []
      return cleanKeyword(encoded ? decodeURIComponent(encoded) : '')
    }
  } catch {
    return ''
  }
  return ''
}

async function readSourcePlans(exportsRoot: string): Promise<SourcePlanRow[]> {
  const rows: SourcePlanRow[] = []
  for (const fileName of PLAN_FILE_NAMES) {
    const filePath = path.resolve(exportsRoot, fileName)
    if (!(await pathExists(filePath))) continue
    const text = (await fs.readFile(filePath, 'utf-8')).replace(/^\uFEFF/, '')
    rows.push(...parseDelimitedRows(text, detectDelimiter(text)).map(toSourcePlanRow))
  }
  return rows.filter((row) => TARGET_PLATFORMS.includes(row.platform))
}

function toSourcePlanRow(row: Record<string, string>): SourcePlanRow {
  return {
    sourceId: firstValue(row, ['sourceId', 'source_id']),
    platform: parsePlatform(firstValue(row, ['platform'])) ?? 'weibo',
    name: firstValue(row, ['name', 'sourceName', 'source_name', 'title']),
    url: firstValue(row, ['url', 'link']),
    rankingSource: firstValue(row, ['rankingSource', 'ranking_source']),
    rank: firstValue(row, ['rank', 'rankingRank']),
    heatScore: firstValue(row, ['heatScore', 'heat_score']),
    rankingPublishedAt: firstValue(row, ['rankingPublishedAt', 'ranking_published_at', 'date']),
    recommendedFileName: firstValue(row, ['recommendedFileName', 'recommended_file_name', 'file']),
  }
}

function renderSeedCsv(seeds: SeedRow[]): string {
  const headers: Array<keyof SeedRow> = [
    'platform',
    'sourceId',
    'name',
    'url',
    'keyword',
    'rankingSource',
    'rank',
    'heatScore',
    'rankingPublishedAt',
    'recommendedFileName',
    'outputFolder',
    'normalizedOutput',
  ]
  return [headers.join(','), ...seeds.map((row) => headers.map((header) => csvCell(row[header])).join(','))].join('\n') + '\n'
}

function renderRunbook(outputDir: string, byPlatform: Map<MarketPlatform, SeedRow[]>): string {
  const lines = [
    '# MediaCrawler Seed Runbook',
    '',
    `Generated: ${new Date().toISOString()}`,
    '',
    'Purpose: turn the current market-demand source plans into authorized collector work items.',
    '',
    'MediaCrawler route note:',
    '- Upstream repository: https://github.com/NanmiCoder/MediaCrawler',
    '- The upstream README states learning/non-commercial restrictions even though the repository also contains an Apache-2.0 license file.',
    '- Treat these seeds as local authorized evaluation tasks unless you have a separate compliant authorization.',
    '- For production, import comments/replies from platform-approved APIs, paid data vendors, or user-owned authorized exports.',
    '',
    'Safety gate:',
    '- Run locally first.',
    '- Use only public visible pages or user-authorized login state.',
    '- Do not bypass captcha, visitor systems, signatures, rate limits, or platform access controls.',
    '- Import only exported comments/replies that include content and traceable source URL.',
    '',
    'Accepted export shape:',
    '- CSV/TSV/XLSX/JSON/JSONL/NDJSON are accepted by the WHB precheck pipeline.',
    '- Native MediaCrawler JSON can be a flat array or a nested object containing comments/comment_list/items/records/rows.',
    '- parent_comment_id=0/null/root is treated as a top-level comment; non-empty parent IDs are treated as replies.',
    '',
    'Output directory:',
    '',
    '```text',
    outputDir,
    '```',
    '',
  ]

  for (const platform of TARGET_PLATFORMS) {
    const rows = byPlatform.get(platform) ?? []
    const keywordFile = path.join(outputDir, `${platform}-keywords.txt`)
    lines.push(`## ${platform}`)
    lines.push('')
    lines.push(`Seeds: ${rows.length}`)
    lines.push('')
    lines.push('Keyword file:')
    lines.push('')
    lines.push('```text')
    lines.push(keywordFile)
    lines.push('```')
    lines.push('')
    lines.push('Preflight authorized exports before import:')
    lines.push('')
    lines.push('```powershell')
    lines.push('cd D:\\1052-OS\\backend')
    lines.push(
      `npx tsx scripts/preflight-authorized-collector-exports.ts --folder <authorized-export-folder> --platform ${platform} --recursive --output ..\\data\\market-demand\\reports\\authorized-collector-preflight-${platform}.json --markdown-output ..\\data\\market-demand\\reports\\authorized-collector-preflight-${platform}.md`,
    )
    lines.push('```')
    lines.push('')
    lines.push('After authorized collection, normalize exports with:')
    lines.push('')
    lines.push('```powershell')
    lines.push('cd D:\\1052-OS\\backend')
    lines.push(
      `npx tsx scripts/normalize-social-collector-export.ts --input <collector-export.csv|tsv|xlsx|json|jsonl|ndjson> --platform ${platform} --source-name "<source title>" --ranking-source "<ranking source>" --output ..\\data\\market-demand\\exports\\${platform}-raw\\<normalized-file>.csv --dry-run`,
    )
    lines.push(
      `npx tsx scripts/import-market-comment-folder.ts --folder ..\\data\\market-demand\\exports\\${platform}-raw --source-plan ..\\data\\market-demand\\exports\\${platform}-source-plan-20260711.csv --platform ${platform} --dry-run`,
    )
    lines.push('```')
    lines.push('')
    if (rows.length) {
      lines.push('Top seeds:')
      lines.push('')
      for (const row of rows.slice(0, 8)) {
        lines.push(`- rank ${row.rank || '-'} | ${row.keyword} | ${row.url}`)
      }
      lines.push('')
    }
  }

  return `${lines.join('\n')}\n`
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
  const date = stringFlag(flags, 'date') || DEFAULT_DATE
  return {
    exportsRoot: stringFlag(flags, 'exports-root') || stringFlag(flags, 'exportsRoot') || path.resolve('..', 'data', 'market-demand', 'exports'),
    outputDir:
      stringFlag(flags, 'output-dir') ||
      stringFlag(flags, 'outputDir') ||
      path.resolve('..', 'data', 'market-demand', 'exports', 'mediacrawler', date),
    date,
    limit: Number(stringFlag(flags, 'limit') || 20),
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

function parsePlatform(value: string): MarketPlatform | undefined {
  return TARGET_PLATFORMS.includes(value as MarketPlatform) ? (value as MarketPlatform) : undefined
}

async function pathExists(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath)
    return true
  } catch {
    return false
  }
}

function groupByPlatform(rows: SeedRow[]): Map<MarketPlatform, SeedRow[]> {
  const grouped = new Map<MarketPlatform, SeedRow[]>()
  for (const row of rows) {
    const list = grouped.get(row.platform) ?? []
    list.push(row)
    grouped.set(row.platform, list)
  }
  return grouped
}

function unique(values: string[]): string[] {
  return [...new Set(values.map(cleanKeyword).filter(Boolean))]
}

function cleanKeyword(value: string): string {
  return value
    .replace(/^#+|#+$/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function safeFileName(value: string): string {
  return cleanKeyword(value).replace(/[<>:"/\\|?*\x00-\x1F]+/g, '-').slice(0, 80) || 'seed'
}

function normalizeKey(value: string): string {
  return value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')
}

function csvCell(value: unknown): string {
  const text = String(value ?? '')
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

function clean(value: unknown): string {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''
}

function stringFlag(flags: Map<string, string | boolean>, key: string): string {
  const value = flags.get(key)
  return typeof value === 'string' ? value.trim() : ''
}

function localDateStamp(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]))
  return `${values.year}${values.month}${values.day}`
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
