import fs from 'node:fs/promises'
import path from 'node:path'
import { getLatestMarketDemandCollectorDispatchPack } from './market-demand.collector-dispatch-pack.js'
import { getMarketDemandCompletionAudit } from './market-demand.completion.js'
import { getMarketDemandDropboxStatus, type MarketDemandDropboxTask } from './market-demand.dropbox.js'
import { parseCollectorExportRows } from './market-demand.normalize.js'
import { getMarketDemandDashboard } from './market-demand.service.js'
import type { MarketPlatform } from './market-demand.types.js'

export type MarketDemandCollectionWorkorderItem = {
  order: number
  platform: MarketPlatform
  platformLabel: string
  status: string
  taskName: string
  rankingSource: string
  rank: string
  heatScore: string
  score: number
  priorityReason: string
  lineName: string
  lineStatus: string
  lineCoverage: string
  lineDemandVolume: string
  lineUrgency: string
  lineBudget: string
  lineEvidenceSummary: string
  lineProductHint: string
  lineNextAction: string
  targetCommentRows: number
  targetReplyRows: number
  rawRows: number
  normalizedRows: number
  replyRows: number
  articleUrlRows: number
  recommendedFileName: string
  dropFilePath: string
  touchpointUrl: string
  action: string
  acceptanceGate: string
  preflightCommand: string
  importDryRunCommand: string
}

export type MarketDemandCollectionWorkorder = {
  generatedAt: string
  objective: '客户需求报告'
  completionStatus: 'complete' | 'incomplete'
  latestReport?: string
  missingRequiredPlatforms: MarketPlatform[]
  dashboardReadiness: {
    status: string
    score: number
    summary: string
  }
  dropboxSummary: {
    tasks: number
    filesPresent: number
    ready: number
    imported: number
    needsReview: number
    missing: number
    targetCommentRows: number
    targetReplyRows: number
  }
  workorderCount: number
  items: MarketDemandCollectionWorkorderItem[]
}

type ManifestFile = {
  rows?: ManifestRow[]
}

type ManifestRow = {
  platform: MarketPlatform
  priority?: number | string
  dropFilePath?: string
  preflightCommand?: string
  importDryRunCommand?: string
  acceptanceGate?: string
}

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

const REQUIRED_PLATFORM_WEIGHT: Partial<Record<MarketPlatform, number>> = {
  weibo: 1000,
  xiaohongshu: 900,
  douyin: 850,
  kuaishou: 820,
}

const STATUS_WEIGHT: Record<string, number> = {
  ready: 500,
  imported: 440,
  present: 420,
  'needs-review': 360,
  missing: 300,
}

