import fs from 'node:fs/promises'
import path from 'node:path'
import {
  importMarketDemandObservations,
  listMarketDemandSources,
} from '../src/modules/market-demand/market-demand.service.js'
import type { MarketDemandSource, MarketPlatform } from '../src/modules/market-demand/market-demand.types.js'

type Args = {
  folder: string
  sourcePlan: string
  platform: MarketPlatform
  dryRun: boolean
  recursive: boolean
}

type SourcePlanRow = {
  sourceId: string
  platform: MarketPlatform
  name: string
  recommendedFileName: string
}

type FileMatch = {
  source?: MarketDemandSource
  plan?: SourcePlanRow
  status: 'matched' | 'no-source' | 'ambiguous'
  method: string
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

const IMPORT_EXTS = new Set(['.csv', '.tsv', '.json', '.xlsx', '.txt', '.md', '.markdown'])

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const [sources, planRows, files] = await Promise.all([
    listMarketDemandSources(),
    readSourcePlan(args.sourcePlan),
    listImportFiles(args.folder, args.recursive),
  ])
  const results: Array<Record<string, unknown>> = []

  for (const filePath of files) {
    const match = matchSource(filePath, sources, planRows, args.platform)
    if (match.status !== 'matched' || !match.source) {
      results.push({
        file: filePath,
        status: match.status,
        method: match.method,
      })
      continue
    }

    const stat = await fs.stat(filePath)
    if (args.dryRun) {
      results.push({
        file: filePath,
        platform: match.source.platform,
        sourceId: match.source.id,
        sourceName: match.source.name,
        method: match.method,
        bytes: stat.size,
        status: 'ready',
      })
      continue
    }

    try {
      const batch = await importMarketDemandObservations({
        platform: match.source.platform,
        sourceId: match.source.id,
        sourceName: match.source.name,
        fileName: path.basename(filePath),
        buffer: await fs.readFile(filePath),
      })
      results.push({
        file: filePath,
        platform: batch.platform,
        sourceId: batch.sourceId,
        sourceName: batch.sourceName,
        method: match.method,
        rowCount: batch.rowCount,
        accepted: batch.acceptedCount,
        skipped: batch.skippedCount,
        status: 'imported',
      })
    } catch (error) {
      results.push({
        file: filePath,
        sourceId: match.source.id,
        sourceName: match.source.name,
        method: match.method,
        status: 'failed',
        error: error instanceof Error ? error.message : String(error),
      })
    }
  }

  console.log(
    JSON.stringify(
      {
        folder: args.folder,
        sourcePlan: args.sourcePlan || undefined,
        dryRun: args.dryRun,
        scanned: files.length,
        ready: results.filter((item) => item.status === 'ready').length,
        imported: results.filter((item) => item.status === 'imported').length,
        failed: results.filter((item) => item.status === 'failed').length,
        unmatched: results.filter((item) => item.status === 'no-source' || item.status === 'ambiguous').length,
        results,
      },
      null,
      2,
    ),
  )
}

async function listImportFiles(folder: string, recursive: boolean): Promise<string[]> {
  const root = path.resolve(folder)
  const entries: string[] = []
  const visit = async (directory: string) => {
    for (const entry of await fs.readdir(directory, { withFileTypes: true })) {
      const fullPath = path.join(directory, entry.name)
      if (entry.isDirectory()) {
        if (recursive) await visit(fullPath)
        continue
      }
      if (!entry.isFile()) continue
      if (!IMPORT_EXTS.has(path.extname(entry.name).toLowerCase())) continue
      if (/source-plan|template|manifest/i.test(entry.name)) continue
      entries.push(fullPath)
    }
  }
  await visit(root)
  return entries.sort((a, b) => a.localeCompare(b, 'zh-CN'))
}

