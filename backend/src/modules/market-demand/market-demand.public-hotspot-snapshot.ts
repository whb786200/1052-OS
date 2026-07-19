import path from 'node:path'
import type { MarketPlatform } from './market-demand.types.js'
import type { MarketDemandTrafficRadarTouchpoint } from './market-demand.traffic-radar-matrix.js'

export type MarketDemandPublicHotspotSourceStatus = 'ok' | 'blocked' | 'empty' | 'failed'

export type MarketDemandPublicHotspotSourceSpec = {
  id: string
  label: string
  url: string
  parser: 'tophub-home' | 'xiaohongshu-home' | 'blocked-probe'
}

export type MarketDemandPublicHotspotSourceResult = {
  id: string
  label: string
  url: string
  status: MarketDemandPublicHotspotSourceStatus
  httpStatus: number
  candidateCount: number
  reason: string
}

export type MarketDemandPublicHotspotCandidate = {
  id: string
  platform: MarketPlatform
  platformLabel: string
  radarSourceId: string
  radarSourceName: string
  rankingSource: string
  sourceUrl: string
  rank: string
  title: string
  url: string
  heatScore: string
  collectedAt: string
  evidenceUse: 'seed-only'
  complianceNote: string
}

export type MarketDemandPublicHotspotSnapshot = {
  generatedAt: string
  objective: '客户需求报告'
  stance: string
  summary: {
    sourceCount: number
    okSources: number
    blockedSources: number
    emptySources: number
    failedSources: number
    candidateCount: number
    platforms: Array<{ platform: MarketPlatform; candidates: number }>
  }
  sources: MarketDemandPublicHotspotSourceResult[]
  candidates: MarketDemandPublicHotspotCandidate[]
}

export type MarketDemandPublicHotspotSnapshotOptions = {
  limitPerPlatform?: number
  sources?: MarketDemandPublicHotspotSourceSpec[]
  fetchText?: (url: string) => Promise<{ status: number; text: string }>
}

const DEFAULT_LIMIT_PER_PLATFORM = 10

const PLATFORM_LABELS: Record<MarketPlatform, string> = {
  wechat: '公众号',
  xiaohongshu: '小红书',
  douyin: '抖音',
  kuaishou: '快手',
  bilibili: 'B站',
  weibo: '微博',
  zhihu: '知乎',
  v2ex: 'V2EX',
  stackexchange: 'Stack Exchange',
  other: '其他',
}

const TOPHUB_CARD_RULES: Array<{
  label: string
  subtitleIncludes: string
  platform: MarketPlatform
  radarSourceId: string
  radarSourceName: string
}> = [
  {
    label: '微信',
    subtitleIncludes: '24h热文榜',
    platform: 'wechat',
    radarSourceId: 'wechat-newrank-top',
    radarSourceName: '公众号 24h 热文榜候选',
  },
  {
    label: '微博',
    subtitleIncludes: '热搜榜',
    platform: 'weibo',
    radarSourceId: 'weibo-hot-summary',
    radarSourceName: '微博热搜榜 / 实时热点',
  },
  {
    label: '抖音',
    subtitleIncludes: '总榜',
    platform: 'douyin',
    radarSourceId: 'douyin-hot-official',
    radarSourceName: '抖音热榜',
  },
  {
    label: '快手',
    subtitleIncludes: '实时热榜',
    platform: 'kuaishou',
    radarSourceId: 'kuaishou-brilliant',
    radarSourceName: '快手短视频热榜',
  },
]

export function getMarketDemandPublicHotspotSourceSpecs(): MarketDemandPublicHotspotSourceSpec[] {
  return [
    {
      id: 'cross-platform-tophub-home',
      label: '今日热榜首页公开聚合',
      url: 'https://tophub.today/',
      parser: 'tophub-home',
    },
    {
      id: 'weibo-hot-summary-official',
      label: '微博热搜榜官方页探测',
      url: 'https://s.weibo.com/top/summary',
      parser: 'blocked-probe',
    },
    {
      id: 'douyin-hot-official-probe',
      label: '抖音热榜官方页探测',
      url: 'https://www.douyin.com/hot',
      parser: 'blocked-probe',
    },
    {
      id: 'kuaishou-brilliant-probe',
      label: '快手热榜官方页探测',
      url: 'https://www.kuaishou.com/brilliant',
      parser: 'blocked-probe',
    },
    {
      id: 'xiaohongshu-home-probe',
      label: '小红书站内热点人工入口探测',
      url: 'https://www.xiaohongshu.com/',
      parser: 'xiaohongshu-home',
    },
  ]
}