export async function getMarketDemandCollectionWorkorder(
  limit = 30,
): Promise<MarketDemandCollectionWorkorder> {
  const [dashboard, dropbox, audit] = await Promise.all([
    getMarketDemandDashboard(),
    getMarketDemandDropboxStatus(),
    getMarketDemandCompletionAudit(),
  ])
  const latestDispatchDropFilePaths = await readLatestDispatchDropFilePaths()
  const currentTasks = latestDispatchDropFilePaths.size
    ? dropbox.tasks.filter((task) => latestDispatchDropFilePaths.has(normalizePath(task.dropFilePath)))
    : dropbox.tasks
  const manifestRows = await readManifestRows(dropbox.manifestFile)
  const manifestByPath = new Map(
    manifestRows.map((row) => [normalizePath(path.resolve(clean(row.dropFilePath))), row]),
  )
  const missingRequired = new Set(
    audit.platforms
      .filter((platform) => platform.requiredForCompletion && platform.status === 'fail')
      .map((platform) => platform.platform),
  )

  const workorderItems = currentTasks.map((task) => {
    const manifestRow = manifestByPath.get(normalizePath(task.dropFilePath))
    const line = dashboard.collectionLineInsights.find(
      (item) =>
        item.platform === task.platform &&
        (item.lineName === task.rankingSource ||
          item.lineName === task.name ||
          item.lineName.includes(task.rankingSource) ||
          task.rankingSource.includes(item.lineName)),
    )
    const score = scoreMarketDemandWorkorderPriority({
      platform: task.platform,
      status: task.status,
      rank: task.rank,
      heatScore: task.heatScore,
      rankingSource: task.rankingSource,
      manifestPriority: manifestRow?.priority,
      missingRequired: missingRequired.has(task.platform),
    })
    return {
      order: 0,
      platform: task.platform,
      platformLabel: PLATFORM_LABELS[task.platform] ?? task.platform,
      status: task.status,
      taskName: task.name,
      rankingSource: task.rankingSource,
      rank: task.rank,
      heatScore: task.heatScore,
      score,
      priorityReason: priorityReason(task.platform, task.status, missingRequired.has(task.platform)),
      lineName: (line?.lineName ?? task.rankingSource) || task.name,
      lineStatus: line?.lineStatusLabel ?? '未匹配线路',
      lineCoverage: line?.coverageLabel ?? '暂无线路覆盖',
      lineDemandVolume: line?.demandVolumeLabel ?? '暂无',
      lineUrgency: line?.urgencyLabel ?? '暂无明确急迫信号',
      lineBudget: line?.budgetLabel ?? '暂无预算证据',
      lineEvidenceSummary: line?.evidenceSummary ?? '尚未形成线路粗分析',
      lineProductHint: line?.productHint ?? '继续补样本和访谈，先不要立刻定产品方向。',
      lineNextAction: line?.nextAction ?? '先补齐该触点真实评论和回复。',
      targetCommentRows: task.targetCommentRows,
      targetReplyRows: task.targetReplyRows,
      rawRows: task.rawRows,
      normalizedRows: task.normalizedRows,
      replyRows: task.replyRows,
      articleUrlRows: task.articleUrlRows,
      recommendedFileName: task.recommendedFileName,
      dropFilePath: task.dropFilePath,
      touchpointUrl: task.url,
      action: actionForTask(task.platform, task.status, task.targetCommentRows, task.targetReplyRows),
      acceptanceGate:
        clean(manifestRow?.acceptanceGate) ||
        'ready status; normalizedRows > 0; articleUrlRows > 0; content rows are real comments/replies',
      preflightCommand: clean(manifestRow?.preflightCommand),
      importDryRunCommand: clean(manifestRow?.importDryRunCommand),
    } satisfies MarketDemandCollectionWorkorderItem
  })

  const items = prioritizeWorkorderItems(workorderItems, missingRequired)
    .slice(0, Math.max(1, limit))
    .map((item, index) => ({ ...item, order: index + 1 }))

  return {
    generatedAt: new Date().toISOString(),
    objective: '客户需求报告',
    completionStatus: audit.status,
    latestReport: audit.latestReport?.fileName,
    missingRequiredPlatforms: [...missingRequired],
    dashboardReadiness: {
      status: audit.readiness.status,
      score: audit.readiness.score,
      summary: audit.readiness.summary,
    },
    dropboxSummary: summarizeDropboxTasks(currentTasks),
    workorderCount: items.length,
    items,
  }
}

export function renderMarketDemandCollectionWorkorderMarkdown(
  summary: MarketDemandCollectionWorkorder,
): string {
  return [
    '# 市场客户需求采集作业包',
    '',
    `生成时间：${summary.generatedAt}`,
    `目标：${summary.objective}`,
    `完成状态：${summary.completionStatus}`,
    `最新报告：${summary.latestReport ?? '暂无'}`,
    `成熟度：${summary.dashboardReadiness.score}/100 ${summary.dashboardReadiness.status}`,
    `缺口平台：${summary.missingRequiredPlatforms.map((platform) => PLATFORM_LABELS[platform] ?? platform).join('、') || '暂无'}`,
    '',
    '## 投递箱概况',
    '',
    `- 任务：${summary.dropboxSummary.tasks}`,
    `- 已投递：${summary.dropboxSummary.filesPresent}`,
    `- 可导入：${summary.dropboxSummary.ready}`,
    `- 需复核：${summary.dropboxSummary.needsReview}`,
    `- 缺文件：${summary.dropboxSummary.missing}`,
    '',
    '## 优先作业清单',
    '',
    '| 序号 | 平台 | 状态 | 触点 | 线路 | 目标评论/回复 | 当前预检 | 线路判断 | 需求量 | 急迫度 | 预算 | 推荐文件名 | 下一步 |',
    '| ---: | --- | --- | --- | --- | ---: | --- | --- | --- | --- | --- | --- | --- |',
    ...summary.items.map((item) =>
      `| ${item.order} | ${escapeMarkdownCell(item.platformLabel)} | ${escapeMarkdownCell(item.status)} | ${escapeMarkdownCell(item.taskName)} | ${escapeMarkdownCell(item.lineName)} | ${item.targetCommentRows}/${item.targetReplyRows} | ${item.normalizedRows}/${item.rawRows} 行，链接 ${item.articleUrlRows}，回复 ${item.replyRows} | ${escapeMarkdownCell(item.lineEvidenceSummary)} | ${escapeMarkdownCell(item.lineDemandVolume)} | ${escapeMarkdownCell(item.lineUrgency)} | ${escapeMarkdownCell(item.lineBudget)} | ${escapeMarkdownCell(item.recommendedFileName)} | ${escapeMarkdownCell(item.action)} |`,
    ),
    '',
    '## 执行规则',
    '',
    '1. 只处理公开可见、已授权或用户提供的导出文件，不绕过登录、验证码、风控或访问限制。',
    '2. 文件放入推荐路径后先看投递箱只读预检，状态为 `ready` 后再跑授权采集流水线 dry-run。',
    '3. dry-run 通过后再正式入库并重新生成客户需求报告与完成度审计。',
    '4. 若文件进入 `needs-review`，优先检查是否缺正文、链接、作者、评论时间或回复关系。',
  ].join('\n')
}

