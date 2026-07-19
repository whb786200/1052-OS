import fs from 'node:fs/promises'
import path from 'node:path'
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
  platform: string
  mediaCrawlerPlatform: string
  mode: 'search' | 'detail'
  commandFile: string
  saveDataPath: string
  expectedOutputFileName: string
}

type SeedMeta = {
  platform: string
  seedId: string
  taskName: string
  rankingSource?: string
  rank?: string | number
  heatScore?: string | number
  seedUrl: string
  keyword: string
  recommendedOutputFileName: string
  dropFilePath: string
  targetCommentRows: number
  targetReplyRows: number
}

type OutputAudit = {
  runnerDir?: string
  summary?: {
    ready: number
    needsReview: number
    missing: number
    supportedFiles: number
    normalizedRows: number
    replyRows: number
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

type FirstSampleRow = {
  platform: string
  platformLabel: string
  seedId: string
  mode: 'search' | 'detail'
  taskName: string
  rankingSource: string
  rank: string
  heatScore: string
  keyword: string
  seedUrl: string
  commandPath: string
  seedCommandPath: string
  saveDataPath: string
  expectedOutputFileName: string
  dropFilePath: string
  targetCommentRows: number
  targetReplyRows: number
  auditStatus: string
  normalizedRows: number
  replyRows: number
  warnings: string[]
}

type FirstSampleWorkbench = {
  generatedAt: string
  objective: '客户需求报告'
  runnerDir: string
  dispatchDir: string
  summary: RunnerManifest['summary'] & {
    firstSamplePlatforms: number
    currentOutputReady: number
    currentOutputMissing: number
  }
  workflow: Array<{ step: number; label: string; command: string; note: string }>
  rows: FirstSampleRow[]
  acceptanceChecks: string[]
  nextActions: string[]
}

const DATE = localDateStamp()
const REPORT_BASE = path.join(config.dataDir, 'market-demand', 'reports', `market-demand-first-sample-workbench-${DATE}`)
const PLATFORM_LABELS: Record<string, string> = {
  weibo: '微博',
  xiaohongshu: '小红书',
  douyin: '抖音',
  kuaishou: '快手',
}

async function main() {
  const args = await parseArgs(process.argv.slice(2))
  const workbench = await buildFirstSampleWorkbench(args)
  await writeText(args.jsonOutput, `${JSON.stringify(workbench, null, 2)}\n`)
  await writeText(args.output, renderMarkdown(workbench))
  await writeText(args.csvOutput, renderCsv(workbench.rows))
  console.log(
    JSON.stringify(
      {
        output: path.resolve(args.output),
        jsonOutput: path.resolve(args.jsonOutput),
        csvOutput: path.resolve(args.csvOutput),
        runnerDir: workbench.runnerDir,
        firstSamplePlatforms: workbench.summary.firstSamplePlatforms,
        currentOutputReady: workbench.summary.currentOutputReady,
        currentOutputMissing: workbench.summary.currentOutputMissing,
        rows: workbench.rows.map((row) => ({
          platform: row.platform,
          seedId: row.seedId,
          mode: row.mode,
          taskName: row.taskName,
          auditStatus: row.auditStatus,
        })),
      },
      null,
      2,
    ),
  )
}

async function buildFirstSampleWorkbench(args: Args): Promise<FirstSampleWorkbench> {
  const runnerDir = path.resolve(args.runnerDir)
  const manifest = JSON.parse(await fs.readFile(path.join(runnerDir, 'manifest.json'), 'utf-8')) as RunnerManifest
  const seedIndex = await readSeedIndex(manifest.dispatchDir)
  const audit = await readJson<OutputAudit>(
    path.join(config.dataDir, 'market-demand', 'reports', `market-demand-mediacrawler-output-audit-${DATE}.json`),
  )
  const runnerAudit = audit && samePath(audit.runnerDir, runnerDir) ? audit : undefined
  const auditBySeed = new Map((runnerAudit?.seeds ?? []).map((seed) => [seed.seedId, seed]))
  const commands = firstCommandPerPlatform(manifest.commands)
  const rows = commands.map((command) => {
    const seed = seedIndex.get(command.seedId)
    const auditSeed = auditBySeed.get(command.seedId)
    return {
      platform: command.platform,
      platformLabel: PLATFORM_LABELS[command.platform] ?? command.platform,
      seedId: command.seedId,
      mode: command.mode,
      taskName: seed?.taskName ?? command.seedId,
      rankingSource: stringValue(seed?.rankingSource),
      rank: stringValue(seed?.rank),
      heatScore: stringValue(seed?.heatScore),
      keyword: seed?.keyword ?? seed?.taskName ?? '',
      seedUrl: seed?.seedUrl ?? '',
      commandPath: safePlatformRunCommand(command.platform, runnerDir),
      seedCommandPath: path.join(runnerDir, command.commandFile),
      saveDataPath: command.saveDataPath,
      expectedOutputFileName: command.expectedOutputFileName,
      dropFilePath: seed?.dropFilePath ?? '',
      targetCommentRows: numberValue(seed?.targetCommentRows),
      targetReplyRows: numberValue(seed?.targetReplyRows),
      auditStatus: auditSeed?.status ?? 'missing',
      normalizedRows: auditSeed?.normalizedRows ?? 0,
      replyRows: auditSeed?.replyRows ?? 0,
      warnings: auditSeed?.warnings ?? [],
    } satisfies FirstSampleRow
  })
  const workbench: FirstSampleWorkbench = {
    generatedAt: new Date().toISOString(),
    objective: '客户需求报告',
    runnerDir,
    dispatchDir: manifest.dispatchDir,
    summary: {
      ...manifest.summary,
      firstSamplePlatforms: rows.length,
      currentOutputReady: runnerAudit?.summary?.ready ?? 0,
      currentOutputMissing: runnerAudit?.summary?.missing ?? manifest.summary.seeds,
    },
    workflow: [
      {
        step: 1,
        label: '打开 dry-run watcher',
        command: path.join(path.resolve(config.dataDir, '..'), 'tools', 'market-demand-collector-watch-dry-run.cmd'),
        note: '常驻监听授权导出结果，只做预检和看板刷新，不写入正式证据库。',
      },
      {
        step: 2,
        label: '运行首轮样本',
        command: firstSampleLauncherCommand(runnerDir),
        note: '每个平台跑 1 个触点；先通过逐平台授权门禁，遇到登录、扫码、验证码、风控时按平台正常提示处理，不绕过。',
      },
      {
        step: 3,
        label: '审计输出',
        command: path.join(runnerDir, '00-audit-output.cmd'),
        note: '检查本地输出是否含真实评论、回复和可追溯原文链接。',
      },
      {
        step: 4,
        label: '预览台账',
        command: path.join(runnerDir, '00-sync-ledger-dry-run.cmd'),
        note: '确认 ready/partial/stalled 状态，再决定是否 commit。',
      },
    ],
    rows,
    acceptanceChecks: [
      '输出目录内出现可解析的 CSV/JSONL/NDJSON/XLSX 文件。',
      '审计 normalizedRows > 0，且不是登录页、验证码页、空结果或错误页。',
      '至少能识别原文/作品链接、评论内容、评论时间或作者字段中的主要字段。',
      'replyRows > 0 时优先通过；没有回复时需保留为 partial 或 needs-review。',
      '四个平台首轮样本均通过后，再运行对应平台 run-all 或 00-run-all。',
    ],
    nextActions: [],
  }
  workbench.nextActions = nextActions(workbench)
  return workbench
}

function nextActions(workbench: FirstSampleWorkbench): string[] {
  if (workbench.summary.currentOutputReady > 0) {
    return ['已有 ready 输出。先运行 00-sync-ledger-dry-run.cmd，再审查是否可以 commit。']
  }
  return [
    '先运行 tools\\market-demand-collector-watch-dry-run.cmd。',
    `再运行 ${firstSampleLauncherCommand(workbench.runnerDir)}。`,
    '完成正常登录/扫码/授权后，等待 watcher 自动刷新审计报告。',
  ]
}

function firstSampleLauncherCommand(runnerDir: string): string {
  return `${path.join(path.resolve(config.dataDir, '..'), 'tools', 'market-demand-run-first-sample.cmd')} --runner "${runnerDir}"`
}

function safePlatformRunCommand(platform: string, runnerDir: string): string {
  return `${path.join(path.resolve(config.dataDir, '..'), 'tools', 'market-demand-run-required-platform-sample.cmd')} ${platform} --runner "${runnerDir}"`
}

async function readSeedIndex(dispatchDir: string): Promise<Map<string, SeedMeta>> {
  const raw = JSON.parse(await fs.readFile(path.join(dispatchDir, '00-all-mediacrawler-seeds.json'), 'utf-8')) as {
    seeds?: SeedMeta[]
  }
  return new Map((raw.seeds ?? []).map((seed) => [seed.seedId, seed]))
}

function firstCommandPerPlatform(commands: RunnerCommand[]): RunnerCommand[] {
  const seen = new Set<string>()
  const rows: RunnerCommand[] = []
  for (const command of commands) {
    if (seen.has(command.platform)) continue
    seen.add(command.platform)
    rows.push(command)
  }
  return rows
}

async function parseArgs(argv: string[]): Promise<Args> {
  const flags = new Map<string, string | boolean>()
  for (let index = 0; index < argv.length; index += 1) {
    const value = argv[index]
    if (!value.startsWith('--')) continue
    const key = value.slice(2)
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
    output: stringFlag(flags, 'output') || stringFlag(flags, 'markdown-output') || `${REPORT_BASE}.md`,
    jsonOutput: stringFlag(flags, 'json-output') || stringFlag(flags, 'jsonOutput') || `${REPORT_BASE}.json`,
    csvOutput: stringFlag(flags, 'csv-output') || stringFlag(flags, 'csvOutput') || `${REPORT_BASE}.csv`,
  }
}

async function latestRunnerDir(): Promise<string> {
  const root = path.join(config.dataDir, 'market-demand', 'dispatch')
  const entries = await fs.readdir(root, { withFileTypes: true }).catch(() => [])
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

async function readJson<T>(filePath: string): Promise<T | undefined> {
  try {
    return JSON.parse(await fs.readFile(filePath, 'utf-8')) as T
  } catch {
    return undefined
  }
}

async function writeText(filePath: string, text: string) {
  const absolute = path.resolve(filePath)
  await fs.mkdir(path.dirname(absolute), { recursive: true })
  await fs.writeFile(absolute, text, 'utf-8')
}

function renderMarkdown(workbench: FirstSampleWorkbench): string {
  return [
    '# 首轮授权采集操作台',
    '',
    `生成时间：${workbench.generatedAt}`,
    `目标：${workbench.objective}`,
    `Runner：${workbench.runnerDir}`,
    '',
    '## 当前状态',
    '',
    `- 总触点：${workbench.summary.seeds}`,
    `- 首轮平台：${workbench.summary.firstSamplePlatforms}`,
    `- 当前 ready：${workbench.summary.currentOutputReady}`,
    `- 当前 missing：${workbench.summary.currentOutputMissing}`,
    `- 目标评论/回复：${workbench.summary.targetCommentRows} / ${workbench.summary.targetReplyRows}`,
    '',
    '## 执行顺序',
    '',
    ...workbench.workflow.map((item) => `${item.step}. ${item.label}：\`${item.command}\`\n   ${item.note}`),
    '',
    '## 首轮样本',
    '',
    '| 平台 | seed | 模式 | 排名/热度 | 触点 | 命令 | 输出目录 | 目标评论/回复 | 当前审计 |',
    '| --- | --- | --- | --- | --- | --- | --- | ---: | --- |',
    ...workbench.rows.map((row) =>
      [
        row.platformLabel,
        row.seedId,
        row.mode,
        escapePipe([row.rank ? `#${row.rank}` : '', row.heatScore].filter(Boolean).join(' / ')),
        escapePipe(row.taskName),
        row.commandPath,
        row.saveDataPath,
        `${row.targetCommentRows}/${row.targetReplyRows}`,
        row.auditStatus,
      ].join(' | '),
    ).map((line) => `| ${line} |`),
    '',
    '## 验收口径',
    '',
    ...workbench.acceptanceChecks.map((item, index) => `${index + 1}. ${item}`),
    '',
    '## 下一步',
    '',
    ...workbench.nextActions.map((item, index) => `${index + 1}. ${item}`),
    '',
  ].join('\n')
}

function renderCsv(rows: FirstSampleRow[]): string {
  const headers: Array<keyof FirstSampleRow> = [
    'platform',
    'platformLabel',
    'seedId',
    'mode',
    'taskName',
    'rankingSource',
    'rank',
    'heatScore',
    'keyword',
    'seedUrl',
    'commandPath',
    'seedCommandPath',
    'saveDataPath',
    'expectedOutputFileName',
    'dropFilePath',
    'targetCommentRows',
    'targetReplyRows',
    'auditStatus',
    'normalizedRows',
    'replyRows',
  ]
  return `\uFEFF${[headers.join(','), ...rows.map((row) => headers.map((header) => csvCell(row[header])).join(','))].join('\n')}\n`
}

function csvCell(value: unknown): string {
  const text = value === undefined || value === null ? '' : String(value)
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

function escapePipe(value: string): string {
  return value.replace(/\|/g, '\\|')
}

function stringFlag(flags: Map<string, string | boolean>, key: string): string {
  const value = flags.get(key)
  return typeof value === 'string' ? value.trim() : ''
}

function stringValue(value: unknown): string {
  return value === undefined || value === null ? '' : String(value)
}

function numberValue(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : Number(value) || 0
}

function samePath(left: string | undefined, right: string): boolean {
  return Boolean(left) && path.resolve(left).toLowerCase() === path.resolve(right).toLowerCase()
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

void main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
