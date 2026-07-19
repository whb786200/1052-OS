import fs from 'node:fs/promises'
import path from 'node:path'
import { config } from '../src/config.js'
import {
  getMarketDemandEvidenceSnapshot,
  renderMarketDemandEvidenceSnapshotMarkdown,
} from '../src/modules/market-demand/market-demand.evidence-snapshot.js'

type Args = {
  date: string
  output: string
  jsonOutput: string
}

const DEFAULT_DATE = localDateStamp()

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const snapshot = await getMarketDemandEvidenceSnapshot({ date: args.date })
  await writeText(args.jsonOutput, `${JSON.stringify(snapshot, null, 2)}\n`)
  await writeText(args.output, renderMarketDemandEvidenceSnapshotMarkdown(snapshot))
  console.log(
    JSON.stringify(
      {
        output: path.resolve(args.output),
        jsonOutput: path.resolve(args.jsonOutput),
        completion: snapshot.status.completion,
        failedGates: snapshot.status.failedGates,
        missingRequiredPlatforms: snapshot.requiredPlatforms
          .filter((platform) => platform.status !== 'pass')
          .map((platform) => platform.platform),
        nextSeeds: snapshot.requiredPlatforms.map((platform) => ({
          platform: platform.platform,
          nextSeed: platform.nextSeed,
        })),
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
  const date = stringFlag(flags, 'date') || DEFAULT_DATE
  const reportDir = path.join(config.dataDir, 'market-demand', 'reports')
  return {
    date,
    output:
      stringFlag(flags, 'output') ||
      stringFlag(flags, 'markdown-output') ||
      path.join(reportDir, `market-demand-evidence-snapshot-${date}.md`),
    jsonOutput:
      stringFlag(flags, 'json-output') ||
      stringFlag(flags, 'jsonOutput') ||
      path.join(reportDir, `market-demand-evidence-snapshot-${date}.json`),
  }
}

async function writeText(filePath: string, text: string) {
  const absolute = path.resolve(filePath)
  await fs.mkdir(path.dirname(absolute), { recursive: true })
  await fs.writeFile(absolute, text, 'utf-8')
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

void main().catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
})
