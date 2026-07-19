import fs from 'node:fs/promises'
import path from 'node:path'
import { config } from '../src/config.js'

type Args = {
  runnerDir: string
  output: string
  jsonOutput: string
  commandOutput: string
  requiredPlatforms: string[]
}

type RunnerManifest = {
  generatedAt: string
  dispatchDir: string
  outputDir: string
  saveRoot: string
  commands: RunnerCommand[]
}

type RunnerCommand = {
  seedId: string
  platform: string
  mode: 'search' | 'detail'
  commandFile: string
  saveDataPath: string
  expectedOutputFileName: string
}

type SeedMeta = {
  platform: string
  seedId: string
  taskName?: string
  rankingSource?: string
  rank?: string | number
  heatScore?: string | number
  seedUrl?: string
  targetCommentRows?: number
  targetReplyRows?: number
}

type OutputAudit = {
  summary?: {
    ready: number
    needsReview: number
    missing: number
    platformsMissing?: string[]
  }
  platforms?: PlatformAudit[]
  seeds?: SeedAudit[]
}

type PlatformAudit = {
  platform: string
  ready: number
  needsReview: number
  missing: number
  normalizedRows: number
  replyRows: number
}

type SeedAudit = {
  platform: string
  seedId: string
  status: 'missing' | 'ready' | 'needs-review'
  normalizedRows: number
  replyRows: number
  warnings?: string[]
  nextAction?: string
}

type PlatformPlan = {
  platform: string
  platformLabel: string
  status: 'ready' | 'needs-action' | 'no-command'
  reason: string
  readyRows: number
  readyReplies: number
  selected?: SelectedSeed
  candidates: number
}

type SelectedSeed = {
  seedId: string
  mode: 'search' | 'detail'
  taskName: string
  rankingSource: string
  rank: string
  heatScore: string
  seedUrl: string
  commandPath: string
  seedCommandPath: string
  commandFile: string
  saveDataPath: string
  expectedOutputFileName: string
  targetCommentRows: number
  targetReplyRows: number
  auditStatus: string
  normalizedRows: number
  replyRows: number
  warnings: string[]
}

type NextRequiredSamples = {
  generatedAt: string
  runnerDir: string
  dispatchDir: string
  auditFile: string
  commandOutput: string
  summary: {
    requiredPlatforms: number
    readyPlatforms: number
    selectedRuns: number
    noCommandPlatforms: number
  }
  platforms: PlatformPlan[]
  safetyRules: string[]
  afterRun: string[]
}

const DEFAULT_REQUIRED_PLATFORMS = ['weibo', 'xiaohongshu', 'douyin', 'kuaishou']
const DATE = localDateStamp()
const REPORT_BASE = path.join(config.dataDir, 'market-demand', 'reports', `market-demand-next-required-samples-${DATE}`)
const PLATFORM_LABELS: Record<string, string> = {
  weibo: 'Weibo',
  xiaohongshu: 'Xiaohongshu',
  douyin: 'Douyin',
  kuaishou: 'Kuaishou',
}

async function main() {
  const args = await parseArgs(process.argv.slice(2))
  const report = await buildNextRequiredSamples(args)
  await writeText(args.jsonOutput, `${toAsciiJson(report)}\n`)
  await writeText(args.output, renderMarkdown(report))
  await writeText(args.commandOutput, renderCommand(report))

  console.log(
    JSON.stringify(
      {
        output: path.resolve(args.output),
        jsonOutput: path.resolve(args.jsonOutput),
        commandOutput: path.resolve(args.commandOutput),
        runnerDir: report.runnerDir,
        readyPlatforms: report.summary.readyPlatforms,
        selectedRuns: report.summary.selectedRuns,
        noCommandPlatforms: report.summary.noCommandPlatforms,
        selectedSeeds: report.platforms
          .filter((platform) => platform.selected)
          .map((platform) => ({
            platform: platform.platform,
            seedId: platform.selected?.seedId,
            commandFile: platform.selected?.commandFile,
            auditStatus: platform.selected?.auditStatus,
          })),
      },
      null,
      2,
    ),
  )
}