async function readSourcePlan(filePath: string): Promise<SourcePlanRow[]> {
  if (!filePath) return []
  const text = (await fs.readFile(path.resolve(filePath), 'utf-8')).replace(/^\uFEFF/, '')
  return parseDelimitedRows(text, detectDelimiter(text))
    .map((row) => ({
      sourceId: firstValue(row, ['sourceId', 'source_id', '来源ID', '来源id']),
      platform: parsePlatform(firstValue(row, ['platform', '平台'])) ?? 'weibo',
      name: firstValue(row, ['name', 'sourceName', 'source_name', '来源', '来源名称', '触点']),
      recommendedFileName: firstValue(row, ['recommendedFileName', 'recommended_file_name', 'file', '文件名', '建议文件名']),
    }))
    .filter((row) => row.sourceId || row.recommendedFileName || row.name)
}

function matchSource(
  filePath: string,
  sources: MarketDemandSource[],
  planRows: SourcePlanRow[],
  platform: MarketPlatform,
): FileMatch {
  const fileName = path.basename(filePath)
  const normalizedFile = normalizeMatchText(fileName)
  const sourceById = new Map(sources.map((source) => [source.id, source]))
  const candidates: Array<{ source: MarketDemandSource; plan?: SourcePlanRow; score: number; method: string }> = []

  for (const row of planRows) {
    const source = row.sourceId ? sourceById.get(row.sourceId) : findSourceByName(sources, row.name, row.platform)
    if (!source || source.platform !== platform) continue

    if (row.recommendedFileName && fileName === row.recommendedFileName) {
      candidates.push({ source, plan: row, score: 100, method: 'plan:recommendedFileName' })
    } else if (row.sourceId && fileName.includes(row.sourceId)) {
      candidates.push({ source, plan: row, score: 90, method: 'plan:sourceId' })
    } else if (row.sourceId && fileName.includes(row.sourceId.slice(0, 8))) {
      candidates.push({ source, plan: row, score: 80, method: 'plan:sourceIdPrefix' })
    } else if (row.name && normalizedFile.includes(normalizeMatchText(row.name))) {
      candidates.push({ source, plan: row, score: 60, method: 'plan:name' })
    }
  }

  for (const source of sources.filter((item) => item.platform === platform)) {
    if (fileName.includes(source.id)) {
      candidates.push({ source, score: 85, method: 'sourceId' })
    } else if (fileName.includes(source.id.slice(0, 8))) {
      candidates.push({ source, score: 75, method: 'sourceIdPrefix' })
    } else {
      const normalizedName = normalizeMatchText(source.name)
      if (normalizedName.length >= 2 && normalizedFile.includes(normalizedName)) {
        candidates.push({ source, score: 50, method: 'sourceName' })
      }
    }
  }

  if (!candidates.length) return { status: 'no-source', method: 'none' }
  candidates.sort((a, b) => b.score - a.score)
  const best = candidates[0]
  const tied = candidates.filter((item) => item.score === best.score && item.source.id !== best.source.id)
  if (tied.length) return { status: 'ambiguous', method: best.method }
  return { source: best.source, plan: best.plan, status: 'matched', method: best.method }
}

function findSourceByName(
  sources: MarketDemandSource[],
  name: string,
  platform: MarketPlatform,
): MarketDemandSource | undefined {
  if (!name) return undefined
  return sources.find((source) => source.platform === platform && source.name === name)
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

  const folder = stringFlag(flags, 'folder') || stringFlag(flags, 'dir')
  if (!folder) throw new Error('请提供 --folder <评论导出文件夹>')
  return {
    folder: path.resolve(folder),
    sourcePlan: stringFlag(flags, 'source-plan') || stringFlag(flags, 'sourcePlan') || stringFlag(flags, 'plan'),
    platform: parsePlatform(stringFlag(flags, 'platform')) ?? 'weibo',
    dryRun: flags.has('dry-run') || flags.has('dryRun'),
    recursive: flags.has('recursive'),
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

function parsePlatform(value: string): MarketPlatform | undefined {
  return PLATFORMS.has(value as MarketPlatform) ? (value as MarketPlatform) : undefined
}

function stringFlag(flags: Map<string, string | boolean>, key: string): string {
  const value = flags.get(key)
  return typeof value === 'string' ? clean(value) : ''
}

function clean(value: unknown): string {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''
}

function normalizeMatchText(value: string): string {
  return value
    .toLowerCase()
    .replace(/\.[^.]+$/, '')
    .replace(/[\\/:*?"<>|_\s-]+/g, '')
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
