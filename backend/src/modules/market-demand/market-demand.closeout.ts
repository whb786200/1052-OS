import fs from 'node:fs/promises'
import path from 'node:path'
import { config } from '../../config.js'
import {
  getMarketDemandCompletionAudit,
  renderMarketDemandCompletionAuditMarkdown,
} from './market-demand.completion.js'
import {
  getMarketDemandCollectionHandoff,
  renderMarketDemandCollectionHandoffMarkdown,
} from './market-demand.collection-handoff.js'
import { importReadyMarketDemandDropboxTasks } from './market-demand.dropbox-import.js'
import {
  getMarketDemandOctopusAnalysis,
  renderMarketDemandOctopusAnalysisCsv,
  renderMarketDemandOctopusAnalysisMarkdown,
} from './market-demand.octopus-analysis.js'
import { stageMarketDemandLocalReadyExports } from './market-demand.local-export-discovery.js'
import { generateMarketDemandReport } from './market-demand.service.js'
import type { MarketDemandReportResult } from './market-demand.types.js'

export type MarketDemandCloseoutOptions = {
  stageLocalReady?: boolean
  importReady?: boolean
  generateReport?: boolean
  forceReport?: boolean
  outputDir?: string
  date?: string
  writeOutputs?: boolean
}

export type MarketDemandCloseoutImportOutcome =
  | {
      attempted: false
      readyCount: 0
      importedCount: 0
      failedCount: 0
      failures: []
    }
  | {
      attempted: true
      readyCount: number
      importedCount: number
      failedCount: number
      failures: Array<{
        dropFilePath: string
        taskName: string
        platform: string
        error: string
      }>
      skippedReason?: string
    }

export type MarketDemandCloseoutSummary = {
  generatedAt: string
  objective: '客户需求报告'
  mode: {
    stageLocalReady: boolean
    importReady: boolean
    generateReport: boolean
    forceReport: boolean
    writeOutputs: boolean
  }
  localStage?: {
    attempted: boolean
    stagedCount: number
    skippedCount: number
    ready: number
    stageable: number
    staged: Array<{
      sourceFilePath: string
      dropFilePath: string
      platform: string
      taskName: string
      matchMethod: string
    }>
    skipped: Array<{
      filePath: string
      platform: string
      status: string
      reason: string
    }>
  }
  import: MarketDemandCloseoutImportOutcome
  report?: {
    id: string
    fileName: string
    generatedAt: string
  }
  outputs: {
    completionAuditMarkdown: string
    completionAuditJson: string
    octopusMarkdown: string
    octopusJson: string
    octopusCsv: string
    handoffMarkdown: string
    handoffJson: string
    closeoutMarkdown: string
    closeoutJson: string
  }
  completion: {
    status: string
    failedGates: number
    observations: number
    demandSignals: number
    missingRequiredPlatforms: string[]
    latestReport?: string
  }
  nextActions: string[]
}