async function buildNextRequiredSamples(args: Args): Promise<NextRequiredSamples> {
  const runnerDir = path.resolve(args.runnerDir)
  const manifest = await readJson<RunnerManifest>(path.join(runnerDir, 'manifest.json'))
  const auditFile = path.join(config.dataDir, 'market-demand', 'reports', `market-demand-mediacrawler-output-audit-${DATE}.json`)
  const audit = await readJsonMaybe<OutputAudit>(auditFile)
  const seedIndex = await readSeedIndex(manifest.dispatchDir)
  const auditBySeed = new Map((audit?.seeds ?? []).map((seed) => [seed.seedId, seed]))
  const auditByPlatform = new Map((audit?.platforms ?? []).map((platform) => [platform.platform, platform]))

  const platforms = args.requiredPlatforms.map((platform) =>
    buildPlatformPlan(platform, runnerDir, manifest.commands, seedIndex, auditBySeed, auditByPlatform),
  )

  return {
    generatedAt: new Date().toISOString(),
    runnerDir,
    dispatchDir: manifest.dispatchDir,
    auditFile,
    commandOutput: path.resolve(args.commandOutput),
    summary: {
      requiredPlatforms: platforms.length,
      readyPlatforms: platforms.filter((platform) => platform.status === 'ready').length,
      selectedRuns: platforms.filter((platform) => platform.selected).length,
      noCommandPlatforms: platforms.filter((platform) => platform.status === 'no-command').length,
    },
    platforms,
    safetyRules: [
      'Use only normal logged-in or otherwise authorized platform access.',
      'Do not bypass login, CAPTCHA, request signatures, rate limits, paid permissions, or access controls.',
      'A run is evidence only when the audit can parse real comment text, traceable source URLs, and reply relationships.',
      'If a task stalls, record the page/cursor in the run ledger before retrying the same seed.',
    ],
    afterRun: [
      path.join(runnerDir, '00-audit-output.cmd'),
      path.join(runnerDir, '00-sync-ledger-dry-run.cmd'),
      path.join(runnerDir, '00-execution-cockpit.cmd'),
    ],
  }
}

function buildPlatformPlan(
  platform: string,
  runnerDir: string,
  commands: RunnerCommand[],
  seedIndex: Map<string, SeedMeta>,
  auditBySeed: Map<string, SeedAudit>,
  auditByPlatform: Map<string, PlatformAudit>,
): PlatformPlan {
  const platformCommands = commands.filter((command) => command.platform === platform)
  const platformAudit = auditByPlatform.get(platform)
  const readyRows = platformAudit?.normalizedRows ?? 0
  const readyReplies = platformAudit?.replyRows ?? 0
  const readySeed = platformCommands.find((command) => {
    const audit = auditBySeed.get(command.seedId)
    return audit?.status === 'ready' && audit.normalizedRows > 0 && audit.replyRows > 0
  })

  if (readySeed || (readyRows > 0 && readyReplies > 0)) {
    return {
      platform,
      platformLabel: PLATFORM_LABELS[platform] ?? platform,
      status: 'ready',
      reason: 'platform already has auditable MediaCrawler output with replies',
      readyRows,
      readyReplies,
      candidates: platformCommands.length,
    }
  }

  const selectedCommand =
    platformCommands.find((command) => (auditBySeed.get(command.seedId)?.status ?? 'missing') === 'missing') ??
    platformCommands.find((command) => auditBySeed.get(command.seedId)?.status === 'needs-review') ??
    platformCommands[0]

  if (!selectedCommand) {
    return {
      platform,
      platformLabel: PLATFORM_LABELS[platform] ?? platform,
      status: 'no-command',
      reason: 'no MediaCrawler command found for required platform',
      readyRows,
      readyReplies,
      candidates: 0,
    }
  }

  return {
    platform,
    platformLabel: PLATFORM_LABELS[platform] ?? platform,
    status: 'needs-action',
    reason: readyRows > 0 ? 'comments exist but reply chain is still missing' : 'no ready comment/reply output yet',
    readyRows,
    readyReplies,
    selected: toSelectedSeed(selectedCommand, runnerDir, seedIndex, auditBySeed),
    candidates: platformCommands.length,
  }
}

