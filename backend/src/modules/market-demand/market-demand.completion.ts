import fs from 'node:fs/promises'
import path from 'node:path'
import { config } from '../../config.js'
import { getMarketDemandDashboard } from './market-demand.service.js'
import type {
  MarketDemandObservation,
  MarketDemandReadiness,
  MarketDemandReport,
  MarketDemandState,
  MarketPlatform,
} from './market-demand.types.js'

export type MarketDemandCompletionGateStatus = 'pass' | 'warn' | 'fail'

export type MarketDemandCompletionGate = {
  id: string
  requirement: string
  status: MarketDemandCompletionGateStatus
  evidence: string
  nextAction?: string
}

export type MarketDemandCompletionPlatformEvidence = {
  platform: MarketPlatform
  label: string
  rawSamples: number
  demandSignals: number
  replies: number
  requiredForCompletion: boolean
  status: MarketDemandCompletionGateStatus
}

export type MarketDemandCompletionPipelineSummary = {
  file?: string
  generatedAt?: string
  scanned: number
  filesPresent: number
  ready: number
  imported: number
  normalizedRows: number
  acceptedRows: number
  dryRun?: boolean
}

export type MarketDemandCompletionAudit = {
  generatedAt: string
  objective: '客户需求报告'
  complete: boolean
  status: 'complete' | 'incomplete'
  failedGates: number
  missingRequiredPlatforms: MarketPlatform[]
  observations: number
  demandSignals: number
  sources: number
  latestReport?: {
    fileName: string
    generatedAt: string
    observationCount: number
    opportunityCount: number
  }
  latestImportAt?: string
  readiness: MarketDemandReadiness
  totals: {
    observations: number
    demandSignals: number
    sources: number
  }
  pipeline?: MarketDemandCompletionPipelineSummary
  collectionDropbox?: {
    file: string
    tasks: number
  }
  platforms: MarketDemandCompletionPlatformEvidence[]
  gates: MarketDemandCompletionGate[]
  blockingGaps: Array<{
    id: string
    requirement: string
    evidence: string
    nextAction?: string
  }>
}

export type MarketDemandCompletionAuditOptions = {
  pipelinePath?: string
}

const REPORT_DIR = path.join(config.dataDir, 'market-demand', 'reports')
const STATE_FILE = path.join(config.dataDir, 'market-demand', 'state.json')
const COLLECTION_DROPBOX_ROOT = path.join(config.dataDir, 'market-demand', 'exports', 'collection-dropbox')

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

const REQUIRED_HIGH_FLOW_PLATFORMS: MarketPlatform[] = [
  'wechat',
  'weibo',
  'xiaohongshu',
  'douyin',
  'kuaishou',
]
const SUPPORTING_HIGH_FLOW_PLATFORMS: MarketPlatform[] = ['bilibili', 'zhihu']
const AUXILIARY_PLATFORMS: MarketPlatform[] = ['v2ex', 'stackexchange', 'other']
const MIN_TOTAL_OBSERVATIONS = 200
const MIN_TOTAL_DEMAND_SIGNALS = 100

