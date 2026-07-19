import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import unzipper from 'unzipper'
import { config } from '../src/config.js'
import {
  collectorContentWarnings,
  hasBlockingCollectorContentWarning,
  normalizeCollectorExport,
  parseCollectorExportRows,
} from '../src/modules/market-demand/market-demand.normalize.js'
import type { MarketPlatform } from '../src/modules/market-demand/market-demand.types.js'

type Args = {
  runnerDir: string
  output: string
  markdownOutput: string
  maxFilesPerSeed: number
}

type RunnerManifest = {
  dispatchDir: string
  outputDir: string
  saveRoot: string
  commands: RunnerCommand[]
}

type RunnerCommand = {
  seedId: string
  platform: MarketPlatform
  mode: 'search' | 'detail'
  commandFile: string
  saveDataPath: string
  expectedOutputFileName: string
}

type SeedMeta = {
  seedId: string
  platform: MarketPlatform
  taskName: string
  seedUrl: string
  rankingSource: string
  rank: string
  heatScore: string
  expectedFileName: string
  targetReplyRows: number
}

type OutputFileAudit = {
  relativePath: string
  bytes: number
  rawRows: number
  normalizedRows: number
  articleUrlRows: number
  replyRows: number
  warnings: string[]
  error?: string
}

type SeedAuditStatus = 'missing' | 'ready' | 'needs-review'

type SeedAudit = {
  platform: MarketPlatform
  seedId: string
  mode: 'search' | 'detail'
  status: SeedAuditStatus
  commandFile: string
  saveDataPath: string
  expectedOutputFileName: string
  files: number
  supportedFiles: number
  bytes: number
  rawRows: number
  normalizedRows: number
  articleUrlRows: number
  replyRows: number
  warnings: string[]
  fileAudits: OutputFileAudit[]
  nextAction: string
}

type PlatformAudit = {
  platform: MarketPlatform
  seeds: number
  ready: number
  needsReview: number
  missing: number
  supportedFiles: number
  normalizedRows: number
  replyRows: number
}

type MediaCrawlerOutputAudit = {
  generatedAt: string
  runnerDir: string
  dispatchDir: string
  saveRoot: string
  summary: {
    seeds: number
    ready: number
    needsReview: number
    missing: number
    supportedFiles: number
    normalizedRows: number
    replyRows: number
    platformsReady: MarketPlatform[]
    platformsMissing: MarketPlatform[]
  }
  platforms: PlatformAudit[]
  seeds: SeedAudit[]
  nextActions: string[]
}

const TABLE_OUTPUT_EXTENSIONS = new Set(['.csv', '.tsv', '.xlsx', '.json', '.jsonl', '.ndjson'])
const SUPPORTED_OUTPUT_EXTENSIONS = new Set([...TABLE_OUTPUT_EXTENSIONS, '.zip'])
const DEFAULT_DATE = localDateStamp()
const DEFAULT_REPORT_BASE = path.join(
  config.dataDir,
  'market-demand',
  'reports',
  `market-demand-mediacrawler-output-audit-${DEFAULT_DATE}`,
)

async function main() {
  const args = await parseArgs(process.argv.slice(2))
  const audit = await auditMediaCrawlerOutput(args)
  await writeText(args.output, `${JSON.stringify(audit, null, 2)}\n`)
  await writeText(args.markdownOutput, renderMarkdown(audit))
  console.log(
    JSON.stringify(
      {
        output: path.resolve(args.output),
        markdownOutput: path.resolve(args.markdownOutput),
        ready: audit.summary.ready,
        needsReview: audit.summary.needsReview,
        missing: audit.summary.missing,
        supportedFiles: audit.summary.supportedFiles,
        normalizedRows: audit.summary.normalizedRows,
        replyRows: audit.summary.replyRows,
        platformsMissing: audit.summary.platformsMissing,
      },
      null,
      2,
    ),
  )
}

