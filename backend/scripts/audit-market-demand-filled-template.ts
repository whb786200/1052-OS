import fs from 'node:fs/promises'
import path from 'node:path'
import {
  auditMarketDemandBulkTemplateBuffer,
  renderMarketDemandBulkTemplateAuditMarkdown,
} from '../src/modules/market-demand/market-demand.bulk-template-audit.js'

type Args = {
  input: string
  output: string
  jsonOutput: string
}

const DEFAULT_DATE = localDateStamp()
const DEFAULT_BASE = path.resolve(
  '..',
  'data',
  'market-demand',
  'reports',
  `market-demand-filled-template-audit-${DEFAULT_DATE}`,
)

async function main() {
  const args = parseArgs(process.argv.slice(2))
  if (!args.input) throw new Error('缺少 --input <csv|tsv|json|jsonl>')

  const inputPath = path.resolve(args.input)
  const audit = await auditMarketDemandBulkTemplateBuffer(
    path.basename(inputPath),
    await fs.readFile(inputPath),
  )

  await writeText(args.output, renderMarketDemandBulkTemplateAuditMarkdown(audit))
  await writeText(args.jsonOutput, `${JSON.stringify(audit, null, 2)}\n`)

  console.log(
    JSON.stringify(
      {
        input: inputPath,
        output: path.resolve(args.output),
        jsonOutput: path.resolve(args.jsonOutput),
        status: audit.status,
        rawRows: audit.rawRows,
        contentRows: audit.contentRows,
        skippedBlankRows: audit.skippedBlankRows,
        routedFiles: audit.summary.routedFiles,
        readyFiles: audit.summary.readyFiles,
        needsReviewFiles: audit.summary.needsReviewFiles,
        unregisteredPaths: audit.unregisteredPaths.length,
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
    input: stringFlag(flags, 'input') || stringFlag(flags, 'file'),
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
