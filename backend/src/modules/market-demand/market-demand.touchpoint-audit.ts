import {
  getMarketDemandCollectionExecutionPack,
  type MarketDemandCollectionExecutionTask,
} from './market-demand.collection-execution-pack.js'
import {
  getMarketDemandTrafficRadarMatrixFull,
  type MarketDemandTrafficRadarTouchpoint,
} from './market-demand.traffic-radar-matrix.js'
import type { MarketPlatform } from './market-demand.types.js'

export type MarketDemandTouchpointAuditSeverity = 'blocker' | 'warning'
export type MarketDemandTouchpointAuditSource = 'execution-pack' | 'traffic-radar-matrix'

export type MarketDemandTouchpointAuditIssue = {
  id: string
  source: MarketDemandTouchpointAuditSource
  severity: MarketDemandTouchpointAuditSeverity
  platform: MarketPlatform
  platformLabel: string
  taskName: string
  radarSourceName: string
  rankingSource: string
  rank: string
  heatScore: string
  currentTitle: string
  currentUrl: string
  recommendedFileName: string
  dropFilePath: string
  reason: string
  suggestedAction: string
  replacementTitle: string
  replacementUrl: string
  replacementRank: string
  replacementHeatScore: string
}

export type MarketDemandTouchpointAuditPlatform = {
  platform: MarketPlatform
  label: string
  issues: number
  blockers: number
  warnings: number
  placeholderIssues: number
  missingUrlIssues: number
  matrixOpenSlots: number
}

