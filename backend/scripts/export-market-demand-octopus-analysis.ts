import fs from 'node:fs/promises'
import path from 'node:path'
import {
  getMarketDemandOctopusAnalysis,
  renderMarketDemandOctopusAnalysisCsv,
  renderMarketDemandOctopusAnalysisMarkdown,
} from '../src/modules/market-demand/market-demand.octopus-analysis.js'

type Args = {
  output: string
  jsonOutput: string
  csvOutput: string
}

const DEFAULT_DATE = localDateStamp()
const DEFAULT_BASE = path.resolve(
  '..',
  'data',
  'market-demand',
  'reports',
  `market-demand-octopus-analysis-${DEFAULT_DATE}`,
)

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const analysis = await getMarketDemandOctopusAnalysis()

  await writeText(args.output, renderMarketDemandOctopusAnalysisMarkdown(analysis))
  await writeText(args.jsonOutput, `${JSON.stringify(analysis, null, 2)}\n`)
  await writeText(args.csvOutput, renderMarketDemandOctopusAnalysisCsv(analysis))

  console.log(
    JSON.stringify(
      {
        output: path.resolve(args.output),
        jsonOutput: path.resolve(args.jsonOutput),
        csvOutput: path.resolve(args.csvOutput),
        status: analysis.readiness.status,
        lines: analysis.totals.lines,
        touchpoints: analysis.totals.touchpoints,
        observations: analysis.totals.observations,
        demandSignals: analysis.totals.demandSignals,
        dropboxTasks: analysis.totals.dropboxTasks,
        dropboxMissing: analysis.totals.dropboxMissing,
        targetCommentRows: analysis.totals.targetCommentRows,
        targetReplyRows: analysis.totals.targetReplyRows,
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
    output: stringFlag(flags, 'output') || stringFlag(flags, 'markdown-output') || `${DEFAULT_BASE}.md`,
    jsonOutput: stringFlag(flags, 'json-output') || stringFlag(flags, 'jsonOutput') || `${DEFAULT_BASE}.json`,
    csvOutput: stringFlag(flags, 'csv-output') || stringFlag(flags, 'csvOutput') || `${DEFAULT_BASE}.csv`,
  }
}

function stringFlag(flags: Map<string, string | boolean>, key: string): string {
  const value = flags.get(key)
  return typeof value === 'string' ? value.trim() : ''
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

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
