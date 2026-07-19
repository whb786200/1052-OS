import { execFile } from 'node:child_process'
import fs from 'node:fs/promises'
import path from 'node:path'
import { promisify } from 'node:util'
import { config } from '../../config.js'
import { getMarketDemandCompletionAudit } from './market-demand.completion.js'
import { stageMarketDemandCollectorDispatchReturns } from './market-demand.collector-dispatch-returns.js'
import { getMarketDemandCollectorReturnGapChecklist } from './market-demand.collector-return-gap-checklist.js'
import type { MarketPlatform } from './market-demand.types.js'

const execFileAsync = promisify(execFile)

export type MarketDemandCollectionReadinessStatus =
  | 'report-ready'
  | 'ready-to-closeout'
  | 'ready-to-collect'
  | 'setup-required'

export type MarketDemandCollectionReadiness = {
  generatedAt: string
  objective: '客户需求报告'
  status: MarketDemandCollectionReadinessStatus
  completion: {
    status: string
    observations: number
    demandSignals: number
    failedGates: number
    latestReport?: string
    missingRequiredPlatforms: Array<{ platform: MarketPlatform; label: string }>
  }
  dispatch: {
    outputDir?: string
    expected: number
    found: number
    ready: number
    missing: number
    needsReview: number
    targetCommentRows: number
    targetReplyRows: number
  }
  inbox: {
    directory: string
    files: number
    supportedFiles: number
    bytes: number
    samples: string[]
  }
  tooling: {
    mediaCrawler: {
      directory: string
      status: 'ready' | 'missing' | 'incomplete'
      requiredFiles: Array<{ file: string; present: boolean }>
      installCommand: string
    }
    commands: Array<{
      name: string
      command: string
      ok: boolean
      output: string
    }>
  }
  artifacts: Array<{
    label: string
    path: string
    present: boolean
  }>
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

const SUPPORTED_INBOX_EXTENSIONS = new Set(['.csv', '.tsv', '.xlsx', '.xls', '.json', '.jsonl', '.ndjson', '.zip'])

export async function getMarketDemandCollectionReadiness(): Promise<MarketDemandCollectionReadiness> {
  const [completion, dispatch, checklist, inbox, tooling, artifacts] = await Promise.all([
    getMarketDemandCompletionAudit(),
    stageMarketDemandCollectorDispatchReturns({ dryRun: true }),
    getMarketDemandCollectorReturnGapChecklist(),
    readInbox(),
    readTooling(),
    readArtifacts(),
  ])
  const missingRequiredPlatforms = completion.platforms
    .filter((platform) => platform.requiredForCompletion && platform.status === 'fail')
    .map((platform) => ({
      platform: platform.platform,
      label: PLATFORM_LABELS[platform.platform] ?? platform.platform,
    }))
  const status = readinessStatus({
    complete: completion.complete,
    inboxFiles: inbox.supportedFiles,
    dispatchReady: dispatch.summary.ready,
    mediaCrawlerReady: tooling.mediaCrawler.status === 'ready',
  })
  const result: MarketDemandCollectionReadiness = {
    generatedAt: new Date().toISOString(),
    objective: '客户需求报告',
    status,
    completion: {
      status: completion.status,
      observations: completion.totals.observations,
      demandSignals: completion.totals.demandSignals,
      failedGates: completion.gates.filter((gate) => gate.status === 'fail').length,
      latestReport: completion.latestReport?.fileName,
      missingRequiredPlatforms,
    },
    dispatch: {
      outputDir: dispatch.dispatchPack?.outputDir,
      expected: dispatch.summary.expected,
      found: dispatch.summary.found,
      ready: dispatch.summary.ready,
      missing: dispatch.summary.missing,
      needsReview: dispatch.summary.needsReview,
      targetCommentRows: checklist.summary.targetCommentRows,
      targetReplyRows: checklist.summary.targetReplyRows,
    },
    inbox,
    tooling,
    artifacts,
    nextActions: [],
  }
  result.nextActions = nextActions(result)
  return result
}

export function renderMarketDemandCollectionReadinessMarkdown(readiness: MarketDemandCollectionReadiness): string {
  return [
    '# 客户需求报告采集就绪预检',
    '',
    `生成时间：${readiness.generatedAt}`,
    `目标：${readiness.objective}`,
    `状态：${statusLabel(readiness.status)}`,
    '',
    '## 完成度',
    '',
    `- 报告状态：${readiness.completion.status}`,
    `- 当前报告：${readiness.completion.latestReport ?? '尚未生成'}`,
    `- 观察样本：${readiness.completion.observations}`,
    `- 需求信号：${readiness.completion.demandSignals}`,
    `- 未通过门槛：${readiness.completion.failedGates}`,
    `- 缺口平台：${readiness.completion.missingRequiredPlatforms.map((item) => item.label).join('、') || '暂无'}`,
    '',
    '## 派发回传',
    '',
    `- 派发包：${readiness.dispatch.outputDir ?? '尚未生成'}`,
    `- 触点任务：${readiness.dispatch.expected}`,
    `- 已发现回传：${readiness.dispatch.found}`,
    `- 可投递：${readiness.dispatch.ready}`,
    `- 缺回传：${readiness.dispatch.missing}`,
    `- 需复核：${readiness.dispatch.needsReview}`,
    `- 目标评论/回复：${readiness.dispatch.targetCommentRows} / ${readiness.dispatch.targetReplyRows}`,
    '',
    '## Inbox',
    '',
    `- 路径：${readiness.inbox.directory}`,
    `- 文件：${readiness.inbox.files}`,
    `- 支持格式文件：${readiness.inbox.supportedFiles}`,
    `- 字节数：${readiness.inbox.bytes}`,
    ...(readiness.inbox.samples.length ? ['', ...readiness.inbox.samples.map((sample) => `- ${sample}`)] : []),
    '',
    '## 本地工具',
    '',
    `- MediaCrawler：${mediaCrawlerStatusLabel(readiness.tooling.mediaCrawler.status)}`,
    `- 目录：${readiness.tooling.mediaCrawler.directory}`,
    `- 安装命令：\`${readiness.tooling.mediaCrawler.installCommand}\``,
    `- 本地 ZIP 安装：\`tools\\market-demand-install-mediacrawler.cmd --method archive --archive D:\\path\\MediaCrawler-main.zip --overwrite\``,
    '',
    '| 必需文件 | 状态 |',
    '| --- | --- |',
    ...readiness.tooling.mediaCrawler.requiredFiles.map(
      (item) => `| ${item.file} | ${item.present ? '存在' : '缺失'} |`,
    ),
    '',
    '| 命令 | 状态 | 输出 |',
    '| --- | --- | --- |',
    ...readiness.tooling.commands.map(
      (item) => `| ${item.name} | ${item.ok ? '通过' : '未通过'} | ${escapePipe(item.output)} |`,
    ),
    '',
    '## 资料入口',
    '',
    '| 资料 | 状态 | 路径 |',
    '| --- | --- | --- |',
    ...readiness.artifacts.map(
      (item) => `| ${item.label} | ${item.present ? '已生成' : '缺失'} | ${escapePipe(item.path)} |`,
    ),
    '',
    '## 下一步',
    '',
    ...readiness.nextActions.map((item, index) => `${index + 1}. ${item}`),
    '',
  ].join('\n')
}

function readinessStatus(input: {
  complete: boolean
  inboxFiles: number
  dispatchReady: number
  mediaCrawlerReady: boolean
}): MarketDemandCollectionReadinessStatus {
  if (input.complete) return 'report-ready'
  if (input.inboxFiles > 0 || input.dispatchReady > 0) return 'ready-to-closeout'
  if (input.mediaCrawlerReady) return 'ready-to-collect'
  return 'setup-required'
}

async function readInbox(): Promise<MarketDemandCollectionReadiness['inbox']> {
  const directory = path.join(config.dataDir, 'market-demand', 'collector-return-inbox')
  const files = await listFiles(directory)
  const supported = files.filter((file) => SUPPORTED_INBOX_EXTENSIONS.has(path.extname(file.path).toLowerCase()))
  return {
    directory,
    files: files.length,
    supportedFiles: supported.length,
    bytes: supported.reduce((sum, file) => sum + file.size, 0),
    samples: supported.slice(0, 8).map((file) => path.relative(directory, file.path)),
  }
}

async function readTooling(): Promise<MarketDemandCollectionReadiness['tooling']> {
  const mediaCrawlerDirectory = path.join(config.dataDir, 'tools', 'MediaCrawler')
  const requiredFiles = ['main.py', 'pyproject.toml', 'README.md'].map((file) => ({
    file,
    present: false,
  }))
  const mediaCrawlerExists = await pathExists(mediaCrawlerDirectory)
  if (mediaCrawlerExists) {
    await Promise.all(
      requiredFiles.map(async (item) => {
        item.present = await pathExists(path.join(mediaCrawlerDirectory, item.file))
      }),
    )
  }
  const mediaCrawlerStatus = !mediaCrawlerExists
    ? 'missing'
    : requiredFiles.every((item) => item.present)
      ? 'ready'
      : 'incomplete'

  return {
    mediaCrawler: {
      directory: mediaCrawlerDirectory,
      status: mediaCrawlerStatus,
      requiredFiles,
      installCommand: 'tools\\market-demand-install-mediacrawler.cmd',
    },
    commands: await Promise.all([
      commandCheck('git', 'git', ['--version']),
      commandCheck('uv', 'uv', ['--version']),
      commandCheck('Python 3.13', 'py', ['-3.13', '--version']),
      commandCheck('Python 3.12', 'py', ['-3.12', '--version']),
    ]),
  }
}

async function readArtifacts(): Promise<MarketDemandCollectionReadiness['artifacts']> {
  const reportDir = path.join(config.dataDir, 'market-demand', 'reports')
  const date = localDateStamp()
  const latestDispatch = await latestDispatchDirectory()
  const repoRoot = path.resolve(config.dataDir, '..')
  const artifacts: Array<[string, string]> = [
    ['Operator console', path.join(repoRoot, 'tools', 'market-demand-operator-console.cmd')],
    ['Collector watcher dry-run', path.join(repoRoot, 'tools', 'market-demand-collector-watch-dry-run.cmd')],
    ['Collector watcher commit', path.join(repoRoot, 'tools', 'market-demand-collector-watch-commit.cmd')],
    ['Collector watcher report', path.join(reportDir, `market-demand-collector-watch-${date}.md`)],
    ['Collector inbox prep command', path.join(repoRoot, 'tools', 'market-demand-prepare-collector-inbox.cmd')],
    ['Collector inbox prep report', path.join(reportDir, `market-demand-collector-inbox-prep-${date}.md`)],
    ['First sample launcher', path.join(repoRoot, 'tools', 'market-demand-run-first-sample.cmd')],
    ['Post-collection closeout launcher', path.join(repoRoot, 'tools', 'market-demand-closeout-after-collection.cmd')],
    ['First sample workbench command', path.join(repoRoot, 'tools', 'market-demand-first-sample-workbench.cmd')],
    ['First sample workbench report', path.join(reportDir, `market-demand-first-sample-workbench-${date}.md`)],
    ['First sample run ledger template', path.join(reportDir, `market-demand-first-sample-run-ledger-template-${date}.md`)],
    ['First sample run ledger CSV', path.join(reportDir, `market-demand-first-sample-run-ledger-template-${date}.csv`)],
    ['Collection blockers command', path.join(repoRoot, 'tools', 'market-demand-collection-blockers.cmd')],
    ['Collection blockers Markdown', path.join(reportDir, `market-demand-collection-blockers-${date}.md`)],
    ['Collection blockers CSV', path.join(reportDir, `market-demand-collection-blockers-${date}.csv`)],
    ['采集作业 Markdown', path.join(reportDir, `market-demand-collection-workorder-${date}.md`)],
    ['采集作业 CSV', path.join(reportDir, `market-demand-collection-workorder-${date}.csv`)],
    ['采集交付包 Markdown', path.join(reportDir, `market-demand-collection-handoff-${date}.md`)],
    ['采集交付包 JSON', path.join(reportDir, `market-demand-collection-handoff-${date}.json`)],
    ['MediaCrawler command verify command', path.join(repoRoot, 'tools', 'market-demand-mediacrawler-command-pack-verify.cmd')],
    ['MediaCrawler command verify report', path.join(reportDir, `market-demand-mediacrawler-command-pack-verify-${date}.md`)],
    ['公开热点快照', path.join(reportDir, `market-demand-public-hotspot-snapshot-${date}.md`)],
    ['公开热点替换表', path.join(reportDir, `market-demand-public-hotspot-snapshot-${date}-touchpoint-replacements.csv`)],
    ['任务卡 Markdown', path.join(reportDir, `market-demand-collector-task-cards-${date}.md`)],
    ['任务卡 CSV', path.join(reportDir, `market-demand-collector-task-cards-${date}.csv`)],
    ['MediaCrawler 手册', path.join(reportDir, `market-demand-mediacrawler-runbook-${date}.md`)],
    ['MediaCrawler 命令包', path.join(latestDispatch, '99-mediacrawler-runner', 'README.md')],
    ['采集执行看板脚本', path.join(latestDispatch, '99-mediacrawler-runner', '00-execution-cockpit.cmd')],
    ['采集执行看板', path.join(reportDir, `market-demand-collector-execution-cockpit-${date}.md`)],
    ['MediaCrawler 首轮样本底层脚本（备用）', path.join(latestDispatch, '99-mediacrawler-runner', '00-run-first-sample.cmd')],
    ['MediaCrawler 输出审计脚本', path.join(latestDispatch, '99-mediacrawler-runner', '00-audit-output.cmd')],
    ['MediaCrawler 输出审计报告', path.join(reportDir, `market-demand-mediacrawler-output-audit-${date}.md`)],
    ['MediaCrawler 台账同步 dry-run', path.join(latestDispatch, '99-mediacrawler-runner', '00-sync-ledger-dry-run.cmd')],
    ['MediaCrawler 台账同步 commit', path.join(latestDispatch, '99-mediacrawler-runner', '00-sync-ledger-commit.cmd')],
    ['MediaCrawler 台账同步报告', path.join(reportDir, `market-demand-mediacrawler-ledger-sync-${date}.json`)],
    ['字段映射说明', path.join(reportDir, `collector-export-field-mapping-${date}.md`)],
    ['缺口清单 Markdown', path.join(reportDir, `market-demand-collector-return-gap-checklist-${date}.md`)],
    ['完成度审计', path.join(reportDir, `customer-demand-completion-audit-${date}.md`)],
  ]
  return Promise.all(
    artifacts.map(async ([label, filePath]) => {
      return { label, path: filePath, present: await pathExists(filePath) }
    }),
  )
}

async function latestDispatchDirectory(): Promise<string> {
  const root = path.join(config.dataDir, 'market-demand', 'dispatch')
  try {
    const entries = await fs.readdir(root, { withFileTypes: true })
    const candidates = await Promise.all(
      entries
        .filter((entry) => entry.isDirectory() && entry.name.startsWith('market-demand-collector-dispatch-pack-'))
        .map(async (entry) => {
          const directory = path.join(root, entry.name)
          const manifest = path.join(directory, 'manifest.json')
          const stats = await fs.stat(manifest).catch(() => null)
          return stats?.isFile() ? { directory, mtimeMs: stats.mtimeMs } : null
        }),
    )
    return (
      candidates
        .filter((item): item is { directory: string; mtimeMs: number } => Boolean(item))
        .sort((left, right) => right.mtimeMs - left.mtimeMs)[0]?.directory ?? ''
    )
  } catch {
    return ''
  }
}

async function commandCheck(
  name: string,
  command: string,
  args: string[],
): Promise<MarketDemandCollectionReadiness['tooling']['commands'][number]> {
  try {
    const result = await execFileAsync(command, args, {
      timeout: 10000,
      windowsHide: true,
      maxBuffer: 1024 * 64,
    })
    return {
      name,
      command: [command, ...args].join(' '),
      ok: true,
      output: `${result.stdout || result.stderr}`.trim(),
    }
  } catch (error) {
    return {
      name,
      command: [command, ...args].join(' '),
      ok: false,
      output: error instanceof Error ? error.message : String(error),
    }
  }
}

function nextActions(readiness: MarketDemandCollectionReadiness): string[] {
  if (readiness.status === 'report-ready') return ['完成度审计已通过，可归档当前客户需求报告。']
  const actions: string[] = []
  actions.push('Keep `tools\\market-demand-collector-watch-dry-run.cmd` running during authorized collection; it refreshes output audit, ledger dry-run, closeout dry-run, readiness, cockpit, and completion audit when return files change.')
  actions.push('Refresh `tools\\market-demand-first-sample-workbench.cmd` before first-sample collection; it lists the exact first seed, command, output directory, and acceptance checks for each required platform.')
  actions.push('After the first-sample run, fill `market-demand-first-sample-run-ledger-template-*.csv` with status, breakpoint, comment/reply counts, and outputFilePath, then import it through the collector run ledger importer.')
  if (readiness.tooling.mediaCrawler.status !== 'ready') {
    actions.push('先运行 `tools\\market-demand-install-mediacrawler.cmd` 安装 MediaCrawler；如果 GitHub 仍不稳定，下载 ZIP 后用 `--method archive --archive <zip路径> --overwrite` 安装。')
  }
  const commandPack = readiness.artifacts.find((item) => item.label === 'MediaCrawler 命令包')
  const cockpit = readiness.artifacts.find((item) => item.label === '采集执行看板脚本')
  const collectionBlockers = readiness.artifacts.find((item) => item.label === 'Collection blockers command')
  const collectionBlockersMarkdown = readiness.artifacts.find((item) => item.label === 'Collection blockers Markdown')
  const firstSampleLauncher = readiness.artifacts.find((item) => item.label === 'First sample launcher')
  const firstSample = readiness.artifacts.find((item) => item.label === 'MediaCrawler 首轮样本底层脚本（备用）')
  const outputAudit = readiness.artifacts.find((item) => item.label === 'MediaCrawler 输出审计脚本')
  const ledgerSync = readiness.artifacts.find((item) => item.label === 'MediaCrawler 台账同步 dry-run')
  if (readiness.tooling.mediaCrawler.status === 'ready' && commandPack?.present && firstSample?.present) {
    const firstSampleRunner = path.dirname(firstSample.path)
    const firstSampleCommand = `${firstSampleLauncher?.path ?? 'tools\\market-demand-run-first-sample.cmd'} --runner "${firstSampleRunner}"`
    actions.push(
      `MediaCrawler 命令包已生成；先打开 ${collectionBlockersMarkdown?.path ?? 'market-demand-collection-blockers-*.md'} 或运行 ${collectionBlockers?.path ?? 'tools\\market-demand-collection-blockers.cmd'} 锁定四个平台首采触点，再运行 ${cockpit?.path ?? '00-execution-cockpit.cmd'} 查看执行看板，运行 ${firstSampleCommand} 做每个平台 1 个触点的小样本验证，之后运行 ${outputAudit?.path ?? '00-audit-output.cmd'} 检查评论/回复/原文链接是否可入库，随后运行 ${ledgerSync?.path ?? '00-sync-ledger-dry-run.cmd'} 预览断点台账更新。`,
    )
  } else if (readiness.tooling.mediaCrawler.status === 'ready') {
    actions.push('运行 `tools\\market-demand-mediacrawler-command-pack.cmd` 生成 MediaCrawler 单触点命令包，再先跑首轮样本。')
  }
  if (readiness.dispatch.missing > 0) {
    actions.push(`按任务卡补齐 ${readiness.dispatch.missing} 个触点的真实评论/回复回传，优先覆盖 ${readiness.completion.missingRequiredPlatforms.map((item) => item.label).join('、')}。`)
  }
  if (readiness.inbox.supportedFiles === 0) {
    actions.push(`把八爪鱼或 MediaCrawler 的授权导出放入 ${readiness.inbox.directory}，支持 CSV/TSV/XLSX/JSON/JSONL/NDJSON/ZIP。`)
  } else {
    actions.push('inbox 已发现可处理文件，先运行 dry-run 预检，通过后再 commit 入库。')
  }
  actions.push('每轮入库后重新运行完成度审计；只有微博、小红书、抖音、快手都补到真实评论/回复证据后，报告才能收口。')
  return actions
}

async function listFiles(directory: string): Promise<Array<{ path: string; size: number }>> {
  const rootExists = await pathExists(directory)
  if (!rootExists) return []
  const entries = await fs.readdir(directory, { withFileTypes: true })
  const files = await Promise.all(
    entries.map(async (entry) => {
      const filePath = path.join(directory, entry.name)
      if (entry.isDirectory()) return listFiles(filePath)
      if (!entry.isFile() || entry.name === 'README.md') return []
      const stat = await fs.stat(filePath)
      return [{ path: filePath, size: stat.size }]
    }),
  )
  return files.flat()
}

function statusLabel(status: MarketDemandCollectionReadinessStatus): string {
  if (status === 'report-ready') return '报告可收口'
  if (status === 'ready-to-closeout') return '可预检入库'
  if (status === 'ready-to-collect') return '可开始采集'
  return '需先补工具或回传'
}

function mediaCrawlerStatusLabel(status: MarketDemandCollectionReadiness['tooling']['mediaCrawler']['status']): string {
  if (status === 'ready') return '已就绪'
  if (status === 'incomplete') return '目录不完整'
  return '未安装'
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
