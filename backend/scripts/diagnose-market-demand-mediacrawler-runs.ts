import fs from 'node:fs/promises'
import * as http from 'node:http'
import path from 'node:path'
import { config } from '../src/config.js'
import type { MarketPlatform } from '../src/modules/market-demand/market-demand.types.js'

type Args = {
  runnerDir: string
  auditFile: string
  output: string
  markdownOutput: string
}

type RunnerManifest = {
  dispatchDir: string
  saveRoot: string
  commands: RunnerCommand[]
}

type RunnerCommand = {
  seedId: string
  platform: MarketPlatform
  mode: 'search' | 'detail'
  commandFile: string
  saveDataPath: string
  expectedOutputFileName: string
}

type OutputAudit = {
  seeds?: Array<{
    seedId: string
    status: 'missing' | 'ready' | 'needs-review'
    supportedFiles: number
    normalizedRows: number
    articleUrlRows: number
    replyRows: number
    warnings?: string[]
    nextAction?: string
  }>
}

type RunDiagnosisStatus =
  | 'ready'
  | 'needs-review'
  | 'no-run-log'
  | 'failed-cdp'
  | 'failed-login'
  | 'failed-risk-verification'
  | 'failed-qrcode'
  | 'ran-no-output'
  | 'failed'
  | 'missing'

type SeedDiagnosis = {
  seedId: string
  platform: MarketPlatform
  mode: 'search' | 'detail'
  status: RunDiagnosisStatus
  commandFile: string
  saveDataPath: string
  logFile: string
  logModifiedAt: string
  exitCode: number | null
  auditStatus: string
  supportedFiles: number
  normalizedRows: number
  replyRows: number
  signals: string[]
  evidence: string[]
  nextAction: string
}

type CdpProbe = {
  port: number
  accessible: boolean
  browser: string
  webSocketDebuggerUrl: string
  error: string
}

type RunDiagnosisReport = {
  generatedAt: string
  runnerDir: string
  auditFile: string
  cdp: CdpProbe
  summary: Record<RunDiagnosisStatus | 'total', number>
  seeds: SeedDiagnosis[]
  nextActions: string[]
}

const DATE = localDateStamp()
const REPORT_BASE = path.join(config.dataDir, 'market-demand', 'reports', `market-demand-mediacrawler-run-diagnosis-${DATE}`)

async function main() {
  const args = await parseArgs(process.argv.slice(2))
  const report = await diagnoseRuns(args)
  await writeText(args.output, `${toAsciiJson(report)}\n`)
  await writeText(args.markdownOutput, renderMarkdown(report))
  console.log(
    JSON.stringify(
      {
        output: path.resolve(args.output),
        markdownOutput: path.resolve(args.markdownOutput),
        runnerDir: report.runnerDir,
        total: report.summary.total,
        ready: report.summary.ready,
        needsReview: report.summary['needs-review'],
        failedCdp: report.summary['failed-cdp'],
        failedLogin: report.summary['failed-login'],
        noRunLog: report.summary['no-run-log'],
        cdp: report.cdp,
      },
      null,
      2,
    ),
  )
}

async function diagnoseRuns(args: Args): Promise<RunDiagnosisReport> {
  const runnerDir = path.resolve(args.runnerDir)
  const manifest = JSON.parse(stripBom(await fs.readFile(path.join(runnerDir, 'manifest.json'), 'utf-8'))) as RunnerManifest
  const audit = await readJsonMaybe<OutputAudit>(args.auditFile)
  const auditBySeed = new Map((audit?.seeds ?? []).map((seed) => [seed.seedId, seed]))
  const cdp = await probeCdp(9222)
  const seeds = await Promise.all(
    manifest.commands.map((command) => diagnoseSeed(command, auditBySeed.get(command.seedId), runnerDir)),
  )
  const summary = summarize(seeds)
  const report: RunDiagnosisReport = {
    generatedAt: new Date().toISOString(),
    runnerDir,
    auditFile: path.resolve(args.auditFile),
    cdp,
    summary,
    seeds,
    nextActions: nextActions(seeds, cdp),
  }
  return report
}

