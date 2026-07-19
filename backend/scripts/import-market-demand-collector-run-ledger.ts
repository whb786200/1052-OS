import fs from 'node:fs/promises'
import path from 'node:path'
import {
  importMarketDemandCollectorRunLedger,
  renderMarketDemandCollectorRunLedgerCsv,
  renderMarketDemandCollectorRunLedgerMarkdown,
} from '../src/modules/market-demand/market-demand.collector-run-ledger.js'

type Args = {
  input: string
  output: string
  csvOutput: string
  perPlatform: number
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  if (!args.input) throw new Error('请提供 --input 采集进度 CSV/TSV/JSON/JSONL')
  const inputPath = path.resolve(args.input)
  const buffer = await fs.readFile(inputPath)
  const result = await importMarketDemandCollectorRunLedger(path.basename(inputPath), buffer, args.perPlatform)

  if (args.output) await writeFile(args.output, renderMarketDemandCollectorRunLedgerMarkdown(result.ledger))
  if (args.csvOutput) await writeFile(args.csvOutput, renderMarketDemandCollectorRunLedgerCsv(result.ledger))

  console.log(
    JSON.stringify(
      {
        input: inputPath,
        storeFile: result.storeFile,
        rawRows: result.rawRows,
        acceptedCount: result.acceptedCount,
        skippedCount: result.skippedCount,
        updatedCount: result.updatedCount,
        unchangedCount: result.unchangedCount,
        invalidRows: result.invalidRows.slice(0, 10),
        summary: result.ledger.summary,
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
  return {
    input: stringFlag(flags, 'input'),
    output: stringFlag(flags, 'output'),
    csvOutput: stringFlag(flags, 'csv-output') || stringFlag(flags, 'csvOutput'),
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

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
