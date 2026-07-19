import fs from 'node:fs/promises'
import path from 'node:path'
import unzipper from 'unzipper'
import {
  normalizeCollectorExport,
  renderNormalizedCollectorCsv,
} from '../src/modules/market-demand/market-demand.normalize.js'
import type { MarketPlatform } from '../src/modules/market-demand/market-demand.types.js'

type Args = {
  folder: string
  platform: MarketPlatform | 'auto'
  output: string
  markdownOutput: string
  recursive: boolean
  writeNormalized: boolean
  normalizedRoot: string
}

type FilePreflight = {
  filePath: string
  fileName: string
  sourceArchive?: string
  archiveEntryPath?: string
  platform: MarketPlatform
  platformRows: Array<{ platform: MarketPlatform; value: number }>
  bytes: number
  rawRows: number
  normalizedRows: number
  skippedRows: number
  articleUrlRows: number
  authorRows: number
  publishedAtRows: number
  replyRows: number
  sourceNameRows: number
  status: 'ready' | 'needs-trace-url' | 'needs-review' | 'empty' | 'unusable' | 'failed'
  warnings: string[]
  normalizedOutput?: string
  error?: string
}

const DEFAULT_DATE = localDateStamp()
const TABLE_IMPORT_EXTS = new Set(['.csv', '.tsv', '.xlsx', '.xls', '.json', '.jsonl', '.ndjson'])
const IMPORT_EXTS = new Set([...TABLE_IMPORT_EXTS, '.zip'])
const REPLY_REQUIRED_PLATFORMS = new Set<MarketPlatform>(['wechat', 'weibo', 'xiaohongshu', 'douyin', 'kuaishou'])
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
const PLATFORM_ALIASES: Record<string, MarketPlatform> = {
  wechat: 'wechat',
  wx: 'wechat',
  mp: 'wechat',
  xiaohongshu: 'xiaohongshu',
  xhs: 'xiaohongshu',
  rednote: 'xiaohongshu',
  douyin: 'douyin',
  dy: 'douyin',
  kuaishou: 'kuaishou',
  ks: 'kuaishou',
  bilibili: 'bilibili',
  bili: 'bilibili',
  weibo: 'weibo',
  wb: 'weibo',
  zhihu: 'zhihu',
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const files = await listImportFiles(args.folder, args.recursive)
  const results: FilePreflight[] = []

  for (const filePath of files) {
    results.push(...(await preflightInput(filePath, args)))
  }

  const summary = {
    generatedAt: new Date().toISOString(),
    folder: path.resolve(args.folder),
    recursive: args.recursive,
    writeNormalized: args.writeNormalized,
    scanned: results.length,
    ready: results.filter((item) => item.status === 'ready').length,
    needsTraceUrl: results.filter((item) => item.status === 'needs-trace-url').length,
    needsReview: results.filter((item) => item.status === 'needs-review').length,
    unusable: results.filter((item) => item.status === 'unusable').length,
    failed: results.filter((item) => item.status === 'failed').length,
    normalizedRows: results.reduce((sum, item) => sum + item.normalizedRows, 0),
    platforms: summarizePlatforms(results),
    files: results,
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
        scanned: summary.scanned,
        ready: summary.ready,
        needsTraceUrl: summary.needsTraceUrl,
        needsReview: summary.needsReview,
        normalizedRows: summary.normalizedRows,
        platforms: summary.platforms,
      },
      null,
      2,
    ),
  )
}

async function preflightInput(filePath: string, args: Args): Promise<FilePreflight[]> {
  const stat = await fs.stat(filePath)
  const fileName = path.basename(filePath)
  if (path.extname(fileName).toLowerCase() === '.zip') {
    return preflightZipFile(filePath, stat.size, args)
  }
  return [
    await preflightFile({
      filePath,
      fileName,
      bytes: stat.size,
      buffer: await fs.readFile(filePath),
      args,
    }),
  ]
}

