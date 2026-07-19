import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'
import type {
  MarketDemandRadarCandidate,
  MarketDemandSource,
  MarketPlatform,
} from '../src/modules/market-demand/market-demand.types.js'

type MarketDemandState = {
  sources: MarketDemandSource[]
  candidates: MarketDemandRadarCandidate[]
}

type Args = {
  stateFile: string
  backup: boolean
  dryRun: boolean
}

const MAX_SOURCES = 100
const TARGET_QUOTAS: Partial<Record<MarketPlatform, number>> = {
  weibo: 40,
  xiaohongshu: 5,
  zhihu: 6,
  douyin: 4,
  kuaishou: 4,
}
const SEED_RANKING_SOURCES = new Set([
  '知乎高意图问题搜索',
  '小红书高意图搜索入口',
  '抖音高意图搜索入口',
  '快手高意图搜索入口',
])

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const statePath = path.resolve(args.stateFile)
  const state = JSON.parse(await fs.readFile(statePath, 'utf-8')) as MarketDemandState
  const beforeCounts = countSources(state.sources)
  const now = new Date().toISOString()
  const rebuilt: MarketDemandSource[] = []

  for (const candidate of state.candidates) {
    if (!SEED_RANKING_SOURCES.has(candidate.rankingSource)) continue
    if (state.sources.some((source) => source.url === candidate.url && source.platform === candidate.platform)) continue
    const source = sourceFromCandidate(candidate, now)
    rebuilt.push(source)
    candidate.status = 'accepted'
    candidate.acceptedSourceId = source.id
    candidate.updatedAt = now
  }

  const withRebuilt = [...rebuilt, ...state.sources]
  const kept = rebalanceSources(withRebuilt)
  const removed = withRebuilt.filter((source) => !kept.some((item) => item.id === source.id))
  const summary = {
    stateFile: statePath,
    dryRun: args.dryRun,
    before: {
      total: state.sources.length,
      counts: beforeCounts,
    },
    rebuilt: rebuilt.map(sourceSummary),
    removed: removed.map(sourceSummary),
    after: {
      total: kept.length,
      counts: countSources(kept),
    },
  }

  if (!args.dryRun) {
    if (args.backup) {
      await fs.copyFile(statePath, `${statePath}.rebalance-${new Date().toISOString().replace(/[:.]/g, '-')}.bak`)
    }
    state.sources = kept
    await fs.writeFile(statePath, `${JSON.stringify(state, null, 2)}\n`, 'utf-8')
  }

  console.log(JSON.stringify(summary, null, 2))
}

function rebalanceSources(sources: MarketDemandSource[]): MarketDemandSource[] {
  const byId = new Map<string, MarketDemandSource>()
  for (const source of sources) {
    if (!byId.has(source.id)) byId.set(source.id, source)
  }
  const uniqueSources = [...byId.values()]
  const kept = new Map<string, MarketDemandSource>()

  for (const source of uniqueSources) {
    if (source.totalImported > 0 || !(source.platform in TARGET_QUOTAS)) kept.set(source.id, source)
  }

  for (const platform of Object.keys(TARGET_QUOTAS) as MarketPlatform[]) {
    const quota = TARGET_QUOTAS[platform] ?? 0
    const existing = [...kept.values()].filter((source) => source.platform === platform).length
    const slots = Math.max(0, quota - existing)
    const candidates = uniqueSources
      .filter((source) => source.platform === platform)
      .filter((source) => !kept.has(source.id))
      .sort(compareSources)
      .slice(0, slots)
    for (const source of candidates) kept.set(source.id, source)
  }

  return [...kept.values()].sort(compareSourcesForState).slice(0, MAX_SOURCES)
}

function sourceFromCandidate(candidate: MarketDemandRadarCandidate, now: string): MarketDemandSource {
  return {
    id: crypto.randomUUID(),
    platform: candidate.platform,
    name: candidate.title.slice(0, 120),
    url: candidate.url,
    keyword: candidate.keyword,
    priority: candidate.platform === 'wechat' ? 4 : 3,
    status: 'tracking',
    tags: [
      candidate.keyword,
      candidate.rankingSource,
      candidate.rank ? `排名${candidate.rank}` : '',
    ].filter(Boolean).slice(0, 12),
    notes: [candidate.snippet, candidateRankingSummary(candidate)].filter(Boolean).join('\n'),
    rankingSource: candidate.rankingSource,
    rank: candidate.rank,
    heatScore: candidate.heatScore,
    rankingPublishedAt: candidate.publishedAt,
    createdAt: now,
    updatedAt: now,
    totalImported: 0,
  }
}

function candidateRankingSummary(item: MarketDemandRadarCandidate): string {
  return [
    item.rankingSource ? `榜单来源：${item.rankingSource}` : '',
    item.rank ? `榜单排名：${item.rank}` : '',
    item.heatScore ? `热度分：${item.heatScore}` : '',
    item.publishedAt ? `榜单/发布时间：${item.publishedAt}` : '',
  ].filter(Boolean).join('；')
}

function compareSources(a: MarketDemandSource, b: MarketDemandSource): number {
  const importedDiff = Number(b.totalImported > 0) - Number(a.totalImported > 0)
  if (importedDiff !== 0) return importedDiff
  const rankDiff = numericRank(a.rank) - numericRank(b.rank)
  if (rankDiff !== 0) return rankDiff
  const heatDiff = numericHeat(b.heatScore) - numericHeat(a.heatScore)
  if (heatDiff !== 0) return heatDiff
  return a.name.localeCompare(b.name, 'zh-CN')
}

function compareSourcesForState(a: MarketDemandSource, b: MarketDemandSource): number {
  const importedDiff = Number(b.totalImported > 0) - Number(a.totalImported > 0)
  if (importedDiff !== 0) return importedDiff
  const priorityDiff = b.priority - a.priority
  if (priorityDiff !== 0) return priorityDiff
  return compareSources(a, b)
}

function numericRank(value: string): number {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : Number.MAX_SAFE_INTEGER
}

function numericHeat(value: string): number {
  const parsed = Number(String(value).replace(/[^\d.]/g, ''))
  return Number.isFinite(parsed) ? parsed : 0
}

function countSources(sources: MarketDemandSource[]): Record<string, number> {
  const counts: Record<string, number> = {}
  for (const source of sources) counts[source.platform] = (counts[source.platform] ?? 0) + 1
  return counts
}

function sourceSummary(source: MarketDemandSource) {
  return {
    id: source.id,
    platform: source.platform,
    name: source.name,
    rank: source.rank,
    heatScore: source.heatScore,
    totalImported: source.totalImported,
  }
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
    stateFile: stringFlag(flags, 'state') || '../data/market-demand/state.json',
    backup: !flags.has('no-backup'),
    dryRun: flags.has('dry-run') || flags.has('dryRun'),
  }
}

function stringFlag(flags: Map<string, string | boolean>, key: string): string {
  const value = flags.get(key)
  return typeof value === 'string' ? value.trim() : ''
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})

