import path from 'node:path'
import { config } from '../src/config.js'
import { exportMarketDemandCollectorDispatchPack } from '../src/modules/market-demand/market-demand.collector-dispatch-pack.js'

type Args = {
  date: string
  outputDir: string
  perPlatform: number
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const pack = await exportMarketDemandCollectorDispatchPack({
    date: args.date,
    outputDir: args.outputDir,
    perPlatform: args.perPlatform,
  })

  console.log(
    JSON.stringify(
      {
        outputDir: path.resolve(pack.outputDir),
        completionStatus: pack.completionStatus,
        summary: pack.summary,
        platformDirectories: pack.platforms.map((platform) => ({
          platform: platform.platform,
          label: platform.label,
          directory: platform.directory,
          seedCount: platform.seedCount,
          returnTemplateRows: platform.returnTemplateRows,
        })),
        files: pack.files.length,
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
  const date = stringFlag(flags, 'date') || localDateStamp()
  return {
    date,
    outputDir:
      stringFlag(flags, 'output-dir') ||
      stringFlag(flags, 'outputDir') ||
      path.join(config.dataDir, 'market-demand', 'dispatch', `market-demand-collector-dispatch-pack-${date}`),
    perPlatform: numberFlag(flags, 'per-platform', 6),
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

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