async function diagnoseSeed(
  command: RunnerCommand,
  audit: OutputAudit['seeds'] extends Array<infer T> ? T | undefined : never,
  runnerDir: string,
): Promise<SeedDiagnosis> {
  const saveDataPath = path.resolve(command.saveDataPath)
  const logs = await latestLogs(saveDataPath)
  const log = logs[0]
  const text = normalizeLogText(log ? await fs.readFile(log.path, 'utf-8').catch(() => '') : '')
  const lower = text.toLowerCase()
  const signals = collectSignals(text, lower)
  const exitCode = parseExitCode(text)
  const auditStatus = audit?.status ?? 'missing'
  const supportedFiles = audit?.supportedFiles ?? 0
  const normalizedRows = audit?.normalizedRows ?? 0
  const replyRows = audit?.replyRows ?? 0
  const status = classifyStatus({
    auditStatus,
    supportedFiles,
    normalizedRows,
    text,
    lower,
    signals,
    exitCode,
    hasLog: Boolean(log),
  })

  return {
    seedId: command.seedId,
    platform: command.platform,
    mode: command.mode,
    status,
    commandFile: command.commandFile,
    saveDataPath,
    logFile: log?.path ?? '',
    logModifiedAt: log?.mtime.toISOString() ?? '',
    exitCode,
    auditStatus,
    supportedFiles,
    normalizedRows,
    replyRows,
    signals,
    evidence: evidenceLines(text),
    nextAction: seedNextAction(status, command, runnerDir, audit?.warnings ?? [], audit?.nextAction ?? ''),
  }
}

function collectSignals(text: string, lower: string): string[] {
  const signals: string[] = []
  if (!text) return signals
  if (lower.includes('cdp port 9222 is not accessible')) signals.push('cdp-port-unavailable')
  if (lower.includes('successfully connected to browser')) signals.push('cdp-connected')
  if (lower.includes('waiting for scan code login') || lower.includes('qrcode')) signals.push('qrcode-login')
  if (lower.includes('login weibo failed by qrcode') || lower.includes('login kuaishou failed by qrcode')) signals.push('qrcode-login-failed')
  if (lower.includes('cookie may be invalid')) signals.push('cookie-invalid')
  if (lower.includes('captcha') || lower.includes('slider') || text.includes('验证码') || text.includes('验证')) signals.push('risk-verification')
  if (lower.includes('login qrcode not found') || lower.includes('have not found qrcode')) signals.push('qrcode-not-found')
  if (/exitcode=-?\d+/i.test(text) || /exited with code -?\d+/i.test(text)) signals.push('exit-code-present')
  return [...new Set(signals)]
}

function classifyStatus(input: {
  auditStatus: string
  supportedFiles: number
  normalizedRows: number
  text: string
  lower: string
  signals: string[]
  exitCode: number | null
  hasLog: boolean
}): RunDiagnosisStatus {
  if (input.auditStatus === 'ready') return 'ready'
  if (input.auditStatus === 'needs-review') return 'needs-review'
  if (!input.hasLog) return 'no-run-log'
  if (input.signals.includes('cdp-port-unavailable') && !input.signals.includes('cdp-connected')) return 'failed-cdp'
  if (input.signals.includes('risk-verification')) return 'failed-risk-verification'
  if (input.signals.includes('qrcode-not-found')) return 'failed-qrcode'
  if (input.signals.includes('qrcode-login-failed') || (input.signals.includes('qrcode-login') && input.exitCode !== null && input.exitCode !== 0)) {
    return 'failed-login'
  }
  if (input.exitCode === 0 && input.supportedFiles === 0) return 'ran-no-output'
  if (input.exitCode !== null && input.exitCode !== 0) return 'failed'
  return 'missing'
}