export async function getMarketDemandCompletionAudit(
  options: MarketDemandCompletionAuditOptions = {},
): Promise<MarketDemandCompletionAudit> {
  const [dashboard, state, latestPipeline, latestManifest] = await Promise.all([
    getMarketDemandDashboard(),
    readState(),
    readLatestPipeline(options.pipelinePath),
    readLatestManifestSummary(),
  ])

  const platforms = buildPlatformEvidence(state.observations, dashboard)
  const latestReport = dashboard.recentReports[0]
  const latestImportAt = latestImportTime(state)
  const totalObservations = metricValue(dashboard.metrics, 'observations')
  const totalDemandSignals = metricValue(dashboard.metrics, 'demandSignals')
  const gates = buildGates({
    latestReport,
    latestImportAt,
    pipeline: latestPipeline,
    manifestTasks: latestManifest?.tasks ?? 0,
    platformEvidence: platforms,
    readinessScore: dashboard.readiness.score,
    readinessStatus: dashboard.readiness.status,
    totalObservations,
    totalDemandSignals,
  })
  const complete = gates.every((gate) => gate.status !== 'fail')
  const failedGates = gates.filter((gate) => gate.status === 'fail').length
  const missingRequiredPlatforms = platforms
    .filter((item) => item.requiredForCompletion && item.status === 'fail')
    .map((item) => item.platform)
  const totalSources = metricValue(dashboard.metrics, 'sources')

  return {
    generatedAt: new Date().toISOString(),
    objective: '客户需求报告',
    complete,
    status: complete ? 'complete' : 'incomplete',
    failedGates,
    missingRequiredPlatforms,
    observations: totalObservations,
    demandSignals: totalDemandSignals,
    sources: totalSources,
    latestReport: latestReport
      ? {
          fileName: latestReport.fileName,
          generatedAt: latestReport.generatedAt,
          observationCount: latestReport.observationCount,
          opportunityCount: latestReport.opportunityCount,
        }
      : undefined,
    latestImportAt,
    readiness: dashboard.readiness,
    totals: {
      observations: totalObservations,
      demandSignals: totalDemandSignals,
      sources: totalSources,
    },
    pipeline: latestPipeline,
    collectionDropbox: latestManifest,
    platforms,
    gates,
    blockingGaps: gates
      .filter((gate) => gate.status === 'fail')
      .map((gate) => ({
        id: gate.id,
        requirement: gate.requirement,
        evidence: gate.evidence,
        nextAction: gate.nextAction,
      })),
  }
}

export function renderMarketDemandCompletionAuditMarkdown(
  result: MarketDemandCompletionAudit,
  dateLabel = localDateStamp(),
): string {
  return [
    '# 客户需求报告完成度审计',
    '',
    `生成时间：${result.generatedAt}`,
    `目标：${result.objective}`,
    `结论：${result.complete ? '已完成' : '未完成'}`,
    '',
    '## 当前证据',
    '',
    `- 最新报告：${result.latestReport?.fileName ?? '未发现'}`,
    `- 报告生成时间：${result.latestReport?.generatedAt ?? '未发现'}`,
    `- 最近导入时间：${result.latestImportAt ?? '未发现'}`,
    `- 样本/需求证据：${result.totals.observations} / ${result.totals.demandSignals}`,
    `- 成熟度：${result.readiness.score}/100 ${result.readiness.status}`,
    `- 授权采集流水线：${result.pipeline ? `${path.basename(result.pipeline.file ?? '')}，filesPresent=${result.pipeline.filesPresent}，normalizedRows=${result.pipeline.normalizedRows}，acceptedRows=${result.pipeline.acceptedRows}` : '未发现'}`,
    `- 采集任务清单：${result.collectionDropbox ? `${result.collectionDropbox.tasks} 个触点` : '未发现'}`,
    '',
    result.complete
      ? '> 当前证据已满足完成门槛，可以把报告作为阶段性全网客户需求报告。'
      : '> 当前报告只能作为阶段性假设与补采清单，不能声明为完整的全网客户需求报告。',
    '',
    '## 平台证据',
    '',
    '| 平台 | 必需 | 原始样本 | 有效需求 | 回复链 | 状态 |',
    '| --- | --- | ---: | ---: | ---: | --- |',
    ...result.platforms.map(
      (item) =>
        `| ${item.label} | ${item.requiredForCompletion ? '是' : '否'} | ${item.rawSamples} | ${item.demandSignals} | ${item.replies} | ${statusLabel(item.status)} |`,
    ),
    '',
    '## 完成门槛',
    '',
    '| 状态 | 门槛 | 当前证据 | 下一步 |',
    '| --- | --- | --- | --- |',
    ...result.gates.map(
      (gate) =>
        `| ${statusLabel(gate.status)} | ${escapePipe(gate.requirement)} | ${escapePipe(gate.evidence)} | ${escapePipe(gate.nextAction ?? '')} |`,
    ),
    '',
    '## 阻塞缺口',
    '',
    ...(result.blockingGaps.length
      ? result.blockingGaps.flatMap((gap) => [
          `### ${gap.id}`,
          '',
          `- 要求：${gap.requirement}`,
          `- 证据：${gap.evidence}`,
          `- 下一步：${gap.nextAction ?? '继续补证'}`,
          '',
        ])
      : ['无。', '']),
    '## 可复验命令',
    '',
    '```powershell',
    'cd D:\\1052-OS\\backend',
    `npx tsx scripts/audit-customer-demand-completion.ts --output ..\\data\\market-demand\\reports\\customer-demand-completion-audit-${dateLabel}.md --json-output ..\\data\\market-demand\\reports\\customer-demand-completion-audit-${dateLabel}.json`,
    '```',
    '',
  ].join('\n')
}

