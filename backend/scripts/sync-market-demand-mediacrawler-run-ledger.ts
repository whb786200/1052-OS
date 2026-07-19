import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { config } from '../src/config.js'
import {
  getMarketDemandCollectorRunLedger,
  importMarketDemandCollectorRunLedger,
  renderMarketDemandCollectorRunLedgerCsv,
  renderMarketDemandCollectorRunLedgerMarkdown,
  type MarketDemandCollectorRunLedgerImportResult,
  type MarketDemandCollectorRunStatus,
} from '../src/modules/market-demand/market-demand.collector-run-ledger.js'
import type { MarketPlatform } from '../src/modules/market-demand/market-demand.types.js'

type Args = {
  audit: string
  write: boolean
  output: string
  csvOutput: string
  ledgerMarkdownOutput: string
  ledgerCsvOutput: string
  perPlatform: number
}

type MediaCrawlerOutputAudit = {
  generatedAt: string
  summary: {
    ready: number
    needsReview: number
    missing: number
  }
  seeds: MediaCrawlerOutputSeedAudit[]
}

type MediaCrawlerOutputSeedAudit = {
  platform: MarketPlatform
  seedId: string
  status: 'missing' | 'ready' | 'needs-review'
  commandFile: string
  saveDataPath: string
  expectedOutputFileName: string
  supportedFiles: number
  normalizedRows: number
  articleUrlRows: number
  replyRows: number
  warnings: string[]
}

type LedgerSyncRow = {
  seedId: string
  platform: MarketPlatform
  status: MarketDemandCollectorRunStatus
  currentCommentRows: number
  currentReplyRows: number
  outputFilePath: string
  notes: string
}

type LedgerSyncSummary = {
  generatedAt: string
  audit: string
  write: boolean
  plannedRows: number
  skippedMissing: number
  readyRows: number
  needsReviewRows: number
  ledgerImport?: Pick<
    MarketDemandCollectorRunLedgerImportResult,
    'storeFile' | 'rawRows' | 'acceptedCount' | 'skippedCount' | 'updatedCount' | 'unchangedCount'
  > & {
    summary: MarketDemandCollectorRunLedgerImportResult['ledger']['summary']
  }
  planned: LedgerSyncRow[]
  nextActions: string[]
}

const DEFAULT_DATE = localDateStamp()
const DEFAULT_REPORT_BASE = path.join(
  config.dataDir,
  'market-demand',
  'reports',
  `market-demand-mediacrawler-ledger-sync-${DEFAULT_DATE}`,
)

async function main() {
  const args = await parseArgs(process.argv.slice(2))
  const summary = await syncMediaCrawlerRunLedger(args)
  await writeText(args.output, `${JSON.stringify(summary, null, 2)}\n`)
  await writeText(args.csvOutput, renderPlanCsv(summary.planned))
  console.log(
    JSON.stringify(
      {
        output: path.resolve(args.output),
        csvOutput: path.resolve(args.csvOutput),
        write: summary.write,
        plannedRows: summary.plannedRows,
        skippedMissing: summary.skippedMissing,
        updatedCount: summary.ledgerImport?.updatedCount ?? 0,
        unchangedCount: summary.ledgerImport?.unchangedCount ?? 0,
        ledgerMarkdownOutput: summary.write ? path.resolve(args.ledgerMarkdownOutput) : undefined,
        ledgerCsvOutput: summary.write ? path.resolve(args.ledgerCsvOutput) : undefined,
      },
      null,
      2,
    ),
  )
}

export async function syncMediaCrawlerRunLedger(args: Args): Promise<LedgerSyncSummary> {
  const auditPath = path.resolve(args.audit)
  const audit = JSON.parse(await fs.readFile(auditPath, 'utf-8')) as MediaCrawlerOutputAudit
  const planned = audit.seeds
    .filter((seed) => seed.status !== 'missing')
    .map((seed) => syncRowFromSeed(seed))

  let ledgerImport: LedgerSyncSummary['ledgerImport']
  if (args.write && planned.length > 0) {
    const result = await importMarketDemandCollectorRunLedger(
      'mediacrawler-output-audit-run-ledger.csv',
      Buffer.from(renderPlanCsv(planned), 'utf8'),
      args.perPlatform,
    )
    ledgerImport = {
      storeFile: result.storeFile,
      rawRows: result.rawRows,
      acceptedCount: result.acceptedCount,
      skippedCount: result.skippedCount,
      updatedCount: result.updatedCount,
      unchangedCount: result.unchangedCount,
      summary: result.ledger.summary,
    }
    await writeText(args.ledgerMarkdownOutput, renderMarketDemandCollectorRunLedgerMarkdown(result.ledger))
    await writeText(args.ledgerCsvOutput, renderMarketDemandCollectorRunLedgerCsv(result.ledger))
  } else if (args.write) {
    const ledger = await getMarketDemandCollectorRunLedger(args.perPlatform)
    await writeText(args.ledgerMarkdownOutput, renderMarketDemandCollectorRunLedgerMarkdown(ledger))
    await writeText(args.ledgerCsvOutput, renderMarketDemandCollectorRunLedgerCsv(ledger))
  }

  const summary: LedgerSyncSummary = {
    generatedAt: new Date().toISOString(),
    audit: auditPath,
    write: args.write,
    plannedRows: planned.length,
    skippedMissing: audit.seeds.filter((seed) => seed.status === 'missing').length,
    readyRows: audit.seeds.filter((seed) => seed.status === 'ready').length,
    needsReviewRows: audit.seeds.filter((seed) => seed.status === 'needs-review').length,
    ledgerImport,
    planned,
    nextActions: [],
  }
  summary.nextActions = nextActions(summary, audit)
  return summary
}