export async function runMarketDemandCloseout(
  options: MarketDemandCloseoutOptions = {},
): Promise<MarketDemandCloseoutSummary> {
  const args = normalizeCloseoutOptions(options)
  if (args.writeOutputs) await fs.mkdir(args.outputDir, { recursive: true })

  const localStage = await maybeStageLocalReady(args)
  const importOutcome = await maybeImportReady(args)
  const report = await maybeGenerateReport(args, importOutcome)

  const [completionAudit, octopusAnalysis, handoff] = await Promise.all([
    getMarketDemandCompletionAudit(),
    getMarketDemandOctopusAnalysis(),
    getMarketDemandCollectionHandoff(),
  ])

  const outputs = outputPaths(args.outputDir, args.date)
  const summary: MarketDemandCloseoutSummary = {
    generatedAt: new Date().toISOString(),
    objective: '客户需求报告',
    mode: {
      stageLocalReady: args.stageLocalReady,
      importReady: args.importReady,
      generateReport: args.generateReport,
      forceReport: args.forceReport,
      writeOutputs: args.writeOutputs,
    },
    localStage,
    import: importOutcome,
    report: report
      ? {
          id: report.report.id,
          fileName: report.report.fileName,
          generatedAt: report.report.generatedAt,
        }
      : undefined,
    outputs,
    completion: {
      status: completionAudit.status,
      failedGates: completionAudit.gates.filter((gate) => gate.status === 'fail').length,
      observations: completionAudit.totals.observations,
      demandSignals: completionAudit.totals.demandSignals,
      missingRequiredPlatforms: completionAudit.platforms
        .filter((platform) => platform.requiredForCompletion && platform.status === 'fail')
        .map((platform) => platform.platform),
      latestReport: completionAudit.latestReport?.fileName,
    },
    nextActions: closeoutNextActions({
      importedCount: importOutcome.importedCount,
      localStagedCount: localStage?.stagedCount ?? 0,
      completionStatus: completionAudit.status,
      missingRequiredPlatforms: completionAudit.platforms
        .filter((platform) => platform.requiredForCompletion && platform.status === 'fail')
        .map((platform) => platform.label),
      importSkippedReason: importOutcome.attempted ? importOutcome.skippedReason : undefined,
    }),
  }

  if (args.writeOutputs) {
    await Promise.all([
      writeText(
        outputs.completionAuditMarkdown,
        renderMarketDemandCompletionAuditMarkdown(completionAudit, args.date),
      ),
      writeText(outputs.completionAuditJson, `${JSON.stringify(completionAudit, null, 2)}\n`),
      writeText(outputs.octopusMarkdown, renderMarketDemandOctopusAnalysisMarkdown(octopusAnalysis)),
      writeText(outputs.octopusJson, `${JSON.stringify(octopusAnalysis, null, 2)}\n`),
      writeText(outputs.octopusCsv, renderMarketDemandOctopusAnalysisCsv(octopusAnalysis)),
      writeText(outputs.handoffMarkdown, renderMarketDemandCollectionHandoffMarkdown(handoff)),
      writeText(outputs.handoffJson, `${JSON.stringify(handoff, null, 2)}\n`),
      writeText(outputs.closeoutJson, `${JSON.stringify(summary, null, 2)}\n`),
      writeText(outputs.closeoutMarkdown, renderMarketDemandCloseoutMarkdown(summary)),
    ])
  }

  return summary
}

export function renderMarketDemandCloseoutMarkdown(
  summary: MarketDemandCloseoutSummary,
): string {
  return [
    '# 客户需求报告收口流水线',
    '',
    `生成时间：${summary.generatedAt}`,
    `目标：${summary.objective}`,
    `完成状态：${summary.completion.status}`,
    `最新报告：${summary.report?.fileName ?? summary.completion.latestReport ?? '暂无'}`,
    '',
    '## 本机发现投递',
    '',
    `- 是否尝试本机 ready 投递：${summary.localStage?.attempted ? '是' : '否'}`,
    `- 发现 ready：${summary.localStage?.ready ?? 0}`,
    `- 可投递：${summary.localStage?.stageable ?? 0}`,
    `- 已投递：${summary.localStage?.stagedCount ?? 0}`,
    `- 跳过：${summary.localStage?.skippedCount ?? 0}`,
    '',
    '## 入库结果',
    '',
    `- 是否尝试批量入库：${summary.import.attempted ? '是' : '否'}`,
    `- ready 文件：${summary.import.readyCount}`,
    `- 成功入库：${summary.import.importedCount}`,
    `- 失败：${summary.import.failedCount}`,
    summary.import.attempted && summary.import.skippedReason
      ? `- 跳过原因：${summary.import.skippedReason}`
      : '',
    '',
    '## 完成度',
    '',
    `- 样本：${summary.completion.observations}`,
    `- 需求证据：${summary.completion.demandSignals}`,
    `- 未通过门槛：${summary.completion.failedGates}`,
    `- 缺口平台：${summary.completion.missingRequiredPlatforms.join('、') || '暂无'}`,
    '',
    '## 输出文件',
    '',
    `- 收口摘要：${summary.outputs.closeoutMarkdown}`,
    `- 完成度审计：${summary.outputs.completionAuditMarkdown}`,
    `- 八爪鱼线路分析：${summary.outputs.octopusMarkdown}`,
    `- 八爪鱼线路 CSV：${summary.outputs.octopusCsv}`,
    `- 采集交付包：${summary.outputs.handoffMarkdown}`,
    '',
    '## 下一步',
    '',
    ...summary.nextActions.map((item, index) => `${index + 1}. ${item}`),
    '',
  ].filter(Boolean).join('\n')
}

