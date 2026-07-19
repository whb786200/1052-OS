import path from 'node:path'
import { runMarketDemandCloseout } from '../src/modules/market-demand/market-demand.closeout.js'

type Args = {
  stageLocalReady: boolean
  importReady: boolean
  generateReport: boolean
  forceReport: boolean
  outputDir: string
  date: string
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const summary = await runMarketDemandCloseout({
    stageLocalReady: args.stageLocalReady,
    importReady: args.importReady,
    generateReport: args.generateReport,
    forceReport: args.forceReport,
    outputDir: args.outputDir,
    date: args.date,
    writeOutputs: true,
  })

  console.log(
    JSON.stringify(
      {
        output: summary.outputs.closeoutMarkdown,
        jsonOutput: summary.outputs.closeoutJson,
        status: summary.completion.status,
        failedGates: summary.completion.failedGates,
        observations: summary.completion.observations,
        demandSignals: summary.completion.demandSignals,
        missingRequiredPlatforms: summary.completion.missingRequiredPlatforms,
        stageLocalReady: summary.mode.stageLocalReady,
        localStagedCount: summary.localStage?.stagedCount ?? 0,
        importAttempted: summary.import.attempted,
        importedCount: summary.import.importedCount,
        failedCount: summary.import.failedCount,
        report: summary.report?.fileName,
      },
      null,
      2,
    ),
  )
}

function parseArgs(argv: string[]): Args {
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
    stageLocalReady: booleanFlag(flags, 'stage-local-ready') || booleanFlag(flags, 'stageLocalReady'),
    importReady: booleanFlag(flags, 'import-ready') || booleanFlag(flags, 'importReady'),
    generateReport: booleanFlag(flags, 'generate-report') || booleanFlag(flags, 'generateReport'),
    forceReport: booleanFlag(flags, 'force-report') || booleanFlag(flags, 'forceReport'),
    outputDir:
      stringFlag(flags, 'output-dir') ||
      stringFlag(flags, 'outputDir') ||
      path.resolve('..', 'data', 'market-demand', 'reports'),
    date: stringFlag(flags, 'date') || localDateStamp(),
  }
}

function booleanFlag(flags: Map<string, string | boolean>, key: string): boolean {
  const value = flags.get(key)
  return value === true || value === 'true' || value === '1' || value === 'yes'
}

function stringFlag(flags: Map<string, string | boolean>, key: string): string {
  const value = flags.get(key)
  return typeof value === 'string' ? value.trim() : ''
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

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
