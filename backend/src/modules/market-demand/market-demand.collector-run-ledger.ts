import fs from 'node:fs/promises'
import path from 'node:path'
import { config } from '../../config.js'
import {
  getMarketDemandCollectorSeedPack,
  type MarketDemandCollectorSeedPack,
  type MarketDemandCollectorSeedTask,
} from './market-demand.collector-seed-pack.js'
import { parseCollectorExportRows } from './market-demand.normalize.js'
import type { MarketPlatform } from './market-demand.types.js'

export type MarketDemandCollectorRunStatus =
  | 'queued'
  | 'running'
  | 'stalled'
  | 'partial'
  | 'completed'
  | 'failed'

export type MarketDemandCollectorRunRecord = {
  seedId: string
  platform: MarketPlatform
  platformLabel: string
  taskName: string
  seedUrl: string
  status: MarketDemandCollectorRunStatus
  currentPage: number
  resumeFromPage: number
  currentCommentRows: number
  currentReplyRows: number
  lastCursor: string
  lastCommentAt: string
  outputFilePath: string
  recommendedOutputFileName: string
  dropFilePath: string
  operator: string
  notes: string
  updatedAt: string
  importedFrom: string
}

export type MarketDemandCollectorRunStore = {
  generatedAt: string
  updatedAt: string
  runs: MarketDemandCollectorRunRecord[]
}

export type MarketDemandCollectorRunLedgerTask = MarketDemandCollectorRunRecord & {
  order: number
  targetCommentRows: number
  targetReplyRows: number
  octopusProjectName: string
  completionRate: number
  needsResume: boolean
  nextAction: string
}

export type MarketDemandCollectorRunLedgerPlatform = {
  platform: MarketPlatform
  label: string
  taskCount: number
  queued: number
  running: number
  stalled: number
  partial: number
  completed: number
  failed: number
  targetCommentRows: number
  targetReplyRows: number
  currentCommentRows: number
  currentReplyRows: number
  tasks: MarketDemandCollectorRunLedgerTask[]
}

export type MarketDemandCollectorRunLedger = {
  generatedAt: string
  objective: '客户需求报告'
  completionStatus: string
  storeFile: string
  sourceSeedSummary: MarketDemandCollectorSeedPack['totals']
  summary: {
    seeds: number
    queued: number
    running: number
    stalled: number
    partial: number
    completed: number
    failed: number
    needsResume: number
    targetCommentRows: number
    targetReplyRows: number
    currentCommentRows: number
    currentReplyRows: number
  }
  resumeRules: string[]
  editableFields: string[]
  platforms: MarketDemandCollectorRunLedgerPlatform[]
}

export type MarketDemandCollectorRunLedgerImportResult = {
  generatedAt: string
  fileName: string
  storeFile: string
  rawRows: number
  acceptedCount: number
  skippedCount: number
  updatedCount: number
  unchangedCount: number
  invalidRows: Array<{
    rowNumber: number
    reason: string
    seedId: string
    platform: string
    taskName: string
  }>
  runs: MarketDemandCollectorRunRecord[]
  ledger: MarketDemandCollectorRunLedger
}

const STORE_DIR = path.join(config.dataDir, 'market-demand', 'collector-runs')
const STORE_FILE = path.join(STORE_DIR, 'collector-run-ledger.json')
const STATUSES: MarketDemandCollectorRunStatus[] = [
  'queued',
  'running',
  'stalled',
  'partial',
  'completed',
  'failed',
]

export async function getMarketDemandCollectorRunStore(): Promise<MarketDemandCollectorRunStore> {
  try {
    const parsed = JSON.parse(await fs.readFile(STORE_FILE, 'utf-8')) as MarketDemandCollectorRunStore
    return {
      generatedAt: parsed.generatedAt || new Date().toISOString(),
      updatedAt: parsed.updatedAt || parsed.generatedAt || new Date().toISOString(),
      runs: Array.isArray(parsed.runs) ? parsed.runs : [],
    }
  } catch {
    const now = new Date().toISOString()
    return { generatedAt: now, updatedAt: now, runs: [] }
  }
}

