import fs from 'node:fs/promises'
import path from 'node:path'
import { config } from '../src/config.js'
import {
  getMarketDemandIntakeChecklist,
  renderMarketDemandIntakeChecklistCsv,
  renderMarketDemandIntakeChecklistMarkdown,
} from '../src/modules/market-demand/market-demand.intake-checklist.js'

type Args = {
  date: string
  output: string
  csvOutput: string
  jsonOutput: string
  perPlatform: number
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const checklist = await getMarketDemandIntakeChecklist(args.perPlatform)

  await writeFile(args.jsonOutput, `${JSON.stringify(checklist, null, 2)}\n`)
  await writeFile(args.output, renderMarketDemandIntakeChecklistMarkdown(checklist))
  await writeFile(args.csvOutput, renderMarketDemandIntakeChecklistCsv(checklist))

  console.log(
    JSON.stringify(
      {
        output: path.resolve(args.output),
        csvOutput: path.resolve(args.csvOutput),
        jsonOutput: path.resolve(args.jsonOutput),
        completionStatus: checklist.completionStatus,
        localReady: checklist.localDiscovery.ready,
        localStageable: checklist.localDiscovery.stageable,
        missingRequiredPlatforms: checklist.missingRequiredPlatforms,
        platforms: checklist.platforms.map((platform) => ({
          platform: platform.platform,
          tasks: platform.taskCount,
          missing: platform.missingCount,
          ready: platform.readyCount,
          localReady: platform.localReady,
          localStageable: platform.localStageable,
        })),
      },
      null,
      2,
    ),
  )
}

async function writeFile(filePath: string, content: string) {
  const output = path.resolve(filePath)
  await fs.mkdir(path.dirname(output), { recursive: true })
  await fs.writeFile(output, content, 'utf-8')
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
  const reportDir = path.join(config.dataDir, 'market-demand', 'reports')
  return {
    date,
    output: stringFlag(flags, 'output') || path.join(reportDir, `market-demand-intake-checklist-${date}.md`),
    csvOutput:
      stringFlag(flags, 'csv-output') ||
      stringFlag(flags, 'csvOutput') ||
      path.join(reportDir, `market-demand-intake-checklist-${date}.csv`),
    jsonOutput:
      stringFlag(flags, 'json-output') ||
      stringFlag(flags, 'jsonOutput') ||
      path.join(reportDir, `market-demand-intake-checklist-${date}.json`),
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
