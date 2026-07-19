import fs from 'node:fs/promises'
import {
  addMarketDemandCandidates,
} from '../src/modules/market-demand/market-demand.service.js'
import type {
  MarketDemandCandidateInput,
  MarketPlatform,
} from '../src/modules/market-demand/market-demand.types.js'

type Args = {
  endpoint: string
  queries: string[]
  platform: MarketPlatform
  keyword: string
  rankingSource: string
  publishedAt: string
  perQueryLimit: number
  totalLimit: number
  sources: FirecrawlSearchSource[]
  includeDomains: string[]
  excludeDomains: string[]
  location: string
  tbs: string
  filter: string
  dryRun: boolean
  noFeedback: boolean
}

type FirecrawlSearchSource = 'web' | 'news' | 'images'

type JsonRpcResponse = {
  result?: {
    content?: Array<{
      type?: string
      text?: string
    }>
  }
  error?: {
    code?: number
    message?: string
    data?: unknown
  }
}

type FirecrawlSearchResponse = {
  success?: boolean
  data?: {
    web?: FirecrawlSearchResult[]
    news?: FirecrawlSearchResult[]
    images?: FirecrawlSearchResult[]
  } | FirecrawlSearchResult[]
  creditsUsed?: number
  id?: string
}

type FirecrawlSearchResult = {
  url?: string
  title?: string
  description?: string
  snippet?: string
  content?: string
  position?: number
  rank?: number
  source?: string
  publishedDate?: string
  date?: string
}

const DEFAULT_ENDPOINT = 'https://mcp.firecrawl.dev/v2/mcp'
const REQUEST_TIMEOUT_MS = 60_000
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
const SEARCH_SOURCES = new Set<FirecrawlSearchSource>(['web', 'news', 'images'])

async function main() {
  const args = await parseArgs(process.argv.slice(2))
  const allInputs: MarketDemandCandidateInput[] = []
  const searchRuns = []

  for (const query of args.queries) {
    const search = await firecrawlSearch(args, query)
    const inputs = search.results.map((item) => resultToCandidate(item, query, args))
    allInputs.push(...inputs)
    searchRuns.push({
      query,
      parsed: inputs.length,
      searchId: search.searchId,
      creditsUsed: search.creditsUsed,
    })

    if (search.searchId && !args.noFeedback && !args.dryRun) {
      await sendSearchFeedback(args.endpoint, search.searchId, search.results)
    }
  }

  const uniqueInputs = uniqueCandidates(allInputs).slice(0, args.totalLimit)

  if (args.dryRun) {
    console.log(
      JSON.stringify(
        {
          endpoint: args.endpoint,
          queries: args.queries,
          parsed: allInputs.length,
          unique: uniqueInputs.length,
          searchRuns,
          sample: uniqueInputs.slice(0, 10),
          dryRun: true,
        },
        null,
        2,
      ),
    )
    return
  }

  const candidates = await addMarketDemandCandidates(uniqueInputs)
  console.log(
    JSON.stringify(
      {
        endpoint: args.endpoint,
        queries: args.queries,
        parsed: allInputs.length,
        unique: uniqueInputs.length,
        imported: candidates.length,
        skipped: uniqueInputs.length - candidates.length,
        searchRuns,
        candidates: candidates.map((item) => ({
          id: item.id,
          platform: item.platform,
          title: item.title,
          url: item.url,
          rankingSource: item.rankingSource,
          rank: item.rank,
          heatScore: item.heatScore,
        })),
      },
      null,
      2,
    ),
  )
}

async function firecrawlSearch(args: Args, query: string): Promise<{
  results: FirecrawlSearchResult[]
  searchId: string
  creditsUsed: number
}> {
  const payload: Record<string, unknown> = {
    query,
    limit: args.perQueryLimit,
    sources: args.sources.map((type) => ({ type })),
  }
  if (args.includeDomains.length > 0) payload.includeDomains = args.includeDomains
  if (args.excludeDomains.length > 0) payload.excludeDomains = args.excludeDomains
  if (args.location) payload.location = args.location
  if (args.tbs) payload.tbs = args.tbs
  if (args.filter) payload.filter = args.filter

  const response = await callMcpTool(args.endpoint, 'firecrawl_search', payload)
  const parsed = parseFirecrawlPayload(response)
  const results = firecrawlResults(parsed.data)
  return {
    results,
    searchId: clean(parsed.id),
    creditsUsed: numberValue(parsed.creditsUsed),
  }
}

