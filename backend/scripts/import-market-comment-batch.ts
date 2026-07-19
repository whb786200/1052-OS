import fs from 'node:fs/promises'
import path from 'node:path'
import {
  importMarketDemandObservations,
  listMarketDemandSources,
} from '../src/modules/market-demand/market-demand.service.js'
import type { MarketPlatform } from '../src/modules/market-demand/market-demand.types.js'

type ManifestRow = {
  file: string
  platform: MarketPlatform
  sourceId: string
  sourceName: string
}

type Args = {
  manifest: string
  baseDir: string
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
  const rows = await readManifest(args)
  const sources = await listMarketDemandSources()
  const results: Array<Record<string, unknown>> = []

  for (const row of rows) {
    const source = row.sourceId ? sources.find((item) => item.id === row.sourceId) : undefined
    if (row.sourceId && !source) {
      results.push({ file: row.file, sourceId: row.sourceId, status: 'missing-source' })
      continue
    }

    const filePath = path.resolve(args.baseDir || path.dirname(args.manifest), row.file)
    try {
      const stat = await fs.stat(filePath)
      if (args.dryRun) {
        results.push({
          file: filePath,
          platform: source?.platform ?? row.platform,
          sourceId: source?.id ?? row.sourceId,
          sourceName: source?.name ?? row.sourceName,
          bytes: stat.size,
          status: 'ready',
        })
        continue
      }

      const batch = await importMarketDemandObservations({
        platform: source?.platform ?? row.platform,
        sourceId: (source?.id ?? row.sourceId) || undefined,
        sourceName: (source?.name ?? row.sourceName) || undefined,
        fileName: path.basename(filePath),
        buffer: await fs.readFile(filePath),
      })
      results.push({
        file: filePath,
        platform: batch.platform,
        sourceId: batch.sourceId,
        sourceName: batch.sourceName,
        rowCount: batch.rowCount,
        accepted: batch.acceptedCount,
        skipped: batch.skippedCount,
        status: 'imported',
      })
    } catch (error) {
      results.push({
        file: filePath,
        sourceId: source?.id ?? row.sourceId,
        status: 'failed',
        error: error instanceof Error ? error.message : String(error),
      })
    }
  }

  console.log(
    JSON.stringify(
      {
        manifest: args.manifest,
        dryRun: args.dryRun,
        total: rows.length,
        ready: results.filter((item) => item.status === 'ready').length,
        imported: results.filter((item) => item.status === 'imported').length,
        failed: results.filter((item) => item.status === 'failed' || item.status === 'missing-source').length,
        results,
      },
      null,
      2,
    ),
  )
}

async function readManifest(args: Args): Promise<ManifestRow[]> {
  const text = (await fs.readFile(args.manifest, 'utf-8')).replace(/^\uFEFF/, '')
  return parseDelimitedRows(text, detectDelimiter(text))
    .map((row) => ({
      file: firstValue(row, ['file', 'path', '文件', '导出文件']),
      platform: parsePlatform(firstValue(row, ['platform', '平台'])) ?? 'weibo',
      sourceId: firstValue(row, ['sourceId', 'source_id', '来源ID', '来源id']),
      sourceName: firstValue(row, ['sourceName', 'source_name', '来源', '来源名称']),
    }))
    .filter((row) => row.file)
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
  const manifest = stringFlag(flags, 'manifest') || stringFlag(flags, 'file')
  if (!manifest) throw new Error('请提供 --manifest <批量导入清单.csv>')
  return {
    manifest: path.resolve(manifest),
    baseDir: stringFlag(flags, 'base-dir') || stringFlag(flags, 'baseDir'),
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

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