function seedNextAction(status: RunDiagnosisStatus, command: RunnerCommand, runnerDir: string, warnings: string[], auditNextAction: string): string {
  if (status === 'ready') return 'Run inbox closeout dry-run, then refresh evidence snapshot.'
  if (status === 'needs-review') return auditNextAction || `Review parsed output warnings: ${warnings.slice(0, 3).join('; ')}`
  if (status === 'no-run-log') return `Run ${safePlatformRunCommand(command.platform, runnerDir)} through the single-platform launcher after opening the CDP browser.`
  if (status === 'failed-cdp') return 'Open tools\\market-demand-open-cdp-browser.cmd, wait for port 9222, then rerun this seed.'
  if (status === 'failed-login') return 'Rerun the seed and complete normal QR/app login in the visible browser window. Do not bypass login or verification.'
  if (status === 'failed-risk-verification') return 'Complete only normal platform verification manually, then rerun; do not automate or bypass CAPTCHA/risk controls.'
  if (status === 'failed-qrcode') return 'Open the platform in the CDP browser, trigger the official login QR manually, then rerun.'
  if (status === 'ran-no-output') return 'The command exited cleanly but produced no supported comment export; inspect platform page/search seed and rerun or switch to another seed.'
  if (status === 'failed') return 'Inspect the log tail, record any platform cursor/page breakpoint, then rerun the same seed.'
  return auditNextAction || `Run ${safePlatformRunCommand(command.platform, runnerDir)} after normal platform login/authorization.`
}

function safePlatformRunCommand(platform: string, runnerDir: string): string {
  return `${path.join(path.resolve(config.dataDir, '..'), 'tools', 'market-demand-run-required-platform-sample.cmd')} ${platform} --runner "${runnerDir}"`
}

function evidenceLines(text: string): string[] {
  if (!text) return []
  const patterns = [
    /CDP port 9222 is not accessible/i,
    /Successfully connected to browser/i,
    /cookie may be invalid/i,
    /Waiting for scan code login[^\r\n]*/i,
    /Login .* failed by qrcode[^\r\n]*/i,
    /login qrcode not found[^\r\n]*/i,
    /captcha|slider|验证码|验证/i,
    /exited with code -?\d+/i,
    /exitCode=-?\d+/i,
  ]
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
  const matched = lines.filter((line) => patterns.some((pattern) => pattern.test(line)))
  return [...new Set(matched)].slice(-8)
}

function parseExitCode(text: string): number | null {
  const footer = [...text.matchAll(/exitCode=(-?\d+)/gi)].at(-1)
  if (footer?.[1]) return Number(footer[1])
  const message = [...text.matchAll(/exited with code (-?\d+)/gi)].at(-1)
  if (message?.[1]) return Number(message[1])
  return null
}

function normalizeLogText(text: string): string {
  return text.replace(/\u0000/g, '')
}

async function latestLogs(directory: string): Promise<Array<{ path: string; mtime: Date }>> {
  const files = await listFiles(directory)
  return files
    .filter((file) => path.extname(file.path).toLowerCase() === '.log')
    .sort((left, right) => right.mtime.getTime() - left.mtime.getTime())
}

async function listFiles(directory: string): Promise<Array<{ path: string; mtime: Date }>> {
  const stats = await fs.stat(directory).catch(() => null)
  if (!stats?.isDirectory()) return []
  const entries = await fs.readdir(directory, { withFileTypes: true })
  const nested = await Promise.all(
    entries.map(async (entry) => {
      const filePath = path.join(directory, entry.name)
      if (entry.name.startsWith('.') || entry.name === '__MACOSX') return []
      if (entry.isDirectory()) return listFiles(filePath)
      if (!entry.isFile()) return []
      const stat = await fs.stat(filePath)
      return [{ path: filePath, mtime: stat.mtime }]
    }),
  )
  return nested.flat()
}