export async function getMarketDemandCollectorRunLedger(perPlatform = 6): Promise<MarketDemandCollectorRunLedger> {
  const [seedPack, store] = await Promise.all([
    getMarketDemandCollectorSeedPack(perPlatform),
    getMarketDemandCollectorRunStore(),
  ])
  const runIndex = new Map(store.runs.map((run) => [run.seedId, run]))
  const platforms = seedPack.platforms.map((platform) => {
    const tasks = platform.tasks.map((seedTask) => buildLedgerTask(seedTask, runIndex.get(seedTask.seedId)))
    return {
      platform: platform.platform,
      label: platform.label,
      taskCount: tasks.length,
      queued: tasks.filter((task) => task.status === 'queued').length,
      running: tasks.filter((task) => task.status === 'running').length,
      stalled: tasks.filter((task) => task.status === 'stalled').length,
      partial: tasks.filter((task) => task.status === 'partial').length,
      completed: tasks.filter((task) => task.status === 'completed').length,
      failed: tasks.filter((task) => task.status === 'failed').length,
      targetCommentRows: tasks.reduce((sum, task) => sum + task.targetCommentRows, 0),
      targetReplyRows: tasks.reduce((sum, task) => sum + task.targetReplyRows, 0),
      currentCommentRows: tasks.reduce((sum, task) => sum + task.currentCommentRows, 0),
      currentReplyRows: tasks.reduce((sum, task) => sum + task.currentReplyRows, 0),
      tasks,
    } satisfies MarketDemandCollectorRunLedgerPlatform
  })
  const allTasks = platforms.flatMap((platform) => platform.tasks)

  return {
    generatedAt: new Date().toISOString(),
    objective: seedPack.objective,
    completionStatus: seedPack.completionStatus,
    storeFile: STORE_FILE,
    sourceSeedSummary: seedPack.totals,
    summary: {
      seeds: allTasks.length,
      queued: allTasks.filter((task) => task.status === 'queued').length,
      running: allTasks.filter((task) => task.status === 'running').length,
      stalled: allTasks.filter((task) => task.status === 'stalled').length,
      partial: allTasks.filter((task) => task.status === 'partial').length,
      completed: allTasks.filter((task) => task.status === 'completed').length,
      failed: allTasks.filter((task) => task.status === 'failed').length,
      needsResume: allTasks.filter((task) => task.needsResume).length,
      targetCommentRows: allTasks.reduce((sum, task) => sum + task.targetCommentRows, 0),
      targetReplyRows: allTasks.reduce((sum, task) => sum + task.targetReplyRows, 0),
      currentCommentRows: allTasks.reduce((sum, task) => sum + task.currentCommentRows, 0),
      currentReplyRows: allTasks.reduce((sum, task) => sum + task.currentReplyRows, 0),
    },
    resumeRules: [
      '八爪鱼或人工采集卡住时，把 status 改为 stalled 或 partial，并填写 currentPage、resumeFromPage、lastCursor、当前评论/回复数。',
      '下一轮打开同一 seedUrl，从 resumeFromPage、lastCursor 或最后一条评论时间之后继续。',
      '无法恢复时保留已导出文件，status 填 partial，notes 说明卡住原因；后续可换人工补采或替换触点。',
      '完成导出并投递到 dropFilePath 后，把 status 改为 completed，并填写 outputFilePath。',
    ],
    editableFields: [
      'status',
      'currentPage',
      'resumeFromPage',
      'currentCommentRows',
      'currentReplyRows',
      'lastCursor',
      'lastCommentAt',
      'outputFilePath',
      'operator',
      'notes',
    ],
    platforms,
  }
}

export async function importMarketDemandCollectorRunLedger(
  fileName: string,
  buffer: Buffer,
  perPlatform = 6,
): Promise<MarketDemandCollectorRunLedgerImportResult> {
  const rows = parseCollectorExportRows(fileName, buffer)
  const [store, seedPack] = await Promise.all([
    getMarketDemandCollectorRunStore(),
    getMarketDemandCollectorSeedPack(perPlatform),
  ])
  const seedIndex = buildSeedIndex(seedPack)
  const before = new Map(store.runs.map((run) => [run.seedId, run]))
  const invalidRows: MarketDemandCollectorRunLedgerImportResult['invalidRows'] = []
  const accepted: MarketDemandCollectorRunRecord[] = []
  const importedAt = new Date().toISOString()

  rows.forEach((row, index) => {
    const parsed = runRecordFromRow(row, fileName, importedAt, seedIndex)
    if ('error' in parsed) {
      invalidRows.push({
        rowNumber: index + 2,
        reason: parsed.error,
        seedId: value(row, ['seedId', 'seed_id', '种子ID']),
        platform: value(row, ['platform', '平台']),
        taskName: value(row, ['taskName', '任务', '标题']),
      })
      return
    }
    accepted.push(parsed)
  })

  const merged = new Map(before)
  let updatedCount = 0
  let unchangedCount = 0
  for (const run of accepted) {
    const existing = merged.get(run.seedId)
    if (existing && sameRun(existing, run)) {
      unchangedCount += 1
      continue
    }
    merged.set(run.seedId, run)
    updatedCount += 1
  }

  const nextStore: MarketDemandCollectorRunStore = {
    generatedAt: store.generatedAt,
    updatedAt: importedAt,
    runs: [...merged.values()].sort((left, right) => left.seedId.localeCompare(right.seedId)),
  }
  await writeStore(nextStore)

  return {
    generatedAt: importedAt,
    fileName,
    storeFile: STORE_FILE,
    rawRows: rows.length,
    acceptedCount: accepted.length,
    skippedCount: invalidRows.length,
    updatedCount,
    unchangedCount,
    invalidRows,
    runs: accepted,
    ledger: await getMarketDemandCollectorRunLedger(perPlatform),
  }
}