export async function auditMediaCrawlerOutput(args: Args): Promise<MediaCrawlerOutputAudit> {
  const runnerDir = path.resolve(args.runnerDir)
  const manifest = JSON.parse(stripBom(await fs.readFile(path.join(runnerDir, 'manifest.json'), 'utf-8'))) as RunnerManifest
  const dispatchDir = path.resolve(manifest.dispatchDir)
  const seedIndex = await loadSeedIndex(dispatchDir)
  const seeds = await Promise.all(
    manifest.commands.map((command) => auditSeed(command, seedIndex.get(command.seedId), args.runnerDir, args.maxFilesPerSeed)),
  )
  const platforms = summarizePlatforms(seeds)
  const summary = {
    seeds: seeds.length,
    ready: seeds.filter((seed) => seed.status === 'ready').length,
    needsReview: seeds.filter((seed) => seed.status === 'needs-review').length,
    missing: seeds.filter((seed) => seed.status === 'missing').length,
    supportedFiles: seeds.reduce((sum, seed) => sum + seed.supportedFiles, 0),
    normalizedRows: seeds.reduce((sum, seed) => sum + seed.normalizedRows, 0),
    replyRows: seeds.reduce((sum, seed) => sum + seed.replyRows, 0),
    platformsReady: platforms.filter((platform) => platform.ready > 0).map((platform) => platform.platform),
    platformsMissing: platforms.filter((platform) => platform.ready === 0).map((platform) => platform.platform),
  }
  const audit: MediaCrawlerOutputAudit = {
    generatedAt: new Date().toISOString(),
    runnerDir,
    dispatchDir,
    saveRoot: path.resolve(manifest.saveRoot),
    summary,
    platforms,
    seeds,
    nextActions: [],
  }
  audit.nextActions = nextActions(audit)
  return audit
}

async function auditSeed(command: RunnerCommand, meta: SeedMeta | undefined, runnerDir: string, maxFiles: number): Promise<SeedAudit> {
  const saveDataPath = path.resolve(command.saveDataPath)
  const localFiles = (await listFiles(saveDataPath)).slice(0, maxFiles)
  const supported = localFiles.filter((file) => SUPPORTED_OUTPUT_EXTENSIONS.has(path.extname(file.path).toLowerCase()))
  const fileAudits = (
    await Promise.all(supported.map((file) => auditOutputFile(command, meta, saveDataPath, file)))
  ).flat()
  const warnings = unique(fileAudits.flatMap((file) => file.warnings.concat(file.error ? [file.error] : [])))
  const rawRows = fileAudits.reduce((sum, file) => sum + file.rawRows, 0)
  const normalizedRows = fileAudits.reduce((sum, file) => sum + file.normalizedRows, 0)
  const articleUrlRows = fileAudits.reduce((sum, file) => sum + file.articleUrlRows, 0)
  const replyRows = fileAudits.reduce((sum, file) => sum + file.replyRows, 0)
  const targetReplyRows = meta?.targetReplyRows ?? 0
  const requiresReplies = targetReplyRows > 0
  if (requiresReplies && normalizedRows > 0 && replyRows === 0) {
    warnings.push('missing reply relationship for seed target')
  }
  const hasBlocking = warnings.some((warning) => warning.startsWith('blocking:') || warning.startsWith('error:'))
  const status: SeedAuditStatus =
    supported.length === 0
      ? 'missing'
      : normalizedRows > 0 && articleUrlRows > 0 && (!requiresReplies || replyRows > 0) && !hasBlocking
        ? 'ready'
        : 'needs-review'

  return {
    platform: command.platform,
    seedId: command.seedId,
    mode: command.mode,
    status,
    commandFile: command.commandFile,
    saveDataPath,
    expectedOutputFileName: command.expectedOutputFileName,
    files: localFiles.length,
    supportedFiles: supported.length,
    bytes: supported.reduce((sum, file) => sum + file.size, 0),
    rawRows,
    normalizedRows,
    articleUrlRows,
    replyRows,
    warnings,
    fileAudits,
    nextAction: seedNextAction(status, command, runnerDir, supported.length, normalizedRows, articleUrlRows, replyRows, targetReplyRows, warnings),
  }
}

async function auditOutputFile(
  command: RunnerCommand,
  meta: SeedMeta | undefined,
  root: string,
  file: { path: string; size: number },
): Promise<OutputFileAudit[]> {
  const relativePath = path.relative(root, file.path).replace(/\\/g, '/')
  if (path.extname(file.path).toLowerCase() === '.zip') {
    return auditZipOutputFile(command, meta, relativePath, file)
  }
  return [await auditOutputBuffer(command, meta, relativePath, await fs.readFile(file.path), file.size)]
}