export function renderMarketDemandCollectionWorkorderCsv(
  items: MarketDemandCollectionWorkorderItem[],
): string {
  const headers: Array<keyof MarketDemandCollectionWorkorderItem> = [
    'order',
    'platform',
    'platformLabel',
    'status',
    'taskName',
    'rankingSource',
    'rank',
    'heatScore',
    'score',
    'priorityReason',
    'lineName',
    'lineStatus',
    'lineCoverage',
    'lineDemandVolume',
    'lineUrgency',
    'lineBudget',
    'lineEvidenceSummary',
    'lineProductHint',
    'lineNextAction',
    'targetCommentRows',
    'targetReplyRows',
    'rawRows',
    'normalizedRows',
    'replyRows',
    'articleUrlRows',
    'recommendedFileName',
    'dropFilePath',
    'touchpointUrl',
    'action',
    'acceptanceGate',
    'preflightCommand',
    'importDryRunCommand',
  ]
  return `\uFEFF${[headers.join(','), ...items.map((item) => headers.map((header) => csvCell(item[header])).join(','))].join('\n')}\n`
}

async function readManifestRows(filePath: string | undefined): Promise<ManifestRow[]> {
  if (!filePath) return []
  try {
    const parsed = JSON.parse(await fs.readFile(filePath, 'utf-8')) as ManifestFile
    return parsed.rows ?? []
  } catch {
    return []
  }
}

async function readLatestDispatchDropFilePaths(): Promise<Set<string>> {
  const pack = await getLatestMarketDemandCollectorDispatchPack()
  if (!pack) return new Set()
  const paths = new Set<string>()
  const templatePaths = pack.platforms.map((platform) => path.join(platform.directory, 'return-template.csv'))
  for (const templatePath of templatePaths) {
    try {
      const rows = parseCollectorExportRows(path.basename(templatePath), await fs.readFile(templatePath))
      for (const row of rows) {
        const dropFilePath = clean(row.dropFilePath)
        if (dropFilePath) paths.add(normalizePath(dropFilePath))
      }
    } catch {
      // Keep the workorder usable even if one generated platform template is missing.
    }
  }
  return paths
}

function summarizeDropboxTasks(tasks: MarketDemandDropboxTask[]): MarketDemandCollectionWorkorder['dropboxSummary'] {
  return {
    tasks: tasks.length,
    filesPresent: tasks.filter((task) => task.exists).length,
    ready: tasks.filter((task) => task.status === 'ready').length,
    imported: tasks.filter((task) => task.status === 'imported').length,
    needsReview: tasks.filter((task) => task.status === 'needs-review').length,
    missing: tasks.filter((task) => task.status === 'missing').length,
    targetCommentRows: tasks.reduce((sum, task) => sum + task.targetCommentRows, 0),
    targetReplyRows: tasks.reduce((sum, task) => sum + task.targetReplyRows, 0),
  }
}