export function renderMarketDemandCollectorRunLedgerMarkdown(ledger: MarketDemandCollectorRunLedger): string {
  return [
    '# 八爪鱼采集进度/断点台账',
    '',
    `生成时间：${ledger.generatedAt}`,
    `目标：${ledger.objective}`,
    `完成状态：${ledger.completionStatus}`,
    `台账文件：${ledger.storeFile}`,
    `任务：${ledger.summary.seeds}，queued ${ledger.summary.queued} / running ${ledger.summary.running} / stalled ${ledger.summary.stalled} / partial ${ledger.summary.partial} / completed ${ledger.summary.completed} / failed ${ledger.summary.failed}`,
    `当前评论/回复：${ledger.summary.currentCommentRows}/${ledger.summary.currentReplyRows}`,
    `目标评论/回复：${ledger.summary.targetCommentRows}/${ledger.summary.targetReplyRows}`,
    `需恢复：${ledger.summary.needsResume}`,
    '',
    '## 可编辑字段',
    '',
    ...ledger.editableFields.map((field) => `- ${field}`),
    '',
    '## 断点规则',
    '',
    ...ledger.resumeRules.map((rule, index) => `${index + 1}. ${rule}`),
    '',
    '## 平台总览',
    '',
    '| 平台 | 任务 | queued | running | stalled | partial | completed | failed | 当前评论/回复 | 目标评论/回复 |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
    ...ledger.platforms.map(
      (platform) =>
        `| ${platform.label} | ${platform.taskCount} | ${platform.queued} | ${platform.running} | ${platform.stalled} | ${platform.partial} | ${platform.completed} | ${platform.failed} | ${platform.currentCommentRows}/${platform.currentReplyRows} | ${platform.targetCommentRows}/${platform.targetReplyRows} |`,
    ),
    '',
    ...ledger.platforms.flatMap((platform) => [
      `## ${platform.label}`,
      '',
      ...platform.tasks.flatMap((task) => [
        `### ${task.seedId} ${task.taskName}`,
        '',
        `- 状态：${task.status}`,
        `- 采集链接：${task.seedUrl}`,
        `- 八爪鱼项目：${task.octopusProjectName}`,
        `- 当前页/恢复页：${task.currentPage || 0}/${task.resumeFromPage || 0}`,
        `- 当前评论/回复：${task.currentCommentRows}/${task.currentReplyRows}`,
        `- 最后游标：${task.lastCursor || '未记录'}`,
        `- 输出文件：${task.outputFilePath || '未记录'}`,
        `- 投递路径：${task.dropFilePath}`,
        `- 下一步：${task.nextAction}`,
        '',
      ]),
    ]),
    '',
  ].join('\n')
}

export function renderMarketDemandCollectorRunLedgerCsv(ledger: MarketDemandCollectorRunLedger): string {
  const headers = [
    'seedId',
    'platform',
    'platformLabel',
    'order',
    'taskName',
    'seedUrl',
    'status',
    'currentPage',
    'resumeFromPage',
    'currentCommentRows',
    'currentReplyRows',
    'targetCommentRows',
    'targetReplyRows',
    'lastCursor',
    'lastCommentAt',
    'outputFilePath',
    'recommendedOutputFileName',
    'dropFilePath',
    'octopusProjectName',
    'operator',
    'notes',
    'updatedAt',
    'nextAction',
  ]
  const rows = ledger.platforms.flatMap((platform) =>
    platform.tasks.map((task) => ({
      seedId: task.seedId,
      platform: task.platform,
      platformLabel: task.platformLabel,
      order: task.order,
      taskName: task.taskName,
      seedUrl: task.seedUrl,
      status: task.status,
      currentPage: task.currentPage || '',
      resumeFromPage: task.resumeFromPage || '',
      currentCommentRows: task.currentCommentRows || '',
      currentReplyRows: task.currentReplyRows || '',
      targetCommentRows: task.targetCommentRows,
      targetReplyRows: task.targetReplyRows,
      lastCursor: task.lastCursor,
      lastCommentAt: task.lastCommentAt,
      outputFilePath: task.outputFilePath,
      recommendedOutputFileName: task.recommendedOutputFileName,
      dropFilePath: task.dropFilePath,
      octopusProjectName: task.octopusProjectName,
      operator: task.operator,
      notes: task.notes,
      updatedAt: task.updatedAt,
      nextAction: task.nextAction,
    })),
  )
  return `\uFEFF${[
    headers.join(','),
    ...rows.map((row) => headers.map((header) => csvCell(row[header as keyof typeof row])).join(',')),
  ].join('\n')}\n`
}