function summarize(seeds: SeedDiagnosis[]): RunDiagnosisReport['summary'] {
  const summary: RunDiagnosisReport['summary'] = {
    total: seeds.length,
    ready: 0,
    'needs-review': 0,
    'no-run-log': 0,
    'failed-cdp': 0,
    'failed-login': 0,
    'failed-risk-verification': 0,
    'failed-qrcode': 0,
    'ran-no-output': 0,
    failed: 0,
    missing: 0,
  }
  for (const seed of seeds) summary[seed.status] += 1
  return summary
}

function nextActions(seeds: SeedDiagnosis[], cdp: CdpProbe): string[] {
  const actions: string[] = []
  const requiredPlatforms: MarketPlatform[] = ['weibo', 'xiaohongshu', 'douyin', 'kuaishou']
  const missingPlatforms = requiredPlatforms.filter(
    (platform) => !seeds.some((seed) => seed.platform === platform && seed.status === 'ready'),
  )
  if (missingPlatforms.length) actions.push(`Continue authorized collection for missing platforms: ${missingPlatforms.join(', ')}.`)
  if (!cdp.accessible) actions.push('Open tools\\market-demand-open-cdp-browser.cmd, wait for CDP port 9222, then rerun required seeds.')
  else if (seeds.some((seed) => seed.status === 'failed-login' || seed.status === 'no-run-log')) {
    actions.push(`CDP browser is reachable on port ${cdp.port}; keep it open and complete normal platform login/QR authorization before rerunning required seeds.`)
  }
  if (seeds.some((seed) => seed.status === 'failed-cdp')) actions.push('Start or repair the visible CDP browser before rerunning failed seeds.')
  if (seeds.some((seed) => seed.status === 'failed-login')) actions.push('Rerun login-failed seeds and scan/confirm only through the official platform flow.')
  if (seeds.some((seed) => seed.status === 'needs-review')) actions.push('Review needs-review outputs before importing; do not treat them as demand evidence yet.')
  if (seeds.some((seed) => seed.status === 'ready')) actions.push('Run inbox closeout dry-run for ready seeds.')
  return actions.length ? actions : ['No MediaCrawler run diagnosis action is pending.']
}

function renderMarkdown(report: RunDiagnosisReport): string {
  return [
    '# MediaCrawler Run Diagnosis',
    '',
    `Generated: ${report.generatedAt}`,
    `Runner: ${report.runnerDir}`,
    `Audit: ${report.auditFile}`,
    '',
    '## Current CDP Browser',
    '',
    `- Port: ${report.cdp.port}`,
    `- Accessible: ${report.cdp.accessible}`,
    `- Browser: ${report.cdp.browser || 'unknown'}`,
    `- WebSocket URL present: ${Boolean(report.cdp.webSocketDebuggerUrl)}`,
    `- Error: ${report.cdp.error || 'none'}`,
    '',
    '## Summary',
    '',
    ...Object.entries(report.summary).map(([key, value]) => `- ${key}: ${value}`),
    '',
    '## Seed Diagnosis',
    '',
    '| platform | seed | status | audit | files | rows/replies | exit | log | next action |',
    '| --- | --- | --- | --- | ---: | ---: | ---: | --- | --- |',
    ...report.seeds.map((seed) =>
      [
        seed.platform,
        seed.seedId,
        seed.status,
        seed.auditStatus,
        seed.supportedFiles,
        `${seed.normalizedRows}/${seed.replyRows}`,
        seed.exitCode ?? '',
        seed.logFile,
        seed.nextAction,
      ]
        .map(escapeMarkdownCell)
        .join(' | '),
    ).map((row) => `| ${row} |`),
    '',
    '## Evidence Lines',
    '',
    '| seed | signals | evidence |',
    '| --- | --- | --- |',
    ...report.seeds
      .filter((seed) => seed.signals.length || seed.evidence.length)
      .map((seed) => `| ${escapeMarkdownCell(seed.seedId)} | ${escapeMarkdownCell(seed.signals.join(', '))} | ${escapeMarkdownCell(seed.evidence.join(' / '))} |`),
    report.seeds.some((seed) => seed.signals.length || seed.evidence.length) ? '' : '| - | - | - |',
    '',
    '## Next Actions',
    '',
    ...report.nextActions.map((action, index) => `${index + 1}. ${action}`),
    '',
  ].join('\n')
}