export type MarketDemandTouchpointAudit = {
  generatedAt: string
  objective: '客户需求报告'
  completionStatus: string
  summary: {
    executionTasks: number
    matrixSlots: number
    issues: number
    blockers: number
    warnings: number
    placeholderIssues: number
    missingUrlIssues: number
    matrixOpenSlots: number
  }
  platforms: MarketDemandTouchpointAuditPlatform[]
  issues: MarketDemandTouchpointAuditIssue[]
  replacementTemplateHeaders: string[]
  nextActions: string[]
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

const REPLACEMENT_TEMPLATE_HEADERS = [
  'id',
  'source',
  'severity',
  'platform',
  'platformLabel',
  'taskName',
  'radarSourceName',
  'rankingSource',
  'rank',
  'heatScore',
  'currentTitle',
  'currentUrl',
  'recommendedFileName',
  'dropFilePath',
  'reason',
  'suggestedAction',
  'replacementTitle',
  'replacementUrl',
  'replacementRank',
  'replacementHeatScore',
]

export async function getMarketDemandTouchpointAudit(
  perPlatform = 6,
): Promise<MarketDemandTouchpointAudit> {
  const [executionPack, matrix] = await Promise.all([
    getMarketDemandCollectionExecutionPack(perPlatform),
    getMarketDemandTrafficRadarMatrixFull(),
  ])
  const taskIssues = executionPack.platforms.flatMap((platform) =>
    platform.tasks.flatMap((task) => auditExecutionTask(task)),
  )
  const matrixIssues = matrix.rows.flatMap((row) => auditMatrixTouchpoint(row))
  const issues = [...taskIssues, ...matrixIssues].sort(issueSort)
  const platforms = buildPlatformSummary(issues)

  return {
    generatedAt: new Date().toISOString(),
    objective: '客户需求报告',
    completionStatus: executionPack.completionStatus,
    summary: {
      executionTasks: executionPack.totals.taskCards,
      matrixSlots: matrix.rows.length,
      issues: issues.length,
      blockers: issues.filter((issue) => issue.severity === 'blocker').length,
      warnings: issues.filter((issue) => issue.severity === 'warning').length,
      placeholderIssues: issues.filter((issue) => placeholderReason(issue.reason)).length,
      missingUrlIssues: issues.filter((issue) => issue.reason.includes('缺少真实链接')).length,
      matrixOpenSlots: matrix.rows.filter((row) => !clean(row.selectedTitle) || !clean(row.selectedUrl)).length,
    },
    platforms,
    issues,
    replacementTemplateHeaders: REPLACEMENT_TEMPLATE_HEADERS,
    nextActions: [
      '先处理 blocker：样例/模板触点必须替换为真实高流量榜单或爆款内容链接。',
      '矩阵 open slot 用真实 title/url/rank/heatScore 回填，形成可采集触点。',
      '替换后重新导出执行包，再按任务卡采集真实评论和回复。',
      '禁止用示例文案、搜索页、登录页、错误页或无法追溯的链接填充触点。',
    ],
  }
}

export function renderMarketDemandTouchpointAuditMarkdown(
  audit: MarketDemandTouchpointAudit,
): string {
  return [
    '# 真实触点审计与替换清单',
    '',
    `生成时间：${audit.generatedAt}`,
    `目标：${audit.objective}`,
    `完成状态：${audit.completionStatus}`,
    `执行任务卡：${audit.summary.executionTasks}`,
    `雷达矩阵槽位：${audit.summary.matrixSlots}`,
    `问题：${audit.summary.issues}，blocker：${audit.summary.blockers}，warning：${audit.summary.warnings}`,
    `样例/模板问题：${audit.summary.placeholderIssues}，缺少真实链接：${audit.summary.missingUrlIssues}，矩阵待选槽：${audit.summary.matrixOpenSlots}`,
    '',
    '## 平台概览',
    '',
    '| 平台 | 问题 | blocker | warning | 样例/模板 | 缺链接 | 矩阵待选槽 |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: |',
    ...audit.platforms.map(
      (platform) =>
        `| ${platform.label} | ${platform.issues} | ${platform.blockers} | ${platform.warnings} | ${platform.placeholderIssues} | ${platform.missingUrlIssues} | ${platform.matrixOpenSlots} |`,
    ),
    '',
    '## 下一步',
    '',
    ...audit.nextActions.map((action, index) => `${index + 1}. ${action}`),
    '',
    '## 触点替换表',
    '',
    '| 严重性 | 平台 | 任务 | 当前标题 | 当前链接 | 原因 | 建议动作 | 回填标题 | 回填链接 |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- |',
    ...audit.issues.map(
      (issue) =>
        `| ${issue.severity} | ${issue.platformLabel} | ${escapeMarkdownCell(issue.taskName)} | ${escapeMarkdownCell(issue.currentTitle)} | ${escapeMarkdownCell(issue.currentUrl)} | ${escapeMarkdownCell(issue.reason)} | ${escapeMarkdownCell(issue.suggestedAction)} | ${issue.replacementTitle} | ${issue.replacementUrl} |`,
    ),
    '',
  ].join('\n')
}

export function renderMarketDemandTouchpointAuditCsv(
  audit: MarketDemandTouchpointAudit,
): string {
  return `\uFEFF${[
    REPLACEMENT_TEMPLATE_HEADERS.join(','),
    ...audit.issues.map((issue) =>
      REPLACEMENT_TEMPLATE_HEADERS.map((header) =>
        csvCell(issue[header as keyof MarketDemandTouchpointAuditIssue]),
      ).join(','),
    ),
  ].join('\n')}\n`
}

function auditExecutionTask(
  task: MarketDemandCollectionExecutionTask,
): MarketDemandTouchpointAuditIssue[] {
  const issues: MarketDemandTouchpointAuditIssue[] = []
  if (task.radarStatus === 'placeholder' || placeholderTaskText(task)) {
    issues.push(
      issue({
        id: `task:${task.platform}:${task.order}:${task.recommendedFileName}`,
        source: 'execution-pack',
        severity: 'blocker',
        platform: task.platform,
        platformLabel: task.platformLabel,
        taskName: task.taskName,
        radarSourceName: task.rankingSource,
        rankingSource: task.rankingSource,
        rank: task.rank,
        heatScore: task.heatScore,
        currentTitle: task.taskName,
        currentUrl: task.touchpointUrl,
        recommendedFileName: task.recommendedFileName,
        dropFilePath: task.dropFilePath,
        reason: '样例/模板触点，不能作为真实客户需求证据。',
        suggestedAction: task.replacementAction,
      }),
    )
  }
  if (!clean(task.touchpointUrl)) {
    issues.push(
      issue({
        id: `task-url:${task.platform}:${task.order}:${task.recommendedFileName}`,
        source: 'execution-pack',
        severity: 'blocker',
        platform: task.platform,
        platformLabel: task.platformLabel,
        taskName: task.taskName,
        radarSourceName: task.rankingSource,
        rankingSource: task.rankingSource,
        rank: task.rank,
        heatScore: task.heatScore,
        currentTitle: task.taskName,
        currentUrl: task.touchpointUrl,
        recommendedFileName: task.recommendedFileName,
        dropFilePath: task.dropFilePath,
        reason: '缺少真实链接，无法追溯评论来源。',
        suggestedAction: `补充${task.platformLabel}原文、微博正文、笔记、视频或作品链接。`,
      }),
    )
  }
  return issues
}

function auditMatrixTouchpoint(
  row: MarketDemandTrafficRadarTouchpoint,
): MarketDemandTouchpointAuditIssue[] {
  const issues: MarketDemandTouchpointAuditIssue[] = []
  const currentTitle = clean(row.selectedTitle) || row.suggestedDropboxTaskName || row.radarSourceName
  const currentUrl = clean(row.selectedUrl)
  const hasReplacement = Boolean(clean(row.selectedTitle) && currentUrl)
  const text = hasReplacement
    ? [row.selectedTitle, row.selectedUrl, row.suggestedDropboxTaskName, row.radarSourceName].join(' ')
    : [
        row.selectedTitle,
        row.selectedUrl,
        row.suggestedDropboxTaskName,
        row.suggestedRecommendedFileName,
        row.radarSourceName,
      ].join(' ')
  if (placeholderText(text)) {
    issues.push(
      issue({
        id: `matrix-placeholder:${row.slotId}`,
        source: 'traffic-radar-matrix',
        severity: 'blocker',
        platform: row.platform,
        platformLabel: row.platformLabel,
        taskName: row.suggestedDropboxTaskName || row.radarSourceName,
        radarSourceName: row.radarSourceName,
        rankingSource: row.radarSourceName,
        rank: row.selectedRank,
        heatScore: row.selectedHeatScore,
        currentTitle,
        currentUrl,
        recommendedFileName: row.suggestedRecommendedFileName,
        dropFilePath: row.suggestedDropFilePath,
        reason: '雷达矩阵含样例/模板触点。',
        suggestedAction: `用${row.platformLabel}真实高流量榜单/爆款内容替换 selectedTitle 与 selectedUrl。`,
      }),
    )
  }
  if (!clean(row.selectedTitle) || !currentUrl) {
    issues.push(
      issue({
        id: `matrix-open:${row.slotId}`,
        source: 'traffic-radar-matrix',
        severity: 'warning',
        platform: row.platform,
        platformLabel: row.platformLabel,
        taskName: row.suggestedDropboxTaskName || row.radarSourceName,
        radarSourceName: row.radarSourceName,
        rankingSource: row.radarSourceName,
        rank: row.selectedRank,
        heatScore: row.selectedHeatScore,
        currentTitle,
        currentUrl,
        recommendedFileName: row.suggestedRecommendedFileName,
        dropFilePath: row.suggestedDropFilePath,
        reason: '雷达矩阵槽位尚未回填真实标题或真实链接。',
        suggestedAction: `按规则选择${row.platformLabel}真实高流量内容，回填标题、链接、排名和热度。`,
      }),
    )
  }
  return issues
}

function issue(
  input: Omit<
    MarketDemandTouchpointAuditIssue,
    'replacementTitle' | 'replacementUrl' | 'replacementRank' | 'replacementHeatScore'
  >,
): MarketDemandTouchpointAuditIssue {
  return {
    ...input,
    replacementTitle: '',
    replacementUrl: '',
    replacementRank: '',
    replacementHeatScore: '',
  }
}

function buildPlatformSummary(
  issues: MarketDemandTouchpointAuditIssue[],
): MarketDemandTouchpointAuditPlatform[] {
  const platforms = [...new Set(issues.map((item) => item.platform))]
  return platforms
    .map((platform) => {
      const rows = issues.filter((issue) => issue.platform === platform)
      return {
        platform,
        label: PLATFORM_LABELS[platform] ?? platform,
        issues: rows.length,
        blockers: rows.filter((issue) => issue.severity === 'blocker').length,
        warnings: rows.filter((issue) => issue.severity === 'warning').length,
        placeholderIssues: rows.filter((issue) => placeholderReason(issue.reason)).length,
        missingUrlIssues: rows.filter((issue) => issue.reason.includes('缺少真实链接')).length,
        matrixOpenSlots: rows.filter((issue) => issue.reason.includes('尚未回填')).length,
      }
    })
    .sort((a, b) => b.blockers - a.blockers || b.warnings - a.warnings || a.platform.localeCompare(b.platform))
}

function issueSort(
  left: MarketDemandTouchpointAuditIssue,
  right: MarketDemandTouchpointAuditIssue,
): number {
  const severity = severityScore(right.severity) - severityScore(left.severity)
  if (severity !== 0) return severity
  return left.platform.localeCompare(right.platform) || left.taskName.localeCompare(right.taskName)
}

function severityScore(value: MarketDemandTouchpointAuditSeverity): number {
  return value === 'blocker' ? 2 : 1
}

function placeholderTaskText(task: MarketDemandCollectionExecutionTask): boolean {
  const primaryText = [
    task.taskName,
    task.rankingSource,
    task.rank,
    task.heatScore,
    task.touchpointUrl,
  ].join(' ')
  if (placeholderText(primaryText)) return true
  return !task.touchpointUrl && placeholderText(task.recommendedFileName)
}

function placeholderText(value: string): boolean {
  return /样例|示例|模板|placeholder|example|sample|待替换|求推荐样例/i.test(value)
}

function placeholderReason(value: string): boolean {
  return value.includes('样例') || value.includes('模板')
}

function clean(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

function escapeMarkdownCell(value: unknown): string {
  return String(value ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ')
}

function csvCell(value: unknown): string {
  const text = String(value ?? '')
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}