async function preflightZipFile(filePath: string, bytes: number, args: Args): Promise<FilePreflight[]> {
  try {
    const directory = await unzipper.Open.file(filePath)
    const results: FilePreflight[] = []
    for (const entry of directory.files) {
      if (entry.type === 'Directory') continue
      const entryPath = normalizeArchivePath(entry.path)
      if (!entryPath) continue
      const entryFileName = archiveBaseName(entryPath)
      if (shouldSkipImportFile(entryFileName)) continue
      const ext = path.extname(entryFileName).toLowerCase()
      if (!TABLE_IMPORT_EXTS.has(ext)) continue
      const buffer = await entry.buffer()
      results.push(
        await preflightFile({
          filePath: `${filePath}::${entryPath}`,
          fileName: entryFileName,
          sourceArchive: filePath,
          archiveEntryPath: entryPath,
          bytes: buffer.byteLength,
          buffer,
          args,
        }),
      )
    }
    if (results.length) return results
    return [failedPreflight(filePath, path.basename(filePath), bytes, args, 'ZIP 内没有可预检的 CSV/TSV/XLSX/XLS/JSON/JSONL/NDJSON 文件。')]
  } catch (error) {
    return [failedPreflight(filePath, path.basename(filePath), bytes, args, `ZIP 解析失败：${errorMessage(error)}`)]
  }
}

async function preflightFile(input: {
  filePath: string
  fileName: string
  sourceArchive?: string
  archiveEntryPath?: string
  bytes: number
  buffer: Buffer
  args: Args
}): Promise<FilePreflight> {
  const { filePath, fileName, sourceArchive, archiveEntryPath, bytes, buffer, args } = input
  const fallbackPlatform = args.platform === 'auto' ? inferPlatform(filePath, args.folder) : args.platform
  try {
    const result = await normalizeCollectorExport(fileName, buffer, {
      platform: fallbackPlatform,
      sourceName: path.basename(fileName, path.extname(fileName)),
      rankingSource: 'authorized collector export',
    })
    const platformRows = countNormalizedPlatforms(result.rows)
    const platform = platformRows[0]?.platform ?? fallbackPlatform
    const articleUrlRows = result.rows.filter((row) => row.articleUrl).length
    const authorRows = result.rows.filter((row) => row.author).length
    const publishedAtRows = result.rows.filter((row) => row.publishedAt).length
    const replyRows = result.rows.filter((row) => row.replyTo).length
    const sourceNameRows = result.rows.filter((row) => row.sourceName).length
    const warnings = buildWarnings({
      rawRows: result.rawRows,
      normalizedRows: result.normalizedRows,
      articleUrlRows,
      authorRows,
      publishedAtRows,
      replyRows,
    })
    if (platformRows.length > 1) warnings.push(`Multiple platforms in one file: ${platformRows.map((item) => `${item.platform}=${item.value}`).join(', ')}.`)
    const requiresReplies = REPLY_REQUIRED_PLATFORMS.has(platform)
    if (requiresReplies && result.normalizedRows > 0 && replyRows === 0) {
      warnings.push('Missing reply relationship for required comments/replies collection.')
    }
    const status =
      result.rawRows === 0
        ? 'empty'
        : result.normalizedRows === 0
          ? 'unusable'
          : articleUrlRows === 0
            ? 'needs-trace-url'
            : requiresReplies && replyRows === 0
              ? 'needs-review'
              : 'ready'

    const normalizedOutput =
      args.writeNormalized && result.normalizedRows > 0
        ? await writeNormalizedFile(fileName, platform, result.rows, args.normalizedRoot)
        : plannedNormalizedPath(fileName, platform, args.normalizedRoot)

    return {
      filePath,
      fileName,
      sourceArchive,
      archiveEntryPath,
      platform,
      platformRows,
      bytes,
      rawRows: result.rawRows,
      normalizedRows: result.normalizedRows,
      skippedRows: result.skippedRows,
      articleUrlRows,
      authorRows,
      publishedAtRows,
      replyRows,
      sourceNameRows,
      status,
      warnings,
      normalizedOutput,
    }
  } catch (error) {
    return {
      filePath,
      fileName,
      sourceArchive,
      archiveEntryPath,
      platform: fallbackPlatform,
      platformRows: [],
      bytes,
      rawRows: 0,
      normalizedRows: 0,
      skippedRows: 0,
      articleUrlRows: 0,
      authorRows: 0,
      publishedAtRows: 0,
      replyRows: 0,
      sourceNameRows: 0,
      status: 'failed',
      warnings: ['Failed to parse or normalize this file.'],
      error: error instanceof Error ? error.message : String(error),
    }
  }
}

function failedPreflight(
  filePath: string,
  fileName: string,
  bytes: number,
  args: Args,
  message: string,
): FilePreflight {
  return {
    filePath,
    fileName,
    platform: args.platform === 'auto' ? inferPlatform(filePath, args.folder) : args.platform,
    platformRows: [],
    bytes,
    rawRows: 0,
    normalizedRows: 0,
    skippedRows: 0,
    articleUrlRows: 0,
    authorRows: 0,
    publishedAtRows: 0,
    replyRows: 0,
    sourceNameRows: 0,
    status: 'failed',
    warnings: [message],
    error: message,
  }
}