export async function getMarketDemandPublicHotspotSnapshot(
  options: MarketDemandPublicHotspotSnapshotOptions = {},
): Promise<MarketDemandPublicHotspotSnapshot> {
  const generatedAt = new Date().toISOString()
  const limitPerPlatform = Math.max(1, options.limitPerPlatform ?? DEFAULT_LIMIT_PER_PLATFORM)
  const sources = options.sources ?? getMarketDemandPublicHotspotSourceSpecs()
  const fetchText = options.fetchText ?? fetchUrlText
  const sourceResults: MarketDemandPublicHotspotSourceResult[] = []
  const candidates: MarketDemandPublicHotspotCandidate[] = []

  for (const source of sources) {
    try {
      const response = await fetchText(source.url)
      const blockedReason = blockedOrLoginReason(response.text)
      if (blockedReason) {
        sourceResults.push({
          id: source.id,
          label: source.label,
          url: source.url,
          status: 'blocked',
          httpStatus: response.status,
          candidateCount: 0,
          reason: blockedReason,
        })
        continue
      }

      const parsed =
        source.parser === 'tophub-home'
          ? parseTophubHomeHotspots(response.text, {
              collectedAt: generatedAt,
              limitPerPlatform,
              rankingSource: source.label,
              sourceUrl: source.url,
            })
          : source.parser === 'xiaohongshu-home'
            ? parseXiaohongshuHomeHotspots(response.text, {
                collectedAt: generatedAt,
                limitPerPlatform,
                rankingSource: source.label,
                sourceUrl: source.url,
              })
          : []
      candidates.push(...parsed)
      sourceResults.push({
        id: source.id,
        label: source.label,
        url: source.url,
        status: parsed.length ? 'ok' : 'empty',
        httpStatus: response.status,
        candidateCount: parsed.length,
        reason: parsed.length ? '公开页面正常返回，已提取标题/链接/排名/热度候选。' : '页面可访问，但未提取到稳定候选；保留为人工入口。',
      })
    } catch (error) {
      sourceResults.push({
        id: source.id,
        label: source.label,
        url: source.url,
        status: 'failed',
        httpStatus: 0,
        candidateCount: 0,
        reason: error instanceof Error ? error.message : String(error),
      })
    }
  }

  const deduped = dedupeCandidates(candidates)
  return {
    generatedAt,
    objective: '客户需求报告',
    stance:
      '公开热点快照只用于选题和触点替换；评论及回复仍必须来自操作员授权可见的原平台导出，不能把榜单标题当作客户需求证据。',
    summary: {
      sourceCount: sourceResults.length,
      okSources: countSources(sourceResults, 'ok'),
      blockedSources: countSources(sourceResults, 'blocked'),
      emptySources: countSources(sourceResults, 'empty'),
      failedSources: countSources(sourceResults, 'failed'),
      candidateCount: deduped.length,
      platforms: platformSummary(deduped),
    },
    sources: sourceResults,
    candidates: deduped,
  }
}

export function parseTophubHomeHotspots(
  html: string,
  options: {
    collectedAt: string
    limitPerPlatform?: number
    rankingSource?: string
    sourceUrl?: string
  },
): MarketDemandPublicHotspotCandidate[] {
  const limitPerPlatform = Math.max(1, options.limitPerPlatform ?? DEFAULT_LIMIT_PER_PLATFORM)
  const sourceUrl = options.sourceUrl ?? 'https://tophub.today/'
  const rankingSource = options.rankingSource ?? '今日热榜公开聚合'
  const perPlatform = new Map<MarketPlatform, number>()
  const candidates: MarketDemandPublicHotspotCandidate[] = []
  const cardPattern = /<div\s+class="cc-cd"[^>]*>[\s\S]*?(?=<div\s+class="cc-cd"|\s*<div\s+class="cc-cd-placeholder"|<\/body>|$)/g
  const cards = html.match(cardPattern) ?? []

  for (const card of cards) {
    const label = textFromMatch(card.match(/<div\s+class="cc-cd-lb"[\s\S]*?<span>\s*([\s\S]*?)\s*<\/span>/))
    const subtitle = textFromMatch(card.match(/<span\s+class="cc-cd-sb-st">\s*([\s\S]*?)\s*<\/span>/))
    const rule = TOPHUB_CARD_RULES.find(
      (item) => clean(item.label) === label && subtitle.includes(item.subtitleIncludes),
    )
    if (!rule) continue

    const currentCount = perPlatform.get(rule.platform) ?? 0
    if (currentCount >= limitPerPlatform) continue

    const entryPattern =
      /<a\s+href="([^"]+)"[^>]*\bitemid="[^"]*"[^>]*>[\s\S]*?<span\s+class="s[^"]*">\s*([\s\S]*?)\s*<\/span>[\s\S]*?<span\s+class="t">\s*([\s\S]*?)\s*<\/span>[\s\S]*?<span\s+class="e">\s*([\s\S]*?)\s*<\/span>[\s\S]*?<\/a>/g
    for (const match of card.matchAll(entryPattern)) {
      const nextCount = perPlatform.get(rule.platform) ?? 0
      if (nextCount >= limitPerPlatform) break
      const title = decodeHtml(stripTags(match[3]))
      const url = normalizeCandidateUrl(decodeHtml(match[1]), sourceUrl)
      if (!title || !traceableUrl(url)) continue
      const rank = decodeHtml(stripTags(match[2]))
      const heatScore = decodeHtml(stripTags(match[4]))
      const order = nextCount + 1
      candidates.push({
        id: `${rule.radarSourceId}:${order}:${stableToken(title, url)}`,
        platform: rule.platform,
        platformLabel: PLATFORM_LABELS[rule.platform],
        radarSourceId: rule.radarSourceId,
        radarSourceName: rule.radarSourceName,
        rankingSource,
        sourceUrl,
        rank,
        title,
        url,
        heatScore,
        collectedAt: options.collectedAt,
        evidenceUse: 'seed-only',
        complianceNote: '榜单只作为选题入口；评论和回复必须回到原平台授权导出。',
      })
      perPlatform.set(rule.platform, order)
    }
  }

  return candidates
}

