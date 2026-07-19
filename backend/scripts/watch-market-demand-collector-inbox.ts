import fs from 'node:fs/promises'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { config } from '../src/config.js'

type Args = {
  inbox: string
  runnerDir: string
  reportDir: string
  output: string
  markdownOutput: string
  intervalMs: number
  debounceMs: number
  once: boolean
  runInitial: boolean
  commitLedger: boolean
  writeInbox: boolean
  stageReturns: boolean
  stageLocalReady: boolean
  importReady: boolean
  generateReport: boolean
  forceReport: boolean
}

type StepResult = {
  name: string
  command: string
  ok: boolean
  exitCode: number | null
  durationMs: number
  stdoutTail: string
  stderrTail: string
  parsed?: unknown
}

type WatchSummary = {
  generatedAt: string
  reason: string
  mode: {
    once: boolean
    commitLedger: boolean
    writeInbox: boolean
    stageReturns: boolean
    stageLocalReady: boolean
    importReady: boolean
    generateReport: boolean
    forceReport: boolean
  }
  paths: {
    inbox: string
    runnerDir: string
    reportDir: string
  }
  status: {
    ok: boolean
    completion?: string
    missingRequiredPlatforms?: string[]
    outputReady?: number
    outputMissing?: number
    supportedFiles?: number
    normalizedRows?: number
    replyRows?: number
    commandVerifyStatus?: string
    commandVerifyPassed?: number
    commandVerifyFailed?: number
  }
  steps: StepResult[]
  nextActions: string[]
}

const DATE = localDateStamp()
const BACKEND_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

async function main() {
  const args = await parseArgs(process.argv.slice(2))
  await fs.mkdir(args.inbox, { recursive: true })
  await fs.mkdir(args.reportDir, { recursive: true })

  if (args.once) {
    await runCycle(args, 'manual-once')
    return
  }

  console.log('Market demand collector watcher is running.')
  console.log(`Inbox: ${args.inbox}`)
  console.log(`MediaCrawler runner: ${args.runnerDir}`)
  console.log(`Interval: ${args.intervalMs} ms`)
  console.log('Press Ctrl+C to stop.')
  console.log('')

  let lastFingerprint = await fingerprintWatchRoots(args)
  let running = false
  let pending = false

  const schedule = (reason: string) => {
    if (running) {
      pending = true
      return
    }
    running = true
    setTimeout(() => {
      void runCycle(args, reason)
        .catch((error) => {
          console.error(error)
          process.exitCode = 1
        })
        .finally(() => {
          running = false
          if (pending) {
            pending = false
            schedule('queued-change')
          }
        })
    }, args.debounceMs)
  }

  if (args.runInitial) schedule('initial')

  setInterval(() => {
    void (async () => {
      const next = await fingerprintWatchRoots(args)
      if (next !== lastFingerprint) {
        lastFingerprint = next
        schedule('collector-output-change')
      }
    })().catch((error) => {
      console.error(error)
      process.exitCode = 1
    })
  }, args.intervalMs)
}

