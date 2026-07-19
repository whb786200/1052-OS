import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import unzipper from 'unzipper'
import { config } from '../../config.js'
import {
  collectorContentWarnings,
  hasBlockingCollectorContentWarning,
  normalizeCollectorExport,
  renderNormalizedCollectorCsv,
} from './market-demand.normalize.js'
import { getMarketDemandDropboxStatus, type MarketDemandDropboxTask } from './market-demand.dropbox.js'
import type { MarketPlatform } from './market-demand.types.js'

export type MarketDemandLocalExportDiscoveryOptions = {
  roots?: string[]
  maxDepth?: number
  maxFiles?: number
  maxBytes?: number
}

export type MarketDemandLocalExportDiscoveryStatus =
  | 'ready'
  | 'needs-trace-url'
  | 'needs-review'
  | 'empty'
  | 'unusable'
  | 'ignored-artifact'
  | 'not-comment-export'
  | 'failed'

export type MarketDemandLocalExportFile = {
  filePath: string
  fileName: string
  platform: MarketPlatform
  bytes: number
  modifiedAt: string
  status: MarketDemandLocalExportDiscoveryStatus
  reasons: string[]
  rawRows: number
  normalizedRows: number
  skippedRows: number
  articleUrlRows: number
  authorRows: number
  publishedAtRows: number
  replyRows: number
  warnings: string[]
  sampleContent: string[]
  sampleArticleUrls: string[]
  archivePath?: string
  archiveEntryPath?: string
  matchedDropFilePath?: string
  matchedTaskName?: string
  matchedRecommendedFileName?: string
  matchMethod?: string
  matchConfidence: 'high' | 'medium' | 'none'
  canStage: boolean
  stagingReason: string
  error?: string
}

export type MarketDemandLocalExportStageResult = {
  generatedAt: string
  discovery: MarketDemandLocalExportDiscoverySummary
  stagedCount: number
  skippedCount: number
  staged: Array<{
    sourceFilePath: string
    dropFilePath: string
    platform: MarketPlatform
    taskName: string
    matchMethod: string
  }>
  skipped: Array<{
    filePath: string
    platform: MarketPlatform
    status: MarketDemandLocalExportDiscoveryStatus
    reason: string
  }>
}

export type MarketDemandLocalExportRootScan = {
  root: string
  exists: boolean
  scannedFiles: number
  candidateFiles: number
  error?: string
}

export type MarketDemandLocalExportDiscoverySummary = {
  generatedAt: string
  roots: MarketDemandLocalExportRootScan[]
  maxDepth: number
  maxFiles: number
  maxBytes: number
  scannedFiles: number
  candidates: number
  ready: number
  needsTraceUrl: number
  needsReview: number
  ignoredArtifacts: number
  platforms: Array<{
    platform: MarketPlatform
    files: number
    ready: number
    normalizedRows: number
    replyRows: number
  }>
  files: MarketDemandLocalExportFile[]
}

