import {
  promoteMarketDemandCandidates,
} from '../src/modules/market-demand/market-demand.service.js'
import type { MarketPlatform } from '../src/modules/market-demand/market-demand.types.js'

type Args = {
  ids: string[]
  platform?: MarketPlatform
  limit: number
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
  if (args.dryRun) {
    console.log(
      JSON.stringify(
        {
          action: 'promote-market-candidates',
          platform: args.platform,
          ids: args.ids,
          limit: args.limit,
          dryRun: true,
        },
        null,
        2,
      ),
    )
    return
  }

  const result = await promoteMarketDemandCandidates({
    ids: args.ids.length ? args.ids : undefined,
    platform: args.platform,
    limit: args.limit,
  })
  console.log(
    JSON.stringify(
      {
        promotedCount: result.promotedCount,
        skippedCount: result.skippedCount,
        sources: result.sources.map((source) => ({
          id: source.id,
          platform: source.platform,
          name: source.name,
          url: source.url,
          rankingSource: source.rankingSource,
          rank: source.rank,
          heatScore: source.heatScore,
        })),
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
    ids: stringFlag(flags, 'ids')
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean),
    platform: parsePlatform(stringFlag(flags, 'platform')),
    limit: clampLimit(flags.get('limit')),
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

function clampLimit(value: unknown): number {
  const parsed = typeof value === 'string' ? Number(value) : NaN
  if (!Number.isFinite(parsed)) return 20
  return Math.max(1, Math.min(100, Math.floor(parsed)))
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
