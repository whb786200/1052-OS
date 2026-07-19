import { getMarketDemandCompletionAudit } from './market-demand.completion.js'
import { getMarketDemandDropboxStatus, type MarketDemandDropboxTask } from './market-demand.dropbox.js'
import { getMarketDemandTrafficRadar, type MarketDemandTrafficRadarSource } from './market-demand.traffic-radar.js'
import {
  findMarketDemandTouchpointReplacementForMatrixRow,
  getMarketDemandTouchpointReplacementStore,
  type MarketDemandTouchpointReplacementStore,
} from './market-demand.touchpoint-replacements.js'
import type { MarketPlatform } from './market-demand.types.js'

export type MarketDemandTrafficRadarTouchpointStatus =
  | 'required-gap'
  | 'needs-source-selection'
  | 'dropbox-ready'
  | 'imported'

export type MarketDemandTrafficRadarTouchpoint = {
  order: number
  slotId: string
  platform: MarketPlatform
  platformLabel: string
  radarSourceId: string
  radarSourceName: string
  radarSourceUrl: string
  accessMode: string
  sourcePriority: number
  slotIndex: number
  slotCount: number
  status: MarketDemandTrafficRadarTouchpointStatus
  currentEvidence: string
  targetCommentRows: number
  targetReplyRows: number
  selectedTitle: string
  selectedUrl: string
  selectedRank: string
  selectedHeatScore: string
  suggestedDropboxTaskName: string
  suggestedRecommendedFileName: string
  suggestedDropFilePath: string
  selectionRule: string
  captureRoute: string
  exportExpectation: string
  acceptanceGate: string
}