function syncRowFromSeed(seed: MediaCrawlerOutputSeedAudit): LedgerSyncRow {
  const status: MarketDemandCollectorRunStatus =
    seed.status === 'ready'
      ? 'completed'
      : seed.normalizedRows > 0
        ? 'partial'
        : 'stalled'
  const notes = [
    `MediaCrawler audit: ${seed.status}`,
    `files=${seed.supportedFiles}`,
    `urlRows=${seed.articleUrlRows}`,
    seed.warnings.length ? `warnings=${seed.warnings.slice(0, 3).join('; ')}` : '',
  ]
    .filter(Boolean)
    .join(' | ')
  return {
    seedId: seed.seedId,
    platform: seed.platform,
    status,
    currentCommentRows: seed.normalizedRows,
    currentReplyRows: seed.replyRows,
    outputFilePath: seed.saveDataPath,
    notes,
  }
}

function nextActions(summary: LedgerSyncSummary, audit: MediaCrawlerOutputAudit): string[] {
  const actions: string[] = []
  if (!summary.write && summary.plannedRows > 0) {
    actions.push('Review the planned CSV, then rerun with --write to update the collector run ledger.')
  }
  if (!summary.write && summary.plannedRows === 0) {
    actions.push('No MediaCrawler outputs are ready for ledger sync yet. Run the first-sample collector and output audit again.')
  }
  if (summary.write && summary.ledgerImport) {
    actions.push('Run the collection readiness export so the dashboard reflects the updated run ledger.')
  }
  if (audit.summary.ready > 0) {
    actions.push('Run tools\\market-demand-inbox-closeout-dry-run.cmd to verify normalized return matching.')
  }
  if (audit.summary.missing > 0) {
    actions.push(`Continue authorized collection for ${audit.summary.missing} missing seed(s).`)
  }
  if (audit.summary.needsReview > 0) {
    actions.push(`Review ${audit.summary.needsReview} seed(s) with parsed files that still need manual attention.`)
  }
  return actions
}

function renderPlanCsv(rows: LedgerSyncRow[]): string {
  const headers: Array<keyof LedgerSyncRow> = [
    'seedId',
    'platform',
    'status',
    'currentCommentRows',
    'currentReplyRows',
    'outputFilePath',
    'notes',
  ]
  return `${[headers.join(','), ...rows.map((row) => headers.map((header) => csvCell(row[header])).join(','))].join('\n')}\n`
}

async function parseArgs(argv: string[]): Promise<Args> {
  const flags = new Map<string, string | boolean>()
  for (let index = 0; index < argv.length; index += 1) {
    const item = argv[index]
    if (!item.startsWith('--')) continue
    const key = item.slice(2)
    const next = argv[index + 1]
    if (!next || next.startsWith('--')) {
      flags.set(key, true)
    } else {
      flags.set(key, next)
      index += 1
    }
  }
  const date = stringFlag(flags, 'date') || DEFAULT_DATE
  const reportDir = path.join(config.dataDir, 'market-demand', 'reports')
  return {
    audit: stringFlag(flags, 'audit') || (await latestAuditPath()),
    write: booleanFlag(flags, 'write') || booleanFlag(flags, 'commit'),
    output: stringFlag(flags, 'output') || stringFlag(flags, 'json-output') || `${DEFAULT_REPORT_BASE}.json`,
    csvOutput: stringFlag(flags, 'csv-output') || stringFlag(flags, 'csvOutput') || `${DEFAULT_REPORT_BASE}.csv`,
    ledgerMarkdownOutput:
      stringFlag(flags, 'ledger-output') ||
      stringFlag(flags, 'ledger-markdown-output') ||
      path.join(reportDir, `market-demand-collector-run-ledger-${date}.md`),
    ledgerCsvOutput:
      stringFlag(flags, 'ledger-csv-output') ||
      path.join(reportDir, `market-demand-collector-run-ledger-${date}.csv`),
    perPlatform: numberFlag(flags, 'per-platform', 6),
  }
}

async function latestAuditPath(): Promise<string> {
  const reportDir = path.join(config.dataDir, 'market-demand', 'reports')
  const entries = await fs.readdir(reportDir, { withFileTypes: true }).catch(() => [])
  const candidates = await Promise.all(
    entries
      .filter((entry) => entry.isFile() && /^market-demand-mediacrawler-output-audit-\d+\.json$/.test(entry.name))
      .map(async (entry) => {
        const filePath = path.join(reportDir, entry.name)
        const stats = await fs.stat(filePath)
        return { filePath, mtimeMs: stats.mtimeMs }
      }),
  )
  const latest = candidates.sort((left, right) => right.mtimeMs - left.mtimeMs)[0]
  if (!latest) throw new Error(`No MediaCrawler output audit JSON found under ${reportDir}`)
  return latest.filePath
}

function booleanFlag(flags: Map<string, string | boolean>, key: string): boolean {
  const value = flags.get(key)
  return value === true || value === 'true' || value === '1' || value === 'yes'
}

function stringFlag(flags: Map<string, string | boolean>, key: string): string {
  const value = flags.get(key)
  return typeof value === 'string' ? value.trim() : ''
}

function numberFlag(flags: Map<string, string | boolean>, key: string, fallback: number): number {
  const parsed = Number(stringFlag(flags, key))
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback
}

function csvCell(value: unknown): string {
  const text = String(value ?? '')
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

async function writeText(filePath: string, text: string) {
  const absolute = path.resolve(filePath)
  await fs.mkdir(path.dirname(absolute), { recursive: true })
  await fs.writeFile(absolute, text, 'utf-8')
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

if (isDirectRun()) {
  void main().catch((error) => {
    console.error(error)
    process.exitCode = 1
  })
}

function isDirectRun(): boolean {
  return Boolean(process.argv[1]) && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
}
