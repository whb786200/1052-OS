import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { config } from '../src/config.js'

type Args = {
  runnerDir: string
  output: string
  jsonOutput: string
  csvOutput: string
}

type RunnerManifest = {
  generatedAt: string
  dispatchDir: string
  outputDir: string
  saveRoot: string
  summary: {
    seeds: number
    platforms: number
    searchCommands: number
    detailCommands: number
    targetCommentRows: number
    targetReplyRows: number
  }
  commands: RunnerCommand[]
}

type RunnerCommand = {
  seedId: string
  platform: Platform
  mode: 'search' | 'detail'
  commandFile: string
  saveDataPath: string
  expectedOutputFileName: string
}

type Platform = 'weibo' | 'xiaohongshu' | 'douyin' | 'kuaishou' | string

type OutputAudit = {
  runnerDir?: string
  summary?: {
    ready: number
    needsReview: number
    missing: number
    supportedFiles: number
    normalizedRows: number
    replyRows: number
    platformsMissing?: Platform[]
  }
  seeds?: Array<{
    seedId: string
    status: 'missing' | 'ready' | 'needs-review'
    supportedFiles: number
    normalizedRows: number
    articleUrlRows: number
    replyRows: number
    warnings: string[]
    nextAction: string
  }>
}

type LedgerSync = {
  write: boolean
  plannedRows: number
  skippedMissing: number
  readyRows: number
  needsReviewRows: number
  planned?: Array<{
    seedId: string
    status: string
    currentCommentRows: number
    currentReplyRows: number
    outputFilePath: string
    notes: string
  }>
}

type Readiness = {
  status: string
  dispatch: {
    expected: number
    found: number
    ready: number
    missing: number
    needsReview: number
    targetCommentRows: number
    targetReplyRows: number
  }
  inbox: {
    supportedFiles: number
  }
  completion: {
    status: string
    observations: number
    demandSignals: number
    failedGates: number
    missingRequiredPlatforms: Array<{ platform: Platform; label: string }>
  }
}

type CompletionAudit = {
  status?: string
  observations?: number
  demandSignals?: number
  failedGates?: number
  missingRequiredPlatforms?: Platform[]
}

type CockpitSeed = {
  platform: Platform
  platformLabel: string
  seedId: string
  mode: 'search' | 'detail'
  commandFile: string
  commandPath: string
  saveDataPath: string
  expectedOutputFileName: string
  auditStatus: 'missing' | 'ready' | 'needs-review'
  supportedFiles: number
  normalizedRows: number
  articleUrlRows: number
  replyRows: number
  warnings: string[]
  ledgerStatus: string
  nextAction: string
}

type PlatformSummary = {
  platform: Platform
  label: string
  seeds: number
  ready: number
  needsReview: number
  missing: number
  supportedFiles: number
  normalizedRows: number
  replyRows: number
  firstCommand: string
  runAllCommand: string
}

type ExecutionCockpit = {
  generatedAt: string
  runnerDir: string
  dispatchDir: string
  status: {
    readiness: string
    completion: string
    failedGates: number
    observations: number
    demandSignals: number
    missingRequiredPlatforms: Platform[]
    inboxSupportedFiles: number
  }
  summary: RunnerManifest['summary'] & {
    outputReady: number
    outputNeedsReview: number
    outputMissing: number
    outputRows: number
    outputReplies: number
    ledgerPlannedRows: number
  }
  commandSequence: Array<{ step: number; label: string; command: string; when: string }>
  platforms: PlatformSummary[]
  seeds: CockpitSeed[]
  nextActions: string[]
}

const DEFAULT_DATE = localDateStamp()
const DEFAULT_REPORT_BASE = path.join(
  config.dataDir,
  'market-demand',
  'reports',
  `market-demand-collector-execution-cockpit-${DEFAULT_DATE}`,
)

