import { createHash } from 'node:crypto'
import {
  addMarketDemandCandidates,
  importMarketDemandObservations,
  promoteMarketDemandCandidates,
} from '../src/modules/market-demand/market-demand.service.js'
import type {
  MarketDemandCandidateInput,
  MarketDemandSource,
} from '../src/modules/market-demand/market-demand.types.js'

type Args = {
  videos: number
  commentsPerVideo: number
  dryRun: boolean
}

type BilibiliPopularResponse = {
  code?: number
  message?: string
  data?: {
    list?: BilibiliVideo[]
  }
}

type BilibiliVideo = {
  aid: number
  bvid: string
  title: string
  desc?: string
  owner?: {
    name?: string
  }
  stat?: {
    view?: number
    reply?: number
    like?: number
    coin?: number
    share?: number
  }
}

type BilibiliReplyResponse = {
  code?: number
  message?: string
  data?: {
    cursor?: {
      next?: number
      is_end?: boolean
    }
    replies?: BilibiliReply[] | null
  }
}

type BilibiliWbiKeys = {
  imgKey: string
  subKey: string
}

type BilibiliReply = {
  rpid: number
  ctime?: number
  like?: number
  member?: {
    uname?: string
  }
  content?: {
    message?: string
  }
  replies?: BilibiliReply[] | null
}

type CommentRow = {
  articleTitle: string
  articleUrl: string
  author: string
  content: string
  replyTo: string
  publishedAt: string
  rankingSource: string
  rank: string
  score: string
}

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126 Safari/537.36'
const BILIBILI_WBI_MIXIN_KEY_ENC_TAB = [
  46, 47, 18, 2, 53, 8, 23, 32, 15, 50, 10, 31, 58, 3, 45, 35,
  27, 43, 5, 49, 33, 9, 42, 19, 29, 28, 14, 39, 12, 38, 41, 13,
  37, 48, 7, 16, 24, 55, 40, 61, 26, 17, 0, 1, 60, 51, 30, 4,
  22, 25, 54, 21, 56, 59, 6, 63, 57, 62, 11, 36, 20, 34, 44, 52,
]
let bilibiliWbiKeysPromise: Promise<BilibiliWbiKeys> | undefined

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const videos = await fetchPopularVideos(args.videos)
  const commentsByAid = new Map<number, CommentRow[]>()
  const wbiKeys = await fetchBilibiliWbiKeys()

  for (let index = 0; index < videos.length; index += 1) {
    const video = videos[index]
    const rows = await fetchVideoCommentRows(video, index + 1, args.commentsPerVideo, wbiKeys)
    commentsByAid.set(video.aid, rows)
  }

  const candidates = videos.map((video, index) => videoToCandidate(video, index + 1))
  const commentCount = [...commentsByAid.values()].reduce((sum, rows) => sum + rows.length, 0)

  if (args.dryRun) {
    console.log(
      JSON.stringify(
        {
          videos: videos.length,
          comments: commentCount,
          sampleVideos: candidates.slice(0, 5),
          sampleComments: [...commentsByAid.values()].flat().slice(0, 8),
          dryRun: true,
        },
        null,
        2,
      ),
    )
    return
  }

  const insertedCandidates = await addMarketDemandCandidates(candidates)
  const promoted = await promoteMarketDemandCandidates({
    ids: insertedCandidates.map((candidate) => candidate.id),
    limit: insertedCandidates.length,
  })

  const imports = []
  for (const source of promoted.sources) {
    const aid = aidFromBilibiliUrl(source.url)
    if (!aid) continue
    const rows = commentsByAid.get(aid) ?? []
    if (!rows.length) continue
    const batch = await importRows(source, rows)
    imports.push(batch)
  }

  console.log(
    JSON.stringify(
      {
        fetchedVideos: videos.length,
        fetchedComments: commentCount,
        insertedCandidates: insertedCandidates.length,
        promotedSources: promoted.promotedCount,
        importedBatches: imports.length,
        importedComments: imports.reduce((sum, batch) => sum + batch.acceptedCount, 0),
        skippedComments: imports.reduce((sum, batch) => sum + batch.skippedCount, 0),
        sources: promoted.sources.map((source) => ({
          id: source.id,
          name: source.name,
          url: source.url,
          rank: source.rank,
          heatScore: source.heatScore,
          totalImported: source.totalImported,
        })),
      },
      null,
      2,
    ),
  )
}

