import fs from 'node:fs/promises'
import path from 'node:path'
import { config } from '../../config.js'
import {
  collectorContentWarnings,
  hasBlockingCollectorContentWarning,
  normalizeCollectorExport,
  type NormalizedCollectorRow,
} from './market-demand.normalize.js'
import {
  fileSignature,
  getMarketDemandDropboxImportLedger,
  type MarketDemandDropboxImportLedgerEntry,
} from './market-demand.dropbox-ledger.js'
import {
  findMarketDemandTouchpointReplacementForTask,
  getMarketDemandTouchpointReplacementStore,
} from './market-demand.touchpoint-replacements.js'
import type { MarketPlatform } from './market-demand.types.js'

export type MarketDemandDropboxTaskStatus = 'missing' | 'present' | 'ready' | 'needs-review' | 'imported'

export type MarketDemandDropboxTask = {
  platform: MarketPlatform
  label: string
  sourceId?: string
  name: string
  url: string
  rankingSource: string
  rank: string
  heatScore: string
  recommendedFileName: string
  dropFolder: string
  dropFilePath: string
  normalizedOutputPath?: string
  targetCommentRows: number
  targetReplyRows: number
  exists: boolean
  status: MarketDemandDropboxTaskStatus
  latestPipelineStatus?: string
  fileSignature?: string
  fileSize?: number
  importedAt?: string
  importedBatchId?: string
  importedAcceptedCount?: number
  importedSkippedCount?: number
  rawRows: number
  normalizedRows: number
  skippedRows: number
  articleUrlRows: number
  authorRows: number
  publishedAtRows: number
  replyRows: number
  precheckError?: string
  warnings: string[]
  touchpointReplacement?: {
    replacementTitle: string
    replacementUrl: string
    replacementRank: string
    replacementHeatScore: string
    importedAt: string
  }
}

export type MarketDemandDropboxPlatformSummary = {
  platform: MarketPlatform
  label: string
  tasks: number
  filesPresent: number
  ready: number
  missing: number
  targetCommentRows: number
  targetReplyRows: number
}

export type MarketDemandDropboxStatus = {
  generatedAt: string
  manifestFile?: string
  manifestGeneratedAt?: string
  pipelineFile?: string
  summary: {
    tasks: number
    filesPresent: number
    ready: number
    imported: number
    needsReview: number
    missing: number
    targetCommentRows: number
    targetReplyRows: number
  }
  platforms: MarketDemandDropboxPlatformSummary[]
  tasks: MarketDemandDropboxTask[]
}

export function renderMarketDemandDropboxTaskTemplateCsv(task: MarketDemandDropboxTask): string {
  return renderTemplateRows([task], false)
}

export function renderMarketDemandDropboxBulkTemplateCsv(tasks: MarketDemandDropboxTask[]): string {
  return renderTemplateRows(tasks, true)
}

function renderTemplateRows(tasks: MarketDemandDropboxTask[], includeRoutingFields: boolean): string {
  const headers = [
    ...(includeRoutingFields
      ? [
          'recommendedFileName',
          'dropFilePath',
          'targetCommentRows',
          'targetReplyRows',
        ]
      : []),
    'platform',
    'sourceName',
    'rankingSource',
    'rank',
    'heatScore',
    'rowType',
    'currentStatus',
    'collectionHint',
    'acceptanceGate',
    'publishedAt',
    'articleTitle',
    'articleUrl',
    'author',
    'content',
    'replyTo',
  ]
  const rows = tasks.flatMap((task) => [
    templateRow(task, includeRoutingFields, 'comment'),
    templateRow(task, includeRoutingFields, 'reply'),
  ])
  return `\uFEFF${[
    headers.join(','),
    ...rows.map((row) => headers.map((header) => csvCell(row[header])).join(',')),
  ].join('\n')}\n`
}

function templateRow(
  task: MarketDemandDropboxTask,
  includeRoutingFields: boolean,
  rowType: 'comment' | 'reply',
): Record<string, string | number> {
  return {
    ...(includeRoutingFields
      ? {
          recommendedFileName: task.recommendedFileName,
          dropFilePath: task.dropFilePath,
          targetCommentRows: task.targetCommentRows,
          targetReplyRows: task.targetReplyRows,
        }
      : {}),
    platform: task.platform,
    sourceName: task.name,
    rankingSource: task.rankingSource,
    rank: task.rank,
    heatScore: task.heatScore,
    rowType,
    currentStatus: task.status,
    collectionHint:
      rowType === 'reply'
        ? '填真实二级回复；replyTo 填被回复用户、评论ID或原评论摘要'
        : '填真实一级评论；不要填写示例文案、榜单标题或采集失败页',
    acceptanceGate:
      'content 为真实评论/回复；articleUrl 可追溯；author 与 publishedAt 尽量保留；不得包含验证码/登录/错误页',
    publishedAt: '',
    articleTitle: task.name,
    articleUrl: task.url,
    author: '',
    content: '',
    replyTo: '',
  }
}

