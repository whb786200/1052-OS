import fs from 'node:fs/promises'
import path from 'node:path'
import {
  getMarketDemandCompletionAudit,
  renderMarketDemandCompletionAuditMarkdown,
} from '../src/modules/market-demand/market-demand.completion.js'

type Args = {
  output: string
  jsonOutput: string
  pipeline?: string
}

const DEFAULT_DATE = localDateStamp()

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const result = await getMarketDemandCompletionAudit({ pipelinePath: args.pipeline })

  const outputPath = path.resolve(args.output)
  await fs.mkdir(path.dirname(outputPath), { recursive: true })
  await fs.writeFile(outputPath, renderMarketDemandCompletionAuditMarkdown(result, DEFAULT_DATE), 'utf-8')

  if (args.jsonOutput) {
    const jsonPath = path.resolve(args.jsonOutput)
    await fs.mkdir(path.dirname(jsonPath), { recursive: true })
    await fs.writeFile(jsonPath, `${JSON.stringify(result, null, 2)}\n`, 'utf-8')
  }

  console.log(
    JSON.stringify(
      {
        output: outputPath,
        jsonOutput: args.jsonOutput ? path.resolve(args.jsonOutput) : undefined,
        status: result.status,
        failedGates: result.failedGates,
        latestReport: result.latestReport?.fileName,
        observations: result.observations,
        demandSignals: result.demandSignals,
        missingRequiredPlatforms: result.missingRequiredPlatforms,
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
  const outputBase = path.resolve(
    '..',
    'data',
    'market-demand',
    'reports',
    `customer-demand-completion-audit-${DEFAULT_DATE}`,
  )
  return {
    output: stringFlag(flags, 'output') || stringFlag(flags, 'out') || `${outputBase}.md`,
    jsonOutput: stringFlag(flags, 'json-output') || stringFlag(flags, 'jsonOutput') || `${outputBase}.json`,
    pipeline: stringFlag(flags, 'pipeline') || undefined,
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

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
