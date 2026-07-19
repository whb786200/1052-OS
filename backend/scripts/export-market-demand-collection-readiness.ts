import fs from 'node:fs/promises'
import path from 'node:path'
import { config } from '../src/config.js'
import {
  getMarketDemandCollectionReadiness,
  renderMarketDemandCollectionReadinessMarkdown,
} from '../src/modules/market-demand/market-demand.collection-readiness.js'

type Args = {
  output: string
  jsonOutput: string
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const readiness = await getMarketDemandCollectionReadiness()
  await writeText(args.output, renderMarketDemandCollectionReadinessMarkdown(readiness))
  await writeText(args.jsonOutput, `${JSON.stringify(readiness, null, 2)}\n`)
  console.log(
    JSON.stringify(
      {
        output: path.resolve(args.output),
        jsonOutput: path.resolve(args.jsonOutput),
        status: readiness.status,
        observations: readiness.completion.observations,
        demandSignals: readiness.completion.demandSignals,
        missingRequiredPlatforms: readiness.completion.missingRequiredPlatforms.map((item) => item.platform),
        dispatchMissing: readiness.dispatch.missing,
        inboxSupportedFiles: readiness.inbox.supportedFiles,
        mediaCrawler: readiness.tooling.mediaCrawler.status,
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
  const date = localDateStamp()
  const outputDir =
    stringFlag(flags, 'output-dir') ||
    stringFlag(flags, 'outputDir') ||
    path.join(config.dataDir, 'market-demand', 'reports')
  return {
    output:
      stringFlag(flags, 'output') ||
      path.join(outputDir, `market-demand-collection-readiness-${date}.md`),
    jsonOutput:
      stringFlag(flags, 'json-output') ||
      stringFlag(flags, 'jsonOutput') ||
      path.join(outputDir, `market-demand-collection-readiness-${date}.json`),
  }
}

function stringFlag(flags: Map<string, string | boolean>, key: string): string {
  const value = flags.get(key)
  return typeof value === 'string' ? value.trim() : ''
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
  console.error(error)
  process.exitCode = 1
})
