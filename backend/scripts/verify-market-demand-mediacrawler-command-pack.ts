import fs from 'node:fs/promises'
import path from 'node:path'
import { config } from '../src/config.js'

type Args = {
  runner?: string
  output?: string
  markdownOutput?: string
}

type RunnerManifest = {
  generatedAt: string
  dispatchDir: string
  outputDir: string
  commands: Array<{
    seedId: string
    platform: string
    mode: 'search' | 'detail'
    commandFile: string
    saveDataPath: string
    expectedOutputFileName: string
  }>
}

type Seed = {
  platform: string
  seedId: string
  taskName: string
  seedUrl: string
  keyword: string
  recommendedOutputFileName: string
}

type Check = {
  seedId: string
  platform: string
  mode: 'search' | 'detail'
  commandPath: string
  status: 'pass' | 'fail'
  failures: string[]
}

type Verification = {
  generatedAt: string
  runnerDir: string
  dispatchDir: string
  status: 'pass' | 'fail'
  summary: {
    commands: number
    passed: number
    failed: number
  }
  checks: Check[]
}

const DATE = dateStamp()
const REPORT_BASE = path.join(
  config.dataDir,
  'market-demand',
  'reports',
  `market-demand-mediacrawler-command-pack-verify-${DATE}`,
)

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const runnerDir = path.resolve(args.runner ?? (await latestRunnerDir()))
  const verification = await verifyRunner(runnerDir)
  await writeText(args.output ?? `${REPORT_BASE}.json`, `${JSON.stringify(verification, null, 2)}\n`)
  await writeText(args.markdownOutput ?? `${REPORT_BASE}.md`, renderMarkdown(verification))
  console.log(
    JSON.stringify(
      {
        output: path.resolve(args.output ?? `${REPORT_BASE}.json`),
        markdownOutput: path.resolve(args.markdownOutput ?? `${REPORT_BASE}.md`),
        runnerDir: verification.runnerDir,
        status: verification.status,
        commands: verification.summary.commands,
        passed: verification.summary.passed,
        failed: verification.summary.failed,
      },
      null,
      2,
    ),
  )
  if (verification.status === 'fail') process.exitCode = 1
}

async function verifyRunner(runnerDir: string): Promise<Verification> {
  const manifest = JSON.parse(await fs.readFile(path.join(runnerDir, 'manifest.json'), 'utf-8')) as RunnerManifest
  const seedFile = JSON.parse(
    await fs.readFile(path.join(manifest.dispatchDir, '00-all-mediacrawler-seeds.json'), 'utf-8'),
  ) as { seeds?: Seed[] }
  const seedById = new Map((seedFile.seeds ?? []).map((seed) => [seed.seedId, seed]))
  const checks: Check[] = []

  for (const command of manifest.commands) {
    const commandPath = path.join(runnerDir, command.commandFile)
    const failures: string[] = []
    const seed = seedById.get(command.seedId)
    const content = await fs.readFile(commandPath, 'utf-8').catch(() => '')
    const scriptPath = commandPath.replace(/\.cmd$/i, '.ps1')
    const scriptContent = await fs.readFile(scriptPath, 'utf-8').catch(() => '')
    const decodedScriptContent = decodePowerShellBase64Strings(scriptContent)
    const combinedContent = `${content}\n${scriptContent}\n${decodedScriptContent}`

    if (!seed) failures.push('missing seed metadata')
    if (!content) failures.push('missing command file')
    if (!scriptContent) failures.push('missing PowerShell command file')
    if (scriptContent && /[^\x00-\x7F]/.test(scriptContent)) failures.push('PowerShell command file must be ASCII-safe')
    if (content && !content.includes('chcp 65001')) failures.push('missing UTF-8 codepage guard')
    if (combinedContent && !combinedContent.includes('python -X utf8')) failures.push('missing Python UTF-8 guard')
    if (scriptContent && !scriptContent.includes('Tee-Object')) failures.push('missing per-seed log tee')
    if (scriptContent && !scriptContent.includes('$uvSyncErrorActionPreference')) failures.push('missing uv sync stderr guard')
    if (scriptContent && !scriptContent.includes('$mcErrorActionPreference')) failures.push('missing MediaCrawler stderr guard')
    if (scriptContent && !scriptContent.includes('Replace([string][char]0')) failures.push('missing NUL log normalization')
    if (scriptContent && !scriptContent.includes('detectedFailure')) failures.push('missing run failure detection')
    if (scriptContent && !scriptContent.includes('supportedOutputFiles')) failures.push('missing supported-output detection')
    if (scriptContent && !decodedScriptContent.includes(`run-${command.seedId}.log`)) failures.push('missing per-seed log path')
    if (content && /\^\r?\n/.test(content)) failures.push('unsafe caret line continuation')
    if (combinedContent && !combinedContent.includes(command.saveDataPath)) failures.push('save_data_path mismatch')
    if (combinedContent && !combinedContent.includes(command.expectedOutputFileName)) failures.push('expected output filename mismatch')

    if (seed && combinedContent) {
      if (command.mode === 'search') {
        const keyword = seed.keyword || seed.taskName
        if (!keyword || !combinedContent.includes(keyword)) failures.push('search keyword mismatch')
      } else if (!combinedContent.includes(seed.seedUrl)) {
        failures.push('detail URL mismatch')
      }
    }

    checks.push({
      seedId: command.seedId,
      platform: command.platform,
      mode: command.mode,
      commandPath,
      status: failures.length ? 'fail' : 'pass',
      failures,
    })
  }

  const failed = checks.filter((check) => check.status === 'fail').length
  return {
    generatedAt: new Date().toISOString(),
    runnerDir,
    dispatchDir: manifest.dispatchDir,
    status: failed ? 'fail' : 'pass',
    summary: {
      commands: checks.length,
      passed: checks.length - failed,
      failed,
    },
    checks,
  }
}