function normalizeCloseoutOptions(options: MarketDemandCloseoutOptions): Required<MarketDemandCloseoutOptions> {
  return {
    stageLocalReady: Boolean(options.stageLocalReady),
    importReady: Boolean(options.importReady),
    generateReport: Boolean(options.generateReport),
    forceReport: Boolean(options.forceReport),
    outputDir: options.outputDir || path.join(config.dataDir, 'market-demand', 'reports'),
    date: options.date || localDateStamp(),
    writeOutputs: Boolean(options.writeOutputs),
  }
}

async function maybeStageLocalReady(
  args: Required<MarketDemandCloseoutOptions>,
): Promise<MarketDemandCloseoutSummary['localStage']> {
  if (!args.stageLocalReady) return undefined
  const result = await stageMarketDemandLocalReadyExports()
  return {
    attempted: true,
    stagedCount: result.stagedCount,
    skippedCount: result.skippedCount,
    ready: result.discovery.ready,
    stageable: result.discovery.files.filter((file) => file.canStage).length,
    staged: result.staged,
    skipped: result.skipped.slice(0, 20),
  }
}

async function maybeImportReady(
  args: Required<MarketDemandCloseoutOptions>,
): Promise<MarketDemandCloseoutImportOutcome> {
  if (!args.importReady) {
    return {
      attempted: false,
      readyCount: 0,
      importedCount: 0,
      failedCount: 0,
      failures: [],
    }
  }
  try {
    const result = await importReadyMarketDemandDropboxTasks({ generateReport: false })
    return {
      attempted: true,
      readyCount: result.readyCount,
      importedCount: result.importedCount,
      failedCount: result.failedCount,
      failures: result.failures,
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    if (message.includes('当前没有 ready 投递文件')) {
      return {
        attempted: true,
        readyCount: 0,
        importedCount: 0,
        failedCount: 0,
        failures: [],
        skippedReason: message,
      }
    }
    throw error
  }
}

async function maybeGenerateReport(
  args: Required<MarketDemandCloseoutOptions>,
  importOutcome: MarketDemandCloseoutImportOutcome,
): Promise<MarketDemandReportResult | undefined> {
  if (!args.generateReport) return undefined
  if (!args.forceReport && importOutcome.importedCount <= 0) return undefined
  return generateMarketDemandReport()
}

function closeoutNextActions(input: {
  importedCount: number
  localStagedCount: number
  completionStatus: string
  missingRequiredPlatforms: string[]
  importSkippedReason?: string
}): string[] {
  if (input.completionStatus === 'complete') {
    return ['完成度审计已通过，可以把最新客户需求报告作为完整版本归档。']
  }
  const actions = []
  if (input.localStagedCount > 0) actions.push('本轮已把本机 ready 导出投递到采集箱，并进入入库收口。')
  if (input.importSkippedReason) actions.push('当前没有 ready 投递文件；先上传授权评论/回复导出并通过投递箱预检。')
  if (input.importedCount > 0) actions.push('本轮已有文件入库，请复核新报告中的需求分布、画像和线路分析。')
  if (input.missingRequiredPlatforms.length) {
    actions.push(`继续补齐 ${input.missingRequiredPlatforms.join('、')} 的真实评论和回复链。`)
  }
  actions.push('每次采集后重新运行收口流水线，直到完成度审计状态变为 complete。')
  return actions
}

function outputPaths(outputDir: string, date: string): MarketDemandCloseoutSummary['outputs'] {
  return {
    completionAuditMarkdown: path.join(outputDir, `customer-demand-completion-audit-${date}.md`),
    completionAuditJson: path.join(outputDir, `customer-demand-completion-audit-${date}.json`),
    octopusMarkdown: path.join(outputDir, `market-demand-octopus-analysis-${date}.md`),
    octopusJson: path.join(outputDir, `market-demand-octopus-analysis-${date}.json`),
    octopusCsv: path.join(outputDir, `market-demand-octopus-analysis-${date}.csv`),
    handoffMarkdown: path.join(outputDir, `market-demand-collection-handoff-${date}.md`),
    handoffJson: path.join(outputDir, `market-demand-collection-handoff-${date}.json`),
    closeoutMarkdown: path.join(outputDir, `market-demand-closeout-${date}.md`),
    closeoutJson: path.join(outputDir, `market-demand-closeout-${date}.json`),
  }
}

async function writeText(filePath: string, content: string) {
  await fs.mkdir(path.dirname(path.resolve(filePath)), { recursive: true })
  await fs.writeFile(filePath, content, 'utf-8')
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