async function callMcpTool(
  endpoint: string,
  name: string,
  toolArguments: Record<string, unknown>,
): Promise<unknown> {
  const response = await fetch(endpoint, {
    method: 'POST',
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    headers: {
      accept: 'application/json, text/event-stream',
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: crypto.randomUUID(),
      method: 'tools/call',
      params: {
        name,
        arguments: toolArguments,
      },
    }),
  })

  const text = await response.text()
  if (!response.ok) {
    throw new Error(`Firecrawl MCP 请求失败：HTTP ${response.status} ${text.slice(0, 300)}`)
  }

  const message = parseJsonRpcMessage(text)
  if (message.error) {
    throw new Error(
      `Firecrawl MCP 工具调用失败：${message.error.message || message.error.code || 'unknown error'}`,
    )
  }
  return message.result
}

function parseJsonRpcMessage(text: string): JsonRpcResponse {
  const trimmed = text.trim()
  if (!trimmed) throw new Error('Firecrawl MCP 返回为空')
  if (trimmed.startsWith('{')) return JSON.parse(trimmed) as JsonRpcResponse

  const dataBlocks = trimmed
    .split(/\n\n+/g)
    .map((chunk) =>
      chunk
        .split(/\r?\n/g)
        .filter((line) => line.startsWith('data:'))
        .map((line) => line.slice(5).trim())
        .join('\n'),
    )
    .filter(Boolean)

  const first = dataBlocks[0]
  if (!first) throw new Error(`无法解析 Firecrawl MCP SSE 返回：${trimmed.slice(0, 300)}`)
  return JSON.parse(first) as JsonRpcResponse
}

function parseFirecrawlPayload(value: unknown): FirecrawlSearchResponse {
  const content = (value as JsonRpcResponse['result'])?.content ?? []
  const text = content
    .filter((item) => item.type === 'text' && item.text)
    .map((item) => item.text)
    .join('\n')
  if (!text) return {}
  try {
    return JSON.parse(text) as FirecrawlSearchResponse
  } catch {
    return {
      success: false,
      data: [],
    }
  }
}

function firecrawlResults(data: FirecrawlSearchResponse['data']): FirecrawlSearchResult[] {
  if (Array.isArray(data)) return data
  if (!data || typeof data !== 'object') return []
  return [
    ...(Array.isArray(data.web) ? data.web : []),
    ...(Array.isArray(data.news) ? data.news : []),
    ...(Array.isArray(data.images) ? data.images : []),
  ]
}

function resultToCandidate(
  result: FirecrawlSearchResult,
  query: string,
  args: Args,
): MarketDemandCandidateInput {
  const rank = result.position ?? result.rank
  return {
    platform: args.platform,
    title: compactText(result.title || result.url || query, 160),
    url: clean(result.url),
    snippet: compactText(result.description || result.snippet || result.content || '', 300),
    keyword: args.keyword || query,
    engine: 'firecrawl-mcp-search',
    score: rank ? Math.max(0, 100 - rank) : 0,
    rankingSource: args.rankingSource,
    rank: rank ? String(rank) : '',
    heatScore: clean(result.source),
    publishedAt: clean(result.publishedDate || result.date || args.publishedAt),
  }
}

async function sendSearchFeedback(
  endpoint: string,
  searchId: string,
  results: FirecrawlSearchResult[],
): Promise<void> {
  const valuableSources = results
    .slice(0, 5)
    .map((item) => clean(item.url))
    .filter(Boolean)
    .map((url) => ({ url, reason: 'Imported as market-radar candidate source.' }))
  try {
    await callMcpTool(endpoint, 'firecrawl_search_feedback', {
      searchId,
      rating: valuableSources.length > 0 ? 'partial' : 'bad',
      valuableSources,
      querySuggestions: 'Prefer current high-traffic rankings, hot articles, hot posts, and pages with public comment leads.',
    })
  } catch (error) {
    console.warn(`Firecrawl search feedback skipped: ${(error as Error).message}`)
  }
}