export function parseXiaohongshuHomeHotspots(
  html: string,
  options: {
    collectedAt: string
    limitPerPlatform?: number
    rankingSource?: string
    sourceUrl?: string
  },
): MarketDemandPublicHotspotCandidate[] {
  const limitPerPlatform = Math.max(1, options.limitPerPlatform ?? DEFAULT_LIMIT_PER_PLATFORM)
  const sourceUrl = options.sourceUrl ?? 'https://www.xiaohongshu.com/'
  const rankingSource = options.rankingSource ?? 'Xiaohongshu public home'
  const candidates: MarketDemandPublicHotspotCandidate[] = []
  const seenNotes = new Set<string>()
  const linkPattern = /<a\s+[^>]*href="([^"]*\/explore\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/g

  for (const match of html.matchAll(linkPattern)) {
    if (candidates.length >= limitPerPlatform) break
    const rawUrl = decodeHtml(match[1])
    const url = normalizeCandidateUrl(rawUrl, sourceUrl)
    const noteId = noteIdFromXiaohongshuUrl(url)
    const title = titleFromXiaohongshuAnchor(match[2])
    if (!title || !noteId || seenNotes.has(noteId) || !traceableUrl(url)) continue

    seenNotes.add(noteId)
    const order = candidates.length + 1
    candidates.push({
      id: `xiaohongshu-hot-app:${order}:${stableToken(title, url)}`,
      platform: 'xiaohongshu',
      platformLabel: PLATFORM_LABELS.xiaohongshu,
      radarSourceId: 'xiaohongshu-hot-app',
      radarSourceName: '灏忕孩涔︾珯鍐呯儹鐐?/ 鎼滅储鐑偣',
      rankingSource,
      sourceUrl,
      rank: String(order),
      title,
      url,
      heatScore: 'public-home',
      collectedAt: options.collectedAt,
      evidenceUse: 'seed-only',
      complianceNote: 'Public title only; comments and replies still require authorized export from the original note.',
    })
  }

  return candidates
}

export function renderMarketDemandPublicHotspotSnapshotMarkdown(
  snapshot: MarketDemandPublicHotspotSnapshot,
): string {
  return [
    '# 公开热点雷达快照',
    '',
    `生成时间：${snapshot.generatedAt}`,
    `目标：${snapshot.objective}`,
    '',
    '## 使用边界',
    '',
    snapshot.stance,
    '',
    '## 总览',
    '',
    `- 来源：${snapshot.summary.sourceCount}`,
    `- 可提取来源：${snapshot.summary.okSources}`,
    `- 受限/需登录来源：${snapshot.summary.blockedSources}`,
    `- 空结果来源：${snapshot.summary.emptySources}`,
    `- 失败来源：${snapshot.summary.failedSources}`,
    `- 候选触点：${snapshot.summary.candidateCount}`,
    `- 平台分布：${snapshot.summary.platforms
      .map((item) => `${PLATFORM_LABELS[item.platform] ?? item.platform} ${item.candidates}`)
      .join('；')}`,
    '',
    '## 来源探测',
    '',
    '| 来源 | 状态 | HTTP | 候选 | 说明 | 地址 |',
    '| --- | --- | ---: | ---: | --- | --- |',
    ...snapshot.sources.map((source) =>
      [
        source.label,
        statusLabel(source.status),
        source.httpStatus || '',
        source.candidateCount,
        escapePipe(source.reason),
        source.url,
      ].join(' | '),
    ).map((row) => `| ${row} |`),
    '',
    '## 候选触点',
    '',
    '| 平台 | 排名 | 标题 | 热度 | 榜单来源 | 链接 | 后续动作 |',
    '| --- | ---: | --- | --- | --- | --- | --- |',
    ...snapshot.candidates.map((candidate) =>
      [
        candidate.platformLabel,
        candidate.rank,
        escapePipe(candidate.title),
        escapePipe(candidate.heatScore),
        escapePipe(candidate.rankingSource),
        candidate.url,
        '打开原平台链接，确认可访问正文/作品后导出评论及回复。',
      ].join(' | '),
    ).map((row) => `| ${row} |`),
    '',
  ].join('\n')
}