const PLATFORM_LABELS: Record<string, string> = {
  weibo: '微博',
  xiaohongshu: '小红书',
  douyin: '抖音',
  kuaishou: '快手',
}

const READABLE_PLATFORM_LABELS: Record<string, string> = {
  weibo: '微博',
  xiaohongshu: '小红书',
  douyin: '抖音',
  kuaishou: '快手',
}

const REQUIRED_PLATFORMS: Platform[] = ['weibo', 'xiaohongshu', 'douyin', 'kuaishou']

async function main() {
  const args = await parseArgs(process.argv.slice(2))
  const cockpit = await buildExecutionCockpit(args)
  await writeText(args.jsonOutput, `${JSON.stringify(cockpit, null, 2)}\n`)
  await writeText(args.output, renderReadableMarkdown(cockpit))
  await writeText(args.csvOutput, renderCsv(cockpit.seeds))
  console.log(
    JSON.stringify(
      {
        output: path.resolve(args.output),
        jsonOutput: path.resolve(args.jsonOutput),
        csvOutput: path.resolve(args.csvOutput),
        readiness: cockpit.status.readiness,
        completion: cockpit.status.completion,
        outputReady: cockpit.summary.outputReady,
        outputMissing: cockpit.summary.outputMissing,
        missingRequiredPlatforms: cockpit.status.missingRequiredPlatforms,
      },
      null,
      2,
    ),
  )
}

export async function buildExecutionCockpit(args: Args): Promise<ExecutionCockpit> {
  const runnerDir = path.resolve(args.runnerDir)
  const manifest = JSON.parse(await fs.readFile(path.join(runnerDir, 'manifest.json'), 'utf-8')) as RunnerManifest
  const [outputAudit, ledgerSync, readiness, completionAudit] = await Promise.all([
    readJson<OutputAudit>(path.join(config.dataDir, 'market-demand', 'reports', `market-demand-mediacrawler-output-audit-${DEFAULT_DATE}.json`)),
    readJson<LedgerSync>(path.join(config.dataDir, 'market-demand', 'reports', `market-demand-mediacrawler-ledger-sync-${DEFAULT_DATE}.json`)),
    readJson<Readiness>(path.join(config.dataDir, 'market-demand', 'reports', `market-demand-collection-readiness-${DEFAULT_DATE}.json`)),
    readJson<CompletionAudit>(path.join(config.dataDir, 'market-demand', 'reports', `customer-demand-completion-audit-${DEFAULT_DATE}.json`)),
  ])
  const runnerOutputAudit = outputAudit && samePath(outputAudit.runnerDir, runnerDir) ? outputAudit : null
  const auditBySeed = new Map((runnerOutputAudit?.seeds ?? []).map((seed) => [seed.seedId, seed]))
  const ledgerBySeed = new Map((ledgerSync?.planned ?? []).map((seed) => [seed.seedId, seed]))
  const seeds = manifest.commands.map((command) => {
    const audit = auditBySeed.get(command.seedId)
    const ledger = ledgerBySeed.get(command.seedId)
    const auditStatus = audit?.status ?? 'missing'
    return {
      platform: command.platform,
      platformLabel: READABLE_PLATFORM_LABELS[command.platform] ?? PLATFORM_LABELS[command.platform] ?? command.platform,
      seedId: command.seedId,
      mode: command.mode,
      commandFile: command.commandFile,
      commandPath: safePlatformRunCommand(command.platform, runnerDir),
      saveDataPath: command.saveDataPath,
      expectedOutputFileName: command.expectedOutputFileName,
      auditStatus,
      supportedFiles: audit?.supportedFiles ?? 0,
      normalizedRows: audit?.normalizedRows ?? 0,
      articleUrlRows: audit?.articleUrlRows ?? 0,
      replyRows: audit?.replyRows ?? 0,
      warnings: audit?.warnings ?? [],
      ledgerStatus: ledger?.status ?? (auditStatus === 'missing' ? 'not-planned' : 'pending-sync'),
      nextAction: nextActionForSeed(command, auditStatus, runnerDir, audit?.nextAction, ledger?.status),
    } satisfies CockpitSeed
  })
  const platforms = summarizePlatforms(seeds, runnerDir)
  const failedGates = readiness?.completion.failedGates ?? completionAudit?.failedGates ?? 0
  const readinessMissing = (readiness?.completion.missingRequiredPlatforms ?? []).map((item) => item.platform)
  const missingRequiredPlatforms = firstNonEmptyPlatformList(
    readinessMissing,
    completionAudit?.missingRequiredPlatforms ?? [],
    runnerOutputAudit?.summary?.platformsMissing ?? [],
    failedGates > 0 ? REQUIRED_PLATFORMS : [],
  )
  const cockpit: ExecutionCockpit = {
    generatedAt: new Date().toISOString(),
    runnerDir,
    dispatchDir: manifest.dispatchDir,
    status: {
      readiness: readiness?.status ?? 'unknown',
      completion: readiness?.completion.status ?? completionAudit?.status ?? 'unknown',
      failedGates,
      observations: readiness?.completion.observations ?? completionAudit?.observations ?? 0,
      demandSignals: readiness?.completion.demandSignals ?? completionAudit?.demandSignals ?? 0,
      missingRequiredPlatforms,
      inboxSupportedFiles: readiness?.inbox.supportedFiles ?? 0,
    },
    summary: {
      ...manifest.summary,
      outputReady: runnerOutputAudit?.summary?.ready ?? 0,
      outputNeedsReview: runnerOutputAudit?.summary?.needsReview ?? 0,
      outputMissing: runnerOutputAudit?.summary?.missing ?? manifest.summary.seeds,
      outputRows: runnerOutputAudit?.summary?.normalizedRows ?? 0,
      outputReplies: runnerOutputAudit?.summary?.replyRows ?? 0,
      ledgerPlannedRows: ledgerSync?.plannedRows ?? 0,
    },
    commandSequence: readableCommandSequence(runnerDir),
    platforms,
    seeds,
    nextActions: [],
  }
  cockpit.nextActions = readableNextActions(cockpit)
  return cockpit
}