type ManifestFile = {
  generatedAt?: string
  rows?: ManifestRow[]
}

type ManifestRow = {
  platform: MarketPlatform
  sourceId?: string
  name?: string
  url?: string
  rankingSource?: string
  rank?: string
  heatScore?: string
  recommendedFileName?: string
  dropFolder?: string
  dropFilePath?: string
  normalizedOutputPath?: string
  targetCommentRows?: number | string
  targetReplyRows?: number | string
}

type PipelineFile = {
  items?: PipelineItem[]
}

type PipelineItem = {
  platform: MarketPlatform
  dropFilePath: string
  status: string
  rawRows?: number
  normalizedRows?: number
  skippedRows?: number
  articleUrlRows?: number
  authorRows?: number
  publishedAtRows?: number
  replyRows?: number
  warnings?: string[]
  error?: string
}

const COLLECTION_DROPBOX_ROOT = path.join(config.dataDir, 'market-demand', 'exports', 'collection-dropbox')
const REPORT_DIR = path.join(config.dataDir, 'market-demand', 'reports')

const PLATFORM_LABELS: Record<MarketPlatform, string> = {
  wechat: '公众号',
  xiaohongshu: '小红书',
  douyin: '抖音',
  kuaishou: '快手',
  bilibili: 'B站',
  weibo: '微博',
  zhihu: '知乎',
  v2ex: 'V2EX',
  stackexchange: 'Stack Exchange',
  other: '其他',
}

const TARGET_PLATFORMS: MarketPlatform[] = ['weibo', 'xiaohongshu', 'douyin', 'kuaishou']

export async function getMarketDemandDropboxStatus(): Promise<MarketDemandDropboxStatus> {
  const [manifest, pipeline, importLedger, replacements] = await Promise.all([
    readLatestManifest(),
    readLatestPipeline(),
    getMarketDemandDropboxImportLedger(),
    getMarketDemandTouchpointReplacementStore(),
  ])
  const pipelineItems = new Map(
    (pipeline?.items ?? []).map((item) => [normalizePath(item.dropFilePath), item]),
  )
  const tasks = await Promise.all(
    (manifest?.rows ?? []).map(async (row) => {
      const baseDropFilePath = path.resolve(clean(row.dropFilePath))
      const baseRecommendedFileName = clean(row.recommendedFileName) || path.basename(baseDropFilePath)
      const replacement = findMarketDemandTouchpointReplacementForTask(replacements, {
        platform: row.platform,
        name: clean(row.name),
        recommendedFileName: baseRecommendedFileName,
        dropFilePath: baseDropFilePath,
      })
      const dropFilePath = path.resolve(clean(replacement?.dropFilePath) || baseDropFilePath)
      const recommendedFileName = clean(replacement?.recommendedFileName) || baseRecommendedFileName
      const pipelineItem = pipelineItems.get(normalizePath(dropFilePath))
      const exists = await pathExists(dropFilePath)
      const latestPipelineStatus = pipelineItem?.status
      const precheck = exists
        ? await precheckDropFile(row, dropFilePath, pipelineItem)
        : pipelineQuality(pipelineItem)
      const imported = exists
        ? findImportedFile(importLedger.byPath.get(normalizePath(dropFilePath)), precheck.fileSignature)
        : undefined
      const status = exists ? (imported ? 'imported' : precheck.status) : 'missing'
      const warnings =
        imported || !precheck.fileSignature || !importLedger.byPath.has(normalizePath(dropFilePath))
          ? precheck.warnings
          : [...precheck.warnings, 'file changed after last import']
      return {
        platform: row.platform,
        label: PLATFORM_LABELS[row.platform] ?? row.platform,
        sourceId: clean(row.sourceId) || undefined,
        name: replacement?.replacementTitle || clean(row.name),
        url: replacement?.replacementUrl || clean(row.url),
        rankingSource: clean(row.rankingSource),
        rank: replacement?.replacementRank || clean(row.rank),
        heatScore: replacement?.replacementHeatScore || clean(row.heatScore),
        recommendedFileName,
        dropFolder: clean(replacement?.dropFilePath) ? path.dirname(dropFilePath) : clean(row.dropFolder) || path.dirname(dropFilePath),
        dropFilePath,
        normalizedOutputPath: clean(row.normalizedOutputPath) || undefined,
        targetCommentRows: numberValue(row.targetCommentRows),
        targetReplyRows: numberValue(row.targetReplyRows),
        exists,
        status,
        latestPipelineStatus,
        fileSignature: precheck.fileSignature,
        fileSize: precheck.fileSize,
        importedAt: imported?.importedAt,
        importedBatchId: imported?.batchId,
        importedAcceptedCount: imported?.acceptedCount,
        importedSkippedCount: imported?.skippedCount,
        rawRows: precheck.rawRows,
        normalizedRows: precheck.normalizedRows,
        skippedRows: precheck.skippedRows,
        articleUrlRows: precheck.articleUrlRows,
        authorRows: precheck.authorRows,
        publishedAtRows: precheck.publishedAtRows,
        replyRows: precheck.replyRows,
        precheckError: precheck.precheckError,
        warnings,
        touchpointReplacement: replacement
          ? {
              replacementTitle: replacement.replacementTitle,
              replacementUrl: replacement.replacementUrl,
              replacementRank: replacement.replacementRank,
              replacementHeatScore: replacement.replacementHeatScore,
              importedAt: replacement.importedAt,
            }
          : undefined,
      }
    }),
  )
  const platforms = buildPlatformSummaries(tasks)
  return {
    generatedAt: new Date().toISOString(),
    manifestFile: manifest?.file,
    manifestGeneratedAt: manifest?.generatedAt,
    pipelineFile: pipeline?.file,
    summary: {
      tasks: tasks.length,
      filesPresent: tasks.filter((task) => task.exists).length,
      ready: tasks.filter((task) => task.status === 'ready').length,
      imported: tasks.filter((task) => task.status === 'imported').length,
      needsReview: tasks.filter((task) => task.status === 'needs-review').length,
      missing: tasks.filter((task) => task.status === 'missing').length,
      targetCommentRows: tasks.reduce((sum, task) => sum + task.targetCommentRows, 0),
      targetReplyRows: tasks.reduce((sum, task) => sum + task.targetReplyRows, 0),
    },
    platforms,
    tasks: tasks.sort(compareTasks),
  }
}

