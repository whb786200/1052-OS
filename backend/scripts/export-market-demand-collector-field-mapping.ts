import fs from 'node:fs/promises'
import path from 'node:path'
import { config } from '../src/config.js'
import {
  getMarketDemandCollectorFieldMapping,
  renderMarketDemandCollectorFieldMappingMarkdown,
  renderMarketDemandCollectorReturnTemplateCsv,
} from '../src/modules/market-demand/market-demand.collector-field-mapping.js'

type Args = {
  output: string
  csvOutput: string
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const mapping = getMarketDemandCollectorFieldMapping()
  await fs.mkdir(path.dirname(path.resolve(args.output)), { recursive: true })
  await fs.writeFile(args.output, renderMarketDemandCollectorFieldMappingMarkdown(mapping), 'utf-8')
  await fs.mkdir(path.dirname(path.resolve(args.csvOutput)), { recursive: true })
  await fs.writeFile(args.csvOutput, renderMarketDemandCollectorReturnTemplateCsv(mapping), 'utf-8')
  console.log(JSON.stringify({ output: path.resolve(args.output), csvOutput: path.resolve(args.csvOutput) }, null, 2))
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
  const outputDir = stringFlag(flags, 'output-dir') || path.join(config.dataDir, 'market-demand', 'reports')
  return {
    output: stringFlag(flags, 'output') || path.join(outputDir, `collector-export-field-mapping-${date}.md`),
    csvOutput:
      stringFlag(flags, 'csv-output') ||
      stringFlag(flags, 'csvOutput') ||
      path.join(outputDir, `collector-export-return-template-${date}.csv`),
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

void main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