function buildGates(input: {
  latestReport?: MarketDemandReport
  latestImportAt?: string
  pipeline?: MarketDemandCompletionPipelineSummary
  manifestTasks: number
  platformEvidence: MarketDemandCompletionPlatformEvidence[]
  readinessScore: number
  readinessStatus: string
  totalObservations: number
  totalDemandSignals: number
}): MarketDemandCompletionGate[] {
  const required = input.platformEvidence.filter((item) => item.requiredForCompletion)
  const requiredReady = required.filter(
    (item) => item.rawSamples > 0 && item.demandSignals > 0 && item.replies > 0,
  )
  const missingRequired = required.filter(
    (item) => item.rawSamples === 0 || item.demandSignals === 0 || item.replies === 0,
  )
  const expansionMissing = required
    .filter((item) => item.platform !== 'wechat' && item.demandSignals === 0)
    .map((item) => item.label)
  const supportingSignals = input.platformEvidence
    .filter((item) => SUPPORTING_HIGH_FLOW_PLATFORMS.includes(item.platform))
    .filter((item) => item.demandSignals > 0)
  const reportFresh =
    !input.latestImportAt ||
    (input.latestReport && Date.parse(input.latestReport.generatedAt) >= Date.parse(input.latestImportAt))

  return [
    {
      id: 'report-artifact',
      requirement: '存在最新客户需求报告 Markdown 产物',
      status: input.latestReport ? 'pass' : 'fail',
      evidence: input.latestReport
        ? `${input.latestReport.fileName}，生成于 ${input.latestReport.generatedAt}`
        : '未在 dashboard.recentReports 中发现报告',
      nextAction: input.latestReport ? undefined : '运行 generateMarketDemandReport() 生成报告。',
    },
    {
      id: 'report-freshness',
      requirement: '报告生成时间不早于最近一次评论导入',
      status: reportFresh ? 'pass' : 'fail',
      evidence: `latestReport=${input.latestReport?.generatedAt ?? 'none'}; latestImport=${input.latestImportAt ?? 'none'}`,
      nextAction: reportFresh ? undefined : '导入完成后重新生成客户需求报告。',
    },
    {
      id: 'sample-volume',
      requirement: `总评论样本不少于 ${MIN_TOTAL_OBSERVATIONS}，有效需求证据不少于 ${MIN_TOTAL_DEMAND_SIGNALS}`,
      status:
        input.totalObservations >= MIN_TOTAL_OBSERVATIONS &&
        input.totalDemandSignals >= MIN_TOTAL_DEMAND_SIGNALS
          ? 'pass'
          : 'fail',
      evidence: `observations=${input.totalObservations}; demandSignals=${input.totalDemandSignals}`,
      nextAction:
        input.totalObservations >= MIN_TOTAL_OBSERVATIONS &&
        input.totalDemandSignals >= MIN_TOTAL_DEMAND_SIGNALS
          ? undefined
          : '继续导入真实评论/回复，直到达到最低分析样本量。',
    },
    {
      id: 'required-high-flow-platforms',
      requirement: '核心中文高流量平台均有真实评论样本、回复链和有效需求信号：公众号、微博、小红书、抖音、快手',
      status: missingRequired.length === 0 ? 'pass' : 'fail',
      evidence:
        missingRequired.length === 0
          ? `5/5 complete: ${requiredReady.map((item) => item.label).join('、')}`
          : `missing=${missingRequired.map((item) => `${item.label}(raw=${item.rawSamples}, signals=${item.demandSignals}, replies=${item.replies})`).join('; ')}`,
      nextAction:
        missingRequired.length === 0
          ? undefined
          : '把授权采集导出的微博/小红书/抖音/快手评论与回复文件放入 collection dropbox 或对应 raw 目录，再运行授权采集流水线。',
    },
    {
      id: 'social-expansion-not-wechat-only',
      requirement: '结论不能只依赖公众号；微博/小红书/抖音/快手至少都补到有效评论信号',
      status: expansionMissing.length === 0 ? 'pass' : 'fail',
      evidence: expansionMissing.length === 0 ? '微博/小红书/抖音/快手均已有有效需求信号' : `仍缺：${expansionMissing.join('、')}`,
      nextAction:
        expansionMissing.length === 0
          ? undefined
          : '优先补采排行榜高热内容下的真实评论/回复，而不是只导入标题、榜单或热度数。',
    },
    {
      id: 'supporting-platforms',
      requirement: '至少有 B站或知乎等辅助高流量内容社区作为交叉验证',
      status: supportingSignals.length > 0 ? 'pass' : 'warn',
      evidence: supportingSignals.length
        ? supportingSignals.map((item) => `${item.label} signals=${item.demandSignals}`).join('; ')
        : 'B站/知乎暂未形成有效需求信号',
      nextAction: supportingSignals.length ? undefined : '补充 B站/知乎评论作为辅助验证线。',
    },
    {
      id: 'authorized-collector-pipeline',
      requirement: '授权采集流水线发现并处理真实评论/回复导出文件',
      status:
        input.pipeline && input.pipeline.filesPresent > 0 && input.pipeline.normalizedRows > 0
          ? 'pass'
          : 'fail',
      evidence: input.pipeline
        ? `pipeline=${path.basename(input.pipeline.file ?? '')}; scanned=${input.pipeline.scanned}; filesPresent=${input.pipeline.filesPresent}; normalizedRows=${input.pipeline.normalizedRows}; acceptedRows=${input.pipeline.acceptedRows}; dryRun=${input.pipeline.dryRun}`
        : '未发现 authorized-collector-pipeline JSON',
      nextAction:
        input.pipeline && input.pipeline.filesPresent > 0 && input.pipeline.normalizedRows > 0
          ? undefined
          : '按 collection-dropbox-manifest 放入授权导出文件，先 dry-run，再 commit import。',
    },
    {
      id: 'collection-dropbox-manifest',
      requirement: '存在可执行的多平台采集任务清单',
      status: input.manifestTasks > 0 ? 'pass' : 'fail',
      evidence: `manifestTasks=${input.manifestTasks}`,
      nextAction: input.manifestTasks > 0 ? undefined : '重新生成 collection dropbox manifest。',
    },
    {
      id: 'readiness-finality',
      requirement: 'Dashboard 成熟度不再处于 collecting，才能作为最终“全网客户需求报告”',
      status: input.readinessStatus === 'strong' || input.readinessStatus === 'usable' ? 'pass' : 'fail',
      evidence: `readiness=${input.readinessScore}/100 ${input.readinessStatus}`,
      nextAction:
        input.readinessStatus === 'strong' || input.readinessStatus === 'usable'
          ? undefined
          : '补齐中文高流量社媒评论信号后重新生成报告和审计。',
    },
  ]
}