function summarizePlatforms(seeds: CockpitSeed[], runnerDir: string): PlatformSummary[] {
  const order = ['weibo', 'xiaohongshu', 'douyin', 'kuaishou']
  const platforms = [...new Set(seeds.map((seed) => seed.platform))].sort(
    (left, right) => order.indexOf(left) - order.indexOf(right),
  )
  return platforms.map((platform) => {
    const items = seeds.filter((seed) => seed.platform === platform)
    return {
      platform,
      label: READABLE_PLATFORM_LABELS[platform] ?? PLATFORM_LABELS[platform] ?? platform,
      seeds: items.length,
      ready: items.filter((seed) => seed.auditStatus === 'ready').length,
      needsReview: items.filter((seed) => seed.auditStatus === 'needs-review').length,
      missing: items.filter((seed) => seed.auditStatus === 'missing').length,
      supportedFiles: items.reduce((sum, seed) => sum + seed.supportedFiles, 0),
      normalizedRows: items.reduce((sum, seed) => sum + seed.normalizedRows, 0),
      replyRows: items.reduce((sum, seed) => sum + seed.replyRows, 0),
      firstCommand: items[0]?.commandPath ?? '',
      runAllCommand: safePlatformRunCommand(platform, runnerDir),
    }
  })
}

function firstNonEmptyPlatformList(...lists: Platform[][]): Platform[] {
  for (const list of lists) {
    const normalized = [...new Set(list.filter(Boolean))]
    if (normalized.length) return normalized
  }
  return []
}