async function auditZipOutputFile(
  command: RunnerCommand,
  meta: SeedMeta | undefined,
  relativePath: string,
  file: { path: string; size: number },
): Promise<OutputFileAudit[]> {
  try {
    const directory = await unzipper.Open.file(file.path)
    const audits: OutputFileAudit[] = []
    for (const entry of directory.files) {
      if (entry.type === 'Directory') continue
      const entryPath = normalizeArchivePath(entry.path)
      if (!entryPath) continue
      const entryExt = path.extname(entryPath).toLowerCase()
      if (!TABLE_OUTPUT_EXTENSIONS.has(entryExt)) continue
      const buffer = await entry.buffer()
      audits.push(
        await auditOutputBuffer(
          command,
          meta,
          `${relativePath}/${entryPath}`,
          buffer,
          buffer.byteLength,
        ),
      )
    }
    if (audits.length) return audits
    return [
      {
        relativePath,
        bytes: file.size,
        rawRows: 0,
        normalizedRows: 0,
        articleUrlRows: 0,
        replyRows: 0,
        warnings: ['error: zip archive contains no supported CSV/TSV/XLSX/JSON/JSONL/NDJSON output files'],
        error: 'error: zip archive contains no supported CSV/TSV/XLSX/JSON/JSONL/NDJSON output files',
      },
    ]
  } catch (error) {
    return [{
      relativePath,
      bytes: file.size,
      rawRows: 0,
      normalizedRows: 0,
      articleUrlRows: 0,
      replyRows: 0,
      warnings: [`error: ${errorMessage(error)}`],
      error: `error: ${errorMessage(error)}`,
    }]
  }
}

async function auditOutputBuffer(
  command: RunnerCommand,
  meta: SeedMeta | undefined,
  relativePath: string,
  buffer: Buffer,
  bytes: number,
): Promise<OutputFileAudit> {
  try {
    const normalized = await normalizeCollectorExport(`${command.seedId}/${relativePath}`, buffer, {
      platform: command.platform,
      sourceName: meta?.taskName,
      sourceUrl: meta?.seedUrl,
      rankingSource: meta?.rankingSource,
      rank: meta?.rank,
      heatScore: meta?.heatScore,
    })
    const warnings = collectorContentWarnings(normalized.rows)
    return {
      relativePath,
      bytes,
      rawRows: normalized.rawRows,
      normalizedRows: normalized.normalizedRows,
      articleUrlRows: normalized.rows.filter((row) => row.articleUrl).length,
      replyRows: normalized.rows.filter((row) => row.replyTo).length,
      warnings,
    }
  } catch (error) {
    return {
      relativePath,
      bytes,
      rawRows: 0,
      normalizedRows: 0,
      articleUrlRows: 0,
      replyRows: 0,
      warnings: [`error: ${errorMessage(error)}`],
      error: `error: ${errorMessage(error)}`,
    }
  }
}

async function loadSeedIndex(dispatchDir: string): Promise<Map<string, SeedMeta>> {
  const manifest = JSON.parse(stripBom(await fs.readFile(path.join(dispatchDir, 'manifest.json'), 'utf-8'))) as {
    platforms?: Array<{ platform: MarketPlatform; directory: string }>
  }
  const rows = (
    await Promise.all(
      (manifest.platforms ?? []).map(async (platform) => {
        const seedFile = path.join(platform.directory, 'seeds.csv')
        const buffer = await fs.readFile(seedFile).catch(() => null)
        return buffer ? parseCollectorExportRows('seeds.csv', buffer).map((row) => ({ row, platform: platform.platform })) : []
      }),
    )
  ).flat()
  return new Map(
    rows
      .map(({ row, platform }) => {
        const seedId = value(row, ['seedId', 'seed_id'])
        if (!seedId) return null
        return [
          seedId,
          {
            seedId,
            platform,
            taskName: value(row, ['taskName', 'title']),
            seedUrl: value(row, ['seedUrl', 'url', 'link']),
            rankingSource: value(row, ['rankingSource']),
            rank: value(row, ['rank']),
            heatScore: value(row, ['heatScore']),
            expectedFileName: value(row, ['recommendedOutputFileName', 'recommendedFileName']),
            targetReplyRows: numberValue(value(row, ['targetReplyRows', 'target_reply_rows'])),
          },
        ] as const
      })
      .filter((item): item is readonly [string, SeedMeta] => Boolean(item)),
  )
}

function summarizePlatforms(seeds: SeedAudit[]): PlatformAudit[] {
  const byPlatform = new Map<MarketPlatform, SeedAudit[]>()
  for (const seed of seeds) {
    const list = byPlatform.get(seed.platform) ?? []
    list.push(seed)
    byPlatform.set(seed.platform, list)
  }
  return [...byPlatform.entries()].map(([platform, list]) => ({
    platform,
    seeds: list.length,
    ready: list.filter((seed) => seed.status === 'ready').length,
    needsReview: list.filter((seed) => seed.status === 'needs-review').length,
    missing: list.filter((seed) => seed.status === 'missing').length,
    supportedFiles: list.reduce((sum, seed) => sum + seed.supportedFiles, 0),
    normalizedRows: list.reduce((sum, seed) => sum + seed.normalizedRows, 0),
    replyRows: list.reduce((sum, seed) => sum + seed.replyRows, 0),
  }))
}

