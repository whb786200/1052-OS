import fs from 'node:fs/promises'
import path from 'node:path'
import {
  getMarketDemandCollectorReturnGapChecklist,
  renderMarketDemandCollectorReturnGapChecklistCsv,
  renderMarketDemandCollectorReturnGapChecklistMarkdown,
} from '../src/modules/market-demand/market-demand.collector-return-gap-checklist.js'

type Args = {
  output: string
  csvOutput: string
  jsonOutput: string
}

const DEFAULT_DATE = localDateStamp()
const DEFAULT_BASE = path.resolve(
  '..',
  'data',
  'market-demand',
  'reports',
  `market-demand-collector-return-gap-checklist-${DEFAULT_DATE}`,
)

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const checklist = await getMarketDemandCollectorReturnGapChecklist()

  await writeText(args.output, renderMarketDemandCollectorReturnGapChecklistMarkdown(checklist))
  await writeText(args.csvOutput, renderMarketDemandCollectorReturnGapChecklistCsv(checklist.items))
  await writeText(args.jsonOutput, `${JSON.stringify(checklist, null, 2)}\n`)

  console.log(
    JSON.stringify(
      {
        output: path.resolve(args.output),
        csvOutput: path.resolve(args.csvOutput),
        jsonOutput: path.resolve(args.jsonOutput),
        dispatchPack: checklist.dispatchPack?.outputDir,
        summary: checklist.summary,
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
    csvOutput: stringFlag(flags, 'csv-output') || stringFlag(flags, 'csvOutput') || `${DEFAULT_BASE}.csv`,
    jsonOutput: stringFlag(flags, 'json-output') || stringFlag(flags, 'jsonOutput') || `${DEFAULT_BASE}.json`,
  }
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

async function writeText(filePath: string, text: string) {
  const absolute = path.resolve(filePath)
  await fs.mkdir(path.dirname(absolute), { recursive: true })
  await fs.writeFile(absolute, text, 'utf-8')
}

void main().catch((error) => {
  console.error(error)
  process.exit(1)
})