function toSelectedSeed(
  command: RunnerCommand,
  runnerDir: string,
  seedIndex: Map<string, SeedMeta>,
  auditBySeed: Map<string, SeedAudit>,
): SelectedSeed {
  const seed = seedIndex.get(command.seedId)
  const audit = auditBySeed.get(command.seedId)
  return {
    seedId: command.seedId,
    mode: command.mode,
    taskName: seed?.taskName ?? command.seedId,
    rankingSource: stringValue(seed?.rankingSource),
    rank: stringValue(seed?.rank),
    heatScore: stringValue(seed?.heatScore),
    seedUrl: stringValue(seed?.seedUrl),
    commandPath: safePlatformRunCommand(command.platform, runnerDir),
    seedCommandPath: path.join(runnerDir, command.commandFile),
    commandFile: command.commandFile,
    saveDataPath: command.saveDataPath,
    expectedOutputFileName: command.expectedOutputFileName,
    targetCommentRows: numberValue(seed?.targetCommentRows),
    targetReplyRows: numberValue(seed?.targetReplyRows),
    auditStatus: audit?.status ?? 'missing',
    normalizedRows: audit?.normalizedRows ?? 0,
    replyRows: audit?.replyRows ?? 0,
    warnings: audit?.warnings ?? [],
  }
}

async function readSeedIndex(dispatchDir: string): Promise<Map<string, SeedMeta>> {
  const raw = await readJson<{ seeds?: SeedMeta[] }>(path.join(dispatchDir, '00-all-mediacrawler-seeds.json'))
  return new Map((raw.seeds ?? []).map((seed) => [seed.seedId, seed]))
}

function renderCommand(report: NextRequiredSamples): string {
  const selected = report.platforms.flatMap((platform) => (platform.selected ? [{ platform, seed: platform.selected }] : []))
  const repoRoot = path.resolve(config.dataDir, '..')
  const lines = [
    '@echo off',
    'chcp 65001 >nul',
    'setlocal',
    `set "REPO_ROOT=${repoRoot}"`,
    'set "PLATFORM_RUNNER=%REPO_ROOT%\\tools\\market-demand-run-required-platform-sample.cmd"',
    'echo WHB market-demand next required samples',
    `echo Generated at: ${report.generatedAt}`,
    `echo Runner: ${report.runnerDir}`,
    'echo.',
    'echo Use only normal authorized platform access. Do not bypass login, CAPTCHA, signatures, rate limits, paid permissions, or access controls.',
    'echo.',
  ]

  if (!selected.length) {
    lines.push('echo All required platforms already have auditable MediaCrawler output with replies.')
    lines.push('exit /b 0')
    return `${lines.join('\r\n')}\r\n`
  }

  for (const item of selected) {
    lines.push(`echo Running ${item.platform.platformLabel} ${item.seed.seedId} (${item.seed.mode})`)
    lines.push(`call "%PLATFORM_RUNNER%" ${item.platform.platform} --runner "${report.runnerDir}"`)
    lines.push('if errorlevel 1 exit /b %ERRORLEVEL%')
    lines.push('echo.')
  }
  lines.push('echo Next required sample commands finished.')
  lines.push(`echo Run audit: "${report.afterRun[0]}"`)
  lines.push('endlocal')
  return `${lines.join('\r\n')}\r\n`
}