function renderMarkdown(audit: MediaCrawlerOutputAudit): string {
  return [
    '# MediaCrawler Output Audit',
    '',
    `Generated: ${audit.generatedAt}`,
    `Runner: ${audit.runnerDir}`,
    `Save root: ${audit.saveRoot}`,
    '',
    '## Summary',
    '',
    `- seeds: ${audit.summary.seeds}`,
    `- ready: ${audit.summary.ready}`,
    `- needs review: ${audit.summary.needsReview}`,
    `- missing: ${audit.summary.missing}`,
    `- supported files: ${audit.summary.supportedFiles}`,
    `- normalized rows: ${audit.summary.normalizedRows}`,
    `- reply rows: ${audit.summary.replyRows}`,
    `- platforms with ready output: ${audit.summary.platformsReady.join(', ') || 'none'}`,
    `- platforms still missing ready output: ${audit.summary.platformsMissing.join(', ') || 'none'}`,
    '',
    '## Platform Summary',
    '',
    '| platform | seeds | ready | needs review | missing | files | rows | replies |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
    ...audit.platforms.map(
      (platform) =>
        `| ${platform.platform} | ${platform.seeds} | ${platform.ready} | ${platform.needsReview} | ${platform.missing} | ${platform.supportedFiles} | ${platform.normalizedRows} | ${platform.replyRows} |`,
    ),
    '',
    '## Seed Detail',
    '',
    '| platform | seedId | status | files | rows | url rows | replies | expected return | next action |',
    '| --- | --- | --- | ---: | ---: | ---: | ---: | --- | --- |',
    ...audit.seeds.map(
      (seed) =>
        `| ${seed.platform} | ${seed.seedId} | ${seed.status} | ${seed.supportedFiles} | ${seed.normalizedRows} | ${seed.articleUrlRows} | ${seed.replyRows} | ${escapePipe(seed.expectedOutputFileName)} | ${escapePipe(seed.nextAction)} |`,
    ),
    '',
    '## File Warnings',
    '',
    '| seedId | file | rows | replies | warnings |',
    '| --- | --- | ---: | ---: | --- |',
    ...audit.seeds.flatMap((seed) =>
      seed.fileAudits
        .filter((file) => file.warnings.length || file.error)
        .map(
          (file) =>
            `| ${seed.seedId} | ${escapePipe(file.relativePath)} | ${file.normalizedRows} | ${file.replyRows} | ${escapePipe(file.warnings.join('; '))} |`,
        ),
    ),
    audit.seeds.some((seed) => seed.fileAudits.some((file) => file.warnings.length || file.error)) ? '' : '| - | - | - | - | - |',
    '',
    '## Next Actions',
    '',
    ...audit.nextActions.map((item, index) => `${index + 1}. ${item}`),
    '',
  ].join('\n')
}

function nextActions(audit: MediaCrawlerOutputAudit): string[] {
  const actions: string[] = []
  if (audit.summary.ready > 0) {
    actions.push('Run tools\\market-demand-inbox-closeout-dry-run.cmd to verify return matching and quality gates.')
  }
  if (audit.summary.ready > 0 && audit.summary.platformsMissing.length === 0) {
    actions.push('If dry-run is clean, run tools\\market-demand-inbox-closeout-commit.cmd and refresh the completion audit.')
  }
  if (audit.summary.platformsMissing.length) {
    actions.push(`Collect at least one authorized comment/reply output for: ${audit.summary.platformsMissing.join(', ')}.`)
  }
  if (audit.summary.needsReview > 0) {
    actions.push('Review needs-review seeds for empty exports, login/captcha pages, missing articleUrl, or unsupported fields.')
  }
  if (audit.summary.supportedFiles === 0) {
    actions.push(`Run ${firstSampleLauncherCommand(audit.runnerDir)}, finish normal login/QR checks, then run this audit again.`)
  }
  return actions.length ? actions : ['No MediaCrawler output action is pending.']
}

function firstSampleLauncherCommand(runnerDir: string): string {
  return `${path.join(path.resolve(config.dataDir, '..'), 'tools', 'market-demand-run-first-sample.cmd')} --runner "${runnerDir}"`
}