export function scoreMarketDemandWorkorderPriority(input: {
  platform: MarketPlatform
  status: string
  rank: string
  heatScore: string
  rankingSource: string
  manifestPriority: unknown
  missingRequired: boolean
}): number {
  const manifestPriority = numberValue(input.manifestPriority)
  const rankBoost = Math.max(0, 80 - numberValue(input.rank) * 5)
  const heatBoost = Math.min(80, Math.log10(Math.max(1, numberValue(input.heatScore))) * 12)
  return (
    (input.missingRequired ? REQUIRED_PLATFORM_WEIGHT[input.platform] ?? 700 : 0) +
    (STATUS_WEIGHT[input.status] ?? 0) +
    manifestPriority / 10 +
    rankingSourceBoost(input.rankingSource) +
    rankBoost +
    heatBoost
  )
}

function rankingSourceBoost(value: string): number {
  if (/热搜|热榜|榜单|指数|公开聚合/.test(value)) return 180
  if (/搜索入口|搜索/.test(value)) return 20
  return 0
}

function prioritizeWorkorderItems(
  items: MarketDemandCollectionWorkorderItem[],
  missingRequired: Set<MarketPlatform>,
): MarketDemandCollectionWorkorderItem[] {
  const platformOrder: MarketPlatform[] = ['weibo', 'xiaohongshu', 'douyin', 'kuaishou']
  const sorted = [...items].sort((a, b) => b.score - a.score || a.taskName.localeCompare(b.taskName, 'zh-CN'))
  const requiredGroups = new Map<MarketPlatform, MarketDemandCollectionWorkorderItem[]>()
  for (const platform of platformOrder.filter((item) => missingRequired.has(item))) {
    requiredGroups.set(platform, sorted.filter((item) => item.platform === platform))
  }
  const balanced: MarketDemandCollectionWorkorderItem[] = []
  let added = true
  while (added) {
    added = false
    for (const platform of platformOrder) {
      const next = requiredGroups.get(platform)?.shift()
      if (!next) continue
      balanced.push(next)
      added = true
    }
  }
  const balancedKeys = new Set(balanced.map((item) => item.dropFilePath))
  const rest = sorted.filter((item) => !balancedKeys.has(item.dropFilePath))
  return [...balanced, ...rest]
}

function priorityReason(platform: MarketPlatform, status: string, missingRequired: boolean): string {
  const parts = []
  if (missingRequired) parts.push('完成度审计缺该平台真实评论')
  if (status === 'ready') parts.push('文件已可导入')
  if (status === 'imported') parts.push('该文件版本已入库')
  if (status === 'present') parts.push('文件已投递待复核')
  if (status === 'needs-review') parts.push('文件存在但需修正字段/内容')
  if (status === 'missing') parts.push('投递箱缺文件')
  parts.push(`${PLATFORM_LABELS[platform] ?? platform}高流量线路`)
  return parts.join('；')
}

function actionForTask(
  platform: MarketPlatform,
  status: string,
  targetCommentRows: number,
  targetReplyRows: number,
): string {
  if (status === 'ready') return '先跑授权采集流水线 dry-run，确认样本真实后再 commit import。'
  if (status === 'imported') return '该投递文件版本已入库；如需补采，请覆盖为新的授权导出文件后重新预检。'
  if (status === 'present') return '刷新投递箱预检，确认链接/作者/时间/回复关系后进入 dry-run。'
  if (status === 'needs-review') return '检查导出文件是否为空、是否是登录/验证码/错误页，补齐正文和可追踪链接字段。'
  return `从${PLATFORM_LABELS[platform] ?? platform}触点授权导出评论及回复，目标 ${targetCommentRows} 条评论 / ${targetReplyRows} 条回复，保存为推荐文件名。`
}

function normalizePath(value: string): string {
  return path.resolve(value).toLowerCase()
}

function numberValue(value: unknown): number {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0
  const text = typeof value === 'string' ? value.replace(/,/g, '').trim() : ''
  const match = text.match(/-?\d+(?:\.\d+)?/)
  const parsed = match ? Number(match[0]) : NaN
  if (Number.isFinite(parsed) && /亿/.test(text)) return parsed * 100_000_000
  if (Number.isFinite(parsed) && /万/.test(text)) return parsed * 10_000
  return Number.isFinite(parsed) ? parsed : 0
}

function clean(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

function csvCell(value: unknown): string {
  const text = String(value ?? '')
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

function escapeMarkdownCell(value: unknown): string {
  return String(value ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ')
}
