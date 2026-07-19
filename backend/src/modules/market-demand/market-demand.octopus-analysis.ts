import { getMarketDemandDashboard } from './market-demand.service.js'
import type {
  MarketDemandCollectionLineInsight,
  MarketDemandDashboard,
  MarketDemandOctopusSynthesis,
  MarketPlatform,
} from './market-demand.types.js'

export type MarketDemandOctopusLineAnalysis = {
  id: string
  lineName: string
  platform: MarketPlatform
  platformLabel: string
  status: string
  touchpoints: number
  sampledTouchpoints: string
  dropboxTasks: number
  dropboxReady: number
  dropboxImported: number
  dropboxMissing: number
  dropboxNeedsReview: number
  targetCommentRows: number
  targetReplyRows: number
  samples: number
  demandSignals: number
  signalRate: number
  topDemand: string
  personaSignals: string[]
  demandVolume: string
  urgency: string
  budget: string
  collectionPlan: string
  roughAnalysis: string
  productHint: string
  nextAction: string
}

export type MarketDemandOctopusAnalysisPackage = {
  generatedAt: string
  objective: '客户需求报告'
  readiness: {
    status: string
    score: number
    summary: string
  }
  totals: {
    observations: number
    demandSignals: number
    lines: number
    touchpoints: number
    targetCommentRows: number
    targetReplyRows: number
    dropboxTasks: number
    dropboxReady: number
    dropboxImported: number
    dropboxMissing: number
  }
  synthesis: MarketDemandOctopusSynthesis
  highLevelFindings: string[]
  customerLock: {
    targetCustomer: string
    priorityDemand: string
    demandVolume: string
    urgency: string
    budgetEvidence: string
    productDirection: string
  }
  lines: MarketDemandOctopusLineAnalysis[]
  nextActions: string[]
  caveats: string[]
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

export async function getMarketDemandOctopusAnalysis(): Promise<MarketDemandOctopusAnalysisPackage> {
  return buildMarketDemandOctopusAnalysis(await getMarketDemandDashboard())
}

export function buildMarketDemandOctopusAnalysis(
  dashboard: MarketDemandDashboard,
): MarketDemandOctopusAnalysisPackage {
  const lines = dashboard.collectionLineInsights.map(lineAnalysis)
  const targetCommentRows = lines.reduce((sum, line) => sum + line.targetCommentRows, 0)
  const targetReplyRows = lines.reduce((sum, line) => sum + line.targetReplyRows, 0)
  const dropboxTasks = lines.reduce((sum, line) => sum + line.dropboxTasks, 0)
  const dropboxReady = lines.reduce((sum, line) => sum + line.dropboxReady, 0)
  const dropboxImported = lines.reduce((sum, line) => sum + line.dropboxImported, 0)
  const dropboxMissing = lines.reduce((sum, line) => sum + line.dropboxMissing, 0)
  const observations = metricValue(dashboard, 'observations')
  const demandSignals = metricValue(dashboard, 'demandSignals')

  return {
    generatedAt: dashboard.generatedAt,
    objective: '客户需求报告',
    readiness: {
      status: dashboard.readiness.status,
      score: dashboard.readiness.score,
      summary: dashboard.readiness.summary,
    },
    totals: {
      observations,
      demandSignals,
      lines: lines.length,
      touchpoints: dashboard.octopusSynthesis.touchpointCount,
      targetCommentRows,
      targetReplyRows,
      dropboxTasks,
      dropboxReady,
      dropboxImported,
      dropboxMissing,
    },
    synthesis: dashboard.octopusSynthesis,
    highLevelFindings: highLevelFindings(dashboard, lines),
    customerLock: {
      targetCustomer: dashboard.octopusSynthesis.targetCustomer,
      priorityDemand: dashboard.octopusSynthesis.priorityDemand,
      demandVolume: dashboard.octopusSynthesis.demandVolumeLabel,
      urgency: dashboard.octopusSynthesis.urgencyLabel,
      budgetEvidence: dashboard.octopusSynthesis.budgetEvidenceLabel,
      productDirection: dashboard.octopusSynthesis.productDirection,
    },
    lines,
    nextActions: nextActions(lines, dashboard.octopusSynthesis.caveats),
    caveats: dashboard.octopusSynthesis.caveats,
  }
}

export function renderMarketDemandOctopusAnalysisMarkdown(
  analysis: MarketDemandOctopusAnalysisPackage,
): string {
  return [
    '# 八爪鱼线路分析包',
    '',
    `生成时间：${analysis.generatedAt}`,
    `目标：${analysis.objective}`,
    `成熟度：${analysis.readiness.score}/100（${analysis.readiness.status}）`,
    `样本/需求证据：${analysis.totals.observations} / ${analysis.totals.demandSignals}`,
    `线路/触点：${analysis.totals.lines} / ${analysis.totals.touchpoints}`,
    `投递任务：${analysis.totals.dropboxTasks}（ready ${analysis.totals.dropboxReady}，已入库 ${analysis.totals.dropboxImported}，缺文件 ${analysis.totals.dropboxMissing}）`,
    `目标评论/回复：${analysis.totals.targetCommentRows} / ${analysis.totals.targetReplyRows}`,
    '',
    '## 一、高维分析层',
    '',
    ...analysis.highLevelFindings.map((item) => `- ${item}`),
    '',
    '## 二、精准锁定',
    '',
    `- 客户画像：${analysis.customerLock.targetCustomer}`,
    `- 优先需求：${analysis.customerLock.priorityDemand}`,
    `- 需求量：${analysis.customerLock.demandVolume}`,
    `- 急迫程度：${analysis.customerLock.urgency}`,
    `- 费用/预算依据：${analysis.customerLock.budgetEvidence}`,
    `- 产品针对性：${analysis.customerLock.productDirection}`,
    '',
    '## 三、线路粗分析',
    '',
    '| 线路 | 平台 | 状态 | 触点 | 投递箱 | 目标评论/回复 | 样本 | 证据 | 信号率 | 主需求 | 需求量 | 急迫度 | 预算 | 下一步 |',
    '| --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: | --- | --- | --- | --- | --- |',
    ...analysis.lines.map((line) =>
      [
        line.lineName,
        line.platformLabel,
        line.status,
        `${line.touchpoints}（${line.sampledTouchpoints}）`,
        `${line.dropboxTasks} 任务 / ready ${line.dropboxReady} / 入库 ${line.dropboxImported} / 缺 ${line.dropboxMissing}`,
        `${line.targetCommentRows}/${line.targetReplyRows}`,
        String(line.samples),
        String(line.demandSignals),
        `${Math.round(line.signalRate * 100)}%`,
        line.topDemand,
        line.demandVolume,
        line.urgency,
        line.budget,
        line.nextAction,
      ].map(escapeMarkdownCell).join(' | '),
    ).map((row) => `| ${row} |`),
    '',
    '## 四、代表线路说明',
    '',
    ...analysis.lines.slice(0, 8).map((line, index) =>
      [
        `### ${index + 1}. ${line.lineName}`,
        '',
        `- 采集计划：${line.collectionPlan}`,
        `- 线路判断：${line.roughAnalysis}`,
        `- 画像信号：${line.personaSignals.join('、') || '暂无'}`,
        `- 产品提示：${line.productHint}`,
        `- 下一步：${line.nextAction}`,
      ].join('\n'),
    ),
    '',
    '## 五、下一步',
    '',
    ...analysis.nextActions.map((item, index) => `${index + 1}. ${item}`),
    '',
    '## 六、注意事项',
    '',
    ...(analysis.caveats.length
      ? analysis.caveats.map((item) => `- ${item}`)
      : ['- 暂无额外注意事项。']),
    '',
  ].join('\n')
}

export function renderMarketDemandOctopusAnalysisCsv(
  analysis: MarketDemandOctopusAnalysisPackage,
): string {
  const headers = [
    'lineName',
    'platform',
    'platformLabel',
    'status',
    'touchpoints',
    'sampledTouchpoints',
    'dropboxTasks',
    'dropboxReady',
    'dropboxImported',
    'dropboxMissing',
    'dropboxNeedsReview',
    'targetCommentRows',
    'targetReplyRows',
    'samples',
    'demandSignals',
    'signalRate',
    'topDemand',
    'personaSignals',
    'demandVolume',
    'urgency',
    'budget',
    'collectionPlan',
    'roughAnalysis',
    'productHint',
    'nextAction',
  ]
  const rows = analysis.lines.map((line) => ({
    lineName: line.lineName,
    platform: line.platform,
    platformLabel: line.platformLabel,
    status: line.status,
    touchpoints: line.touchpoints,
    sampledTouchpoints: line.sampledTouchpoints,
    dropboxTasks: line.dropboxTasks,
    dropboxReady: line.dropboxReady,
    dropboxImported: line.dropboxImported,
    dropboxMissing: line.dropboxMissing,
    dropboxNeedsReview: line.dropboxNeedsReview,
    targetCommentRows: line.targetCommentRows,
    targetReplyRows: line.targetReplyRows,
    samples: line.samples,
    demandSignals: line.demandSignals,
    signalRate: line.signalRate,
    topDemand: line.topDemand,
    personaSignals: line.personaSignals.join(' / '),
    demandVolume: line.demandVolume,
    urgency: line.urgency,
    budget: line.budget,
    collectionPlan: line.collectionPlan,
    roughAnalysis: line.roughAnalysis,
    productHint: line.productHint,
    nextAction: line.nextAction,
  }))
  return `\uFEFF${[
    headers.join(','),
    ...rows.map((row) => headers.map((header) => csvCell(row[header as keyof typeof row])).join(',')),
  ].join('\n')}\n`
}

function lineAnalysis(line: MarketDemandCollectionLineInsight): MarketDemandOctopusLineAnalysis {
  return {
    id: line.id,
    lineName: line.lineName,
    platform: line.platform,
    platformLabel: PLATFORM_LABELS[line.platform] ?? line.platform,
    status: line.lineStatusLabel,
    touchpoints: line.touchpointCount,
    sampledTouchpoints: line.coverageLabel,
    dropboxTasks: line.dropboxTaskCount,
    dropboxReady: line.dropboxReadyCount,
    dropboxImported: line.dropboxImportedCount,
    dropboxMissing: line.dropboxMissingCount,
    dropboxNeedsReview: line.dropboxNeedsReviewCount,
    targetCommentRows: line.targetCommentRows,
    targetReplyRows: line.targetReplyRows,
    samples: line.sampleCount,
    demandSignals: line.demandSignalCount,
    signalRate: line.signalRate,
    topDemand: line.topDemandLabel,
    personaSignals: line.topPersonaSignals,
    demandVolume: line.demandVolumeLabel,
    urgency: line.urgencyLabel,
    budget: line.budgetLabel,
    collectionPlan: line.collectionPlanLabel,
    roughAnalysis: line.evidenceSummary,
    productHint: line.productHint,
    nextAction: line.nextAction,
  }
}

function highLevelFindings(
  dashboard: MarketDemandDashboard,
  lines: MarketDemandOctopusLineAnalysis[],
): string[] {
  const activeLines = lines.filter((line) => line.demandSignals > 0).length
  const plannedLines = lines.filter((line) => line.dropboxTasks > 0).length
  const missingLines = lines.filter((line) => line.dropboxMissing > 0)
  const strongest = lines[0]
  return [
    strongest
      ? `当前最强线路为「${strongest.lineName}」，有效证据 ${strongest.demandSignals} 条，样本 ${strongest.samples} 条。`
      : '当前尚无可排序采集线路。',
    `已有 ${activeLines} 条线路进入证据统计，${plannedLines} 条线路有投递箱采集任务。`,
    `投递箱仍有 ${missingLines.reduce((sum, line) => sum + line.dropboxMissing, 0)} 个目标文件缺真实评论/回复，补齐后才能进入完成度审计。`,
    `高维汇总指向「${dashboard.octopusSynthesis.targetCustomer}」和「${dashboard.octopusSynthesis.priorityDemand}」，产品方向为：${dashboard.octopusSynthesis.productDirection}`,
  ]
}

function nextActions(lines: MarketDemandOctopusLineAnalysis[], caveats: string[]): string[] {
  const actions: string[] = []
  const missing = lines.filter((line) => line.dropboxMissing > 0)
  const needsReview = lines.filter((line) => line.dropboxNeedsReview > 0)
  const noEvidence = lines.filter((line) => line.dropboxTasks > 0 && line.demandSignals === 0)
  if (missing.length) {
    actions.push(
      `优先补齐 ${missing.slice(0, 4).map((line) => `${line.platformLabel}-${line.lineName}`).join('、')} 的投递箱缺文件。`,
    )
  }
  if (needsReview.length) {
    actions.push(
      `复核 ${needsReview.length} 条线路的投递文件，重点检查 articleUrl、author、publishedAt、replyTo 和登录/验证码内容。`,
    )
  }
  if (noEvidence.length) {
    actions.push(
      `对 ${noEvidence.slice(0, 4).map((line) => line.platformLabel).join('、')} 等零证据线路先导入小样本，验证评论/回复是否能形成需求信号。`,
    )
  }
  actions.push('每次回填评论模板后先跑预检/离线审计，再批量入库，最后重新生成客户需求报告和完成度审计。')
  if (caveats.length) actions.push('报告对外使用前逐条处理注意事项，避免把单平台结论误判为全网需求。')
  return [...new Set(actions)]
}

function metricValue(dashboard: MarketDemandDashboard, key: string): number {
  return dashboard.metrics.find((metric) => metric.key === key)?.value ?? 0
}

function escapeMarkdownCell(value: unknown): string {
  return String(value ?? '').replace(/\\|/g, '\\|').replace(/\n/g, '<br>')
}

function csvCell(value: unknown): string {
  const text = String(value ?? '')
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}