async function runCycle(args: Args, reason: string): Promise<WatchSummary> {
  console.log(`[${new Date().toISOString()}] refresh: ${reason}`)
  const steps: StepResult[] = []
  const outputAuditJson = path.join(args.reportDir, `market-demand-mediacrawler-output-audit-${DATE}.json`)
  const outputAuditMarkdown = path.join(args.reportDir, `market-demand-mediacrawler-output-audit-${DATE}.md`)
  const commandVerifyJson = path.join(args.reportDir, `market-demand-mediacrawler-command-pack-verify-${DATE}.json`)
  const commandVerifyMarkdown = path.join(args.reportDir, `market-demand-mediacrawler-command-pack-verify-${DATE}.md`)
  steps.push(
    await runTsx('MediaCrawler output audit', 'audit-market-demand-mediacrawler-output.ts', [
      '--runner',
      args.runnerDir,
      '--output',
      outputAuditJson,
      '--markdown-output',
      outputAuditMarkdown,
    ]),
  )
  steps.push(
    await runTsx('MediaCrawler ledger sync', 'sync-market-demand-mediacrawler-run-ledger.ts', [
      '--audit',
      outputAuditJson,
      ...(args.commitLedger ? ['--write'] : []),
    ]),
  )
  steps.push(
    await runTsx('Inbox closeout', 'run-market-demand-inbox-closeout.ts', [
      '--inbox',
      args.inbox,
      ...(args.writeInbox ? ['--write-inbox'] : []),
      ...(args.stageReturns ? ['--stage-returns'] : []),
      ...(args.stageLocalReady ? ['--stage-local-ready'] : []),
      ...(args.importReady ? ['--import-ready'] : []),
      ...(args.generateReport ? ['--generate-report'] : []),
      ...(args.forceReport ? ['--force-report'] : []),
    ]),
  )
  steps.push(
    await runTsx('MediaCrawler command pack verify', 'verify-market-demand-mediacrawler-command-pack.ts', [
      '--runner',
      args.runnerDir,
      '--output',
      commandVerifyJson,
      '--markdownOutput',
      commandVerifyMarkdown,
    ]),
  )
  steps.push(await runTsx('Collection readiness', 'export-market-demand-collection-readiness.ts'))
  steps.push(await runTsx('Execution cockpit', 'export-market-demand-collector-execution-cockpit.ts'))
  steps.push(await runTsx('First sample workbench', 'export-market-demand-first-sample-workbench.ts'))
  steps.push(
    await runTsx('Completion audit', 'audit-customer-demand-completion.ts', [
      '--output',
      path.join(args.reportDir, `customer-demand-completion-audit-${DATE}.md`),
      '--json-output',
      path.join(args.reportDir, `customer-demand-completion-audit-${DATE}.json`),
    ]),
  )
  steps.push(await runTsx('Evidence snapshot', 'export-market-demand-evidence-snapshot.ts'))
  steps.push(await runTsx('Collection blockers', 'export-market-demand-collection-blockers.ts'))

  const summary = await buildSummary(args, reason, steps)
  await writeText(args.output, `${JSON.stringify(summary, null, 2)}\n`)
  await writeText(args.markdownOutput, renderMarkdown(summary))

  console.log(
    JSON.stringify(
      {
        output: path.resolve(args.output),
        markdownOutput: path.resolve(args.markdownOutput),
        ok: summary.status.ok,
        completion: summary.status.completion,
        outputReady: summary.status.outputReady,
        outputMissing: summary.status.outputMissing,
        commandVerify: summary.status.commandVerifyStatus,
        commandVerifyFailed: summary.status.commandVerifyFailed,
        missingRequiredPlatforms: summary.status.missingRequiredPlatforms,
      },
      null,
      2,
    ),
  )
  console.log('')
  return summary
}

async function buildSummary(args: Args, reason: string, steps: StepResult[]): Promise<WatchSummary> {
  const completion = await readJson<{
    status?: string
    platforms?: Array<{ platform: string; requiredForCompletion: boolean; status: string }>
  }>(path.join(args.reportDir, `customer-demand-completion-audit-${DATE}.json`))
  const outputAudit = await readJson<{
    summary?: {
      ready: number
      missing: number
      supportedFiles: number
      normalizedRows: number
      replyRows: number
    }
  }>(path.join(args.reportDir, `market-demand-mediacrawler-output-audit-${DATE}.json`))
  const commandVerify = await readJson<{
    status?: string
    summary?: {
      passed: number
      failed: number
    }
  }>(path.join(args.reportDir, `market-demand-mediacrawler-command-pack-verify-${DATE}.json`))

  const missingRequiredPlatforms =
    completion?.platforms
      ?.filter((item) => item.requiredForCompletion && item.status === 'fail')
      .map((item) => item.platform) ?? []

  const summary: WatchSummary = {
    generatedAt: new Date().toISOString(),
    reason,
    mode: {
      once: args.once,
      commitLedger: args.commitLedger,
      writeInbox: args.writeInbox,
      stageReturns: args.stageReturns,
      stageLocalReady: args.stageLocalReady,
      importReady: args.importReady,
      generateReport: args.generateReport,
      forceReport: args.forceReport,
    },
    paths: {
      inbox: path.resolve(args.inbox),
      runnerDir: path.resolve(args.runnerDir),
      reportDir: path.resolve(args.reportDir),
    },
    status: {
      ok: steps.every((step) => step.ok),
      completion: completion?.status,
      missingRequiredPlatforms,
      outputReady: outputAudit?.summary?.ready,
      outputMissing: outputAudit?.summary?.missing,
      supportedFiles: outputAudit?.summary?.supportedFiles,
      normalizedRows: outputAudit?.summary?.normalizedRows,
      replyRows: outputAudit?.summary?.replyRows,
      commandVerifyStatus: commandVerify?.status,
      commandVerifyPassed: commandVerify?.summary?.passed,
      commandVerifyFailed: commandVerify?.summary?.failed,
    },
    steps,
    nextActions: [],
  }
  summary.nextActions = nextActions(summary)
  return summary
}