function buildPlatformEvidence(
  observations: MarketDemandObservation[],
  dashboard: Awaited<ReturnType<typeof getMarketDemandDashboard>>,
): MarketDemandCompletionPlatformEvidence[] {
  const replies = new Map<MarketPlatform, number>()
  for (const observation of observations) {
    if (!observation.replyTo) continue
    replies.set(observation.platform, (replies.get(observation.platform) ?? 0) + 1)
  }

  const allPlatforms = [
    ...REQUIRED_HIGH_FLOW_PLATFORMS,
    ...SUPPORTING_HIGH_FLOW_PLATFORMS,
    ...AUXILIARY_PLATFORMS,
  ]
  return allPlatforms.map((platform) => {
    const rawSamples = metricValue(dashboard.platformDistribution, platform)
    const demandSignals = metricValue(dashboard.signalPlatformDistribution, platform)
    const replyRows = replies.get(platform) ?? 0
    const requiredForCompletion = REQUIRED_HIGH_FLOW_PLATFORMS.includes(platform)
    const hasEvidence = rawSamples > 0 && demandSignals > 0
    const hasCompletionEvidence = hasEvidence && (!requiredForCompletion || replyRows > 0)
    return {
      platform,
      label: PLATFORM_LABELS[platform],
      rawSamples,
      demandSignals,
      replies: replyRows,
      requiredForCompletion,
      status:
        hasCompletionEvidence
          ? 'pass'
          : requiredForCompletion
            ? 'fail'
            : 'warn',
    }
  })
}