const IMPORT_EXTS = new Set(['.csv', '.tsv', '.xlsx', '.json', '.jsonl', '.ndjson', '.txt', '.md', '.markdown'])
const ARCHIVE_EXTS = new Set(['.zip'])
const ARCHIVE_IMPORT_EXTS = new Set(['.csv', '.tsv', '.xlsx', '.json', '.jsonl', '.ndjson'])
const TARGET_PLATFORMS: MarketPlatform[] = ['weibo', 'xiaohongshu', 'douyin', 'kuaishou']
const PLATFORM_ALIASES: Array<[RegExp, MarketPlatform]> = [
  [/weibo|微博|wb/i, 'weibo'],
  [/xiaohongshu|小红书|rednote|xhs/i, 'xiaohongshu'],
  [/douyin|抖音|aweme|dy/i, 'douyin'],
  [/kuaishou|快手|ks/i, 'kuaishou'],
]
const COMMENT_HINTS = [
  /comment|comments|reply|replies|content|text|message/i,
  /评论|回复|留言|内容|正文|弹幕/,
]
const TRACE_HINTS = [
  /articleUrl|postUrl|noteUrl|shareUrl|contentUrl|awemeUrl|videoUrl|url|link|href/i,
  /文章链接|帖子链接|笔记链接|视频链接|链接/,
]
const ARTIFACT_PATTERNS = [
  /source-plan/i,
  /traffic-radar/i,
  /collection-template/i,
  /collection-dropbox/i,
  /filled-template-audit/i,
  /completion-audit/i,
  /closeout/i,
  /probe/i,
  /preflight/i,
  /sample/i,
  /seed/i,
  /manifest/i,
  /pipeline/i,
  /workorder/i,
  /runbook/i,
  /handoff/i,
  /octopus-analysis/i,
]
const ARTIFACT_FILE_NAMES = new Set([
  '00-all-return-template.csv',
  '00-all-run-ledger.csv',
  '00-all-run-ledger.md',
  'mediacrawler-keywords.txt',
  'readme.md',
  'return-template.csv',
  'run-ledger.csv',
  'run-ledger.md',
])
const ACTIONABLE_DISCOVERY_STATUSES = new Set<MarketDemandLocalExportDiscoveryStatus>([
  'ready',
  'needs-trace-url',
  'needs-review',
])
const IGNORE_DIRS = new Set([
  '.git',
  'node_modules',
  'dist',
  'build',
  '.venv',
  '.venv-cad-312',
  '.venv-cad-313',
  'vendor',
  'graphify-out',
])

export async function discoverMarketDemandLocalSocialExports(
  options: MarketDemandLocalExportDiscoveryOptions = {},
): Promise<MarketDemandLocalExportDiscoverySummary> {
  const args = normalizeOptions(options)
  const roots: MarketDemandLocalExportRootScan[] = []
  const files: MarketDemandLocalExportFile[] = []
  const dropbox = await getMarketDemandDropboxStatus()

  for (const root of args.roots) {
    const scan = await scanRoot(root, args, files)
    roots.push(scan)
    if (files.length >= args.maxFiles) break
  }

  const matchedFiles = applyTaskMatches(files, dropbox.tasks)
  const target = targetFiles(matchedFiles)
  return {
    generatedAt: new Date().toISOString(),
    roots,
    maxDepth: args.maxDepth,
    maxFiles: args.maxFiles,
    maxBytes: args.maxBytes,
    scannedFiles: roots.reduce((sum, item) => sum + item.scannedFiles, 0),
    candidates: target.filter(isActionableCandidate).length,
    ready: target.filter((file) => file.status === 'ready').length,
    needsTraceUrl: target.filter((file) => file.status === 'needs-trace-url').length,
    needsReview: target.filter((file) => file.status === 'needs-review').length,
    ignoredArtifacts: files.filter((file) => file.status === 'ignored-artifact').length,
    platforms: summarizePlatforms(matchedFiles),
    files: matchedFiles,
  }
}

export async function stageMarketDemandLocalReadyExports(
  options: MarketDemandLocalExportDiscoveryOptions & { overwrite?: boolean } = {},
): Promise<MarketDemandLocalExportStageResult> {
  const discovery = await discoverMarketDemandLocalSocialExports(options)
  const usedTargets = new Set<string>()
  const staged: MarketDemandLocalExportStageResult['staged'] = []
  const skipped: MarketDemandLocalExportStageResult['skipped'] = []

  for (const file of discovery.files) {
    if (!file.canStage || !file.matchedDropFilePath) {
      if (TARGET_PLATFORMS.includes(file.platform) && file.status === 'ready') {
        skipped.push({
          filePath: file.filePath,
          platform: file.platform,
          status: file.status,
          reason: file.stagingReason,
        })
      }
      continue
    }
    const targetPath = path.resolve(file.matchedDropFilePath)
    const targetKey = normalizeMatchText(targetPath)
    if (usedTargets.has(targetKey)) {
      skipped.push({
        filePath: file.filePath,
        platform: file.platform,
        status: file.status,
        reason: 'another discovered file already matched this dropbox target',
      })
      continue
    }
    if (!options.overwrite && (await pathExists(targetPath))) {
      skipped.push({
        filePath: file.filePath,
        platform: file.platform,
        status: file.status,
        reason: 'target dropbox file already exists',
      })
      continue
    }
    await fs.mkdir(path.dirname(targetPath), { recursive: true })
    await fs.writeFile(targetPath, await stageFileBuffer(file, targetPath))
    usedTargets.add(targetKey)
    staged.push({
      sourceFilePath: file.filePath,
      dropFilePath: targetPath,
      platform: file.platform,
      taskName: file.matchedTaskName ?? '',
      matchMethod: file.matchMethod ?? '',
    })
  }

  return {
    generatedAt: new Date().toISOString(),
    discovery,
    stagedCount: staged.length,
    skippedCount: skipped.length,
    staged,
    skipped,
  }
}

