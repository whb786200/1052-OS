import path from 'node:path'
import {
  getMarketDemandDropboxStatus,
  type MarketDemandDropboxTask,
  type MarketDemandDropboxStatus,
} from './market-demand.dropbox.js'
import {
  collectorContentWarnings,
  hasBlockingCollectorContentWarning,
  normalizeCollectorExport,
  parseCollectorExportRowsAsync,
  type NormalizedCollectorRow,
} from './market-demand.normalize.js'
import type { MarketPlatform } from './market-demand.types.js'

export type MarketDemandBulkTemplateAuditStatus =
  | 'empty-template'
  | 'ready'
  | 'needs-review'
  | 'unroutable'

export type MarketDemandBulkTemplateAuditFile = {
  dropFilePath: string
  recommendedFileName: string
  platform: MarketPlatform
  sourceName: string
  rawRows: number
  normalizedRows: number
  skippedRows: number
  articleUrlRows: number
  authorRows: number
  publishedAtRows: number
  replyRows: number
  slotIds: string[]
  radarSources: string[]
  articleUrls: string[]
  projectedStatus: 'ready' | 'needs-review'
  warnings: string[]
}

export type MarketDemandBulkTemplateAudit = {
  generatedAt: string
  fileName: string
  status: MarketDemandBulkTemplateAuditStatus
  rawRows: number
  contentRows: number
  skippedBlankRows: number
  missingDropFilePathRows: number
  unregisteredPaths: string[]
  summary: {
    routedFiles: number
    readyFiles: number
    needsReviewFiles: number
    routedRows: number
    uniqueSlots: number
    platforms: Array<{ platform: MarketPlatform; rows: number }>
  }
  files: MarketDemandBulkTemplateAuditFile[]
  nextActions: string[]
}

export async function auditMarketDemandBulkTemplateBuffer(
  fileName: string,
  buffer: Buffer,
): Promise<MarketDemandBulkTemplateAudit> {
  const [dropbox, rows] = await Promise.all([
    getMarketDemandDropboxStatus(),
    parseCollectorExportRowsAsync(fileName, buffer),
  ])
  return auditMarketDemandBulkTemplateRows(fileName, rows, dropbox)
}

export async function auditMarketDemandBulkTemplateRows(
  fileName: string,
  rows: Record<string, string>[],
  dropbox: MarketDemandDropboxStatus,
): Promise<MarketDemandBulkTemplateAudit> {
  const tasksByPath = new Map(dropbox.tasks.map((task) => [normalizeLocalPath(task.dropFilePath), task]))
  const grouped = new Map<string, Record<string, string>[]>()
  const unregisteredPaths = new Set<string>()
  let skippedBlankRows = 0
  let missingDropFilePathRows = 0

  for (const row of rows) {
    if (!rowContent(row)) {
      skippedBlankRows += 1
      continue
    }
    const dropFilePath = fieldValue(row, ['dropFilePath', 'drop_file_path', '投递路径'])
    if (!dropFilePath) {
      missingDropFilePathRows += 1
      continue
    }
    const task = tasksByPath.get(normalizeLocalPath(dropFilePath))
    if (!task) {
      unregisteredPaths.add(dropFilePath)
      continue
    }
    const taskRows = grouped.get(task.dropFilePath) ?? []
    taskRows.push(row)
    grouped.set(task.dropFilePath, taskRows)
  }

  const files = await buildAuditFiles(grouped, tasksByPath)
  const contentRows = rows.length - skippedBlankRows
  const status = auditStatus({
    contentRows,
    files,
    missingDropFilePathRows,
    unregisteredPaths: unregisteredPaths.size,
  })
  return {
    generatedAt: new Date().toISOString(),
    fileName,
    status,
    rawRows: rows.length,
    contentRows,
    skippedBlankRows,
    missingDropFilePathRows,
    unregisteredPaths: [...unregisteredPaths],
    summary: {
      routedFiles: files.length,
      readyFiles: files.filter((file) => file.projectedStatus === 'ready').length,
      needsReviewFiles: files.filter((file) => file.projectedStatus === 'needs-review').length,
      routedRows: files.reduce((total, file) => total + file.rawRows, 0),
      uniqueSlots: new Set(files.flatMap((file) => file.slotIds)).size,
      platforms: countPlatforms(files),
    },
    files,
    nextActions: nextActions(status, files, missingDropFilePathRows, unregisteredPaths.size),
  }
}