function commandSequence(runnerDir: string): ExecutionCockpit['commandSequence'] {
  const command = (fileName: string) => path.join(runnerDir, fileName)
  return [
    {
      step: 1,
      label: '首轮小样本',
      command: firstSampleLauncherCommand(runnerDir),
      when: '每个平台先跑 1 个触点；逐平台授权门禁通过后再运行 seed。',
    },
    {
      step: 2,
      label: '输出审计',
      command: command('00-audit-output.cmd'),
      when: '每轮采集完成或卡住后运行，检查评论、回复、原文链接和阻断告警。',
    },
    {
      step: 3,
      label: '台账预览',
      command: command('00-sync-ledger-dry-run.cmd'),
      when: '确认哪些 seed 会变成 completed/partial/stalled。',
    },
    {
      step: 4,
      label: '台账写入',
      command: command('00-sync-ledger-commit.cmd'),
      when: '确认 dry-run 计划无误后写入断点/完成台账。',
    },
    {
      step: 5,
      label: '回传预检',
      command: command('00-dry-run-closeout.cmd'),
      when: 'ready 输出出现后，预检 returns 匹配与质量门槛。',
    },
    {
      step: 6,
      label: '正式入库',
      command: command('00-commit-closeout.cmd'),
      when: 'dry-run clean 后正式导入，再刷新客户需求报告。',
    },
  ]
}

function readableCommandSequence(runnerDir: string): ExecutionCockpit['commandSequence'] {
  const command = (fileName: string) => path.join(runnerDir, fileName)
  return [
    {
      step: 1,
      label: '首轮小样本',
      command: firstSampleLauncherCommand(runnerDir),
      when: '每个平台先跑 1 个触点；逐平台授权门禁通过后再运行 seed。',
    },
    {
      step: 2,
      label: '输出审计',
      command: command('00-audit-output.cmd'),
      when: '每轮采集完成或卡住后运行，检查评论、回复、原文链接和阻断告警。',
    },
    {
      step: 3,
      label: '台账预览',
      command: command('00-sync-ledger-dry-run.cmd'),
      when: '确认哪些 seed 会变成 completed/partial/stalled。',
    },
    {
      step: 4,
      label: '台账写入',
      command: command('00-sync-ledger-commit.cmd'),
      when: '确认 dry-run 计划无误后写入断点/完成台账。',
    },
    {
      step: 5,
      label: '回传预检',
      command: command('00-dry-run-closeout.cmd'),
      when: 'ready 输出出现后，预检 returns 匹配与质量门槛。',
    },
    {
      step: 6,
      label: '正式入库',
      command: command('00-commit-closeout.cmd'),
      when: 'dry-run clean 后正式导入，再刷新客户需求报告。',
    },
  ]
}