async function stageFileBuffer(file: MarketDemandLocalExportFile, targetPath: string): Promise<Buffer> {
  const sourceExt = path.extname(file.fileName).toLowerCase()
  const targetExt = path.extname(targetPath).toLowerCase()
  const sourceBuffer = await readFileBuffer(file)
  if (sourceExt === targetExt && (targetExt === '.xlsx' || targetExt === '.json' || targetExt === '.jsonl' || targetExt === '.ndjson')) {
    return sourceBuffer
  }
  if (targetExt === '.csv' || targetExt === '.tsv' || sourceExt !== targetExt) {
    const normalized = await normalizeCollectorExport(file.fileName, sourceBuffer, {
      platform: file.platform,
      sourceName: file.matchedTaskName ?? path.basename(file.fileName, path.extname(file.fileName)),
      rankingSource: 'local discovery',
    })
    return Buffer.from(renderNormalizedCollectorCsv(normalized.rows), 'utf8')
  }
  return sourceBuffer
}

async function readFileBuffer(file: MarketDemandLocalExportFile): Promise<Buffer> {
  if (!file.archivePath || !file.archiveEntryPath) return fs.readFile(file.filePath)
  const directory = await unzipper.Open.file(file.archivePath)
  const entry = directory.files.find((item) => normalizeArchivePath(item.path) === file.archiveEntryPath)
  if (!entry) throw new Error(`archive entry not found: ${file.archiveEntryPath}`)
  return entry.buffer()
}

export function defaultMarketDemandLocalExportRoots(): string[] {
  const workspaceRoot = path.dirname(config.dataDir)
  return [
    path.join(config.dataDir, 'market-demand', 'exports'),
    path.join(config.dataDir, 'market-demand', 'collector-return-inbox'),
    path.join(workspaceRoot, 'inbox'),
    path.join(workspaceRoot, 'downloads'),
    path.join(os.homedir(), 'Downloads'),
    'D:\\Downloads',
    'D:\\ruanjian',
  ]
}

