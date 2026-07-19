import fs from 'node:fs/promises'
import path from 'node:path'
import {
  getMarketDemandCollectionWorkorder,
  renderMarketDemandCollectionWorkorderCsv,
  renderMarketDemandCollectionWorkorderMarkdown,
} from '../src/modules/market-demand/market-demand.workorder.js'

type Args = {
  output: string
  csvOutput: string
  markdownOutput: string
  limit: number
}

const DEFAULT_DATE = localDateStamp()
const DEFAULT_BASE = path.resolve(
  '..',
  'data',
  'market-demand',
  'reports',
  `market-demand-collection-workorder-${DEFAULT_DATE}`,
)

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const summary = await getMarketDemandCollectionWorkorder(args.limit)
  await writeText(args.output, `${JSON.stringify(summary, null, 2)}\n`)
  await writeText(args.csvOutput, renderMarketDemandCollectionWorkorderCsv(summary.items))
  await writeText(args.markdownOutput, renderMarketDemandCollectionWorkorderMarkdown(summary))
  console.log(
    JSON.stringify(
      {
        output: path.resolve(args.output),
        csvOutput: path.resolve(args.csvOutput),
        markdownOutput: path.resolve(args.markdownOutput),
        completionStatus: summary.completionStatus,
        latestReport: summary.latestReport,
        workorderCount: summary.workorderCount,
        missingRequiredPlatforms: summary.missingRequiredPlatforms,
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
  const output = stringFlag(flags, 'output') || `${DEFAULT_BASE}.json`
  return {
    output,
    csvOutput: stringFlag(flags, 'csv-output') || stringFlag(flags, 'csvOutput') || output.replace(/\.json$/i, '.csv'),
    markdownOutput:
      stringFlag(flags, 'markdown-output') ||
      stringFlag(flags, 'markdownOutput') ||
      output.replace(/\.json$/i, '.md'),
    limit: Math.max(1, numberValue(stringFlag(flags, 'limit')) || 30),
  }
}

function stringFlag(flags: Map<string, string | boolean>, key: string): string {
  const value = flags.get(key)
  return typeof value === 'string' ? value : ''
}

async function writeText(filePath: string, text: string) {
  const absolute = path.resolve(filePath)
  await fs.mkdir(path.dirname(absolute), { recursive: true })
  await fs.writeFile(absolute, text, 'utf-8')
}

function numberValue(value: unknown): number {
  const parsed = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN
  return Number.isFinite(parsed) ? parsed : 0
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
  process.exit(1)
})