export function renderMarketDemandPublicHotspotCandidatesCsv(
  candidates: MarketDemandPublicHotspotCandidate[],
): string {
  const headers = [
    'id',
    'platform',
    'platformLabel',
    'radarSourceId',
    'radarSourceName',
    'rankingSource',
    'rank',
    'title',
    'url',
    'heatScore',
    'collectedAt',
    'evidenceUse',
    'complianceNote',
  ]
  return renderCsv(headers, candidates)
}

export function renderMarketDemandPublicHotspotReplacementCsv(
  candidates: MarketDemandPublicHotspotCandidate[],
  rows: MarketDemandTrafficRadarTouchpoint[],
): string {
  const headers = [
    'id',
    'source',
    'platform',
    'platformLabel',
    'taskName',
    'radarSourceName',
    'rankingSource',
    'rank',
    'heatScore',
    'currentTitle',
    'currentUrl',
    'recommendedFileName',
    'dropFilePath',
    'reason',
    'suggestedAction',
    'replacementTitle',
    'replacementUrl',
    'replacementRank',
    'replacementHeatScore',
  ]
  const availableRows = rows.filter((row) => row.suggestedDropFilePath || row.status === 'needs-source-selection')
  const usedRows = new Set<string>()
  const replacements = candidates.flatMap((candidate) => {
    const row = nextRowForCandidate(candidate, availableRows, usedRows)
    if (!row) return []
    usedRows.add(row.slotId)
    const recommendedFileName = recommendedCandidateFileName(candidate)
    const dropFilePath = row.suggestedDropFilePath
      ? path.join(path.dirname(row.suggestedDropFilePath), recommendedFileName)
      : ''
    return [
      {
        id: `matrix-open:${row.slotId}`,
        source: 'public-hotspot-snapshot',
        platform: candidate.platform,
        platformLabel: candidate.platformLabel,
        taskName: candidate.title,
        radarSourceName: row.radarSourceName || candidate.radarSourceName,
        rankingSource: candidate.rankingSource,
        rank: candidate.rank,
        heatScore: candidate.heatScore,
        currentTitle: row.suggestedDropboxTaskName || row.selectedTitle,
        currentUrl: row.selectedUrl,
        recommendedFileName,
        dropFilePath,
        reason: '公开热点候选，仅用于替换矩阵里的待选触点。',
        suggestedAction: '回到原平台确认正文/作品可访问，再用授权工具导出评论及回复。',
        replacementTitle: candidate.title,
        replacementUrl: candidate.url,
        replacementRank: candidate.rank,
        replacementHeatScore: candidate.heatScore,
      },
    ]
  })
  return renderCsv(headers, replacements)
}

export function blockedOrLoginReason(html: string): string {
  const text = clean(stripTags(html))
  if (/Sina Visitor System/i.test(html)) return '微博返回访客系统页面，需要正常浏览器/登录态，未尝试绕过。'
  if (
    /captcha/i.test(html) &&
    /(challenge|verify|verification|security|risk|robot|human)/i.test(html)
  ) {
    return '页面返回验证码或安全验证，未尝试绕过。'
  }
  if (/请完成(?:验证码)?(?:安全)?验证|安全验证|访问过于频繁|人机验证|滑块验证/i.test(text)) {
    return '页面返回验证码或安全验证，未尝试绕过。'
  }
  if (/请先登录|登录后查看|登录后继续|需要登录/i.test(text)) return '页面需要登录或授权查看，保留为人工入口。'
  return ''
}

