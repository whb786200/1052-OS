import fs from 'node:fs/promises'
import path from 'node:path'
import { config } from '../src/config.js'
import {
  discoverMarketDemandLocalSocialExports,
  renderMarketDemandLocalExportDiscoveryMarkdown,
  type MarketDemandLocalExportDiscoveryOptions,
} from '../src/modules/market-demand/market-demand.local-export-discovery.js'

type Args = MarketDemandLocalExportDiscoveryOptions & {
  output: string
  jsonOutput: string
}

const DEFAULT_DATE = localDateStamp()

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const summary = await discoverMarketDemandLocalSocialExports(args)
  await writeOutputs(summary, args)
  console.log(
    JSON.stringify(
      {
        output: path.resolve(args.output),
        jsonOutput: path.resolve(args.jsonOutput),
        scannedFiles: summary.scannedFiles,
        candidates: summary.candidates,
        ready: summary.ready,
        needsTraceUrl: summary.needsTraceUrl,
        needsReview: summary.needsReview,
        platforms: summary.platforms,
      },
      null,
      2,
    ),
  )
}

async function writeOutputs(
  summary: Awaited<ReturnType<typeof discoverMarketDemandLocalSocialExports>>,
  args: Args,
) {
  const jsonOutput = path.resolve(args.jsonOutput)
  await fs.mkdir(path.dirname(jsonOutput), { recursive: true })
  await fs.writeFile(jsonOutput, `${JSON.stringify(summary, null, 2)}\n`, 'utf-8')

  const output = path.resolve(args.output)
  await fs.mkdir(path.dirname(output), { recursive: true })
  await fs.writeFile(output, renderMarketDemandLocalExportDiscoveryMarkdown(summary), 'utf-8')
}

function parseArgs(argv: string[]): Args {
  const flags = new Map<string, string[]>()
  for (let index = 0; index < argv.length; index += 1) {
    const value = argv[index]
    if (!value.startsWith('--')) continue
    const key = value.slice(2)
    const next = argv[index + 1]
    if (!next || next.startsWith('--')) {
      addFlag(flags, key, 'true')
    } else {
      addFlag(flags, key, next)
      index += 1
    }
  }
  const roots = values(flags, 'root')
    .concat(values(flags, 'roots').flatMap((item) => item.split(/[;,]/)))
    .map((item) => item.trim())
    .filter(Boolean)
  return {
    roots: roots.length ? roots : undefined,
    output:
      first(flags, 'output') ||
      path.join(config.dataDir, 'market-demand', 'reports', `local-social-export-discovery-${DEFAULT_DATE}.md`),
    jsonOutput:
      first(flags, 'json-output') ||
      path.join(config.dataDir, 'market-demand', 'reports', `local-social-export-discovery-${DEFAULT_DATE}.json`),
    maxDepth: numberFlag(flags, 'max-depth', 5),
    maxFiles: numberFlag(flags, 'max-files', 500),
    maxBytes: numberFlag(flags, 'max-bytes', 80 * 1024 * 1024),
  }
}

function addFlag(flags: Map<string, string[]>, key: string, value: string) {
  const list = flags.get(key) ?? []
  list.push(value)
  flags.set(key, list)
}

function values(flags: Map<string, string[]>, key: string): string[] {
  return flags.get(key) ?? []
}

function first(flags: Map<string, string[]>, key: string): string {
  return values(flags, key)[0] ?? ''
}

function numberFlag(flags: Map<string, string[]>, key: string, fallback: number): number {
  const value = Number(first(flags, key))
  return Number.isFinite(value) && value > 0 ? value : fallback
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
  process.exit(1)
})