function buildWarnings(input: {
  rawRows: number
  normalizedRows: number
  articleUrlRows: number
  authorRows: number
  publishedAtRows: number
  replyRows: number
}): string[] {
  const warnings: string[] = []
  if (input.rawRows === 0) warnings.push('No rows found.')
  if (input.rawRows > 0 && input.normalizedRows === 0) warnings.push('No usable comment content found.')
  if (input.normalizedRows > 0 && input.articleUrlRows === 0) warnings.push('Missing traceable post/article/video URL.')
  if (input.normalizedRows > 0 && input.authorRows === 0) warnings.push('Missing commenter author/nickname.')
  if (input.normalizedRows > 0 && input.publishedAtRows === 0) warnings.push('Missing comment time.')
  if (input.normalizedRows > 10 && input.replyRows === 0) warnings.push('No reply relationship detected; second-level replies may be missing.')
  return warnings
}

async function writeNormalizedFile(
  fileName: string,
  platform: MarketPlatform,
  rows: Parameters<typeof renderNormalizedCollectorCsv>[0],
  normalizedRoot: string,
): Promise<string> {
  const outputPath = plannedNormalizedPath(fileName, platform, normalizedRoot)
  await fs.mkdir(path.dirname(outputPath), { recursive: true })
  await fs.writeFile(outputPath, renderNormalizedCollectorCsv(rows), 'utf-8')
  return outputPath
}

function plannedNormalizedPath(fileName: string, platform: MarketPlatform, normalizedRoot: string): string {
  const base = path.basename(fileName, path.extname(fileName))
  return path.resolve(normalizedRoot, `${platform}-raw`, `${safeFileName(base)}.normalized.csv`)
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
      if (shouldSkipImportFile(entry.name)) continue
      entries.push(fullPath)
    }
  }
  await visit(root)
  return entries.sort((a, b) => a.localeCompare(b, 'zh-CN'))
}

function shouldSkipImportFile(fileName: string): boolean {
  return /source-plan|template|manifest|audit|preflight|seed-output-map|run-ledger|readme|collector-normalized-sample/i.test(fileName)
}

function normalizeArchivePath(value: string): string {
  const parts = value.replaceAll('\\', '/').split('/').filter(Boolean)
  if (parts.includes('..')) return ''
  return parts.join('/')
}