function nextRowForCandidate(
  candidate: MarketDemandPublicHotspotCandidate,
  rows: MarketDemandTrafficRadarTouchpoint[],
  usedRows: Set<string>,
): MarketDemandTrafficRadarTouchpoint | undefined {
  return (
    rows.find(
      (row) =>
        !usedRows.has(row.slotId) &&
        row.platform === candidate.platform &&
        row.radarSourceId === candidate.radarSourceId,
    ) ??
    rows.find((row) => !usedRows.has(row.slotId) && row.platform === candidate.platform)
  )
}

function recommendedCandidateFileName(candidate: MarketDemandPublicHotspotCandidate): string {
  const rank = clean(candidate.rank) || 'x'
  const title = safeFileToken(candidate.title) || candidate.platform
  return `${candidate.platform}-rank-${rank}-${title}-${stableToken(candidate.title, candidate.url)}.csv`
}

function titleFromXiaohongshuAnchor(anchorHtml: string): string {
  const title = decodeHtml(stripTags(anchorHtml))
  if (!title || title.length < 2) return ''
  if (/^(打开|登录|注册|下载|小红书)$/i.test(title)) return ''
  return title.slice(0, 120)
}

function noteIdFromXiaohongshuUrl(url: string): string {
  try {
    const parsed = new URL(url)
    return parsed.pathname.match(/\/explore\/([^/?#]+)/)?.[1] ?? ''
  } catch {
    return url.match(/\/explore\/([^/?#]+)/)?.[1] ?? ''
  }
}

function safeFileToken(value: string): string {
  const token = value
    .normalize('NFKC')
    .replace(/[^\p{Script=Han}\p{Letter}\p{Number}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
  return token.slice(0, 48)
}

async function fetchUrlText(url: string): Promise<{ status: number; text: string }> {
  const response = await fetch(url, {
    headers: {
      'user-agent': 'Mozilla/5.0 (compatible; WHBMarketDemandRadar/1.0; +local-authorized-analysis)',
      accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    },
  })
  return { status: response.status, text: await response.text() }
}

function platformSummary(
  candidates: MarketDemandPublicHotspotCandidate[],
): Array<{ platform: MarketPlatform; candidates: number }> {
  const counts = new Map<MarketPlatform, number>()
  for (const candidate of candidates) {
    counts.set(candidate.platform, (counts.get(candidate.platform) ?? 0) + 1)
  }
  return [...counts.entries()]
    .map(([platform, count]) => ({ platform, candidates: count }))
    .sort((left, right) => left.platform.localeCompare(right.platform))
}

function dedupeCandidates(
  candidates: MarketDemandPublicHotspotCandidate[],
): MarketDemandPublicHotspotCandidate[] {
  const seen = new Set<string>()
  const output: MarketDemandPublicHotspotCandidate[] = []
  for (const candidate of candidates) {
    const key = [candidate.platform, candidate.url || candidate.title].join('|').toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    output.push(candidate)
  }
  return output
}

function countSources(
  sources: MarketDemandPublicHotspotSourceResult[],
  status: MarketDemandPublicHotspotSourceStatus,
): number {
  return sources.filter((source) => source.status === status).length
}

function renderCsv(headers: string[], rows: Array<Record<string, unknown>>): string {
  return `\uFEFF${[
    headers.join(','),
    ...rows.map((row) => headers.map((header) => csvCell(row[header])).join(',')),
  ].join('\n')}\n`
}

function textFromMatch(match: RegExpMatchArray | null): string {
  return match ? decodeHtml(stripTags(match[1])) : ''
}

function normalizeCandidateUrl(url: string, baseUrl: string): string {
  try {
    return new URL(url, baseUrl).toString()
  } catch {
    return url
  }
}

function traceableUrl(url: string): boolean {
  return /^https?:\/\//i.test(url)
}

function stripTags(value: string): string {
  return value.replace(/<[^>]*>/g, ' ')
}

function decodeHtml(value: string): string {
  return clean(
    value
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>'),
  )
}

function clean(value: unknown): string {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''
}

function stableToken(...values: string[]): string {
  let hash = 0
  for (const char of values.join('|')) {
    hash = (hash * 31 + char.charCodeAt(0)) >>> 0
  }
  return hash.toString(36)
}

function csvCell(value: unknown): string {
  const text = value === undefined || value === null ? '' : String(value)
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

function escapePipe(value: string): string {
  return value.replace(/\|/g, '\\|')
}

function statusLabel(status: MarketDemandPublicHotspotSourceStatus): string {
  if (status === 'ok') return '已提取'
  if (status === 'blocked') return '受限/需登录'
  if (status === 'empty') return '空结果'
  return '失败'
}
