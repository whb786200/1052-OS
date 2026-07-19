import fs from 'node:fs/promises'
import path from 'node:path'
import {
  normalizeCollectorExport,
  renderNormalizedCollectorCsv,
} from '../src/modules/market-demand/market-demand.normalize.js'
import type { MarketPlatform } from '../src/modules/market-demand/market-demand.types.js'

type Args = {
  input: string
  output: string
  platform: MarketPlatform
  sourceName: string
  sourceUrl: string
  rankingSource: string
  rank: string
  heatScore: string
  dryRun: boolean
}

const PLATFORMS = new Set<MarketPlatform>([
  'wechat',
  'xiaohongshu',
  'douyin',
  'kuaishou',
  'bilibili',
  'weibo',
  'zhihu',
  'v2ex',
  'stackexchange',
  'other',
])

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const inputPath = path.resolve(args.input)
  const result = await normalizeCollectorExport(path.basename(inputPath), await fs.readFile(inputPath), {
    platform: args.platform,
    sourceName: args.sourceName,
    sourceUrl: args.sourceUrl,
    rankingSource: args.rankingSource,
    rank: args.rank,
    heatScore: args.heatScore,
  })

  const summary = {
    input: inputPath,
    output: args.output ? path.resolve(args.output) : undefined,
    platform: args.platform,
    rawRows: result.rawRows,
    normalizedRows: result.normalizedRows,
    skippedRows: result.skippedRows,
    sample: result.sample,
    dryRun: args.dryRun,
  }

  if (args.dryRun || !args.output) {
    console.log(JSON.stringify(summary, null, 2))
    return
  }

  const outputPath = path.resolve(args.output)
  await fs.mkdir(path.dirname(outputPath), { recursive: true })
  await fs.writeFile(outputPath, renderNormalizedCollectorCsv(result.rows), 'utf-8')
  console.log(JSON.stringify(summary, null, 2))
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
  const input = stringFlag(flags, 'input') || stringFlag(flags, 'file')
  if (!input) throw new Error('请提供 --input <采集器导出文件>')
  return {
    input,
    output: stringFlag(flags, 'output') || stringFlag(flags, 'out'),
    platform: parsePlatform(stringFlag(flags, 'platform')) ?? 'weibo',
    sourceName: stringFlag(flags, 'source-name') || stringFlag(flags, 'sourceName'),
    sourceUrl: stringFlag(flags, 'source-url') || stringFlag(flags, 'sourceUrl'),
    rankingSource: stringFlag(flags, 'ranking-source') || stringFlag(flags, 'rankingSource'),
    rank: stringFlag(flags, 'rank'),
    heatScore: stringFlag(flags, 'heat-score') || stringFlag(flags, 'heatScore'),
    dryRun: flags.has('dry-run') || flags.has('dryRun'),
  }
}

function parsePlatform(value: string): MarketPlatform | undefined {
  return PLATFORMS.has(value as MarketPlatform) ? (value as MarketPlatform) : undefined
}

function stringFlag(flags: Map<string, string | boolean>, key: string): string {
  const value = flags.get(key)
  return typeof value === 'string' ? value.trim() : ''
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