function archiveBaseName(value: string): string {
  const normalized = normalizeArchivePath(value)
  return normalized.split('/').pop() ?? normalized
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function inferPlatform(filePath: string, root: string): MarketPlatform {
  const relative = path.relative(path.resolve(root), path.resolve(filePath)).toLowerCase()
  const tokens = relative.split(/[\\/_.\-\s]+/).filter(Boolean)
  for (const token of tokens) {
    const platform = PLATFORM_ALIASES[token]
    if (platform) return platform
  }
  return 'other'
}

function summarizePlatforms(results: FilePreflight[]): Array<{
  platform: MarketPlatform
  files: number
  ready: number
  normalizedRows: number
}> {
  const grouped = new Map<MarketPlatform, { files: number; ready: number; normalizedRows: number }>()
  for (const result of results) {
    const platformRows = result.platformRows.length ? result.platformRows : [{ platform: result.platform, value: result.normalizedRows }]
    for (const platformRow of platformRows) {
      const item = grouped.get(platformRow.platform) ?? { files: 0, ready: 0, normalizedRows: 0 }
      item.files += 1
      item.ready += result.status === 'ready' ? 1 : 0
      item.normalizedRows += platformRow.value
      grouped.set(platformRow.platform, item)
    }
  }
  return [...grouped.entries()]
    .map(([platform, item]) => ({ platform, ...item }))
    .sort((a, b) => b.normalizedRows - a.normalizedRows || a.platform.localeCompare(b.platform))
}

function countNormalizedPlatforms(rows: Array<{ platform: MarketPlatform }>): Array<{ platform: MarketPlatform; value: number }> {
  const counts = new Map<MarketPlatform, number>()
  for (const row of rows) counts.set(row.platform, (counts.get(row.platform) ?? 0) + 1)
  return [...counts.entries()]
    .map(([platform, value]) => ({ platform, value }))
    .sort((a, b) => b.value - a.value || a.platform.localeCompare(b.platform))
}

function renderMarkdown(summary: {
  generatedAt: string
  folder: string
  recursive: boolean
  writeNormalized: boolean
  scanned: number
  ready: number
  needsTraceUrl: number
  needsReview: number
  unusable: number
  failed: number
  normalizedRows: number
  platforms: ReturnType<typeof summarizePlatforms>
  files: FilePreflight[]
}): string {
  const lines = [
    '# Authorized Collector Export Preflight',
    '',
    `Generated: ${summary.generatedAt}`,
    '',
    `Folder: ${summary.folder}`,
    `Recursive: ${summary.recursive ? 'yes' : 'no'}`,
    `Write normalized CSV: ${summary.writeNormalized ? 'yes' : 'no'}`,
    '',
    `Scanned files: ${summary.scanned}`,
    `Ready files: ${summary.ready}`,
    `Needs trace URL: ${summary.needsTraceUrl}`,
    `Needs review: ${summary.needsReview}`,
    `Unusable files: ${summary.unusable}`,
    `Failed files: ${summary.failed}`,
    `Normalized rows: ${summary.normalizedRows}`,
    '',
    '## Platform Summary',
    '',
    '| Platform | Files | Ready | Normalized rows |',
    '| --- | ---: | ---: | ---: |',
    ...summary.platforms.map((item) => `| ${item.platform} | ${item.files} | ${item.ready} | ${item.normalizedRows} |`),
    '',
    '## Files',
    '',
    '| Status | Platform | Rows | URL rows | Reply rows | File | Warnings |',
    '| --- | --- | ---: | ---: | ---: | --- | --- |',
    ...summary.files.map(
      (item) =>
        `| ${item.status} | ${item.platform} | ${item.normalizedRows}/${item.rawRows} | ${item.articleUrlRows} | ${
          item.replyRows
        } | ${escapePipe(displayFileLabel(item))} | ${escapePipe(item.warnings.join('; ') || '-')} |`,
    ),
    '',
    '## Next Commands',
    '',
    'Only after reviewing this preflight, write normalized files with `--write-normalized`, then run the platform folder importer in dry-run mode before any real import.',
    '',
    '```powershell',
    'cd D:\\1052-OS\\backend',
    'npx tsx scripts/preflight-authorized-collector-exports.ts --folder <authorized-export-folder> --platform auto --recursive --write-normalized',
    'npx tsx scripts/import-market-comment-folder.ts --folder ..\\data\\market-demand\\exports\\weibo-raw --source-plan ..\\data\\market-demand\\exports\\weibo-source-plan-20260711.csv --platform weibo --dry-run',
    '```',
    '',
  ]
  return lines.join('\n')
}

function displayFileLabel(item: FilePreflight): string {
  if (item.sourceArchive && item.archiveEntryPath) {
    return `${path.basename(item.sourceArchive)}/${item.archiveEntryPath}`
  }
  return item.fileName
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
  if (!folder) throw new Error('Please provide --folder <authorized collector export folder>.')
  const defaultReportBase = path.resolve(
    '..',
    'data',
    'market-demand',
    'reports',
    `authorized-collector-preflight-${DEFAULT_DATE}`,
  )
  return {
    folder: path.resolve(folder),
    platform: parsePlatformOrAuto(stringFlag(flags, 'platform')) ?? 'auto',
    output: stringFlag(flags, 'output') || `${defaultReportBase}.json`,
    markdownOutput: stringFlag(flags, 'markdown-output') || stringFlag(flags, 'markdownOutput') || `${defaultReportBase}.md`,
    recursive: flags.has('recursive'),
    writeNormalized: flags.has('write-normalized') || flags.has('writeNormalized'),
    normalizedRoot:
      stringFlag(flags, 'normalized-root') ||
      stringFlag(flags, 'normalizedRoot') ||
      path.resolve('..', 'data', 'market-demand', 'exports'),
  }
}

function parsePlatformOrAuto(value: string): MarketPlatform | 'auto' | undefined {
  if (!value || value === 'auto') return 'auto'
  return PLATFORMS.has(value as MarketPlatform) ? (value as MarketPlatform) : undefined
}

function safeFileName(value: string): string {
  return value.replace(/[<>:"/\\|?*\x00-\x1F]+/g, '-').replace(/\s+/g, '-').slice(0, 120) || 'collector-export'
}

function escapePipe(value: string): string {
  return value.replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim()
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