async function readState(): Promise<MarketDemandState> {
  try {
    return JSON.parse(await fs.readFile(STATE_FILE, 'utf-8')) as MarketDemandState
  } catch {
    return {
      sources: [],
      sessions: [],
      observations: [],
      imports: [],
      candidates: [],
      radarRuns: [],
      reports: [],
      updatedAt: new Date(0).toISOString(),
    }
  }
}

async function readLatestPipeline(
  explicitPath?: string,
): Promise<MarketDemandCompletionPipelineSummary | undefined> {
  const filePath = explicitPath ? path.resolve(explicitPath) : await latestFile(REPORT_DIR, /^authorized-collector-pipeline-\d+\.json$/)
  if (!filePath) return undefined
  try {
    const parsed = JSON.parse(await fs.readFile(filePath, 'utf-8')) as Partial<MarketDemandCompletionPipelineSummary>
    return {
      file: filePath,
      generatedAt: typeof parsed.generatedAt === 'string' ? parsed.generatedAt : undefined,
      scanned: Number(parsed.scanned ?? 0),
      filesPresent: Number(parsed.filesPresent ?? 0),
      ready: Number(parsed.ready ?? 0),
      imported: Number(parsed.imported ?? 0),
      normalizedRows: Number(parsed.normalizedRows ?? 0),
      acceptedRows: Number(parsed.acceptedRows ?? 0),
      dryRun: typeof parsed.dryRun === 'boolean' ? parsed.dryRun : undefined,
    }
  } catch {
    return undefined
  }
}

async function readLatestManifestSummary(): Promise<{ file: string; tasks: number } | undefined> {
  try {
    const dayFolders = (await fs.readdir(COLLECTION_DROPBOX_ROOT, { withFileTypes: true }))
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort()
      .reverse()
    for (const folder of dayFolders) {
      const filePath = path.join(COLLECTION_DROPBOX_ROOT, folder, 'collection-dropbox-manifest.json')
      if (!(await pathExists(filePath))) continue
      const parsed = JSON.parse(await fs.readFile(filePath, 'utf-8')) as { rows?: unknown[] }
      return { file: filePath, tasks: Array.isArray(parsed.rows) ? parsed.rows.length : 0 }
    }
  } catch {
    return undefined
  }
  return undefined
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

function latestImportTime(state: MarketDemandState): string | undefined {
  return state.imports
    .map((item) => item.importedAt)
    .filter(Boolean)
    .sort()
    .reverse()[0]
}

function metricValue(items: Array<{ key: string; value: number }>, key: string): number {
  return items.find((item) => item.key === key)?.value ?? 0
}

function statusLabel(status: MarketDemandCompletionGateStatus): string {
  if (status === 'pass') return '通过'
  if (status === 'warn') return '提示'
  return '未通过'
}

function escapePipe(value: string): string {
  return value.replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim()
}

async function pathExists(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath)
    return true
  } catch {
    return false
  }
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