function buildLedgerTask(
  seedTask: MarketDemandCollectorSeedTask,
  run?: MarketDemandCollectorRunRecord,
): MarketDemandCollectorRunLedgerTask {
  const record = run ?? defaultRun(seedTask)
  const completionRate =
    seedTask.targetCommentRows > 0
      ? Math.min(100, Math.round((record.currentCommentRows / seedTask.targetCommentRows) * 100))
      : 0
  const needsResume = ['stalled', 'partial'].includes(record.status)
  return {
    ...record,
    order: seedTask.order,
    targetCommentRows: seedTask.targetCommentRows,
    targetReplyRows: seedTask.targetReplyRows,
    octopusProjectName: seedTask.octopusProjectName,
    completionRate,
    needsResume,
    nextAction: nextAction(record, seedTask),
  }
}

function defaultRun(seedTask: MarketDemandCollectorSeedTask): MarketDemandCollectorRunRecord {
  return {
    seedId: seedTask.seedId,
    platform: seedTask.platform,
    platformLabel: seedTask.platformLabel,
    taskName: seedTask.taskName,
    seedUrl: seedTask.seedUrl,
    status: 'queued',
    currentPage: 0,
    resumeFromPage: 0,
    currentCommentRows: 0,
    currentReplyRows: 0,
    lastCursor: '',
    lastCommentAt: '',
    outputFilePath: '',
    recommendedOutputFileName: seedTask.recommendedOutputFileName,
    dropFilePath: seedTask.dropFilePath,
    operator: '',
    notes: '',
    updatedAt: '',
    importedFrom: '',
  }
}

function runRecordFromRow(
  row: Record<string, string>,
  fileName: string,
  importedAt: string,
  seedIndex: Map<string, MarketDemandCollectorSeedTask>,
): MarketDemandCollectorRunRecord | { error: string } {
  const seed = findSeed(row, seedIndex)
  if (!seed) return { error: '无法匹配 seedId / seedUrl / dropFilePath / recommendedOutputFileName' }
  const status = parseStatus(value(row, ['status', '状态'])) ?? 'running'
  const currentPage = parseNumber(value(row, ['currentPage', 'current_page', '当前页', '已采页码']))
  const resumeFromPage = parseNumber(value(row, ['resumeFromPage', 'resume_from_page', '继续页码', '恢复页码']))
  const currentCommentRows = parseNumber(value(row, ['currentCommentRows', 'comments', 'commentRows', '当前评论数']))
  const currentReplyRows = parseNumber(value(row, ['currentReplyRows', 'replies', 'replyRows', '当前回复数']))
  return {
    seedId: seed.seedId,
    platform: seed.platform,
    platformLabel: seed.platformLabel,
    taskName: seed.taskName,
    seedUrl: seed.seedUrl,
    status,
    currentPage,
    resumeFromPage: resumeFromPage || currentPage,
    currentCommentRows,
    currentReplyRows,
    lastCursor: value(row, ['lastCursor', 'last_cursor', '最后游标', '最后一条评论']),
    lastCommentAt: value(row, ['lastCommentAt', 'last_comment_at', '最后评论时间']),
    outputFilePath: value(row, ['outputFilePath', 'output', '输出文件', '导出文件']),
    recommendedOutputFileName: seed.recommendedOutputFileName,
    dropFilePath: seed.dropFilePath,
    operator: value(row, ['operator', '采集员', '操作人']),
    notes: value(row, ['notes', '备注', '卡住原因']),
    updatedAt: importedAt,
    importedFrom: fileName,
  }
}