async function fetchPopularVideos(limit: number): Promise<BilibiliVideo[]> {
  const response = await fetch(`https://api.bilibili.com/x/web-interface/popular?ps=${limit}&pn=1`, {
    headers: requestHeaders('https://www.bilibili.com/v/popular/all'),
  })
  if (!response.ok) throw new Error(`B站热门接口请求失败：HTTP ${response.status}`)
  const parsed = (await response.json()) as BilibiliPopularResponse
  if (parsed.code !== 0 || !Array.isArray(parsed.data?.list)) {
    throw new Error(`B站热门接口返回异常：${parsed.message ?? parsed.code ?? 'unknown'}`)
  }
  return parsed.data.list.filter((video) => video.aid && video.bvid && video.title).slice(0, limit)
}

async function fetchVideoCommentRows(
  video: BilibiliVideo,
  rank: number,
  limit: number,
  wbiKeys: BilibiliWbiKeys,
): Promise<CommentRow[]> {
  const response = await fetch(
    bilibiliReplyUrl(video.aid, limit, 0, wbiKeys),
    {
      headers: requestHeaders(videoUrl(video)),
    },
  )
  if (response.status === 412) {
    throw new Error('B站评论接口返回 request was banned，当前 IP/会话触发频控；请稍后重试或降低 videos/comments。')
  }
  if (!response.ok) throw new Error(`B站评论接口请求失败：HTTP ${response.status}`)
  const parsed = (await response.json()) as BilibiliReplyResponse
  if (parsed.code === -412) {
    throw new Error('B站评论接口返回 request was banned，当前 IP/会话触发频控；请稍后重试或降低 videos/comments。')
  }
  if (parsed.code !== 0) throw new Error(`B站评论接口返回异常：${parsed.message ?? parsed.code ?? 'unknown'}`)
  if (!Array.isArray(parsed.data?.replies)) return []

  const rows: CommentRow[] = []
  for (const reply of parsed.data.replies) {
    rows.push(replyToRow(video, reply, rank, ''))
    for (const child of reply.replies ?? []) {
      rows.push(replyToRow(video, child, rank, clean(reply.member?.uname)))
    }
    if (rows.length >= limit) break
  }
  return rows.filter((row) => row.content).slice(0, limit)
}

async function importRows(source: MarketDemandSource, rows: CommentRow[]) {
  return importMarketDemandObservations({
    platform: 'bilibili',
    sourceId: source.id,
    sourceName: source.name,
    fileName: `bilibili-${aidFromBilibiliUrl(source.url)}-comments.json`,
    buffer: Buffer.from(JSON.stringify(rows), 'utf-8'),
  })
}

function videoToCandidate(video: BilibiliVideo, rank: number): MarketDemandCandidateInput {
  return {
    platform: 'bilibili',
    title: video.title,
    url: videoUrl(video),
    snippet: [
      video.owner?.name ? `UP：${video.owner.name}` : '',
      video.desc ? clean(video.desc).slice(0, 120) : '',
      `播放：${video.stat?.view ?? 0}`,
      `评论：${video.stat?.reply ?? 0}`,
      `点赞：${video.stat?.like ?? 0}`,
    ].filter(Boolean).join('；'),
    keyword: 'B站热门',
    engine: 'bilibili-popular-api',
    rankingSource: 'B站热门',
    rank: String(rank),
    heatScore: String(video.stat?.view ?? video.stat?.reply ?? 0),
    publishedAt: new Date().toISOString().slice(0, 10),
  }
}