function renderMarkdown(report: NextRequiredSamples): string {
  return [
    '# Market Demand Next Required Samples',
    '',
    `Generated at: ${report.generatedAt}`,
    `Runner: ${report.runnerDir}`,
    `Audit: ${report.auditFile}`,
    `Command: ${report.commandOutput}`,
    '',
    '## Summary',
    '',
    `- Required platforms: ${report.summary.requiredPlatforms}`,
    `- Ready platforms: ${report.summary.readyPlatforms}`,
    `- Selected runs: ${report.summary.selectedRuns}`,
    `- No-command platforms: ${report.summary.noCommandPlatforms}`,
    '',
    '## Platform Plan',
    '',
    '| platform | status | selected seed | reason | current rows/replies | target rows/replies | safe command |',
    '| --- | --- | --- | --- | ---: | ---: | --- |',
    ...report.platforms.map((platform) => {
      const seed = platform.selected
      const cells = [
        platform.platformLabel,
        platform.status,
        seed?.seedId ?? '',
        platform.reason,
        `${platform.readyRows}/${platform.readyReplies}`,
        seed ? `${seed.targetCommentRows}/${seed.targetReplyRows}` : '',
        seed ? safePlatformRunCommand(platform.platform, report.runnerDir) : '',
      ]
        .map(escapeMarkdownCell)
        .join(' | ')
      return `| ${cells} |`
    }),
    '',
    '## Safety Rules',
    '',
    ...report.safetyRules.map((item, index) => `${index + 1}. ${item}`),
    '',
    '## After Run',
    '',
    ...report.afterRun.map((item, index) => `${index + 1}. ${item}`),
    '',
  ].join('\n')
}

function safePlatformRunCommand(platform: string, runnerDir: string): string {
  return `${path.join(path.resolve(config.dataDir, '..'), 'tools', 'market-demand-run-required-platform-sample.cmd')} ${platform} --runner "${runnerDir}"`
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
  const runnerDir = path.resolve(stringFlag(flags, 'runner') || stringFlag(flags, 'runner-dir') || (await latestRunnerDir()))
  return {
    runnerDir,
    output: stringFlag(flags, 'output') || stringFlag(flags, 'markdown-output') || `${REPORT_BASE}.md`,
    jsonOutput: stringFlag(flags, 'json-output') || stringFlag(flags, 'jsonOutput') || `${REPORT_BASE}.json`,
    commandOutput:
      stringFlag(flags, 'command-output') ||
      stringFlag(flags, 'commandOutput') ||
      path.join(runnerDir, '00-run-next-required-samples.cmd'),
    requiredPlatforms: csvFlag(flags, 'required-platforms') || csvFlag(flags, 'requiredPlatforms') || DEFAULT_REQUIRED_PLATFORMS,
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

async function readJson<T>(filePath: string): Promise<T> {
  const text = await fs.readFile(filePath, 'utf-8')
  return JSON.parse(stripBom(text)) as T
}

async function readJsonMaybe<T>(filePath: string): Promise<T | undefined> {
  try {
    return await readJson<T>(filePath)
  } catch {
    return undefined
  }
}

async function writeText(filePath: string, text: string) {
  const absolute = path.resolve(filePath)
  await fs.mkdir(path.dirname(absolute), { recursive: true })
  await fs.writeFile(absolute, text, 'utf-8')
}

function csvFlag(flags: Map<string, string | boolean>, key: string): string[] | undefined {
  const raw = stringFlag(flags, key)
  if (!raw) return undefined
  return raw
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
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

function escapeMarkdownCell(value: unknown): string {
  return String(value ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ')
}

function stripBom(text: string): string {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text
}

function toAsciiJson(value: unknown): string {
  return JSON.stringify(value, null, 2).replace(/[^\x00-\x7F]/g, (character) => {
    return `\\u${character.charCodeAt(0).toString(16).padStart(4, '0')}`
  })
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
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
})
