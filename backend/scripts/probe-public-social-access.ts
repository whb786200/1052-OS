import fs from 'node:fs/promises'
import path from 'node:path'

type Args = {
  output: string
  markdownOutput: string
  timeoutMs: number
}

type ProbeResult = {
  id: string
  platform: string
  target: string
  url: string
  method: string
  statusCode?: number
  contentType: string
  accessStatus: string
  evidence: string
  commentEvidenceUsable: boolean
  nextAction: string
}

const DEFAULT_DATE = localDateStamp()
const DESKTOP_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126 Safari/537.36'

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const results: ProbeResult[] = []

  results.push(await probeWeiboSearch(args.timeoutMs))
  results.push(await probeWeiboMobileSearch(args.timeoutMs))
  results.push(await probeXiaohongshuSearch(args.timeoutMs))
  results.push(await probeDouyinHotSearch(args.timeoutMs))
  results.push(await probeKuaishouSearchFeed(args.timeoutMs))
  results.push(await probeKuaishouComment(args.timeoutMs))

  const summary = {
    generatedAt: new Date().toISOString(),
    policy: 'No login bypass, no captcha solving, no visitor-system bypass, no private cookies.',
    usableCommentEvidence: results.filter((item) => item.commentEvidenceUsable).length,
    probes: results,
  }

  const outputPath = path.resolve(args.output)
  await fs.mkdir(path.dirname(outputPath), { recursive: true })
  await fs.writeFile(outputPath, `${JSON.stringify(summary, null, 2)}\n`, 'utf-8')

  if (args.markdownOutput) {
    const markdownPath = path.resolve(args.markdownOutput)
    await fs.mkdir(path.dirname(markdownPath), { recursive: true })
    await fs.writeFile(markdownPath, renderMarkdown(summary), 'utf-8')
  }

  console.log(
    JSON.stringify(
      {
        output: outputPath,
        markdownOutput: args.markdownOutput ? path.resolve(args.markdownOutput) : undefined,
        usableCommentEvidence: summary.usableCommentEvidence,
        probes: results.map((item) => ({
          id: item.id,
          platform: item.platform,
          accessStatus: item.accessStatus,
          commentEvidenceUsable: item.commentEvidenceUsable,
        })),
      },
      null,
      2,
    ),
  )
}

async function probeWeiboSearch(timeoutMs: number): Promise<ProbeResult> {
  const url =
    'https://s.weibo.com/weibo?q=%23%E5%8F%B0%E9%A3%8E%E5%B7%B4%E5%A8%81%E5%8F%88%E7%9D%81%E7%9C%BC%E4%BA%86%23'
  const response = await fetchText(url, timeoutMs, {
    accept: 'text/html,application/xhtml+xml',
  })
  const isVisitor = /Sina Visitor System|visitor\/mini_original/i.test(response.text)
  return {
    id: 'weibo-search-page',
    platform: 'weibo',
    target: 's.weibo.com topic search page',
    url,
    method: 'GET',
    statusCode: response.statusCode,
    contentType: response.contentType,
    accessStatus: isVisitor ? 'blocked: sina visitor system' : 'open: html returned',
    evidence: isVisitor ? 'Response contains Sina Visitor System script.' : snippet(response.text),
    commentEvidenceUsable: false,
    nextAction: isVisitor
      ? 'Use authorized browser/session export or a locally reviewed collector; do not bypass visitor system.'
      : 'Parse candidate post URLs first; comments still require a post-level authorized export.',
  }
}

async function probeWeiboMobileSearch(timeoutMs: number): Promise<ProbeResult> {
  const container = encodeURIComponent('100103type=1&q=#台风巴威又睁眼了#')
  const url = `https://m.weibo.cn/api/container/getIndex?containerid=${container}&page_type=searchall`
  const response = await fetchText(url, timeoutMs, {
    accept: 'application/json,text/html,*/*',
  })
  const isVisitor = /Sina Visitor System|visitor\/mini_original/i.test(response.text)
  const isJson = /application\/json/i.test(response.contentType) && response.text.trim().startsWith('{')
  return {
    id: 'weibo-mobile-search-api',
    platform: 'weibo',
    target: 'm.weibo.cn public search container',
    url,
    method: 'GET',
    statusCode: response.statusCode,
    contentType: response.contentType,
    accessStatus: isJson ? 'open: json returned' : isVisitor ? 'blocked: sina visitor system' : 'not-json',
    evidence: isJson ? snippet(response.text) : isVisitor ? 'Response contains Sina Visitor System script.' : snippet(response.text),
    commentEvidenceUsable: false,
    nextAction: 'Use authorized export for post comments and second-level replies.',
  }
}