function seedNextAction(
  status: SeedAuditStatus,
  command: RunnerCommand,
  runnerDir: string,
  supportedFiles: number,
  normalizedRows: number,
  articleUrlRows: number,
  replyRows: number,
  targetReplyRows: number,
  warnings: string[],
): string {
  if (status === 'ready') return 'Ready for inbox closeout dry-run.'
  if (supportedFiles === 0) return `Run ${safePlatformRunCommand(command.platform, runnerDir)} after normal platform login/authorization.`
  if (normalizedRows <= 0) return 'Output file exists but no usable comments/replies were parsed.'
  if (articleUrlRows <= 0) return 'Parsed comments lack traceable articleUrl rows; preserve URL/id fields and rerun export.'
  if (targetReplyRows > 0 && replyRows === 0) return 'Parsed comments have no reply chain; recapture second-level replies or preserve replyTo fields.'
  if (warnings.some((warning) => warning.startsWith('error:'))) return 'Fix parsing errors or export as CSV/JSONL.'
  if (hasBlockingCollectorContentWarning(warnings)) return 'Output looks like placeholder/login/captcha/error content; recapture real comments.'
  return 'Review manually before importing.'
}

function safePlatformRunCommand(platform: string, runnerDir: string): string {
  return `${path.join(path.resolve(config.dataDir, '..'), 'tools', 'market-demand-run-required-platform-sample.cmd')} ${platform} --runner "${runnerDir}"`
}

async function listFiles(directory: string): Promise<Array<{ path: string; size: number }>> {
  const stats = await fs.stat(directory).catch(() => null)
  if (!stats?.isDirectory()) return []
  const entries = await fs.readdir(directory, { withFileTypes: true })
  const nested = await Promise.all(
    entries.map(async (entry) => {
      const filePath = path.join(directory, entry.name)
      if (entry.name.startsWith('.') || entry.name === '__MACOSX') return []
      if (entry.isDirectory()) return listFiles(filePath)
      if (!entry.isFile()) return []
      const stat = await fs.stat(filePath)
      return [{ path: filePath, size: stat.size }]
    }),
  )
  return nested.flat().sort((left, right) => left.path.localeCompare(right.path))
}

function normalizeArchivePath(value: string): string {
  const parts = value.replaceAll('\\', '/').split('/').filter(Boolean)
  if (parts.includes('..')) return ''
  return parts.join('/')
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
  return {
    runnerDir: stringFlag(flags, 'runner') || stringFlag(flags, 'runner-dir') || (await latestRunnerDir()),
    output: stringFlag(flags, 'output') || stringFlag(flags, 'json-output') || `${DEFAULT_REPORT_BASE}.json`,
    markdownOutput: stringFlag(flags, 'markdown-output') || stringFlag(flags, 'md-output') || `${DEFAULT_REPORT_BASE}.md`,
    maxFilesPerSeed: numberFlag(flags, 'max-files-per-seed', 80),
  }
}

async function latestRunnerDir(): Promise<string> {
  const root = path.join(config.dataDir, 'market-demand', 'dispatch')
  const entries = await fs.readdir(root, { withFileTypes: true })
  const candidates = await Promise.all(
    entries
      .filter((entry) => entry.isDirectory() && entry.name.startsWith('market-demand-collector-dispatch-pack-'))
      .map(async (entry) => {
        const runnerDir = path.join(root, entry.name, '99-mediacrawler-runner')
        const manifest = path.join(runnerDir, 'manifest.json')
        const stats = await fs.stat(manifest).catch(() => null)
        return stats?.isFile() ? { runnerDir, mtimeMs: stats.mtimeMs } : null
      }),
  )
  const latest = candidates
    .filter((item): item is { runnerDir: string; mtimeMs: number } => Boolean(item))
    .sort((left, right) => right.mtimeMs - left.mtimeMs)[0]
  if (!latest) throw new Error(`No MediaCrawler runner manifest found under ${root}`)
  return latest.runnerDir
}

function value(row: Record<string, string>, aliases: string[]): string {
  const normalized = new Map(Object.entries(row).map(([key, item]) => [normalizeFieldKey(key), item.trim()]))
  for (const alias of aliases) {
    const item = normalized.get(normalizeFieldKey(alias))
    if (item) return item
  }
  return ''
}

function normalizeFieldKey(value: string): string {
  return value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')
}

function stringFlag(flags: Map<string, string | boolean>, key: string): string {
  const value = flags.get(key)
  return typeof value === 'string' ? value.trim() : ''
}

function numberFlag(flags: Map<string, string | boolean>, key: string, fallback: number): number {
  const parsed = Number(stringFlag(flags, key))
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback
}

function numberValue(value: string): number {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : 0
}

function stripBom(value: string): string {
  return value.replace(/^\uFEFF/, '')
}

function unique(values: string[]): string[] {
  return [...new Set(values.filter(Boolean))]
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function escapePipe(value: string): string {
  return value.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ')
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