function renderMarkdown(cockpit: ExecutionCockpit): string {
  return [
    '# 客户需求报告采集执行看板',
    '',
    `生成时间：${cockpit.generatedAt}`,
    `命令包：${cockpit.runnerDir}`,
    `派发包：${cockpit.dispatchDir}`,
    '',
    '## 当前状态',
    '',
    `- readiness：${cockpit.status.readiness}`,
    `- completion：${cockpit.status.completion}`,
    `- 未通过门槛：${cockpit.status.failedGates}`,
    `- 已有观察/需求信号：${cockpit.status.observations} / ${cockpit.status.demandSignals}`,
    `- 缺口平台：${cockpit.status.missingRequiredPlatforms.join(', ') || 'none'}`,
    `- inbox 支持文件：${cockpit.status.inboxSupportedFiles}`,
    `- MediaCrawler 输出 ready/需复核/缺失：${cockpit.summary.outputReady}/${cockpit.summary.outputNeedsReview}/${cockpit.summary.outputMissing}`,
    `- 已解析评论/回复：${cockpit.summary.outputRows}/${cockpit.summary.outputReplies}`,
    '',
    '## 执行顺序',
    '',
    '| # | 步骤 | 命令 | 何时运行 |',
    '| ---: | --- | --- | --- |',
    ...cockpit.commandSequence.map(
      (step) => `| ${step.step} | ${step.label} | ${mdCode(step.command)} | ${escapePipe(step.when)} |`,
    ),
    '',
    '## 平台总览',
    '',
    '| 平台 | 触点 | ready | 需复核 | 缺失 | 文件 | 评论 | 回复 | 平台全跑命令 |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |',
    ...cockpit.platforms.map(
      (platform) =>
        `| ${platform.label} | ${platform.seeds} | ${platform.ready} | ${platform.needsReview} | ${platform.missing} | ${platform.supportedFiles} | ${platform.normalizedRows} | ${platform.replyRows} | ${mdCode(platform.runAllCommand)} |`,
    ),
    '',
    '## 触点清单',
    '',
    '| 平台 | seedId | 模式 | 审计 | 文件 | 评论 | 回复 | 台账 | 命令 | 下一步 |',
    '| --- | --- | --- | --- | ---: | ---: | ---: | --- | --- | --- |',
    ...cockpit.seeds.map(
      (seed) =>
        `| ${seed.platformLabel} | ${seed.seedId} | ${seed.mode} | ${seed.auditStatus} | ${seed.supportedFiles} | ${seed.normalizedRows} | ${seed.replyRows} | ${seed.ledgerStatus} | ${mdCode(seed.commandPath)} | ${escapePipe(seed.nextAction)} |`,
    ),
    '',
    '## 下一步',
    '',
    ...cockpit.nextActions.map((item, index) => `${index + 1}. ${item}`),
    '',
  ].join('\n')
}

function renderReadableMarkdown(cockpit: ExecutionCockpit): string {
  return [
    '# 客户需求报告采集执行看板',
    '',
    `生成时间：${cockpit.generatedAt}`,
    `命令包：${cockpit.runnerDir}`,
    `派发包：${cockpit.dispatchDir}`,
    '',
    '## 当前状态',
    '',
    `- readiness：${cockpit.status.readiness}`,
    `- completion：${cockpit.status.completion}`,
    `- 未通过门槛：${cockpit.status.failedGates}`,
    `- 已有观察/需求信号：${cockpit.status.observations} / ${cockpit.status.demandSignals}`,
    `- 缺口平台：${cockpit.status.missingRequiredPlatforms.join(', ') || 'none'}`,
    `- inbox 支持文件：${cockpit.status.inboxSupportedFiles}`,
    `- MediaCrawler 输出 ready/需复核/缺失：${cockpit.summary.outputReady}/${cockpit.summary.outputNeedsReview}/${cockpit.summary.outputMissing}`,
    `- 已解析评论/回复：${cockpit.summary.outputRows}/${cockpit.summary.outputReplies}`,
    '',
    '## 执行顺序',
    '',
    '| # | 步骤 | 命令 | 何时运行 |',
    '| ---: | --- | --- | --- |',
    ...cockpit.commandSequence.map(
      (step) => `| ${step.step} | ${step.label} | ${mdCode(step.command)} | ${escapePipe(step.when)} |`,
    ),
    '',
    '## 平台总览',
    '',
    '| 平台 | 触点 | ready | 需复核 | 缺失 | 文件 | 评论 | 回复 | 平台全跑命令 |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |',
    ...cockpit.platforms.map(
      (platform) =>
        `| ${platform.label} | ${platform.seeds} | ${platform.ready} | ${platform.needsReview} | ${platform.missing} | ${platform.supportedFiles} | ${platform.normalizedRows} | ${platform.replyRows} | ${mdCode(platform.runAllCommand)} |`,
    ),
    '',
    '## 触点清单',
    '',
    '| 平台 | seedId | 模式 | 审计 | 文件 | 评论 | 回复 | 台账 | 命令 | 下一步 |',
    '| --- | --- | --- | --- | ---: | ---: | ---: | --- | --- | --- |',
    ...cockpit.seeds.map(
      (seed) =>
        `| ${seed.platformLabel} | ${seed.seedId} | ${seed.mode} | ${seed.auditStatus} | ${seed.supportedFiles} | ${seed.normalizedRows} | ${seed.replyRows} | ${seed.ledgerStatus} | ${mdCode(seed.commandPath)} | ${escapePipe(seed.nextAction)} |`,
    ),
    '',
    '## 下一步',
    '',
    ...cockpit.nextActions.map((item, index) => `${index + 1}. ${item}`),
    '',
  ].join('\n')
}