function replyToRow(video: BilibiliVideo, reply: BilibiliReply, rank: number, replyTo: string): CommentRow {
  return {
    articleTitle: video.title,
    articleUrl: videoUrl(video),
    author: clean(reply.member?.uname),
    content: clean(reply.content?.message),
    replyTo,
    publishedAt: formatUnixDate(reply.ctime),
    rankingSource: 'B站热门',
    rank: String(rank),
    score: String(video.stat?.view ?? ''),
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
    videos: clampNumber(flags.get('videos'), 5, 1, 20),
    commentsPerVideo: clampNumber(flags.get('comments'), 12, 1, 50),
    dryRun: flags.has('dry-run') || flags.has('dryRun'),
  }
}

function clampNumber(value: unknown, fallback: number, min: number, max: number): number {
  const parsed = typeof value === 'string' ? Number(value) : NaN
  if (!Number.isFinite(parsed)) return fallback
  return Math.max(min, Math.min(max, Math.floor(parsed)))
}

function requestHeaders(referer: string): HeadersInit {
  return {
    'user-agent': USER_AGENT,
    accept: 'application/json,text/plain,*/*',
    'accept-language': 'zh-CN,zh;q=0.9,en;q=0.8',
    referer,
  }
}

function fetchBilibiliWbiKeys(): Promise<BilibiliWbiKeys> {
  bilibiliWbiKeysPromise ??= fetchBilibiliWbiKeysUncached()
  return bilibiliWbiKeysPromise
}

async function fetchBilibiliWbiKeysUncached(): Promise<BilibiliWbiKeys> {
  const response = await fetch('https://api.bilibili.com/x/web-interface/nav', {
    headers: requestHeaders('https://www.bilibili.com/'),
  })
  if (!response.ok) throw new Error(`B站 WBI key 请求失败：HTTP ${response.status}`)
  const parsed = await response.json() as {
    data?: {
      wbi_img?: {
        img_url?: string
        sub_url?: string
      }
    }
  }
  const imgKey = keyFromBilibiliImageUrl(parsed.data?.wbi_img?.img_url)
  const subKey = keyFromBilibiliImageUrl(parsed.data?.wbi_img?.sub_url)
  if (!imgKey || !subKey) throw new Error('B站 WBI key 返回结构异常')
  return { imgKey, subKey }
}

function bilibiliReplyUrl(
  aid: number,
  pageSize: number,
  nextCursor: number,
  keys: BilibiliWbiKeys,
): string {
  const query = signBilibiliWbiParams(
    {
      oid: aid,
      type: 1,
      mode: 3,
      ps: pageSize,
      next: nextCursor,
    },
    keys,
  )
  return `https://api.bilibili.com/x/v2/reply/wbi/main?${query}`
}

function signBilibiliWbiParams(
  params: Record<string, string | number>,
  keys: BilibiliWbiKeys,
): string {
  const mixinKey = BILIBILI_WBI_MIXIN_KEY_ENC_TAB
    .map((index) => `${keys.imgKey}${keys.subKey}`[index])
    .join('')
    .slice(0, 32)
  const signedParams: Record<string, string | number> = {
    ...params,
    wts: Math.round(Date.now() / 1000),
  }
  const query = Object.keys(signedParams)
    .sort()
    .map((key) => {
      const value = String(signedParams[key]).replace(/[!'()*]/g, '')
      return `${encodeURIComponent(key)}=${encodeURIComponent(value)}`
    })
    .join('&')
  const wRid = createHash('md5').update(`${query}${mixinKey}`).digest('hex')
  return `${query}&w_rid=${wRid}`
}

function keyFromBilibiliImageUrl(value: unknown): string {
  if (typeof value !== 'string') return ''
  const fileName = value.split('/').pop() ?? ''
  return fileName.split('.')[0] ?? ''
}

function videoUrl(video: BilibiliVideo): string {
  return `https://www.bilibili.com/video/${video.bvid}?aid=${video.aid}`
}

function aidFromBilibiliUrl(url: string): number | undefined {
  const parsed = new URL(url)
  const aid = Number(parsed.searchParams.get('aid'))
  return Number.isFinite(aid) ? aid : undefined
}

function formatUnixDate(value: unknown): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return ''
  const date = new Date(value * 1000)
  return Number.isNaN(date.getTime()) ? '' : date.toISOString()
}

function clean(value: unknown): string {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
