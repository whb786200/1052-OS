import fs from 'node:fs/promises'
import path from 'node:path'
import {
  generateMarketDemandReport,
  getMarketDemandDashboard,
  importMarketDemandObservations,
} from '../src/modules/market-demand/market-demand.service.js'
import {
  normalizeCollectorExport,
  renderNormalizedCollectorCsv,
  type NormalizedCollectorRow,
} from '../src/modules/market-demand/market-demand.normalize.js'
import {
  fileSignature,
  findMarketDemandDropboxImport,
  recordMarketDemandDropboxImport,
} from '../src/modules/market-demand/market-demand.dropbox-ledger.js'
import type { MarketPlatform } from '../src/modules/market-demand/market-demand.types.js'

type Args = {
  manifest: string
  output: string
  markdownOutput: string
  writeNormalized: boolean
  commitImport: boolean
  generateReport: boolean
}

type ManifestFile = {
  rows: ManifestRow[]
}

type ManifestRow = {
  platform: MarketPlatform
  sourceId?: string
  name: string
  url: string
  rankingSource: string
  rank: string
  heatScore: string
  recommendedFileName: string
  dropFilePath: string
  normalizedOutputPath?: string
  targetReplyRows?: number | string
}

type PipelineItem = {
  platform: MarketPlatform
  sourceId?: string
  sourceName: string
  dropFilePath: string
  normalizedOutputPath: string
  exists: boolean
  status: 'missing' | 'ready' | 'needs-trace-url' | 'needs-review' | 'empty' | 'unusable' | 'failed' | 'imported' | 'import-failed'
  rawRows: number
  normalizedRows: number
  skippedRows: number
  articleUrlRows: number
  authorRows: number
  publishedAtRows: number
  replyRows: number
  warnings: string[]
  written: boolean
  fileSignature?: string
  imported?: {
    batchId?: string
    rowCount: number
    acceptedCount: number
    skippedCount: number
  }
  error?: string
}

const DEFAULT_DATE = localDateStamp()

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const manifest = JSON.parse(stripBom(await fs.readFile(path.resolve(args.manifest), 'utf-8'))) as ManifestFile
  const items: PipelineItem[] = []

  for (const row of manifest.rows ?? []) {
    items.push(await processRow(row, args))
  }

  const report = args.generateReport ? await generateMarketDemandReport() : undefined
  const dashboard = await getMarketDemandDashboard()
  const summary = {
    generatedAt: new Date().toISOString(),
    manifest: path.resolve(args.manifest),
    dryRun: !args.commitImport,
    writeNormalized: args.writeNormalized,
    commitImport: args.commitImport,
    scanned: items.length,
    filesPresent: items.filter((item) => item.exists).length,
    ready: items.filter((item) => item.status === 'ready' || item.status === 'imported').length,
    imported: items.filter((item) => item.status === 'imported').length,
    normalizedRows: items.reduce((sum, item) => sum + item.normalizedRows, 0),
    acceptedRows: items.reduce((sum, item) => sum + (item.imported?.acceptedCount ?? 0), 0),
    report: report?.report.fileName,
    readiness: dashboard.readiness,
    signalPlatformDistribution: dashboard.signalPlatformDistribution,
    items,
  }

  const outputPath = path.resolve(args.output)
  await fs.mkdir(path.dirname(outputPath), { recursive: true })
  await fs.writeFile(outputPath, `${JSON.stringify(summary, null, 2)}\n`, 'utf-8')

  if (args.markdownOutput) {
    const markdownPath = path.resolve(args.markdownOutput)
    await fs.mkdir(path.dirname(markdownPath), { recursive: true })
    await fs.writeFile(markdownPath, renderMarkdown(summary), 'utf-8')
  }

  console.log(
    JSON.stringify(
      {
        output: outputPath,
        markdownOutput: args.markdownOutput ? path.resolve(args.markdownOutput) : undefined,
        dryRun: summary.dryRun,
        scanned: summary.scanned,
        filesPresent: summary.filesPresent,
        ready: summary.ready,
        imported: summary.imported,
        normalizedRows: summary.normalizedRows,
        acceptedRows: summary.acceptedRows,
        report: summary.report,
        readiness: `${dashboard.readiness.score}/${dashboard.readiness.status}`,
      },
      null,
      2,
    ),
  )
}