function nextActions(summary: WatchSummary): string[] {
  const actions: string[] = []
  if (!summary.status.ok) {
    actions.push('One or more refresh steps failed. Open the watcher JSON and inspect the failing step stderrTail.')
  }
  if ((summary.status.commandVerifyFailed ?? 0) > 0) {
    actions.push('MediaCrawler command verification failed. Fix the command pack before running platform collection.')
  }
  if ((summary.status.outputReady ?? 0) > 0 && !summary.mode.commitLedger) {
    actions.push('MediaCrawler output is ready. Review the audit report, then rerun with --commit-ledger to update the run ledger.')
  }
  if (!summary.mode.writeInbox) {
    actions.push('Dry-run only: authorized return files will be checked but not written into the dropbox.')
  }
  if ((summary.status.outputMissing ?? 0) > 0) {
    actions.push(`Continue authorized collection for ${summary.status.outputMissing} missing MediaCrawler seed(s).`)
  }
  if (summary.status.missingRequiredPlatforms?.length) {
    actions.push(`Still missing required platforms: ${summary.status.missingRequiredPlatforms.join(', ')}.`)
  }
  if (summary.status.completion === 'complete') {
    return ['Completion audit passed. Archive the latest customer demand report as the final version.']
  }
  return actions.length ? actions : ['Keep the watcher open during the next authorized collection round.']
}

async function runTsx(name: string, scriptName: string, scriptArgs: string[] = []): Promise<StepResult> {
  const started = Date.now()
  const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx'
  const args = ['tsx', path.join('scripts', scriptName), ...scriptArgs]
  const command = `${quoteArg(npx)} ${args.map(quoteArg).join(' ')}`
  return new Promise((resolve) => {
    const child = spawn(command, {
      cwd: BACKEND_ROOT,
      env: { ...process.env, DATA_DIR: config.dataDir },
      shell: true,
      windowsHide: true,
    })
    let stdout = ''
    let stderr = ''
    child.stdout.on('data', (chunk) => {
      const text = String(chunk)
      stdout += text
      process.stdout.write(text)
    })
    child.stderr.on('data', (chunk) => {
      const text = String(chunk)
      stderr += text
      process.stderr.write(text)
    })
    child.on('close', (exitCode) => {
      resolve({
        name,
        command,
        ok: exitCode === 0,
        exitCode,
        durationMs: Date.now() - started,
        stdoutTail: tail(stdout),
        stderrTail: tail(stderr),
        parsed: parseLastJson(stdout),
      })
    })
    child.on('error', (error) => {
      resolve({
        name,
        command,
        ok: false,
        exitCode: null,
        durationMs: Date.now() - started,
        stdoutTail: tail(stdout),
        stderrTail: tail(`${stderr}\n${error.message}`),
      })
    })
  })
}

async function fingerprintWatchRoots(args: Args): Promise<string> {
  const roots = [args.inbox, path.join(args.inbox, 'mediacrawler-output')]
  const parts: string[] = []
  for (const root of roots) {
    parts.push(root)
    parts.push(...(await fingerprintDirectory(root)))
  }
  return parts.join('\n')
}

