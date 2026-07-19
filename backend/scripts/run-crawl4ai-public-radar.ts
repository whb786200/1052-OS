import { spawn } from 'node:child_process'
import fs from 'node:fs/promises'
import path from 'node:path'
import { config } from '../src/config.js'
import { addMarketDemandCandidates } from '../src/modules/market-demand/market-demand.service.js'
import type { MarketDemandCandidateInput, MarketPlatform } from '../src/modules/market-demand/market-demand.types.js'

type Args = {
  urls: string[]
  urlsFile: string
  platform: MarketPlatform
  keyword: string
  rankingSource: string
  limit: number
  maxLinks: number
  browserChannel: 'msedge' | 'chromium'
  dryRun: boolean
  validateOnly: boolean
  output: string
}

type CrawlLink = { kind?: string; url?: string; text?: string }
type CrawlResult = {
  url?: string
  finalUrl?: string
  success?: boolean
  statusCode?: number | null
  title?: string
  description?: string
  markdown?: string
  links?: CrawlLink[]
  error?: string
}
type CrawlReport = {
  generatedAt?: string
  collector?: string
  crawl4aiVersion?: string
  results?: CrawlResult[]
  summary?: Record<string, number>
}

const PLATFORMS = new Set<MarketPlatform>([
  'wechat', 'xiaohongshu', 'douyin', 'kuaishou', 'bilibili', 'weibo', 'zhihu', 'v2ex', 'stackexchange', 'other',
])

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const repoRoot = path.resolve(config.dataDir, '..')
  const python = process.env.CRAWL4AI_PYTHON || path.join(repoRoot, '.venv-crawl4ai-312', 'Scripts', 'python.exe')
  const runner = path.join(repoRoot, 'backend', 'scripts', 'crawl4ai-public-radar.py')
  const output = args.output
    ? path.resolve(args.output)
    : path.join(
        config.dataDir,
        'market-demand',
        'exports',
        'crawl4ai',
        dateStamp(),
        `crawl4ai-public-radar-${timeStamp()}.json`,
      )

  await runPython(python, runner, args, output)
  const report = JSON.parse(await fs.readFile(output, 'utf-8')) as CrawlReport
  const candidates = buildCandidates(report, args).slice(0, args.limit)
  const imported = args.dryRun || args.validateOnly ? [] : await addMarketDemandCandidates(candidates)
  const importReport = {
    generatedAt: new Date().toISOString(),
    collector: 'crawl4ai-local',
    sourceReport: output,
    dryRun: args.dryRun,
    validateOnly: args.validateOnly,
    parsedCandidates: candidates.length,
    importedCandidates: imported.length,
    skippedCandidates: candidates.length - imported.length,
    candidates,
  }
  const importPath = output.replace(/\.json$/i, '.import.json')
  await fs.writeFile(importPath, JSON.stringify(importReport, null, 2), 'utf-8')
  console.log(JSON.stringify({ output, importReport: importPath, ...importReport }, null, 2))
}

function parseArgs(argv: string[]): Args {
  const values = new Map<string, string[]>()
  for (let index = 0; index < argv.length; index += 1) {
    const value = argv[index]
    if (!value?.startsWith('--')) continue
    const key = value.slice(2)
    const next = argv[index + 1]
    const list = values.get(key) ?? []
    if (!next || next.startsWith('--')) list.push('true')
    else { list.push(next); index += 1 }
    values.set(key, list)
  }
  const urls = [...(values.get('url') ?? [])].filter((value) => value !== 'true')
  const platform = parsePlatform(first(values, 'platform') || 'other')
  return {
    urls,
    urlsFile: first(values, 'urls-file'),
    platform,
    keyword: first(values, 'keyword'),
    rankingSource: first(values, 'ranking-source') || 'Crawl4AI 本机公开网页雷达',
    limit: clamp(first(values, 'limit'), 100),
    maxLinks: clamp(first(values, 'max-links'), 5),
    browserChannel: first(values, 'browser-channel') === 'chromium' ? 'chromium' : 'msedge',
    dryRun: values.has('dry-run'),
    validateOnly: values.has('validate-only'),
    output: first(values, 'output'),
  }
}

