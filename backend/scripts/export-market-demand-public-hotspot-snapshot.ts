import fs from 'node:fs/promises'
import path from 'node:path'
import {
  getMarketDemandPublicHotspotSnapshot,
  renderMarketDemandPublicHotspotCandidatesCsv,
  renderMarketDemandPublicHotspotReplacementCsv,
  renderMarketDemandPublicHotspotSnapshotMarkdown,
} from '../src/modules/market-demand/market-demand.public-hotspot-snapshot.js'
import { getMarketDemandTrafficRadarMatrixFull } from '../src/modules/market-demand/market-demand.traffic-radar-matrix.js'

type Args = {
  output: string
  csvOutput: string
  replacementOutput: string
  jsonOutput: string
  limitPerPlatform: number
}

const DEFAULT_DATE = localDateStamp()
const DEFAULT_BASE = path.resolve(
  '..',
  'data',
  'market-demand',
  'reports',
  `market-demand-public-hotspot-snapshot-${DEFAULT_DATE}`,
)

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const [snapshot, matrix] = await Promise.all([
    getMarketDemandPublicHotspotSnapshot({ limitPerPlatform: args.limitPerPlatform }),
    getMarketDemandTrafficRadarMatrixFull(),
  ])

  await writeText(args.output, renderMarketDemandPublicHotspotSnapshotMarkdown(snapshot))
  await writeText(args.csvOutput, renderMarketDemandPublicHotspotCandidatesCsv(snapshot.candidates))
  await writeText(
    args.replacementOutput,
    renderMarketDemandPublicHotspotReplacementCsv(snapshot.candidates, matrix.rows),
  )
  await writeText(args.jsonOutput, `${JSON.stringify(snapshot, null, 2)}\n`)

  console.log(
    JSON.stringify(
      {
        output: path.resolve(args.output),
        csvOutput: path.resolve(args.csvOutput),
        replacementOutput: path.resolve(args.replacementOutput),
        jsonOutput: path.resolve(args.jsonOutput),
        sources: snapshot.summary.sourceCount,
        okSources: snapshot.summary.okSources,
        blockedSources: snapshot.summary.blockedSources,
        emptySources: snapshot.summary.emptySources,
        failedSources: snapshot.summary.failedSources,
        candidateCount: snapshot.summary.candidateCount,
        platforms: snapshot.summary.platforms,
        missingRequiredPlatforms: matrix.summary.missingRequiredPlatforms,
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
    replacementOutput:
      stringFlag(flags, 'replacement-output') ||
      stringFlag(flags, 'replacementOutput') ||
      `${DEFAULT_BASE}-touchpoint-replacements.csv`,
    jsonOutput: stringFlag(flags, 'json-output') || stringFlag(flags, 'jsonOutput') || `${DEFAULT_BASE}.json`,
    limitPerPlatform: numberFlag(flags, 'limit-per-platform', 10),
  }
}

function numberFlag(flags: Map<string, string | boolean>, key: string, fallback: number): number {
  const value = Number(stringFlag(flags, key))
  return Number.isFinite(value) && value > 0 ? value : fallback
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