function renderCsv(seeds: CockpitSeed[]): string {
  const headers: Array<keyof CockpitSeed> = [
    'platform',
    'platformLabel',
    'seedId',
    'mode',
    'auditStatus',
    'supportedFiles',
    'normalizedRows',
    'articleUrlRows',
    'replyRows',
    'ledgerStatus',
    'commandPath',
    'saveDataPath',
    'expectedOutputFileName',
    'nextAction',
  ]
  return `\uFEFF${[
    headers.join(','),
    ...seeds.map((seed) => headers.map((header) => csvCell(seed[header])).join(',')),
  ].join('\n')}\n`
}

function nextActions(cockpit: ExecutionCockpit): string[] {
  const actions: string[] = []
  if (cockpit.summary.outputReady === 0 && cockpit.summary.outputNeedsReview === 0) {
    actions.push(`先运行 ${firstSampleLauncherCommand(cockpit.runnerDir)}，完成正常登录/扫码后再运行输出审计。`)
  }
  if (cockpit.summary.outputNeedsReview > 0) {
    actions.push('优先处理 needs-review 触点：确认不是登录页、验证码页、空结果、字段缺失或不可追溯链接。')
  }
  if (cockpit.summary.outputReady > 0) {
    actions.push('已有 ready 输出，运行 00-sync-ledger-dry-run.cmd 和 00-dry-run-closeout.cmd 做入库预检。')
  }
  if (cockpit.status.missingRequiredPlatforms.length) {
    actions.push(`缺口平台仍是 ${cockpit.status.missingRequiredPlatforms.join('、')}，最终报告必须补齐这些平台的真实评论/回复证据。`)
  }
  actions.push('每轮真实导出后按“输出审计 -> 台账同步 -> closeout dry-run -> closeout commit -> 完成审计”闭环推进。')
  return actions
}

function readableNextActions(cockpit: ExecutionCockpit): string[] {
  const actions: string[] = []
  if (cockpit.summary.outputReady === 0 && cockpit.summary.outputNeedsReview === 0) {
    actions.push(`先运行 ${firstSampleLauncherCommand(cockpit.runnerDir)}，完成正常登录/扫码后再运行输出审计。`)
  }
  if (cockpit.summary.outputNeedsReview > 0) {
    actions.push('优先处理 needs-review 触点：确认不是登录页、验证码页、空结果、字段缺失或不可追溯链接。')
  }
  if (cockpit.summary.outputReady > 0) {
    actions.push('已有 ready 输出，运行 00-sync-ledger-dry-run.cmd 和 00-dry-run-closeout.cmd 做入库预检。')
  }
  if (cockpit.status.missingRequiredPlatforms.length) {
    actions.push(`缺口平台仍是 ${cockpit.status.missingRequiredPlatforms.join('、')}，最终报告必须补齐这些平台的真实评论/回复证据。`)
  }
  actions.push('每轮真实导出后按“输出审计 -> 台账同步 -> closeout dry-run -> closeout commit -> 完成审计”闭环推进。')
  return actions
}

function firstSampleLauncherCommand(runnerDir: string): string {
  return `${path.join(path.resolve(config.dataDir, '..'), 'tools', 'market-demand-run-first-sample.cmd')} --runner "${runnerDir}"`
}

function safePlatformRunCommand(platform: string, runnerDir: string): string {
  return `${path.join(path.resolve(config.dataDir, '..'), 'tools', 'market-demand-run-required-platform-sample.cmd')} ${platform} --runner "${runnerDir}"`
}