async function readLatestManifest(): Promise<(ManifestFile & { file: string }) | undefined> {
  try {
    const dayFolders = (await fs.readdir(COLLECTION_DROPBOX_ROOT, { withFileTypes: true }))
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort()
      .reverse()
    for (const folder of dayFolders) {
      const filePath = path.join(COLLECTION_DROPBOX_ROOT, folder, 'collection-dropbox-manifest.json')
      if (!(await pathExists(filePath))) continue
      const parsed = JSON.parse(await fs.readFile(filePath, 'utf-8')) as ManifestFile
      return { ...parsed, file: filePath }
    }
  } catch {
    return undefined
  }
  return undefined
}

async function readLatestPipeline(): Promise<(PipelineFile & { file: string }) | undefined> {
  const filePath = await latestFile(REPORT_DIR, /^authorized-collector-pipeline-\d+\.json$/)
  if (!filePath) return undefined
  try {
    const parsed = JSON.parse(await fs.readFile(filePath, 'utf-8')) as PipelineFile
    return { ...parsed, file: filePath }
  } catch {
    return undefined
  }
}

function buildPlatformSummaries(tasks: MarketDemandDropboxTask[]): MarketDemandDropboxPlatformSummary[] {
  return TARGET_PLATFORMS.map((platform) => {
    const rows = tasks.filter((task) => task.platform === platform)
    return {
      platform,
      label: PLATFORM_LABELS[platform],
      tasks: rows.length,
      filesPresent: rows.filter((task) => task.exists).length,
      ready: rows.filter((task) => task.status === 'ready').length,
      missing: rows.filter((task) => task.status === 'missing').length,
      targetCommentRows: rows.reduce((sum, task) => sum + task.targetCommentRows, 0),
      targetReplyRows: rows.reduce((sum, task) => sum + task.targetReplyRows, 0),
    }
  })
}

async function latestFile(folder: string, pattern: RegExp): Promise<string | undefined> {
  try {
    const entries = await fs.readdir(folder, { withFileTypes: true })
    const files = await Promise.all(
      entries
        .filter((entry) => entry.isFile() && pattern.test(entry.name))
        .map(async (entry) => {
          const filePath = path.join(folder, entry.name)
          const stat = await fs.stat(filePath)
          return { filePath, mtimeMs: stat.mtimeMs }
        }),
    )
    return files.sort((a, b) => b.mtimeMs - a.mtimeMs)[0]?.filePath
  } catch {
    return undefined
  }
}

function compareTasks(a: MarketDemandDropboxTask, b: MarketDemandDropboxTask): number {
  if (a.status !== b.status) return statusRank(a.status) - statusRank(b.status)
  const platformDiff = TARGET_PLATFORMS.indexOf(a.platform) - TARGET_PLATFORMS.indexOf(b.platform)
  if (platformDiff !== 0) return platformDiff
  const rankDiff = numberValue(a.rank) - numberValue(b.rank)
  if (rankDiff !== 0) return rankDiff
  return a.name.localeCompare(b.name, 'zh-CN')
}