export function renderMarketDemandLocalExportDiscoveryMarkdown(
  summary: MarketDemandLocalExportDiscoverySummary,
): string {
  const platformRows = summary.platforms.map(
    (item) =>
      `| ${item.platform} | ${item.files} | ${item.ready} | ${item.normalizedRows} | ${item.replyRows} |`,
  )
  const fileRows = summary.files
    .filter((file) => TARGET_PLATFORMS.includes(file.platform) && isActionableCandidate(file))
    .slice(0, 80)
    .map(
      (file) =>
        `| ${file.status} | ${file.platform} | ${file.normalizedRows} | ${file.articleUrlRows} | ${file.replyRows} | ${escapeCell(file.filePath)} |`,
    )
  const nextActions =
    summary.ready > 0
      ? [
          'Copy ready files into the matching collection dropbox path, then run closeout import.',
          'Keep files with needs-trace-url in review until articleUrl/postUrl/noteUrl/videoUrl is present.',
        ]
      : [
          'No ready local social comment exports were found in the scanned roots.',
          'Export authorized comments/replies for weibo, xiaohongshu, douyin, and kuaishou, then rerun this discovery.',
        ]
  return [
    '# Local social comment export discovery',
    '',
    `Generated: ${summary.generatedAt}`,
    `Scanned files: ${summary.scannedFiles}`,
    `Candidate exports: ${summary.candidates}`,
    `Ready: ${summary.ready}`,
    `Needs trace URL: ${summary.needsTraceUrl}`,
    `Needs review: ${summary.needsReview}`,
    `Ignored planning/report artifacts: ${summary.ignoredArtifacts}`,
    '',
    '## Roots',
    '',
    '| exists | scanned | candidates | root |',
    '| --- | ---: | ---: | --- |',
    ...summary.roots.map(
      (root) => `| ${root.exists ? 'yes' : 'no'} | ${root.scannedFiles} | ${root.candidateFiles} | ${escapeCell(root.root)} |`,
    ),
    '',
    '## Platforms',
    '',
    '| platform | files | ready | normalized rows | reply rows |',
    '| --- | ---: | ---: | ---: | ---: |',
    ...platformRows,
    '',
    '## Candidate Files',
    '',
    '| status | platform | normalized | trace URLs | replies | file |',
    '| --- | --- | ---: | ---: | ---: | --- |',
    ...(fileRows.length ? fileRows : ['| none | - | 0 | 0 | 0 | - |']),
    '',
    '## Next Actions',
    '',
    ...nextActions.map((item, index) => `${index + 1}. ${item}`),
    '',
  ].join('\n')
}

function normalizeOptions(options: MarketDemandLocalExportDiscoveryOptions): Required<MarketDemandLocalExportDiscoveryOptions> {
  return {
    roots: options.roots?.length ? options.roots : defaultMarketDemandLocalExportRoots(),
    maxDepth: positive(options.maxDepth, 5),
    maxFiles: positive(options.maxFiles, 500),
    maxBytes: positive(options.maxBytes, 80 * 1024 * 1024),
  }
}

async function scanRoot(
  rootInput: string,
  args: Required<MarketDemandLocalExportDiscoveryOptions>,
  output: MarketDemandLocalExportFile[],
): Promise<MarketDemandLocalExportRootScan> {
  const root = path.resolve(rootInput)
  const exists = await pathExists(root)
  const scan: MarketDemandLocalExportRootScan = { root, exists, scannedFiles: 0, candidateFiles: 0 }
  if (!exists) return scan
  try {
    await walk(root, 0, args, output, scan)
  } catch (error) {
    scan.error = error instanceof Error ? error.message : String(error)
  }
  return scan
}

async function walk(
  dir: string,
  depth: number,
  args: Required<MarketDemandLocalExportDiscoveryOptions>,
  output: MarketDemandLocalExportFile[],
  scan: MarketDemandLocalExportRootScan,
) {
  if (depth > args.maxDepth || output.length >= args.maxFiles) return
  const entries = await fs.readdir(dir, { withFileTypes: true })
  for (const entry of entries) {
    if (output.length >= args.maxFiles) return
    const filePath = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      if (IGNORE_DIRS.has(entry.name)) continue
      if (depth < 2 || looksLikeSocialPath(filePath)) await walk(filePath, depth + 1, args, output, scan)
      continue
    }
    if (!entry.isFile()) continue
    const ext = path.extname(entry.name).toLowerCase()
    const stat = await fs.stat(filePath)
    if (stat.size <= 0 || stat.size > args.maxBytes) continue
    if (ARCHIVE_EXTS.has(ext)) {
      const items = await inspectArchive(filePath, stat, args.maxBytes)
      scan.scannedFiles += items.length
      for (const item of items) {
        if (isActionableCandidate(item)) scan.candidateFiles += 1
        output.push(item)
      }
      continue
    }
    if (!IMPORT_EXTS.has(ext)) continue
    scan.scannedFiles += 1
    const item = await inspectFile(filePath, stat)
    if (isActionableCandidate(item)) scan.candidateFiles += 1
    output.push(item)
  }
}

