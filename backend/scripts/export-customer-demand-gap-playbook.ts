import fs from 'node:fs/promises'
import path from 'node:path'
import {
  getCustomerDemandGapPlaybook,
  renderCustomerDemandGapPlaybookMarkdown,
} from '../src/modules/market-demand/market-demand.gap-playbook.js'

type Args = {
  output: string
  jsonOutput: string
  limit: number
}

const DEFAULT_DATE = localDateStamp()
const DEFAULT_BASE = path.resolve(
  '..',
  'data',
  'market-demand',
  'reports',
  `customer-demand-gap-playbook-${DEFAULT_DATE}`,
)

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const playbook = await getCustomerDemandGapPlaybook(args.limit)

  await writeText(args.jsonOutput, `${JSON.stringify(playbook, null, 2)}\n`)
  await writeText(args.output, renderCustomerDemandGapPlaybookMarkdown(playbook))

  console.log(
    JSON.stringify(
      {
        output: path.resolve(args.output),
        jsonOutput: path.resolve(args.jsonOutput),
        status: playbook.status,
        missingRequiredPlatforms: playbook.missingRequiredPlatforms,
        tasks: playbook.aggregate.taskCount,
        filesPresent: playbook.aggregate.filesPresent,
        ready: playbook.aggregate.ready,
        imported: playbook.aggregate.imported,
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
    limit: Math.max(1, numberValue(stringFlag(flags, 'limit')) || 8),
  }
}

function stringFlag(flags: Map<string, string | boolean>, key: string): string {
  const value = flags.get(key)
  return typeof value === 'string' ? value.trim() : ''
}

function numberValue(value: unknown): number {
  const parsed = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN
  return Number.isFinite(parsed) ? parsed : 0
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