function buildCandidates(report: CrawlReport, args: Args): MarketDemandCandidateInput[] {
  const results = report.results ?? []
  const candidates: MarketDemandCandidateInput[] = []
  const seen = new Set<string>()
  for (const [index, result] of results.entries()) {
    if (!result.success || !isPublicHttpUrl(result.url)) continue
    pushCandidate(candidates, seen, {
      platform: platformForUrl(result.url!, args.platform),
      title: compact(result.title || result.url!, 160),
      url: result.url,
      snippet: compact(result.description || result.markdown || '', 300),
      keyword: args.keyword,
      engine: 'crawl4ai-local',
      score: Math.max(0, 100 - index),
      rankingSource: args.rankingSource,
      rank: String(index + 1),
      heatScore: result.statusCode ? String(result.statusCode) : '',
      publishedAt: report.generatedAt || '',
    })
    for (const link of (result.links ?? []).slice(0, args.maxLinks)) {
      if (!isPublicHttpUrl(link.url)) continue
      pushCandidate(candidates, seen, {
        platform: platformForUrl(link.url!, args.platform),
        title: compact(link.text || link.url!, 160),
        url: link.url,
        snippet: `Discovered from ${result.url}`,
        keyword: args.keyword,
        engine: 'crawl4ai-local-link-discovery',
        score: Math.max(0, 80 - index),
        rankingSource: args.rankingSource,
        rank: '',
        heatScore: link.kind || '',
        publishedAt: report.generatedAt || '',
      })
    }
  }
  return candidates
}

function pushCandidate(list: MarketDemandCandidateInput[], seen: Set<string>, candidate: MarketDemandCandidateInput) {
  const url = normalizeUrl(candidate.url)
  if (!url || seen.has(url)) return
  seen.add(url)
  list.push({ ...candidate, url })
}

function platformForUrl(url: string, fallback: MarketPlatform): MarketPlatform {
  if (fallback !== 'other') return fallback
  const host = new URL(url).hostname.toLowerCase()
  const rules: Array<[MarketPlatform, string[]]> = [
    ['wechat', ['mp.weixin.qq.com']], ['weibo', ['weibo.com', 'weibo.cn']], ['xiaohongshu', ['xiaohongshu.com', 'xhslink.com']],
    ['douyin', ['douyin.com']], ['kuaishou', ['kuaishou.com']], ['bilibili', ['bilibili.com']], ['zhihu', ['zhihu.com']],
    ['v2ex', ['v2ex.com']], ['stackexchange', ['stackexchange.com', 'stackoverflow.com']],
  ]
  return rules.find(([, domains]) => domains.some((domain) => host === domain || host.endsWith(`.${domain}`)))?.[0] ?? fallback
}

function isPublicHttpUrl(value?: string): value is string {
  if (!value) return false
  try {
    const url = new URL(value)
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return false
    if (url.port && !['80', '443'].includes(url.port)) return false
    const host = url.hostname.toLowerCase()
    return host !== 'localhost' && !host.endsWith('.local') && !host.endsWith('.internal')
  } catch { return false }
}

function normalizeUrl(value?: string): string {
  if (!isPublicHttpUrl(value)) return ''
  const url = new URL(value)
  url.hash = ''
  return url.toString()
}

function parsePlatform(value: string): MarketPlatform {
  return PLATFORMS.has(value as MarketPlatform) ? value as MarketPlatform : 'other'
}

function compact(value: string, limit: number): string {
  const text = value.replace(/\s+/g, ' ').trim()
  return text.length > limit ? `${text.slice(0, limit - 3)}...` : text
}

function first(values: Map<string, string[]>, key: string): string { return values.get(key)?.[0]?.trim() ?? '' }
function clamp(value: string, fallback: number): number {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? Math.max(1, Math.min(100, Math.floor(parsed))) : fallback
}
function dateStamp(): string { return new Date().toISOString().slice(0, 10).replaceAll('-', '') }
function timeStamp(): string { return new Date().toISOString().replace(/[.:-]/g, '').replace('T', '-').replace('Z', 'Z') }

function runPython(python: string, runner: string, args: Args, output: string): Promise<void> {
  const childArgs = [runner, '--output', output, '--max-urls', String(args.limit), '--max-links', '30', '--browser-channel', args.browserChannel]
  for (const url of args.urls) childArgs.push('--url', url)
  if (args.urlsFile) childArgs.push('--urls-file', path.resolve(args.urlsFile))
  if (args.validateOnly) childArgs.push('--dry-run')
  return new Promise((resolve, reject) => {
    const child = spawn(python, childArgs, { cwd: path.resolve(config.dataDir, '..'), stdio: 'inherit', windowsHide: true })
    child.on('error', reject)
    child.on('exit', (code) => code === 0 ? resolve() : reject(new Error(`Crawl4AI exited with code ${code}`)))
  })
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