async function probeXiaohongshuSearch(timeoutMs: number): Promise<ProbeResult> {
  const url =
    'https://www.xiaohongshu.com/search_result?keyword=%E6%B1%82%E6%8E%A8%E8%8D%90%20%E9%A2%84%E7%AE%97%20%E9%81%BF%E5%9D%91'
  const response = await fetchText(url, timeoutMs, {
    accept: 'text/html,application/xhtml+xml',
  })
  const hasShell = /formula-runtime|window\.__INITIAL_STATE__|search_result|xhs/i.test(response.text)
  return {
    id: 'xiaohongshu-search-page',
    platform: 'xiaohongshu',
    target: 'search result page',
    url,
    method: 'GET',
    statusCode: response.statusCode,
    contentType: response.contentType,
    accessStatus: hasShell ? 'candidate-only: page shell returned' : 'unknown',
    evidence: hasShell
      ? 'HTML page shell is accessible, but no reusable public comment rows are returned by this probe.'
      : snippet(response.text),
    commentEvidenceUsable: false,
    nextAction: 'Use authorized browser collector export for note comments and replies.',
  }
}

async function probeDouyinHotSearch(timeoutMs: number): Promise<ProbeResult> {
  const url = 'https://www.douyin.com/aweme/v1/web/hot/search/list/?device_platform=webapp&aid=6383'
  const response = await fetchText(url, timeoutMs, {
    accept: 'application/json,text/plain,*/*',
  })
  const body = response.text.trim()
  return {
    id: 'douyin-hot-search-api',
    platform: 'douyin',
    target: 'web hot search endpoint',
    url,
    method: 'GET',
    statusCode: response.statusCode,
    contentType: response.contentType,
    accessStatus: body ? 'returned-body' : 'empty-response',
    evidence: body ? snippet(body) : 'HTTP 200 with an empty body in public no-login probe.',
    commentEvidenceUsable: false,
    nextAction: 'Use authorized export for video comments; do not add signature/captcha bypass code.',
  }
}

async function probeKuaishouSearchFeed(timeoutMs: number): Promise<ProbeResult> {
  const pageUrl =
    'https://www.kuaishou.com/search/video?searchKey=%E6%B5%8B%E8%AF%84%20%E9%81%BF%E5%9D%91%20%E6%8E%A8%E8%8D%90'
  const page = await fetchText(pageUrl, timeoutMs, {
    accept: 'text/html,application/xhtml+xml',
  })
  const cookie = page.setCookie.map((item) => item.split(';')[0]).join('; ')
  const response = await fetchText(
    'https://www.kuaishou.com/rest/v/search/feed',
    timeoutMs,
    {
      accept: 'application/json,text/plain,*/*',
      contentType: 'application/json',
      referer: pageUrl,
      origin: 'https://www.kuaishou.com',
      cookie,
      extraHeaders: {
        kpf: 'PC_WEB',
        kpn: 'KUAISHOU_VISION',
        clientid: '3',
      },
    },
    JSON.stringify({ keyword: 'test review recommendation', page: 'search', webPageArea: '', pcursor: '' }),
  )
  const body = parseJson(response.text)
  const result = body && typeof body === 'object' ? String((body as Record<string, unknown>).result ?? '') : ''
  const error = body && typeof body === 'object' ? String((body as Record<string, unknown>).error_msg ?? '') : ''
  return {
    id: 'kuaishou-search-feed-api',
    platform: 'kuaishou',
    target: 'web search feed endpoint',
    url: 'https://www.kuaishou.com/rest/v/search/feed',
    method: 'POST',
    statusCode: response.statusCode,
    contentType: response.contentType,
    accessStatus: result === '1' ? 'open: feed returned' : `not-usable: result=${result || 'unknown'}`,
    evidence: error || snippet(response.text),
    commentEvidenceUsable: false,
    nextAction: 'Use authorized browser export if search feed or video comments trigger anti-crawl controls.',
  }
}