async function fingerprintDirectory(root: string): Promise<string[]> {
  const absolute = path.resolve(root)
  const out: string[] = []
  async function walk(directory: string) {
    const entries = await fs.readdir(directory, { withFileTypes: true }).catch(() => [])
    for (const entry of entries) {
      const filePath = path.join(directory, entry.name)
      if (entry.isDirectory()) {
        await walk(filePath)
      } else if (entry.isFile()) {
        const stats = await fs.stat(filePath).catch(() => null)
        if (stats?.isFile()) {
          out.push(`${path.relative(absolute, filePath)}|${stats.size}|${Math.trunc(stats.mtimeMs)}`)
        }
      }
    }
  }
  await walk(absolute)
  return out.sort()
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
  const reportDir = stringFlag(flags, 'report-dir') || path.join(config.dataDir, 'market-demand', 'reports')
  const runnerDir =
    stringFlag(flags, 'runner-dir') ||
    stringFlag(flags, 'runnerDir') ||
    (await latestRunnerDir()) ||
    path.join(config.dataDir, 'market-demand', 'dispatch')
  return {
    inbox:
      stringFlag(flags, 'inbox') ||
      stringFlag(flags, 'folder') ||
      path.join(config.dataDir, 'market-demand', 'collector-return-inbox'),
    runnerDir,
    reportDir,
    output:
      stringFlag(flags, 'output') ||
      stringFlag(flags, 'json-output') ||
      path.join(reportDir, `market-demand-collector-watch-${DATE}.json`),
    markdownOutput:
      stringFlag(flags, 'markdown-output') ||
      stringFlag(flags, 'md-output') ||
      path.join(reportDir, `market-demand-collector-watch-${DATE}.md`),
    intervalMs: numberFlag(flags, 'interval-ms', 10_000),
    debounceMs: numberFlag(flags, 'debounce-ms', 2_000),
    once: booleanFlag(flags, 'once'),
    runInitial: !booleanFlag(flags, 'skip-initial'),
    commitLedger: booleanFlag(flags, 'commit-ledger') || booleanFlag(flags, 'commitLedger'),
    writeInbox: booleanFlag(flags, 'write-inbox') || booleanFlag(flags, 'writeInbox'),
    stageReturns: booleanFlag(flags, 'stage-returns') || booleanFlag(flags, 'stageReturns'),
    stageLocalReady: booleanFlag(flags, 'stage-local-ready') || booleanFlag(flags, 'stageLocalReady'),
    importReady: booleanFlag(flags, 'import-ready') || booleanFlag(flags, 'importReady'),
    generateReport: booleanFlag(flags, 'generate-report') || booleanFlag(flags, 'generateReport'),
    forceReport: booleanFlag(flags, 'force-report') || booleanFlag(flags, 'forceReport'),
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
  return (
    candidates
      .filter((item): item is { runnerDir: string; mtimeMs: number } => Boolean(item))
      .sort((left, right) => right.mtimeMs - left.mtimeMs)[0]?.runnerDir ?? ''
  )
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

function renderMarkdown(summary: WatchSummary): string {
  return [
    '# Market Demand Collector Watch',
    '',
    `Generated: ${summary.generatedAt}`,
    `Reason: ${summary.reason}`,
    '',
    '## Paths',
    '',
    `- inbox: ${summary.paths.inbox}`,
    `- MediaCrawler runner: ${summary.paths.runnerDir}`,
    `- reports: ${summary.paths.reportDir}`,
    '',
    '## Status',
    '',
    `- ok: ${summary.status.ok ? 'yes' : 'no'}`,
    `- completion: ${summary.status.completion ?? 'unknown'}`,
    `- output ready: ${summary.status.outputReady ?? 0}`,
    `- output missing: ${summary.status.outputMissing ?? 0}`,
    `- supported files: ${summary.status.supportedFiles ?? 0}`,
    `- normalized rows: ${summary.status.normalizedRows ?? 0}`,
    `- reply rows: ${summary.status.replyRows ?? 0}`,
    `- command verify: ${summary.status.commandVerifyStatus ?? 'unknown'} (${summary.status.commandVerifyPassed ?? 0} passed, ${summary.status.commandVerifyFailed ?? 0} failed)`,
    `- missing required platforms: ${summary.status.missingRequiredPlatforms?.join(', ') || 'none'}`,
    '',
    '## Mode',
    '',
    `- commit ledger: ${summary.mode.commitLedger ? 'yes' : 'no'}`,
    `- write inbox: ${summary.mode.writeInbox ? 'yes' : 'no'}`,
    `- stage returns: ${summary.mode.stageReturns ? 'yes' : 'no'}`,
    `- import ready: ${summary.mode.importReady ? 'yes' : 'no'}`,
    `- generate report: ${summary.mode.generateReport ? 'yes' : 'no'}`,
    '',
    '## Steps',
    '',
    ...summary.steps.map(
      (step, index) =>
        `${index + 1}. ${step.ok ? 'OK' : 'FAIL'} ${step.name} (${step.durationMs} ms, exit=${step.exitCode ?? 'n/a'})`,
    ),
    '',
    '## Next Actions',
    '',
    ...summary.nextActions.map((item, index) => `${index + 1}. ${item}`),
    '',
  ].join('\n')
}

function parseLastJson(stdout: string): unknown {
  const trimmed = stdout.trim()
  const start = trimmed.lastIndexOf('\n{')
  const candidate = start >= 0 ? trimmed.slice(start + 1) : trimmed.startsWith('{') ? trimmed : ''
  if (!candidate) return undefined
  try {
    return JSON.parse(candidate)
  } catch {
    return undefined
  }
}

function tail(value: string, maxLength = 4000): string {
  return value.length > maxLength ? value.slice(value.length - maxLength) : value
}

function quoteArg(value: string): string {
  return /[\s"&|<>^]/.test(value) ? `"${value.replace(/"/g, '\\"')}"` : value
}

function booleanFlag(flags: Map<string, string | boolean>, key: string): boolean {
  const value = flags.get(key)
  return value === true || value === 'true' || value === '1' || value === 'yes'
}

function stringFlag(flags: Map<string, string | boolean>, key: string): string {
  const value = flags.get(key)
  return typeof value === 'string' ? value.trim() : ''
}

function numberFlag(flags: Map<string, string | boolean>, key: string, fallback: number): number {
  const parsed = Number(stringFlag(flags, key))
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback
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