async function processRow(row: ManifestRow, args: Args): Promise<PipelineItem> {
  const dropFilePath = path.resolve(row.dropFilePath)
  const normalizedOutputPath =
    row.normalizedOutputPath
      ? path.resolve(row.normalizedOutputPath)
      : path.join(path.dirname(dropFilePath), `normalized-${path.basename(dropFilePath).replace(/\.[^.]+$/, '')}.csv`)
  const base: PipelineItem = {
    platform: row.platform,
    sourceId: row.sourceId || undefined,
    sourceName: row.name,
    dropFilePath,
    normalizedOutputPath,
    exists: false,
    status: 'missing',
    rawRows: 0,
    normalizedRows: 0,
    skippedRows: 0,
    articleUrlRows: 0,
    authorRows: 0,
    publishedAtRows: 0,
    replyRows: 0,
    warnings: [],
    written: false,
  }

  if (!(await pathExists(dropFilePath))) return base
  base.exists = true

  try {
    const buffer = await fs.readFile(dropFilePath)
    const signature = fileSignature(buffer)
    base.fileSignature = signature.sha256
    const normalized = await normalizeCollectorExport(path.basename(dropFilePath), buffer, {
      platform: row.platform,
      sourceName: row.name,
      sourceUrl: row.url,
      rankingSource: row.rankingSource,
      rank: row.rank,
      heatScore: row.heatScore,
    })
    Object.assign(base, quality(normalized.rows), {
      rawRows: normalized.rawRows,
      normalizedRows: normalized.normalizedRows,
      skippedRows: normalized.skippedRows,
    })
    const requiresReplies = numberValue(row.targetReplyRows) > 0
    if (requiresReplies && base.normalizedRows > 0 && base.replyRows === 0) {
      base.warnings.push('missing reply relationship for task target')
    }
    base.status =
      normalized.rawRows === 0
        ? 'empty'
        : normalized.normalizedRows === 0
          ? 'unusable'
          : base.articleUrlRows === 0
            ? 'needs-trace-url'
            : requiresReplies && base.replyRows === 0
              ? 'needs-review'
              : 'ready'

    if (base.status !== 'ready') return base
    const imported = await findMarketDemandDropboxImport(dropFilePath, signature.sha256)
    if (imported) {
      base.status = 'imported'
      base.imported = {
        batchId: imported.batchId,
        rowCount: imported.normalizedRows,
        acceptedCount: imported.acceptedCount,
        skippedCount: imported.skippedCount,
      }
      return base
    }

    const normalizedCsv = renderNormalizedCollectorCsv(normalized.rows)
    if (args.writeNormalized) {
      await fs.mkdir(path.dirname(normalizedOutputPath), { recursive: true })
      await fs.writeFile(normalizedOutputPath, normalizedCsv, 'utf-8')
      base.written = true
    }

    if (args.commitImport) {
      try {
        const batch = await importMarketDemandObservations({
          platform: row.platform,
          sourceId: row.sourceId || undefined,
          sourceName: row.name,
          fileName: path.basename(normalizedOutputPath),
          buffer: Buffer.from(normalizedCsv, 'utf-8'),
        })
        await recordMarketDemandDropboxImport({
          dropFilePath,
          fileSignature: signature.sha256,
          fileSize: signature.size,
          importedAt: batch.importedAt,
          batchId: batch.id,
          platform: row.platform,
          sourceName: row.name,
          acceptedCount: batch.acceptedCount,
          skippedCount: batch.skippedCount,
          normalizedRows: normalized.normalizedRows,
        })
        base.status = 'imported'
        base.imported = {
          batchId: batch.id,
          rowCount: batch.rowCount,
          acceptedCount: batch.acceptedCount,
          skippedCount: batch.skippedCount,
        }
      } catch (error) {
        base.status = 'import-failed'
        base.error = error instanceof Error ? error.message : String(error)
      }
    }
    return base
  } catch (error) {
    base.status = 'failed'
    base.error = error instanceof Error ? error.message : String(error)
    return base
  }
}

function quality(rows: NormalizedCollectorRow[]): Pick<
  PipelineItem,
  'articleUrlRows' | 'authorRows' | 'publishedAtRows' | 'replyRows' | 'warnings'
