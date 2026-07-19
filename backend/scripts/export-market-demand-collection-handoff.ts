import fs from 'node:fs/promises'
import path from 'node:path'
import {
  getMarketDemandCollectionHandoff,
  renderMarketDemandCollectionHandoffMarkdown,
} from '../src/modules/market-demand/market-demand.collection-handoff.js'

type Args = {
  output: string
  jsonOutput: string
}

const DEFAULT_DATE = localDateStamp()
const DEFAULT_BASE = path.resolve(
  '..',
  'data',
  'market-demand',
  'reports',
  `market-demand-collection-handoff-${DEFAULT_DATE}`,
)

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const handoff = await getMarketDemandCollectionHandoff()

  await writeText(args.output, renderMarketDemandCollectionHandoffMarkdown(handoff))
  await writeText(args.jsonOutput, `${JSON.stringify(handoff, null, 2)}\n`)

  console.log(
    JSON.stringify(
      {
        output: path.resolve(args.output),
        jsonOutput: path.resolve(args.jsonOutput),
        status: handoff.status,
        observations: handoff.totals.observations,
        demandSignals: handoff.totals.demandSignals,
        missingRequiredPlatforms: handoff.missingRequiredPlatforms,
        artifactCount: handoff.artifacts.length,
        platformCount: handoff.platformPlan.length,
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

void main()
  .then(() => {
    process.exit(0)
  })
  .catch((error) => {
    console.error(error)
    process.exit(1)
  })