function decodePowerShellBase64Strings(content: string): string {
  const decoded: string[] = []
  const pattern = /FromBase64String\('([^']+)'\)/g
  for (const match of content.matchAll(pattern)) {
    try {
      decoded.push(Buffer.from(match[1] ?? '', 'base64').toString('utf-8'))
    } catch {
      // Ignore invalid fragments; the normal content checks will report missing expected values.
    }
  }
  return decoded.join('\n')
}

async function latestRunnerDir(): Promise<string> {
  const dispatchRoot = path.join(config.dataDir, 'market-demand', 'dispatch')
  const entries = await fs.readdir(dispatchRoot, { withFileTypes: true }).catch(() => [])
  const candidates = await Promise.all(
    entries
      .filter((entry) => entry.isDirectory() && entry.name.startsWith('market-demand-collector-dispatch-pack-'))
      .map(async (entry) => {
        const runnerDir = path.join(dispatchRoot, entry.name, '99-mediacrawler-runner')
        const stats = await fs.stat(path.join(runnerDir, 'manifest.json')).catch(() => null)
        return stats?.isFile() ? { runnerDir, mtimeMs: stats.mtimeMs } : null
      }),
  )
  const latest = candidates
    .filter((item): item is { runnerDir: string; mtimeMs: number } => Boolean(item))
    .sort((left, right) => right.mtimeMs - left.mtimeMs)[0]
  if (!latest) throw new Error(`No MediaCrawler runner manifest found under ${dispatchRoot}`)
  return latest.runnerDir
}

function renderMarkdown(verification: Verification): string {
  return [
    '# MediaCrawler command pack verification',
    `Generated at: ${verification.generatedAt}`,
    `Runner: ${verification.runnerDir}`,
    '',
    `Status: ${verification.status}`,
    `Commands: ${verification.summary.commands}`,
    `Passed: ${verification.summary.passed}`,
    `Failed: ${verification.summary.failed}`,
    '',
    '| platform | seed | mode | status | failures |',
    '| --- | --- | --- | --- | --- |',
    ...verification.checks.map((check) =>
      [
        check.platform,
        check.seedId,
        check.mode,
        check.status,
        check.failures.length ? check.failures.join('; ') : '',
      ]
        .map(escapeMarkdownCell)
        .join(' | '),
    ),
    '',
  ].join('\n')
}

function escapeMarkdownCell(value: unknown): string {
  return String(value ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, '<br>')
}

function parseArgs(argv: string[]): Args {
  const args: Args = {}
  for (let index = 0; index < argv.length; index += 1) {
    const item = argv[index]
    if (item === '--runner') args.runner = argv[++index]
    else if (item === '--output') args.output = argv[++index]
    else if (item === '--markdownOutput') args.markdownOutput = argv[++index]
  }
  return args
}

async function writeText(filePath: string, content: string) {
  await fs.mkdir(path.dirname(filePath), { recursive: true })
  await fs.writeFile(filePath, content, 'utf-8')
}

function dateStamp(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]))
  return `${values.year}${values.month}${values.day}`
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
})