async function probeKuaishouComment(timeoutMs: number): Promise<ProbeResult> {
  const photoId = '3xtgrbz3q9c5fuw'
  const pageUrl = `https://www.kuaishou.com/short-video/${photoId}`
  const page = await fetchText(pageUrl, timeoutMs, {
    accept: 'text/html,application/xhtml+xml',
  })
  const cookie = page.setCookie.map((item) => item.split(';')[0]).join('; ')
  const response = await fetchText(
    'https://www.kuaishou.com/rest/v/photo/comment/list',
    timeoutMs,
    {
      accept: 'application/json,text/plain,*/*',
      contentType: 'application/json',
      referer: pageUrl,
      origin: 'https://www.kuaishou.com',
      cookie,
      extraHeaders: {
        kpf: 'PC_WEB',
        kpn: 'KUAISHOU_VISION',
        clientid: '3',
      },
    },
    JSON.stringify({ photoId, pcursor: '' }),
  )
  const isCaptcha = /captcha|ANTICRAWL|400002/i.test(response.text)
  return {
    id: 'kuaishou-comment-api',
    platform: 'kuaishou',
    target: 'web video comment endpoint',
    url: 'https://www.kuaishou.com/rest/v/photo/comment/list',
    method: 'POST',
    statusCode: response.statusCode,
    contentType: response.contentType,
    accessStatus: isCaptcha ? 'blocked: captcha/anti-crawl' : 'returned-body',
    evidence: isCaptcha ? 'Response contains captcha/ANTICRAWL payload.' : snippet(response.text),
    commentEvidenceUsable: false,
    nextAction: 'Do not solve captcha programmatically; collect via authorized browser export.',
  }
}

async function fetchText(
  url: string,
  timeoutMs: number,
  options: {
    accept?: string
    contentType?: string
    referer?: string
    origin?: string
    cookie?: string
    extraHeaders?: Record<string, string>
  } = {},
  body?: string,
): Promise<{ statusCode: number; contentType: string; text: string; setCookie: string[] }> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const headers: Record<string, string> = {
      'user-agent': DESKTOP_UA,
      accept: options.accept ?? '*/*',
      ...options.extraHeaders,
    }
    if (options.contentType) headers['content-type'] = options.contentType
    if (options.referer) headers.referer = options.referer
    if (options.origin) headers.origin = options.origin
    if (options.cookie) headers.cookie = options.cookie

    const response = await fetch(url, {
      method: body ? 'POST' : 'GET',
      headers,
      body,
      signal: controller.signal,
    })
    return {
      statusCode: response.status,
      contentType: response.headers.get('content-type') ?? '',
      text: await response.text(),
      setCookie: response.headers.getSetCookie ? response.headers.getSetCookie() : [],
    }
  } finally {
    clearTimeout(timer)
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
  const output =
    stringFlag(flags, 'output') ||
    path.resolve('..', 'data', 'market-demand', 'reports', `public-social-access-probe-${DEFAULT_DATE}.json`)
  const markdownOutput =
    stringFlag(flags, 'markdown-output') ||
    stringFlag(flags, 'markdownOutput') ||
    path.resolve('..', 'data', 'market-demand', 'reports', `public-social-access-probe-${DEFAULT_DATE}.md`)
  return {
    output,
    markdownOutput,
    timeoutMs: Number(stringFlag(flags, 'timeout-ms') || stringFlag(flags, 'timeoutMs') || 15000),
  }
}

function renderMarkdown(summary: { generatedAt: string; policy: string; usableCommentEvidence: number; probes: ProbeResult[] }): string {
  const lines = [
    '# Public Social Comment Access Probe',
    '',
    `Generated: ${summary.generatedAt}`,
    '',
    `Policy: ${summary.policy}`,
    '',
    `Usable comment evidence found: ${summary.usableCommentEvidence}`,
    '',
    '| Platform | Probe | Access status | Usable comments | Evidence | Next action |',
    '| --- | --- | --- | ---: | --- | --- |',
    ...summary.probes.map(
      (item) =>
        `| ${escapePipe(item.platform)} | ${escapePipe(item.target)} | ${escapePipe(item.accessStatus)} | ${
          item.commentEvidenceUsable ? 'yes' : 'no'
        } | ${escapePipe(item.evidence)} | ${escapePipe(item.nextAction)} |`,
    ),
    '',
    '## Conclusion',
    '',
    'This probe did not find a no-login public path that returns reusable comments/replies for Weibo, Xiaohongshu, Douyin, or Kuaishou. Use authorized local collectors or manual exports, then import normalized CSV/JSON into the market-demand pipeline.',
    '',
  ]
  return lines.join('\n')
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

function snippet(value: string): string {
  return value.replace(/\s+/g, ' ').trim().slice(0, 160)
}

function escapePipe(value: string): string {
  return value.replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim()
}

function stringFlag(flags: Map<string, string | boolean>, key: string): string {
  const value = flags.get(key)
  return typeof value === 'string' ? value.trim() : ''
}

function localDateStamp(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]))
  return `${values.year}${values.month}${values.day}`
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