export function renderMarketDemandBulkTemplateAuditMarkdown(
  audit: MarketDemandBulkTemplateAudit,
): string {
  return [
    '# 回填评论模板离线审计',
    '',
    `生成时间：${audit.generatedAt}`,
    `文件：${audit.fileName}`,
    `状态：${audit.status}`,
    '',
    '## 总览',
    '',
    `- 原始行：${audit.rawRows}`,
    `- 有内容行：${audit.contentRows}`,
    `- 空白模板行：${audit.skippedBlankRows}`,
    `- 缺投递路径行：${audit.missingDropFilePathRows}`,
    `- 未登记投递路径：${audit.unregisteredPaths.length}`,
    `- 可路由文件：${audit.summary.routedFiles}`,
    `- ready / 需复核：${audit.summary.readyFiles} / ${audit.summary.needsReviewFiles}`,
    `- 覆盖 slotId：${audit.summary.uniqueSlots}`,
    `- 平台：${audit.summary.platforms.map((item) => `${item.platform}=${item.rows}`).join('，') || '暂无'}`,
    '',
    '## 文件预检',
    '',
    '| 状态 | 平台 | 文件 | 行数 | 有效 | 链接 | 作者 | 时间 | 回复 | slotId | 警告 |',
    '| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- |',
    ...audit.files.map((file) =>
      [
        file.projectedStatus,
        file.platform,
        escapeMarkdownCell(file.recommendedFileName || path.basename(file.dropFilePath)),
        file.rawRows,
        file.normalizedRows,
        file.articleUrlRows,
        file.authorRows,
        file.publishedAtRows,
        file.replyRows,
        escapeMarkdownCell(file.slotIds.slice(0, 3).join(' / ')),
        escapeMarkdownCell(file.warnings.join('；')),
      ].join(' | '),
    ).map((row) => `| ${row} |`),
    '',
    '## 下一步',
    '',
    ...audit.nextActions.map((item) => `- ${item}`),
    '',
  ].join('\n')
}

async function buildAuditFiles(
  grouped: Map<string, Record<string, string>[]>,
  tasksByPath: Map<string, MarketDemandDropboxTask>,
): Promise<MarketDemandBulkTemplateAuditFile[]> {
  const files = []
  for (const [dropFilePath, rows] of grouped.entries()) {
    const task = tasksByPath.get(normalizeLocalPath(dropFilePath))
    if (!task) continue
    const normalized = await normalizeCollectorExport(
      path.basename(task.dropFilePath),
      Buffer.from(renderRawRowsCsv(rows), 'utf-8'),
      {
        platform: task.platform,
        sourceName: task.name,
        sourceUrl: task.url,
        rankingSource: task.rankingSource,
        rank: task.rank,
        heatScore: task.heatScore,
      },
    )
    const quality = previewQuality(normalized.rows)
    const warnings = [...quality.warnings]
    if (normalized.rawRows === 0) warnings.push('empty routed export')
    if (normalized.rawRows > 0 && normalized.normalizedRows === 0) warnings.push('no usable comment content')
    const projectedStatus =
      normalized.rawRows > 0 &&
      normalized.normalizedRows > 0 &&
      quality.articleUrlRows > 0 &&
      !hasBlockingCollectorContentWarning(warnings)
        ? 'ready'
        : 'needs-review'
    files.push({
      dropFilePath: path.resolve(task.dropFilePath),
      recommendedFileName: task.recommendedFileName,
      platform: task.platform,
      sourceName: task.name,
      rawRows: normalized.rawRows,
      normalizedRows: normalized.normalizedRows,
      skippedRows: normalized.skippedRows,
      articleUrlRows: quality.articleUrlRows,
      authorRows: quality.authorRows,
      publishedAtRows: quality.publishedAtRows,
      replyRows: quality.replyRows,
      slotIds: uniqueFieldValues(rows, ['slotId', 'slot_id', '触点槽位']),
      radarSources: uniqueFieldValues(rows, ['radarSourceName', 'radar_source_name', '雷达源']),
      articleUrls: uniqueFieldValues(rows, ['articleUrl', 'article_url', 'url', 'link', '原文链接']),
      projectedStatus,
      warnings,
    } satisfies MarketDemandBulkTemplateAuditFile)
  }
  return files.sort((a, b) => a.projectedStatus.localeCompare(b.projectedStatus) || a.sourceName.localeCompare(b.sourceName, 'zh-CN'))
}

