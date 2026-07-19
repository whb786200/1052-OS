import fs from 'node:fs/promises'
import path from 'node:path'
import { importMarketDemandTouchpointReplacements } from '../src/modules/market-demand/market-demand.touchpoint-replacements.js'
import { getMarketDemandTouchpointAudit } from '../src/modules/market-demand/market-demand.touchpoint-audit.js'

type Args = {
  file: string
  perPlatform: number
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  if (!args.file) {
    throw new Error('Missing --file')
  }
  const filePath = path.resolve(args.file)
  const result = await importMarketDemandTouchpointReplacements(path.basename(filePath), await fs.readFile(filePath))
  const audit = await getMarketDemandTouchpointAudit(args.perPlatform)
  console.log(
    JSON.stringify(
      {
        file: filePath,
        storeFile: result.storeFile,
        rawRows: result.rawRows,
        acceptedCount: result.acceptedCount,
        skippedCount: result.skippedCount,
        updatedCount: result.updatedCount,
        unchangedCount: result.unchangedCount,
        invalidRows: result.invalidRows.slice(0, 10),
        audit: {
          completionStatus: audit.completionStatus,
          blockers: audit.summary.blockers,
          warnings: audit.summary.warnings,
          placeholderIssues: audit.summary.placeholderIssues,
          matrixOpenSlots: audit.summary.matrixOpenSlots,
        },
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
    file: stringFlag(flags, 'file'),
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