async function probeCdp(port: number): Promise<CdpProbe> {
  return new Promise((resolve) => {
    const request = http.get(
      {
        hostname: '127.0.0.1',
        port,
        path: '/json/version',
        timeout: 2000,
      },
      (response) => {
        let body = ''
        response.setEncoding('utf8')
        response.on('data', (chunk: string) => {
          if (body.length < 8192) body += chunk
        })
        response.on('end', () => {
          if (!response.statusCode || response.statusCode < 200 || response.statusCode >= 300) {
            resolve({ port, accessible: false, browser: '', webSocketDebuggerUrl: '', error: `HTTP ${response.statusCode ?? 'unknown'}` })
            return
          }
          try {
            const parsed = JSON.parse(body) as { Browser?: unknown; webSocketDebuggerUrl?: unknown }
            resolve({
              port,
              accessible: true,
              browser: typeof parsed.Browser === 'string' ? parsed.Browser : '',
              webSocketDebuggerUrl: typeof parsed.webSocketDebuggerUrl === 'string' ? parsed.webSocketDebuggerUrl : '',
              error: '',
            })
          } catch (error) {
            resolve({
              port,
              accessible: false,
              browser: '',
              webSocketDebuggerUrl: '',
              error: error instanceof Error ? `invalid JSON: ${error.message}` : 'invalid JSON response',
            })
          }
        })
      },
    )
    request.on('timeout', () => request.destroy(new Error('timeout')))
    request.on('error', (error) => {
      resolve({ port, accessible: false, browser: '', webSocketDebuggerUrl: '', error: error.message })
    })
  })
}

async function parseArgs(argv: string[]): Promise<Args> {
  const flags = new Map<string, string | boolean>()
  for (let index = 0; index < argv.length; index += 1) {
    const item = argv[index]
    if (!item.startsWith('--')) continue
    const key = item.slice(2)
    const next = argv[index + 1]
    if (!next || next.startsWith('--')) flags.set(key, true)
    else {
      flags.set(key, next)
      index += 1
    }
  }
  return {
    runnerDir: stringFlag(flags, 'runner') || stringFlag(flags, 'runner-dir') || (await latestRunnerDir()),
    auditFile: stringFlag(flags, 'audit') || stringFlag(flags, 'audit-file') || (await latestAuditFile()),
    output: stringFlag(flags, 'output') || stringFlag(flags, 'json-output') || `${REPORT_BASE}.json`,
    markdownOutput: stringFlag(flags, 'markdown-output') || stringFlag(flags, 'md-output') || `${REPORT_BASE}.md`,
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

async function latestAuditFile(): Promise<string> {
  const root = path.join(config.dataDir, 'market-demand', 'reports')
  const entries = await fs.readdir(root, { withFileTypes: true }).catch(() => [])
  const candidates = await Promise.all(
    entries
      .filter((entry) => entry.isFile() && /^market-demand-mediacrawler-output-audit-\d+\.json$/.test(entry.name))
      .map(async (entry) => {
        const filePath = path.join(root, entry.name)
        const stats = await fs.stat(filePath)
        return { filePath, mtimeMs: stats.mtimeMs }
      }),
  )
  const latest = candidates.sort((left, right) => right.mtimeMs - left.mtimeMs)[0]
  if (!latest) throw new Error(`No MediaCrawler output audit found under ${root}`)
  return latest.filePath
}

async function readJsonMaybe<T>(filePath: string): Promise<T | undefined> {
  try {
    return JSON.parse(stripBom(await fs.readFile(filePath, 'utf-8'))) as T
  } catch {
    return undefined
  }
}

function stringFlag(flags: Map<string, string | boolean>, key: string): string {
  const value = flags.get(key)
  return typeof value === 'string' ? value.trim() : ''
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

void main().catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
})