async function inspectFile(
  filePath: string,
  stat: Awaited<ReturnType<typeof fs.stat>>,
): Promise<MarketDemandLocalExportFile> {
  const buffer = await fs.readFile(filePath)
  return inspectBuffer({
    filePath,
    fileName: path.basename(filePath),
    buffer,
    bytes: Number(stat.size),
    modifiedAt: stat.mtime.toISOString(),
  })
}

async function inspectArchive(
  filePath: string,
  stat: Awaited<ReturnType<typeof fs.stat>>,
  maxBytes: number,
): Promise<MarketDemandLocalExportFile[]> {
  const items: MarketDemandLocalExportFile[] = []
  try {
    const directory = await unzipper.Open.file(filePath)
    for (const entry of directory.files) {
      if (entry.type === 'Directory') continue
      const entryPath = normalizeArchivePath(entry.path)
      if (!entryPath) continue
      const entryExt = path.extname(entryPath).toLowerCase()
      if (!ARCHIVE_IMPORT_EXTS.has(entryExt)) continue
      const buffer = await entry.buffer()
      if (buffer.byteLength <= 0 || buffer.byteLength > maxBytes) continue
      items.push(
        await inspectBuffer({
          filePath: `${filePath}::${entryPath}`,
          fileName: archiveBaseName(entryPath),
          buffer,
          bytes: buffer.byteLength,
          modifiedAt: stat.mtime.toISOString(),
          archivePath: filePath,
          archiveEntryPath: entryPath,
        }),
      )
    }
  } catch (error) {
    const fileName = path.basename(filePath)
    const platform = inferPlatform(filePath) ?? 'other'
    items.push({
      filePath,
      fileName,
      platform,
      bytes: Number(stat.size),
      modifiedAt: stat.mtime.toISOString(),
      status: 'failed',
      reasons: ['archive parse failed'],
      rawRows: 0,
      normalizedRows: 0,
      skippedRows: 0,
      articleUrlRows: 0,
      authorRows: 0,
      publishedAtRows: 0,
      replyRows: 0,
      warnings: [],
      sampleContent: [],
      sampleArticleUrls: [],
      matchConfidence: 'none',
      canStage: false,
      stagingReason: 'not matched to a collection dropbox task',
      error: error instanceof Error ? error.message : String(error),
    })
  }
  return items
}

async function inspectBuffer({
  filePath,
  fileName,
  buffer,
  bytes,
  modifiedAt,
  archivePath,
  archiveEntryPath,
}: {
  filePath: string
  fileName: string
  buffer: Buffer
  bytes: number
  modifiedAt: string
  archivePath?: string
  archiveEntryPath?: string
}): Promise<MarketDemandLocalExportFile> {
  const head = buffer.subarray(0, 64 * 1024).toString('utf-8')
  const platform = inferPlatform(`${filePath}\n${head}`) ?? 'other'
  const base = {
    filePath,
    fileName,
    platform,
    bytes,
    modifiedAt,
    rawRows: 0,
    normalizedRows: 0,
    skippedRows: 0,
    articleUrlRows: 0,
    authorRows: 0,
    publishedAtRows: 0,
    replyRows: 0,
    warnings: [] as string[],
    sampleContent: [] as string[],
    sampleArticleUrls: [] as string[],
    matchConfidence: 'none' as const,
    canStage: false,
    stagingReason: 'not matched to a collection dropbox task',
    archivePath,
    archiveEntryPath,
  }
  const artifact = isDerivedArtifact(filePath, fileName)
  const reasons = reasonHints(filePath, head)
  if (artifact) {
    return { ...base, status: 'ignored-artifact', reasons: [...reasons, 'derived planning/report artifact'] }
  }
  if (!reasons.length) {
    return { ...base, status: 'not-comment-export', reasons: ['no platform/comment/header hints'] }
  }
  try {
    const normalized = await normalizeCollectorExport(fileName, buffer, {
      platform,
      sourceName: path.basename(fileName, path.extname(fileName)),
      rankingSource: 'local discovery',
    })
    const articleUrlRows = normalized.rows.filter((row) => row.articleUrl).length
    const authorRows = normalized.rows.filter((row) => row.author).length
    const publishedAtRows = normalized.rows.filter((row) => row.publishedAt).length
    const replyRows = normalized.rows.filter((row) => row.replyTo).length
    const warnings = collectorContentWarnings(normalized.rows)
    const status = statusFor({
      rawRows: normalized.rawRows,
      normalizedRows: normalized.normalizedRows,
      articleUrlRows,
      warnings,
    })
    return {
      ...base,
      status,
      reasons,
      rawRows: normalized.rawRows,
      normalizedRows: normalized.normalizedRows,
      skippedRows: normalized.skippedRows,
      articleUrlRows,
      authorRows,
      publishedAtRows,
      replyRows,
      warnings,
      sampleContent: normalized.rows.slice(0, 3).map((row) => row.content.slice(0, 80)),
      sampleArticleUrls: normalized.rows
        .map((row) => row.articleUrl)
        .filter(Boolean)
        .slice(0, 5),
    }
  } catch (error) {
    return {
      ...base,
      status: 'failed',
      reasons,
      error: error instanceof Error ? error.message : String(error),
    }
  }
}