function nextActionForSeed(
  command: RunnerCommand,
  auditStatus: CockpitSeed['auditStatus'],
  runnerDir: string,
  auditNextAction?: string,
  ledgerStatus?: string,
): string {
  if (auditStatus === 'ready') return ledgerStatus ? 'Run closeout dry-run and verify import quality.' : 'Run ledger sync dry-run, then closeout dry-run.'
  if (auditStatus === 'needs-review') return auditNextAction || 'Review output quality before importing.'
  return `Run ${safePlatformRunCommand(command.platform, runnerDir)} after normal platform login/authorization.`
}

async function parseArgs(argv: string[]): Promise<Args> {
  const flags = new Map<string, string | boolean>()
  for (let index = 0; index < argv.length; index += 1) {
    const item = argv[index]
    if (!item.startsWith('--')) continue
    const key = item.slice(2)
    const next = argv[index + 1]
    if (!next || next.startsWith('--')) {
      flags.set(key, true)
    } else {
      flags.set(key, next)
      index += 1
    }
  }
  return {
    runnerDir: stringFlag(flags, 'runner') || stringFlag(flags, 'runner-dir') || (await latestRunnerDir()),
    output: stringFlag(flags, 'output') || stringFlag(flags, 'markdown-output') || `${DEFAULT_REPORT_BASE}.md`,
    jsonOutput: stringFlag(flags, 'json-output') || `${DEFAULT_REPORT_BASE}.json`,
    csvOutput: stringFlag(flags, 'csv-output') || `${DEFAULT_REPORT_BASE}.csv`,
  }
}

async function latestRunnerDir(): Promise<string> {
  const root = path.join(config.dataDir, 'market-demand', 'dispatch')
  const entries = await fs.readdir(root, { withFileTypes: true })
  const candidates = await Promise.all(
    entries
      .filter((entry) => entry.isDirectory() && entry.name.startsWith('market-demand-collector-dispatch-pack-'))
      .map(async (entry) => {
        const runnerDir = path.join(root, entry.name, '99-mediacrawler-runner')
        const stats = await fs.stat(path.join(runnerDir, 'manifest.json')).catch(() => null)
        return stats?.isFile() ? { runnerDir, mtimeMs: stats.mtimeMs } : null
      }),
  )
  const latest = candidates
    .filter((item): item is { runnerDir: string; mtimeMs: number } => Boolean(item))
    .sort((left, right) => right.mtimeMs - left.mtimeMs)[0]
  if (!latest) throw new Error(`No MediaCrawler runner manifest found under ${root}`)
  return latest.runnerDir
}

async function readJson<T>(filePath: string): Promise<T | null> {
  try {
    return JSON.parse(await fs.readFile(filePath, 'utf-8')) as T
  } catch {
    return null
  }
}

function stringFlag(flags: Map<string, string | boolean>, key: string): string {
  const value = flags.get(key)
  return typeof value === 'string' ? value.trim() : ''
}

function mdCode(value: string): string {
  return `\`${escapePipe(value)}\``
}

function escapePipe(value: string): string {
  return value.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ')
}

function csvCell(value: unknown): string {
  const text = Array.isArray(value) ? value.join('; ') : String(value ?? '')
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

function samePath(left: string | undefined, right: string): boolean {
  return Boolean(left) && path.resolve(left).toLowerCase() === path.resolve(right).toLowerCase()
}

async function writeText(filePath: string, text: string) {
  const absolute = path.resolve(filePath)
  await fs.mkdir(path.dirname(absolute), { recursive: true })
  await fs.writeFile(absolute, text, 'utf-8')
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

if (isDirectRun()) {
  void main().catch((error) => {
    console.error(error)
    process.exitCode = 1
  })
}

function isDirectRun(): boolean {
  return Boolean(process.argv[1]) && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
}