async function parseArgs(argv: string[]): Promise<Args> {
  const flags = collectFlags(argv)
  const queries = await collectQueries(flags)
  if (queries.length === 0) {
    throw new Error('请提供 --query <搜索词> 或 --queries-file <每行一个搜索词>')
  }

  return {
    endpoint: firstFlag(flags, 'endpoint') || DEFAULT_ENDPOINT,
    queries,
    platform: parsePlatform(firstFlag(flags, 'platform')),
    keyword: firstFlag(flags, 'keyword'),
    rankingSource: firstFlag(flags, 'ranking-source') || firstFlag(flags, 'rankingSource') || 'Firecrawl MCP 公开网页雷达',
    publishedAt: firstFlag(flags, 'published-at') || firstFlag(flags, 'publishedAt'),
    perQueryLimit: clampNumber(firstFlag(flags, 'per-query-limit') || firstFlag(flags, 'perQueryLimit'), 8, 1, 20),
    totalLimit: clampNumber(firstFlag(flags, 'limit'), 50, 1, 100),
    sources: parseSources(firstFlag(flags, 'sources') || 'web'),
    includeDomains: csvFlag(flags, 'include-domains', 'includeDomains'),
    excludeDomains: csvFlag(flags, 'exclude-domains', 'excludeDomains'),
    location: firstFlag(flags, 'location'),
    tbs: firstFlag(flags, 'tbs'),
    filter: firstFlag(flags, 'filter'),
    dryRun: flags.has('dry-run') || flags.has('dryRun'),
    noFeedback: flags.has('no-feedback') || flags.has('noFeedback'),
  }
}

function collectFlags(argv: string[]): Map<string, string[]> {
  const flags = new Map<string, string[]>()
  for (let index = 0; index < argv.length; index += 1) {
    const value = argv[index]
    if (!value.startsWith('--')) continue
    const key = value.slice(2)
    const next = argv[index + 1]
    const values = flags.get(key) ?? []
    if (!next || next.startsWith('--')) {
      values.push('true')
    } else {
      values.push(next)
      index += 1
    }
    flags.set(key, values)
  }
  return flags
}

async function collectQueries(flags: Map<string, string[]>): Promise<string[]> {
  const queries = [
    ...valuesFlag(flags, 'query'),
    ...valuesFlag(flags, 'q'),
  ]
  const queriesFile = firstFlag(flags, 'queries-file') || firstFlag(flags, 'queriesFile')
  if (queriesFile) {
    const text = await fs.readFile(queriesFile, 'utf-8')
    queries.push(
      ...text
        .split(/\r?\n/g)
        .map((line) => clean(line))
        .filter((line) => line && !line.startsWith('#')),
    )
  }
  return [...new Set(queries.map((item) => clean(item)).filter(Boolean))]
}

function firstFlag(flags: Map<string, string[]>, key: string): string {
  return clean(flags.get(key)?.[0] ?? '')
}

function valuesFlag(flags: Map<string, string[]>, key: string): string[] {
  return flags.get(key)?.map((item) => clean(item)).filter(Boolean) ?? []
}

function csvFlag(flags: Map<string, string[]>, ...keys: string[]): string[] {
  return keys
    .flatMap((key) => valuesFlag(flags, key))
    .flatMap((value) => value.split(','))
    .map((value) => clean(value))
    .filter(Boolean)
}

function parsePlatform(value: string): MarketPlatform {
  return PLATFORMS.has(value as MarketPlatform) ? (value as MarketPlatform) : 'other'
}

function parseSources(value: string): FirecrawlSearchSource[] {
  const sources = value
    .split(',')
    .map((item) => clean(item) as FirecrawlSearchSource)
    .filter((item) => SEARCH_SOURCES.has(item))
  return sources.length > 0 ? sources : ['web']
}

function uniqueCandidates(inputs: MarketDemandCandidateInput[]): MarketDemandCandidateInput[] {
  const seen = new Set<string>()
  const result: MarketDemandCandidateInput[] = []
  for (const input of inputs) {
    const url = normalizeUrl(input.url ?? '')
    if (!url || seen.has(url)) continue
    seen.add(url)
    result.push(input)
  }
  return result
}

function normalizeUrl(value: string): string {
  try {
    const url = new URL(value)
    url.hash = ''
    return url.toString()
  } catch {
    return ''
  }
}

function clampNumber(value: string, fallback: number, min: number, max: number): number {
  const parsed = Number(value)
  if (!Number.isFinite(parsed)) return fallback
  return Math.max(min, Math.min(max, Math.floor(parsed)))
}

function numberValue(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0
}

function compactText(value: string, maxLength: number): string {
  const cleaned = clean(value)
  return cleaned.length > maxLength ? `${cleaned.slice(0, maxLength - 3)}...` : cleaned
}

function clean(value: unknown): string {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
