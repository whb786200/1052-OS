import fs from 'node:fs/promises'
import path from 'node:path'
import { config } from '../../config.js'
import { getMarketDemandDropboxStatus, type MarketDemandDropboxTask } from './market-demand.dropbox.js'
import type { MarketPlatform } from './market-demand.types.js'

export type MarketDemandCollectionBlockerRow = {
  platform: MarketPlatform
  platformLabel: string
  platformStatus: 'pass' | 'warn' | 'fail' | 'unknown'
  seedId: string
  mode: 'search' | 'detail' | ''
  taskName: string
  rankingSource: string
  rank: string
  heatScore: string
  seedUrl: string
  commandPath: string
  saveDataPath: string
  expectedOutputFileName: string
  dropFilePath: string
  auditStatus: 'missing' | 'ready' | 'needs-review' | 'not-planned'
  ledgerStatus: string
  currentPage: string
  resumeFromPage: string
  normalizedRows: number
  replyRows: number
  targetCommentRows: number
  targetReplyRows: number
  warnings: string[]
  action: string
}

export type MarketDemandCollectionBlockers = {
  generatedAt: string
  objective: string
  status: 'ready-for-closeout' | 'blocked-by-missing-returns' | 'blocked-by-review' | 'missing-workbench' | string
  paths: {
    completionAudit: string
    outputAudit: string
    firstSampleWorkbench: string
    ledgerCsv: string
  }
  summary: {
    completionStatus: string
    failedGates: number
    missingRequiredPlatforms: MarketPlatform[]
    readyOutputs: number
    needsReviewOutputs: number
    missingOutputs: number
    blockerRows: number
    targetCommentRows: number
    targetReplyRows: number
  }
  rows: MarketDemandCollectionBlockerRow[]
  acceptanceChecks: string[]
  nextActions: string[]
}

const REPORT_DIR = path.join(config.dataDir, 'market-demand', 'reports')

export async function getMarketDemandCollectionBlockers(): Promise<MarketDemandCollectionBlockers> {
  const filePath = await latestMarketDemandCollectionBlockersJson()
  const blockers = JSON.parse(await fs.readFile(filePath, 'utf-8')) as MarketDemandCollectionBlockers
  return overlayMarketDemandCollectionBlockersDropboxStatus(blockers, await getMarketDemandDropboxStatus())
}

export function renderMarketDemandCollectionBlockersMarkdown(blockers: MarketDemandCollectionBlockers): string {
  return [
    '# Market Demand Collection Blockers',
    '',
    `Generated: ${blockers.generatedAt}`,
    `Objective: ${blockers.objective}`,
    `Status: ${blockers.status}`,
    '',
    '## Summary',
    '',
    `- completion status: ${blockers.summary.completionStatus}`,
    `- failed gates: ${blockers.summary.failedGates}`,
    `- missing required platforms: ${blockers.summary.missingRequiredPlatforms.join(', ') || 'none'}`,
    `- outputs ready / needs review / missing: ${blockers.summary.readyOutputs} / ${blockers.summary.needsReviewOutputs} / ${blockers.summary.missingOutputs}`,
    `- first unblock target rows: ${blockers.summary.targetCommentRows} comments / ${blockers.summary.targetReplyRows} replies`,
    '',
    '## Blocking Platforms',
    '',
    '| Platform | Seed | Status | Target | Current | Drop file | Action |',
    '| --- | --- | --- | ---: | ---: | --- | --- |',
    ...blockers.rows.map(
      (row) =>
        `| ${escapePipe(row.platformLabel)} | ${escapePipe(row.seedId || row.taskName || 'unplanned')} | ${escapePipe(row.auditStatus)} | ${row.targetCommentRows}/${row.targetReplyRows} | ${row.normalizedRows}/${row.replyRows} | ${escapePipe(row.dropFilePath)} | ${escapePipe(row.action)} |`,
    ),
    '',
    '## Acceptance Checks',
    '',
    ...blockers.acceptanceChecks.map((item, index) => `${index + 1}. ${item}`),
    '',
    '## Next Actions',
    '',
    ...blockers.nextActions.map((item, index) => `${index + 1}. ${item}`),
    '',
  ].join('\n')
}

export function renderMarketDemandCollectionBlockersCsv(rows: MarketDemandCollectionBlockerRow[]): string {
  const headers: Array<keyof MarketDemandCollectionBlockerRow> = [
    'platform',
    'platformLabel',
    'platformStatus',
    'seedId',
    'mode',
    'taskName',
    'rankingSource',
    'rank',
    'heatScore',
    'seedUrl',
    'commandPath',
    'saveDataPath',
    'expectedOutputFileName',
    'dropFilePath',
    'auditStatus',
    'ledgerStatus',
    'currentPage',
    'resumeFromPage',
    'normalizedRows',
    'replyRows',
    'targetCommentRows',
    'targetReplyRows',
    'warnings',
    'action',
  ]
  return `${[headers.join(','), ...rows.map((row) => headers.map((header) => csvCell(row[header])).join(','))].join('\n')}\n`
}

