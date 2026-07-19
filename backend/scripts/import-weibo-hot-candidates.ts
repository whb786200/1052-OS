import {
  addMarketDemandCandidates,
} from '../src/modules/market-demand/market-demand.service.js'
import type { MarketDemandCandidateInput } from '../src/modules/market-demand/market-demand.types.js'

type Args = {
  limit: number
  dryRun: boolean
}

type WeiboHotBandResponse = {
  ok?: number
  data?: {
    band_list?: WeiboHotItem[]
  }
}

type WeiboHotItem = {
  realpos?: number
  rank?: number
  word?: string
  note?: string
  word_scheme?: string
  num?: number
  category?: string
  label_name?: string
  field_tag?: string
  onboard_time?: number
  detail_tag?: {
    content?: string
  }
}

const HOT_BAND_URL = 'https://weibo.com/ajax/statuses/hot_band'

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const items = await fetchWeiboHotItems()
  const inputs = items.slice(0, args.limit).map(toCandidateInput)

  if (args.dryRun) {
    console.log(
      JSON.stringify(
        {
          endpoint: HOT_BAND_URL,
          parsed: inputs.length,
          sample: inputs.slice(0, 10),
          dryRun: true,
        },
        null,
        2,
      ),
    )
    return
  }

  const candidates = await addMarketDemandCandidates(inputs)
  console.log(
    JSON.stringify(
      {
        endpoint: HOT_BAND_URL,
        parsed: inputs.length,
        imported: candidates.length,
        skipped: inputs.length - candidates.length,
        candidates: candidates.map((item) => ({
          id: item.id,
          title: item.title,
          url: item.url,
          rank: item.rank,
          heatScore: item.heatScore,
          publishedAt: item.publishedAt,
        })),
      },
      null,
      2,
    ),
  )
}

async function fetchWeiboHotItems(): Promise<WeiboHotItem[]> {
  const response = await fetch(HOT_BAND_URL, {
    headers: {
      accept: 'application/json,text/plain,*/*',
      referer: 'https://weibo.com/',
      'user-agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126 Safari/537.36',
    },
  })
  if (!response.ok) {
    throw new Error(`微博热榜接口请求失败：HTTP ${response.status}`)
  }
  const parsed = (await response.json()) as WeiboHotBandResponse
  if (parsed.ok !== 1 || !Array.isArray(parsed.data?.band_list)) {
    throw new Error('微博热榜接口返回结构异常')
  }
  return parsed.data.band_list.filter((item) => titleOf(item))
}

function toCandidateInput(item: WeiboHotItem, index: number): MarketDemandCandidateInput {
  const title = titleOf(item)
  const rank = String(item.realpos || item.rank ? item.realpos ?? Number(item.rank) + 1 : index + 1)
  const heatScore = typeof item.num === 'number' ? String(item.num) : ''
  const topic = item.word_scheme || `#${title}#`
  const url = `https://s.weibo.com/weibo?q=${encodeURIComponent(topic)}`
  const snippet = [
    item.category ? `分类：${item.category}` : '',
    item.label_name ? `标签：${item.label_name}` : '',
    item.field_tag || '',
    item.detail_tag?.content || '',
  ].filter(Boolean).join('；')

  return {
    platform: 'weibo',
    title,
    url,
    snippet,
    keyword: '微博热搜',
    engine: 'weibo-hot-band',
    rankingSource: '微博热搜',
    rank,
    heatScore,
    publishedAt: formatUnixDate(item.onboard_time),
  }
}

function titleOf(item: WeiboHotItem): string {
  return clean(item.note) || clean(item.word) || clean(item.word_scheme).replace(/^#|#$/g, '')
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
    limit: clampLimit(flags.get('limit')),
    dryRun: flags.has('dry-run') || flags.has('dryRun'),
  }
}

function clampLimit(value: unknown): number {
  const parsed = typeof value === 'string' ? Number(value) : NaN
  if (!Number.isFinite(parsed)) return 20
  return Math.max(1, Math.min(50, Math.floor(parsed)))
}

function formatUnixDate(value: unknown): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return new Date().toISOString().slice(0, 10)
  const date = new Date(value * 1000)
  if (Number.isNaN(date.getTime())) return new Date().toISOString().slice(0, 10)
  return date.toISOString().slice(0, 10)
}

function clean(value: unknown): string {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