function statusFor(input: {
  rawRows: number
  normalizedRows: number
  articleUrlRows: number
  warnings: string[]
}): MarketDemandLocalExportDiscoveryStatus {
  if (input.rawRows <= 0) return 'empty'
  if (input.normalizedRows <= 0) return 'unusable'
  if (hasBlockingCollectorContentWarning(input.warnings)) return 'needs-review'
  if (input.articleUrlRows <= 0) return 'needs-trace-url'
  return 'ready'
}

function reasonHints(filePath: string, head: string): string[] {
  const text = `${filePath}\n${head}`
  const reasons: string[] = []
  if (PLATFORM_ALIASES.some(([pattern]) => pattern.test(text))) reasons.push('platform hint')
  if (COMMENT_HINTS.some((pattern) => pattern.test(text))) reasons.push('comment/reply hint')
  if (TRACE_HINTS.some((pattern) => pattern.test(text))) reasons.push('trace-url hint')
  return reasons
}

function isDerivedArtifact(filePath: string, fileName: string): boolean {
  if (ARTIFACT_PATTERNS.some((pattern) => pattern.test(filePath))) return true

  const normalizedName = fileName.trim().toLowerCase()
  if (ARTIFACT_FILE_NAMES.has(normalizedName)) return true
  if (/-keywords\.txt$/i.test(normalizedName)) return true

  const dispatchRoot = path.join(config.dataDir, 'market-demand', 'dispatch')
  if (isInsidePath(filePath, dispatchRoot) && !pathSegments(filePath).includes('returns')) return true

  const reportRoot = path.join(config.dataDir, 'market-demand', 'reports')
  if (isInsidePath(filePath, reportRoot)) return true

  return false
}

function isInsidePath(filePath: string, directory: string): boolean {
  const relative = path.relative(path.resolve(directory), path.resolve(filePath))
  return Boolean(relative) && !relative.startsWith('..') && !path.isAbsolute(relative)
}

function pathSegments(filePath: string): string[] {
  return path
    .normalize(filePath)
    .split(path.sep)
    .map((part) => part.toLowerCase())
}

function looksLikeSocialPath(value: string): boolean {
  return PLATFORM_ALIASES.some(([pattern]) => pattern.test(value)) || COMMENT_HINTS.some((pattern) => pattern.test(value))
}