export function overlayMarketDemandCollectionBlockersDropboxStatus(
  blockers: MarketDemandCollectionBlockers,
  dropbox: Awaited<ReturnType<typeof getMarketDemandDropboxStatus>>,
): MarketDemandCollectionBlockers {
  const tasksByPath = new Map(dropbox.tasks.map((task) => [normalizeLocalPath(task.dropFilePath), task]))
  const rows = blockers.rows.map((row) => {
    const task = row.dropFilePath ? tasksByPath.get(normalizeLocalPath(row.dropFilePath)) : undefined
    return task ? overlayRow(row, task) : row
  })
  const readyRows = rows.filter((row) => row.auditStatus === 'ready').length
  const reviewRows = rows.filter((row) => row.auditStatus === 'needs-review').length
  const missingRows = rows.filter((row) => row.auditStatus === 'missing' || row.auditStatus === 'not-planned').length
  const status =
    rows.length === 0 || rows.every((row) => row.auditStatus === 'ready')
      ? 'ready-for-closeout'
      : reviewRows > 0
        ? 'blocked-by-review'
        : 'blocked-by-missing-returns'
  return {
    ...blockers,
    generatedAt: new Date().toISOString(),
    status,
    rows,
    summary: {
      ...blockers.summary,
      readyOutputs: readyRows,
      needsReviewOutputs: reviewRows,
      missingOutputs: missingRows,
      blockerRows: rows.length,
      targetCommentRows: rows.reduce((sum, row) => sum + row.targetCommentRows, 0),
      targetReplyRows: rows.reduce((sum, row) => sum + row.targetReplyRows, 0),
    },
    nextActions: nextActions(status, rows, blockers.nextActions),
  }
}

function overlayRow(row: MarketDemandCollectionBlockerRow, task: MarketDemandDropboxTask): MarketDemandCollectionBlockerRow {
  const auditStatus = taskStatusToBlockerStatus(task.status)
  return {
    ...row,
    auditStatus,
    normalizedRows: task.normalizedRows || row.normalizedRows,
    replyRows: task.replyRows || row.replyRows,
    targetCommentRows: task.targetCommentRows || row.targetCommentRows,
    targetReplyRows: task.targetReplyRows || row.targetReplyRows,
    warnings: [...new Set([...(row.warnings ?? []), ...(task.warnings ?? [])])],
    action: actionForTask(row, task, auditStatus),
  }
}

function taskStatusToBlockerStatus(status: MarketDemandDropboxTask['status']): MarketDemandCollectionBlockerRow['auditStatus'] {
  if (status === 'ready' || status === 'imported') return 'ready'
  if (status === 'needs-review' || status === 'present') return 'needs-review'
  return 'missing'
}

function actionForTask(
  row: MarketDemandCollectionBlockerRow,
  task: MarketDemandDropboxTask,
  status: MarketDemandCollectionBlockerRow['auditStatus'],
): string {
  if (status === 'ready') return '投递文件已通过预检；可以运行 closeout dry-run，确认后导入分析层。'
  if (status === 'needs-review') {
    const warning = task.warnings[0] || task.precheckError || '字段或内容需要复核'
    return `投递文件需复核：${warning}。修正评论/回复字段后重新上传。`
  }
  return row.action
}

function nextActions(
  status: MarketDemandCollectionBlockers['status'],
  rows: MarketDemandCollectionBlockerRow[],
  fallback: string[],
): string[] {
  if (status === 'ready-for-closeout') {
    return [
      '四个平台首采投递均已 ready；运行 closeout dry-run 复核匹配。',
      '复核无误后导入 ready 文件并刷新客户需求报告。',
    ]
  }
  const reviewRows = rows.filter((row) => row.auditStatus === 'needs-review')
  if (reviewRows.length) {
    return reviewRows.map((row) => `${row.platformLabel}: ${row.action}`)
  }
  return fallback
}

async function latestMarketDemandCollectionBlockersJson(): Promise<string> {
  const entries = await fs.readdir(REPORT_DIR, { withFileTypes: true }).catch(() => [])
  const candidates = await Promise.all(
    entries
      .filter((entry) => entry.isFile() && /^market-demand-collection-blockers-\d+\.json$/.test(entry.name))
      .map(async (entry) => {
        const filePath = path.join(REPORT_DIR, entry.name)
        const stats = await fs.stat(filePath)
        return { filePath, mtimeMs: stats.mtimeMs }
      }),
  )
  const latest = candidates.sort((left, right) => right.mtimeMs - left.mtimeMs)[0]
  if (!latest) throw new Error('尚未生成采集阻塞战情单')
  return latest.filePath
}

function normalizeLocalPath(value: string): string {
  return path.resolve(value).toLowerCase()
}

function csvCell(value: unknown): string {
  const text = Array.isArray(value) ? value.join('; ') : String(value ?? '')
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

function escapePipe(value: unknown): string {
  return String(value ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ')
}