> {
  const result = {
    articleUrlRows: rows.filter((row) => row.articleUrl).length,
    authorRows: rows.filter((row) => row.author).length,
    publishedAtRows: rows.filter((row) => row.publishedAt).length,
    replyRows: rows.filter((row) => row.replyTo).length,
    warnings: [] as string[],
  }
  if (rows.length > 0 && result.articleUrlRows === 0) result.warnings.push('missing traceable URL')
  if (rows.length > 0 && result.authorRows === 0) result.warnings.push('missing author')
  if (rows.length > 0 && result.publishedAtRows === 0) result.warnings.push('missing comment time')
  if (rows.length >= 10 && result.replyRows === 0) result.warnings.push('no reply relationship detected')
  return result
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
  const manifest =
    stringFlag(flags, 'manifest') ||
    path.resolve('..', 'data', 'market-demand', 'exports', 'collection-dropbox', DEFAULT_DATE, 'collection-dropbox-manifest.json')
  const defaultReportBase = path.resolve(
    '..',
    'data',
    'market-demand',
    'reports',
    `authorized-collector-pipeline-${DEFAULT_DATE}`,
  )
  return {
    manifest,
    output: stringFlag(flags, 'output') || `${defaultReportBase}.json`,
    markdownOutput: stringFlag(flags, 'markdown-output') || stringFlag(flags, 'markdownOutput') || `${defaultReportBase}.md`,
    writeNormalized: flags.has('write-normalized') || flags.has('writeNormalized'),
    commitImport: flags.has('commit-import') || flags.has('commitImport'),
    generateReport: flags.has('generate-report') || flags.has('generateReport'),
  }
}

function renderMarkdown(summary: {
  generatedAt: string
  manifest: string
  dryRun: boolean
  writeNormalized: boolean
  commitImport: boolean
  scanned: number
  filesPresent: number
  ready: number
  imported: number
  normalizedRows: number
  acceptedRows: number
  report?: string
  readiness: Awaited<ReturnType<typeof getMarketDemandDashboard>>['readiness']
  signalPlatformDistribution: Awaited<ReturnType<typeof getMarketDemandDashboard>>['signalPlatformDistribution']
  items: PipelineItem[]
}): string {
  const lines = [
    '# Authorized Collector Pipeline',
    '',
    `Generated: ${summary.generatedAt}`,
    '',
    `Manifest: ${summary.manifest}`,
    `Dry-run: ${summary.dryRun ? 'yes' : 'no'}`,
    `Write normalized CSV: ${summary.writeNormalized ? 'yes' : 'no'}`,
    `Commit import: ${summary.commitImport ? 'yes' : 'no'}`,
    '',
    `Scanned tasks: ${summary.scanned}`,
    `Files present: ${summary.filesPresent}`,
    `Ready/imported files: ${summary.ready}`,
    `Imported files: ${summary.imported}`,
    `Normalized rows: ${summary.normalizedRows}`,
    `Accepted rows: ${summary.acceptedRows}`,
    `Readiness: ${summary.readiness.score}/100 ${summary.readiness.status}`,
    summary.report ? `Generated report: ${summary.report}` : '',
    '',
    '## Signal Platforms',
    '',
    '| Platform | Signals |',
    '| --- | ---: |',
    ...summary.signalPlatformDistribution.map((item) => `| ${item.label} | ${item.value} |`),
    '',
    '## Files',
    '',
    '| Status | Platform | Rows | URL rows | Reply rows | File |',
    '| --- | --- | ---: | ---: | ---: | --- |',
    ...summary.items.map(
      (item) =>
        `| ${item.status} | ${item.platform} | ${item.normalizedRows}/${item.rawRows} | ${item.articleUrlRows} | ${item.replyRows} | ${escapePipe(path.basename(item.dropFilePath))} |`,
    ),
    '',
  ].filter((line) => line !== '')
  return `${lines.join('\n')}\n`
}

async function pathExists(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath)
    return true
  } catch {
    return false
  }
}

function escapePipe(value: string): string {
  return value.replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim()
}

function stringFlag(flags: Map<string, string | boolean>, key: string): string {
  const value = flags.get(key)
  return typeof value === 'string' ? value.trim() : ''
}

function stripBom(value: string): string {
  return value.replace(/^\uFEFF/, '')
}

function numberValue(value: unknown): number {
  const parsed = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN
  return Number.isFinite(parsed) ? parsed : 0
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