export type MarketDemandTrafficRadarMatrix = {
  generatedAt: string
  objective: '客户需求报告'
  status: 'complete' | 'incomplete'
  totalSlots: number
  previewLimit: number
  summary: {
    totalSlots: number
    previewSlots: number
    requiredGapSlots: number
    mappedDropboxSlots: number
    targetCommentRows: number
    targetReplyRows: number
    missingRequiredPlatforms: MarketPlatform[]
  }
  rows: MarketDemandTrafficRadarTouchpoint[]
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

const STATUS_PRIORITY: Record<string, number> = {
  missing: 1,
  'needs-review': 2,
  present: 3,
  ready: 4,
  imported: 5,
}

export async function getMarketDemandTrafficRadarMatrix(
  previewLimit = 20,
): Promise<MarketDemandTrafficRadarMatrix> {
  const [radar, dropbox, audit, replacements] = await Promise.all([
    Promise.resolve(getMarketDemandTrafficRadar()),
    getMarketDemandDropboxStatus(),
    getMarketDemandCompletionAudit(),
    getMarketDemandTouchpointReplacementStore(),
  ])
  const evidenceByPlatform = new Map(audit.platforms.map((item) => [item.platform, item]))
  const missingRequired = new Set(
    audit.platforms
      .filter((item) => item.requiredForCompletion && item.status === 'fail')
      .map((item) => item.platform),
  )
  const tasksByPlatform = groupDropboxTasks(dropbox.tasks)
  const allRows = radar.sources
    .flatMap((source) =>
      buildTouchpointRows({
        source,
        evidence: evidenceByPlatform.get(source.platform),
        missingRequired: missingRequired.has(source.platform),
        tasks: tasksByPlatform.get(source.platform) ?? [],
        replacements,
      }),
    )
    .map((row, index) => ({ ...row, order: index + 1 }))

  const rows = allRows.slice(0, Math.max(1, previewLimit))
  return {
    generatedAt: new Date().toISOString(),
    objective: '客户需求报告',
    status: audit.status,
    totalSlots: allRows.length,
    previewLimit,
    summary: {
      totalSlots: allRows.length,
      previewSlots: rows.length,
      requiredGapSlots: allRows.filter((row) => row.status === 'required-gap').length,
      mappedDropboxSlots: allRows.filter((row) => Boolean(row.suggestedDropFilePath)).length,
      targetCommentRows: allRows.reduce((total, row) => total + row.targetCommentRows, 0),
      targetReplyRows: allRows.reduce((total, row) => total + row.targetReplyRows, 0),
      missingRequiredPlatforms: [...missingRequired],
    },
    rows,
  }
}

export async function getMarketDemandTrafficRadarMatrixFull(): Promise<MarketDemandTrafficRadarMatrix> {
  const matrix = await getMarketDemandTrafficRadarMatrix(Number.MAX_SAFE_INTEGER)
  return {
    ...matrix,
    previewLimit: matrix.totalSlots,
    summary: {
      ...matrix.summary,
      previewSlots: matrix.rows.length,
    },
  }
}

export function renderMarketDemandTrafficRadarMatrixMarkdown(
  matrix: MarketDemandTrafficRadarMatrix,
): string {
  return [
    '# 全网流量雷达触点矩阵',
    '',
    `生成时间：${matrix.generatedAt}`,
    `目标：${matrix.objective}`,
    `完成状态：${matrix.status}`,
    '',
    '## 总览',
    '',
    `- 触点槽位：${matrix.summary.totalSlots}`,
    `- 预览槽位：${matrix.summary.previewSlots}`,
    `- 缺口槽位：${matrix.summary.requiredGapSlots}`,
    `- 已映射投递箱槽位：${matrix.summary.mappedDropboxSlots}`,
    `- 目标评论/回复：${matrix.summary.targetCommentRows} / ${matrix.summary.targetReplyRows}`,
    `- 缺口平台：${matrix.summary.missingRequiredPlatforms.map((platform) => PLATFORM_LABELS[platform] ?? platform).join('、') || '暂无'}`,
    '',
    '## 触点槽位',
    '',
    '| 序号 | 平台 | 状态 | 雷达源 | 槽位 | 目标评论/回复 | 建议投递文件 | 待填原文 | 选题规则 |',
    '| ---: | --- | --- | --- | ---: | ---: | --- | --- | --- |',
    ...matrix.rows.map((row) =>
      `| ${row.order} | ${escapeMarkdownCell(row.platformLabel)} | ${statusLabel(row.status)} | ${escapeMarkdownCell(row.radarSourceName)} | ${row.slotIndex}/${row.slotCount} | ${row.targetCommentRows}/${row.targetReplyRows} | ${escapeMarkdownCell(row.suggestedRecommendedFileName || row.suggestedDropFilePath || '待分配')} | ${escapeMarkdownCell(row.selectedUrl || '采集时填入')} | ${escapeMarkdownCell(row.selectionRule)} |`,
    ),
    '',
    '## 执行规则',
    '',
    '1. 每一行是一个待选择的爆文、热榜词条、视频、笔记或作品触点，不是已经完成采集的数据。',
    '2. `selectedTitle`、`selectedUrl`、`selectedRank`、`selectedHeatScore` 在实际采集时回填。',
    '3. 评论及回复必须来自授权可访问的原平台页面或用户提供导出，不绕过登录、验证码、签名、频率限制或访问权限。',
    '4. 回填完成后按建议投递文件或平台投递箱模板导入，完成后重新运行客户需求报告审计。',
    '',
  ].join('\n')
}

export function renderMarketDemandTrafficRadarMatrixCsv(
  rows: MarketDemandTrafficRadarTouchpoint[],
): string {
  const headers: Array<keyof MarketDemandTrafficRadarTouchpoint> = [
    'order',
    'slotId',
    'platform',
    'platformLabel',
    'radarSourceId',
    'radarSourceName',
    'radarSourceUrl',
    'accessMode',
    'sourcePriority',
    'slotIndex',
    'slotCount',
    'status',
    'currentEvidence',
    'targetCommentRows',
    'targetReplyRows',
    'selectedTitle',
    'selectedUrl',
    'selectedRank',
    'selectedHeatScore',
    'suggestedDropboxTaskName',
    'suggestedRecommendedFileName',
    'suggestedDropFilePath',
    'selectionRule',
    'captureRoute',
    'exportExpectation',
    'acceptanceGate',
  ]
  return `\uFEFF${[headers.join(','), ...rows.map((row) => headers.map((header) => csvCell(row[header])).join(','))].join('\n')}\n`
}

export function renderMarketDemandTrafficRadarCollectionTemplateCsv(
  rows: MarketDemandTrafficRadarTouchpoint[],
): string {
  const headers = [
    'slotId',
    'recommendedFileName',
    'dropFilePath',
    'targetCommentRows',
    'targetReplyRows',
    'platform',
    'sourceName',
    'rankingSource',
    'rank',
    'heatScore',
    'rowType',
    'currentStatus',
    'collectionHint',
    'acceptanceGate',
    'radarSourceName',
    'radarSourceUrl',
    'selectionRule',
    'captureRoute',
    'publishedAt',
    'articleTitle',
    'articleUrl',
    'author',
    'content',
    'replyTo',
  ]
  const routableRows = rows.filter((row) => row.suggestedDropFilePath)
  const templateRows = routableRows.flatMap((row) => [
    collectionTemplateRow(row, 'comment'),
    collectionTemplateRow(row, 'reply'),
  ])
  return `\uFEFF${[
    headers.join(','),
    ...templateRows.map((row) => headers.map((header) => csvCell(row[header])).join(',')),
  ].join('\n')}\n`
}

function collectionTemplateRow(
  row: MarketDemandTrafficRadarTouchpoint,
  rowType: 'comment' | 'reply',
): Record<string, string | number> {
  return {
    slotId: row.slotId,
    recommendedFileName: row.suggestedRecommendedFileName,
    dropFilePath: row.suggestedDropFilePath,
    targetCommentRows: row.targetCommentRows,
    targetReplyRows: row.targetReplyRows,
    platform: row.platform,
    sourceName: row.suggestedDropboxTaskName || `${row.platformLabel} · ${row.radarSourceName}`,
    rankingSource: row.radarSourceName,
    rank: row.selectedRank,
    heatScore: row.selectedHeatScore,
    rowType,
    currentStatus: row.status,
    collectionHint:
      rowType === 'reply'
        ? '填真实二级回复；replyTo 填被回复用户、评论ID或原评论摘要'
        : '填真实一级评论；不要填写示例文案、榜单标题或采集失败页',
    acceptanceGate: row.acceptanceGate,
    radarSourceName: row.radarSourceName,
    radarSourceUrl: row.radarSourceUrl,
    selectionRule: row.selectionRule,
    captureRoute: row.captureRoute,
    publishedAt: '',
    articleTitle: row.selectedTitle,
    articleUrl: row.selectedUrl,
    author: '',
    content: '',
    replyTo: rowType === 'reply' ? '' : '',
  }
}

function buildTouchpointRows(input: {
  source: MarketDemandTrafficRadarSource
  evidence?: { rawSamples: number; demandSignals: number; replies: number }
  missingRequired: boolean
  tasks: MarketDemandDropboxTask[]
  replacements: MarketDemandTouchpointReplacementStore
}): MarketDemandTrafficRadarTouchpoint[] {
  const slotCount = Math.max(1, input.source.targetTouchpoints)
  const perSlotComments = Math.ceil(input.source.targetCommentRows / slotCount)
  const perSlotReplies = Math.ceil(input.source.targetReplyRows / slotCount)
  const currentEvidence = input.evidence
    ? `samples=${input.evidence.rawSamples}; signals=${input.evidence.demandSignals}; replies=${input.evidence.replies}`
    : 'no platform evidence'
  return Array.from({ length: slotCount }, (_, index) => {
    const task = input.tasks[index % Math.max(1, input.tasks.length)]
    const status = touchpointStatus(input.missingRequired, task)
    const base = {
      order: 0,
      slotId: `${input.source.id}-${String(index + 1).padStart(2, '0')}`,
      platform: input.source.platform,
      platformLabel: input.source.label,
      radarSourceId: input.source.id,
      radarSourceName: input.source.name,
      radarSourceUrl: input.source.url,
      accessMode: input.source.accessMode,
      sourcePriority: input.source.priority,
      slotIndex: index + 1,
      slotCount,
      status,
      currentEvidence,
      targetCommentRows: perSlotComments,
      targetReplyRows: perSlotReplies,
      selectedTitle: '',
      selectedUrl: '',
      selectedRank: '',
      selectedHeatScore: '',
      suggestedDropboxTaskName: task?.name ?? '',
      suggestedRecommendedFileName: task?.recommendedFileName ?? '',
      suggestedDropFilePath: task?.dropFilePath ?? '',
      selectionRule: input.source.selectionRule,
      captureRoute: input.source.captureRoute,
      exportExpectation: input.source.exportExpectation,
      acceptanceGate: '真实评论/回复；可追溯原文 URL；保留作者、时间、回复关系；不得包含登录/验证码/错误页。',
    }
    const replacement = findMarketDemandTouchpointReplacementForMatrixRow(input.replacements, base)
    return {
      ...base,
      selectedTitle: replacement?.replacementTitle || base.selectedTitle,
      selectedUrl: replacement?.replacementUrl || base.selectedUrl,
      selectedRank: replacement?.replacementRank || base.selectedRank,
      selectedHeatScore: replacement?.replacementHeatScore || base.selectedHeatScore,
      suggestedDropboxTaskName: replacement?.replacementTitle || base.suggestedDropboxTaskName,
      suggestedRecommendedFileName:
        replacement?.recommendedFileName || base.suggestedRecommendedFileName,
      suggestedDropFilePath: replacement?.dropFilePath || base.suggestedDropFilePath,
    }
  })
}

function groupDropboxTasks(tasks: MarketDemandDropboxTask[]): Map<MarketPlatform, MarketDemandDropboxTask[]> {
  const groups = new Map<MarketPlatform, MarketDemandDropboxTask[]>()
  for (const task of tasks) {
    const list = groups.get(task.platform) ?? []
    list.push(task)
    groups.set(task.platform, list)
  }
  for (const [platform, list] of groups.entries()) {
    groups.set(
      platform,
      [...list].sort(
        (left, right) =>
          (STATUS_PRIORITY[left.status] ?? 99) - (STATUS_PRIORITY[right.status] ?? 99) ||
          left.name.localeCompare(right.name, 'zh-CN'),
      ),
    )
  }
  return groups
}

function touchpointStatus(
  missingRequired: boolean,
  task: MarketDemandDropboxTask | undefined,
): MarketDemandTrafficRadarTouchpointStatus {
  if (task?.status === 'imported') return 'imported'
  if (task?.status === 'ready') return 'dropbox-ready'
  if (missingRequired) return 'required-gap'
  return 'needs-source-selection'
}

function statusLabel(value: MarketDemandTrafficRadarTouchpointStatus): string {
  if (value === 'required-gap') return '缺口优先'
  if (value === 'dropbox-ready') return '投递箱 ready'
  if (value === 'imported') return '已入库'
  return '待选触点'
}

function csvCell(value: unknown): string {
  const text = value == null ? '' : String(value)
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

function escapeMarkdownCell(value: string): string {
  return value.replace(/\|/g, '\\|').replace(/\n/g, ' ')
}