function inferPlatform(value: string): MarketPlatform | undefined {
  for (const [pattern, platform] of PLATFORM_ALIASES) {
    if (pattern.test(value)) return platform
  }
  return undefined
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

function summarizePlatforms(files: MarketDemandLocalExportFile[]): MarketDemandLocalExportDiscoverySummary['platforms'] {
  return TARGET_PLATFORMS.map((platform) => {
    const rows = files.filter((file) => file.platform === platform && isActionableCandidate(file))
    return {
      platform,
      files: rows.length,
      ready: rows.filter((file) => file.status === 'ready').length,
      normalizedRows: rows.reduce((sum, file) => sum + file.normalizedRows, 0),
      replyRows: rows.reduce((sum, file) => sum + file.replyRows, 0),
    }
  })
}

function isActionableCandidate(file: MarketDemandLocalExportFile): boolean {
  return ACTIONABLE_DISCOVERY_STATUSES.has(file.status)
}

function applyTaskMatches(
  files: MarketDemandLocalExportFile[],
  tasks: MarketDemandDropboxTask[],
): MarketDemandLocalExportFile[] {
  return files.map((file) => {
    const match = matchTask(file, tasks)
    const canStage =
      file.status === 'ready' &&
      match?.confidence === 'high' &&
      Boolean(match.task.dropFilePath)
    return {
      ...file,
      matchedDropFilePath: match?.task.dropFilePath,
      matchedTaskName: match?.task.name,
      matchedRecommendedFileName: match?.task.recommendedFileName,
      matchMethod: match?.method,
      matchConfidence: match?.confidence ?? 'none',
      canStage,
      stagingReason: canStage
        ? 'ready and high-confidence dropbox match'
        : stageBlockReason(file, match),
    }
  })
}

function matchTask(
  file: MarketDemandLocalExportFile,
  tasks: MarketDemandDropboxTask[],
): { task: MarketDemandDropboxTask; method: string; confidence: 'high' | 'medium' } | undefined {
  const platformTasks = tasks.filter((task) => task.platform === file.platform)
  const fileName = path.basename(file.filePath)
  const normalizedFile = normalizeMatchText(`${fileName} ${file.filePath}`)
  for (const task of platformTasks) {
    if (fileName === task.recommendedFileName) {
      return { task, method: 'recommendedFileName', confidence: 'high' }
    }
    if (task.sourceId && normalizedFile.includes(normalizeMatchText(task.sourceId))) {
      return { task, method: 'sourceId', confidence: 'high' }
    }
    if (task.sourceId && normalizedFile.includes(normalizeMatchText(task.sourceId.slice(0, 8)))) {
      return { task, method: 'sourceIdPrefix', confidence: 'high' }
    }
  }
  for (const task of platformTasks) {
    const taskUrl = normalizeUrl(task.url)
    if (taskUrl && file.sampleArticleUrls.some((url) => normalizeUrl(url) === taskUrl)) {
      return { task, method: 'articleUrl', confidence: 'high' }
    }
  }
  for (const task of platformTasks) {
    const taskName = normalizeMatchText(task.name)
    if (taskName.length >= 6 && normalizedFile.includes(taskName)) {
      return { task, method: 'taskNameInFileName', confidence: 'medium' }
    }
  }
  return undefined
}

function stageBlockReason(
  file: MarketDemandLocalExportFile,
  match: { confidence: 'high' | 'medium' } | undefined,
): string {
  if (file.status !== 'ready') return `status is ${file.status}`
  if (!match) return 'no matching dropbox task'
  if (match.confidence !== 'high') return `match confidence is ${match.confidence}`
  return 'not stageable'
}

function targetFiles(files: MarketDemandLocalExportFile[]): MarketDemandLocalExportFile[] {
  return files.filter((file) => TARGET_PLATFORMS.includes(file.platform))
}

function normalizeMatchText(value: string): string {
  return value.toLowerCase().replace(/[%#\s\-_()[\]{}'"，,。.:：/\\]+/g, '')
}

function normalizeUrl(value: string): string {
  if (!value) return ''
  try {
    const url = new URL(value)
    url.hash = ''
    return url.toString().replace(/\/$/, '')
  } catch {
    return value.trim().replace(/\/$/, '')
  }
}

function positive(value: number | undefined, fallback: number): number {
  return Number.isFinite(value) && Number(value) > 0 ? Number(value) : fallback
}

async function pathExists(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath)
    return true
  } catch {
    return false
  }
}

function escapeCell(value: string): string {
  return value.replaceAll('|', '\\|')
}