function statusRank(status: MarketDemandDropboxTaskStatus): number {
  if (status === 'present' || status === 'needs-review') return 0
  if (status === 'ready') return 1
  if (status === 'imported') return 2
  return 3
}

type DropboxPrecheck = Pick<
  MarketDemandDropboxTask,
  | 'rawRows'
  | 'normalizedRows'
  | 'skippedRows'
  | 'articleUrlRows'
  | 'authorRows'
  | 'publishedAtRows'
  | 'replyRows'
  | 'warnings'
> & {
  status: MarketDemandDropboxTaskStatus
  precheckError?: string
  fileSignature?: string
  fileSize?: number
}

async function precheckDropFile(
  row: ManifestRow,
  dropFilePath: string,
  pipelineItem: PipelineItem | undefined,
): Promise<DropboxPrecheck> {
  try {
    const buffer = await fs.readFile(dropFilePath)
    const signature = fileSignature(buffer)
    const normalized = await normalizeCollectorExport(
      path.basename(dropFilePath),
      buffer,
      {
        platform: row.platform,
        sourceName: clean(row.name),
        sourceUrl: clean(row.url),
        rankingSource: clean(row.rankingSource),
        rank: clean(row.rank),
        heatScore: clean(row.heatScore),
      },
    )
    const metrics = quality(normalized.rows)
    const warnings = [...metrics.warnings]
    if (normalized.rawRows === 0) warnings.push('empty export file')
    if (normalized.rawRows > 0 && normalized.normalizedRows === 0) warnings.push('no usable comment content')
    const requiresReplies = numberValue(row.targetReplyRows) > 0
    if (requiresReplies && normalized.normalizedRows > 0 && metrics.replyRows === 0) {
      warnings.push('missing reply relationship for task target')
    }
    const blockedByContent = hasBlockingCollectorContentWarning(warnings)
    return {
      rawRows: normalized.rawRows,
      normalizedRows: normalized.normalizedRows,
      skippedRows: normalized.skippedRows,
      ...metrics,
      warnings,
      status:
        normalized.rawRows > 0 &&
        normalized.normalizedRows > 0 &&
        metrics.articleUrlRows > 0 &&
        (!requiresReplies || metrics.replyRows > 0) &&
        !blockedByContent
          ? 'ready'
          : 'needs-review',
      fileSignature: signature.sha256,
      fileSize: signature.size,
    }
  } catch (error) {
    const fallback = pipelineQuality(pipelineItem)
    const message = error instanceof Error ? error.message : String(error)
    return {
      ...fallback,
      status: 'needs-review',
      precheckError: message,
      warnings: [...fallback.warnings, `precheck failed: ${message}`],
    }
  }
}

function pipelineQuality(pipelineItem: PipelineItem | undefined): DropboxPrecheck {
  return {
    status: pipelineItem?.status === 'ready' || pipelineItem?.status === 'imported' ? 'ready' : 'present',
    rawRows: Number(pipelineItem?.rawRows ?? 0),
    normalizedRows: Number(pipelineItem?.normalizedRows ?? 0),
    skippedRows: Number(pipelineItem?.skippedRows ?? 0),
    articleUrlRows: Number(pipelineItem?.articleUrlRows ?? 0),
    authorRows: Number(pipelineItem?.authorRows ?? 0),
    publishedAtRows: Number(pipelineItem?.publishedAtRows ?? 0),
    replyRows: Number(pipelineItem?.replyRows ?? 0),
    precheckError: pipelineItem?.error,
    warnings: Array.isArray(pipelineItem?.warnings) ? pipelineItem.warnings : [],
  }
}

function findImportedFile(
  entries: MarketDemandDropboxImportLedgerEntry[] | undefined,
  signature: string | undefined,
): MarketDemandDropboxImportLedgerEntry | undefined {
  if (!entries?.length || !signature) return undefined
  return entries.find((entry) => entry.fileSignature === signature)
}

function quality(rows: NormalizedCollectorRow[]): Pick<
  MarketDemandDropboxTask,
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
  result.warnings.push(...collectorContentWarnings(rows))
  return result
}

function normalizePath(value: string): string {
  return path.resolve(value).toLowerCase()
}

function numberValue(value: unknown): number {
  const parsed = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN
  return Number.isFinite(parsed) ? parsed : 0
}

function clean(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

function csvCell(value: unknown): string {
  const text = String(value ?? '')
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

async function pathExists(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath)
    return true
  } catch {
    return false
  }
}