function findSeed(
  row: Record<string, string>,
  seedIndex: Map<string, MarketDemandCollectorSeedTask>,
): MarketDemandCollectorSeedTask | undefined {
  const candidates = [
    value(row, ['seedId', 'seed_id', '种子ID']),
    value(row, ['seedUrl', 'seed_url', 'url', 'link', '采集链接']),
    value(row, ['dropFilePath', '投递路径']),
    value(row, ['recommendedOutputFileName', 'recommendedFileName', '推荐输出文件', '推荐文件名']),
  ]
    .map((item) => cleanKey(item))
    .filter(Boolean)
  for (const candidate of candidates) {
    const seed = seedIndex.get(candidate)
    if (seed) return seed
  }
  const platform = cleanKey(value(row, ['platform', '平台']))
  const taskName = cleanKey(value(row, ['taskName', '任务', '标题']))
  if (platform && taskName) return seedIndex.get(`${platform}|${taskName}`)
  return undefined
}

function buildSeedIndex(seedPack: MarketDemandCollectorSeedPack): Map<string, MarketDemandCollectorSeedTask> {
  const index = new Map<string, MarketDemandCollectorSeedTask>()
  for (const seed of seedPack.platforms.flatMap((platform) => platform.tasks)) {
    index.set(cleanKey(seed.seedId), seed)
    index.set(cleanKey(seed.seedUrl), seed)
    index.set(cleanKey(seed.dropFilePath), seed)
    index.set(cleanKey(seed.recommendedOutputFileName), seed)
    index.set(`${cleanKey(seed.platform)}|${cleanKey(seed.taskName)}`, seed)
  }
  return index
}

function nextAction(record: MarketDemandCollectorRunRecord, seedTask: MarketDemandCollectorSeedTask): string {
  if (record.status === 'completed') return `核对 ${record.outputFilePath || seedTask.recommendedOutputFileName} 并投递到 ${seedTask.dropFilePath}。`
  if (record.status === 'stalled') {
    const resume = record.resumeFromPage || record.currentPage
    return resume
      ? `从第 ${resume} 页或 lastCursor 之后恢复采集。`
      : '先填写 currentPage/resumeFromPage/lastCursor，再恢复采集。'
  }
  if (record.status === 'partial') return '保留已导出部分，继续补采缺口或安排人工补齐。'
  if (record.status === 'failed') return '复核链接可访问性；必要时回到触点替换流程。'
  if (record.status === 'running') return '继续采集并定期回填 currentPage、评论数、回复数。'
  return '导入种子到八爪鱼或人工派单表，开始采集。'
}

async function writeStore(store: MarketDemandCollectorRunStore) {
  await fs.mkdir(STORE_DIR, { recursive: true })
  await fs.writeFile(STORE_FILE, `${JSON.stringify(store, null, 2)}\n`, 'utf-8')
}

function sameRun(left: MarketDemandCollectorRunRecord, right: MarketDemandCollectorRunRecord): boolean {
  return (
    left.status === right.status &&
    left.currentPage === right.currentPage &&
    left.resumeFromPage === right.resumeFromPage &&
    left.currentCommentRows === right.currentCommentRows &&
    left.currentReplyRows === right.currentReplyRows &&
    left.lastCursor === right.lastCursor &&
    left.lastCommentAt === right.lastCommentAt &&
    left.outputFilePath === right.outputFilePath &&
    left.operator === right.operator &&
    left.notes === right.notes
  )
}

function parseStatus(value: string): MarketDemandCollectorRunStatus | undefined {
  const normalized = value.trim().toLowerCase()
  if (STATUSES.includes(normalized as MarketDemandCollectorRunStatus)) {
    return normalized as MarketDemandCollectorRunStatus
  }
  if (['排队', '未开始'].includes(normalized)) return 'queued'
  if (['进行中', '采集中', '下载中'].includes(normalized)) return 'running'
  if (['卡住', '已卡住', '中断'].includes(normalized)) return 'stalled'
  if (['部分完成', '部分', 'partial'].includes(normalized)) return 'partial'
  if (['完成', '已完成'].includes(normalized)) return 'completed'
  if (['失败', '已失败'].includes(normalized)) return 'failed'
  return undefined
}

function parseNumber(value: string): number {
  const parsed = Number(value.replace(/,/g, '').trim())
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 0
}

function value(row: Record<string, string>, aliases: string[]): string {
  const entries = Object.entries(row).map(([key, item]) => ({
    key: normalizeFieldKey(key),
    value: typeof item === 'string' ? item.trim() : '',
  }))
  const normalized = new Map(entries.map((entry) => [entry.key, entry.value]))
  for (const alias of aliases) {
    const item = normalized.get(normalizeFieldKey(alias))
    if (item) return item
  }
  return ''
}

function normalizeFieldKey(value: string): string {
  return value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')
}

function cleanKey(value: unknown): string {
  return String(value ?? '').trim().toLowerCase().replace(/\\/g, '/')
}

function csvCell(value: unknown): string {
  const text = String(value ?? '')
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}