function previewQuality(rows: NormalizedCollectorRow[]): {
  articleUrlRows: number
  authorRows: number
  publishedAtRows: number
  replyRows: number
  warnings: string[]
} {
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

function auditStatus(input: {
  contentRows: number
  files: MarketDemandBulkTemplateAuditFile[]
  missingDropFilePathRows: number
  unregisteredPaths: number
}): MarketDemandBulkTemplateAuditStatus {
  if (input.contentRows === 0) return 'empty-template'
  if (input.missingDropFilePathRows > 0 || input.unregisteredPaths > 0) return 'unroutable'
  if (!input.files.length || input.files.some((file) => file.projectedStatus === 'needs-review')) return 'needs-review'
  return 'ready'
}

function nextActions(
  status: MarketDemandBulkTemplateAuditStatus,
  files: MarketDemandBulkTemplateAuditFile[],
  missingDropFilePathRows: number,
  unregisteredPathCount: number,
): string[] {
  if (status === 'empty-template') {
    return ['模板尚未回填真实 content；采集员需要先填写 articleUrl、author、content、replyTo、publishedAt。']
  }
  const actions = []
  if (missingDropFilePathRows > 0) actions.push(`有 ${missingDropFilePathRows} 行缺 dropFilePath，请使用系统生成模板，不要手工删除路由列。`)
  if (unregisteredPathCount > 0) actions.push(`有 ${unregisteredPathCount} 个未登记投递路径，请核对是否来自当前投递箱。`)
  const reviewFiles = files.filter((file) => file.projectedStatus === 'needs-review')
  if (reviewFiles.length) actions.push(`有 ${reviewFiles.length} 个目标文件需复核，优先补 articleUrl、author、publishedAt、replyTo。`)
  if (status === 'ready') actions.push('所有目标文件预检为 ready，可以通过系统“回传总模板”写入投递箱。')
  if (!actions.length) actions.push('继续补齐真实评论/回复后重新审计。')
  return actions
}

function countPlatforms(files: MarketDemandBulkTemplateAuditFile[]): Array<{ platform: MarketPlatform; rows: number }> {
  const counts = new Map<MarketPlatform, number>()
  for (const file of files) counts.set(file.platform, (counts.get(file.platform) ?? 0) + file.rawRows)
  return [...counts.entries()]
    .map(([platform, rows]) => ({ platform, rows }))
    .sort((a, b) => b.rows - a.rows || a.platform.localeCompare(b.platform))
}

function rowContent(row: Record<string, string>): string {
  return fieldValue(row, [
    'content',
    'contentText',
    'content_text',
    'commentContent',
    'comment_content',
    'commentText',
    'comment_text',
    'replyContent',
    'reply_content',
    'replyText',
    'reply_text',
    'text',
    'textRaw',
    'text_raw',
    'message',
    'body',
    '评论内容',
    '回复内容',
    '内容',
    '正文',
  ])
}

function fieldValue(row: Record<string, string>, aliases: string[]): string {
  const entries = Object.entries(row).map(([key, value]) => ({
    key: normalizeFieldKey(key),
    value: typeof value === 'string' ? value.trim() : '',
  }))
  const normalized = new Map(entries.map((entry) => [entry.key, entry.value]))
  for (const alias of aliases) {
    const value = normalized.get(normalizeFieldKey(alias))
    if (value) return value
  }
  return ''
}

function uniqueFieldValues(rows: Record<string, string>[], aliases: string[], limit = 6): string[] {
  const values: string[] = []
  const seen = new Set<string>()
  for (const row of rows) {
    const value = fieldValue(row, aliases)
    if (!value || seen.has(value)) continue
    values.push(value)
    seen.add(value)
    if (values.length >= limit) break
  }
  return values
}

function renderRawRowsCsv(rows: Record<string, string>[]): string {
  const preferredHeaders = [
    'platform',
    'sourceName',
    'rankingSource',
    'rank',
    'heatScore',
    'publishedAt',
    'articleTitle',
    'articleUrl',
    'author',
    'content',
    'replyTo',
  ]
  const headers = [
    ...preferredHeaders,
    ...[...new Set(rows.flatMap((row) => Object.keys(row)))].filter((header) => !preferredHeaders.includes(header)),
  ]
  return `\uFEFF${[
    headers.join(','),
    ...rows.map((row) => headers.map((header) => csvCell(row[header])).join(',')),
  ].join('\n')}\n`
}

function csvCell(value: unknown): string {
  const text = String(value ?? '')
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

function normalizeLocalPath(value: string): string {
  return path.resolve(value).toLowerCase()
}

function normalizeFieldKey(value: string): string {
  return value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')
}

function escapeMarkdownCell(value: string): string {
  return value.replace(/\|/g, '\\|').replace(/\n/g, ' ')
}
