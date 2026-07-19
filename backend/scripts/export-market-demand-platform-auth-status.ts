import fs from 'node:fs/promises'
import * as http from 'node:http'
import path from 'node:path'
import { config } from '../src/config.js'

type PlatformAuthStatus = 'cdp-unavailable' | 'cookie-hint-present' | 'no-cookie-hint'

type CdpProbe = {
  port: number
  accessible: boolean
  browser: string
  webSocketDebuggerUrl: string
  error: string
}

type PlatformAuthCheck = {
  platform: string
  label: string
  cookieDomains: string[]
  cookieNames: string[]
  loginUrl: string
}

type PlatformAuthResult = {
  platform: string
  label: string
  status: PlatformAuthStatus
  matchedCookieNames: string[]
  matchedCookieCount: number
  loginUrl: string
  nextAction: string
}

type AuthReport = {
  generatedAt: string
  cdp: CdpProbe
  summary: {
    platforms: number
    cookieHintPresent: number
    noCookieHint: number
    cdpUnavailable: boolean
  }
  platforms: PlatformAuthResult[]
}

type Args = {
  output: string
  markdownOutput: string
}

type CdpCookie = {
  name?: unknown
  domain?: unknown
}

const DATE = localDateStamp()
const REPORT_BASE = path.join(config.dataDir, 'market-demand', 'reports', `market-demand-platform-auth-status-${DATE}`)

const PLATFORM_CHECKS: PlatformAuthCheck[] = [
  {
    platform: 'weibo',
    label: 'Weibo',
    cookieDomains: ['weibo.com', 'weibo.cn'],
    cookieNames: ['SSOLoginState', 'SUB', 'SUBP', 'WBPSESS'],
    loginUrl: 'https://passport.weibo.com/sso/signin, https://www.weibo.com, https://m.weibo.cn',
  },
  {
    platform: 'xiaohongshu',
    label: 'Xiaohongshu',
    cookieDomains: ['xiaohongshu.com'],
    cookieNames: ['web_session'],
    loginUrl: 'https://www.xiaohongshu.com/explore',
  },
  {
    platform: 'douyin',
    label: 'Douyin',
    cookieDomains: ['douyin.com'],
    cookieNames: ['LOGIN_STATUS', 'sessionid', 'sid_guard'],
    loginUrl: 'https://www.douyin.com',
  },
  {
    platform: 'kuaishou',
    label: 'Kuaishou',
    cookieDomains: ['kuaishou.com'],
    cookieNames: ['passToken', 'kuaishou.server.web_st'],
    loginUrl: 'https://www.kuaishou.com',
  },
]

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const report = await buildReport()
  await writeText(args.output, `${JSON.stringify(report, null, 2)}\n`)
  await writeText(args.markdownOutput, renderMarkdown(report))
  console.log(
    JSON.stringify(
      {
        output: path.resolve(args.output),
        markdownOutput: path.resolve(args.markdownOutput),
        cdp: {
          port: report.cdp.port,
          accessible: report.cdp.accessible,
          browser: report.cdp.browser,
          error: report.cdp.error,
        },
        cookieHintPresent: report.summary.cookieHintPresent,
        noCookieHint: report.summary.noCookieHint,
      },
      null,
      2,
    ),
  )
}

async function buildReport(): Promise<AuthReport> {
  const cdp = await probeCdp(9222)
  const cookies = cdp.accessible && cdp.webSocketDebuggerUrl ? await getCookies(cdp.webSocketDebuggerUrl).catch(() => []) : []
  const platforms = PLATFORM_CHECKS.map((check) => platformResult(check, cdp, cookies))
  return {
    generatedAt: new Date().toISOString(),
    cdp,
    summary: {
      platforms: platforms.length,
      cookieHintPresent: platforms.filter((platform) => platform.status === 'cookie-hint-present').length,
      noCookieHint: platforms.filter((platform) => platform.status === 'no-cookie-hint').length,
      cdpUnavailable: !cdp.accessible,
    },
    platforms,
  }
}

function platformResult(check: PlatformAuthCheck, cdp: CdpProbe, cookies: CdpCookie[]): PlatformAuthResult {
  if (!cdp.accessible) {
    return {
      platform: check.platform,
      label: check.label,
      status: 'cdp-unavailable',
      matchedCookieNames: [],
      matchedCookieCount: 0,
      loginUrl: check.loginUrl,
      nextAction: 'Open tools\\market-demand-open-cdp-browser.cmd, then complete normal platform login.',
    }
  }
  const matchedCookieNames = [
    ...new Set(
      cookies
        .filter((cookie) => {
          const name = typeof cookie.name === 'string' ? cookie.name : ''
          const domain = typeof cookie.domain === 'string' ? cookie.domain : ''
          return check.cookieNames.includes(name) && check.cookieDomains.some((expectedDomain) => domain.includes(expectedDomain))
        })
        .map((cookie) => String(cookie.name)),
    ),
  ].sort()
  const status: PlatformAuthStatus = matchedCookieNames.length ? 'cookie-hint-present' : 'no-cookie-hint'
  return {
    platform: check.platform,
    label: check.label,
    status,
    matchedCookieNames,
    matchedCookieCount: matchedCookieNames.length,
    loginUrl: check.loginUrl,
    nextAction:
      status === 'cookie-hint-present'
        ? 'Cookie names are present but not proof of valid authorization. Run the seed; if it fails, complete official QR/app login.'
        : `Open ${check.loginUrl} in the CDP browser and complete normal platform login before running this seed.`,
  }
}

async function getCookies(webSocketDebuggerUrl: string): Promise<CdpCookie[]> {
  const WebSocketCtor = getWebSocketCtor()
  return new Promise((resolve, reject) => {
    const socket = new WebSocketCtor(webSocketDebuggerUrl)
    const timer = setTimeout(() => {
      try {
        socket.close()
      } catch {
        // Ignore close failures while reporting timeout.
      }
      reject(new Error('CDP cookie request timed out'))
    }, 5000)

    socket.addEventListener('open', () => {
      socket.send(JSON.stringify({ id: 1, method: 'Storage.getCookies' }))
    })
    socket.addEventListener('message', (event: { data: unknown }) => {
      clearTimeout(timer)
      try {
        const parsed = JSON.parse(String(event.data)) as { result?: { cookies?: CdpCookie[] }; error?: { message?: string } }
        if (parsed.error) reject(new Error(parsed.error.message || 'CDP cookie request failed'))
        else resolve(parsed.result?.cookies ?? [])
      } catch (error) {
        reject(error)
      } finally {
        socket.close()
      }
    })
    socket.addEventListener('error', () => {
      clearTimeout(timer)
      reject(new Error('CDP WebSocket connection failed'))
    })
  })
}

function getWebSocketCtor(): any {
  const globalWebSocket = (globalThis as typeof globalThis & { WebSocket?: unknown }).WebSocket
  if (typeof globalWebSocket === 'function') return globalWebSocket
  throw new Error('This Node.js runtime does not provide WebSocket. Use Node 22+ for CDP auth probing.')
}

async function probeCdp(port: number): Promise<CdpProbe> {
  return new Promise((resolve) => {
    const request = http.get(
      {
        hostname: '127.0.0.1',
        port,
        path: '/json/version',
        timeout: 2000,
      },
      (response) => {
        let body = ''
        response.setEncoding('utf8')
        response.on('data', (chunk: string) => {
          if (body.length < 8192) body += chunk
        })
        response.on('end', () => {
          if (!response.statusCode || response.statusCode < 200 || response.statusCode >= 300) {
            resolve({ port, accessible: false, browser: '', webSocketDebuggerUrl: '', error: `HTTP ${response.statusCode ?? 'unknown'}` })
            return
          }
          try {
            const parsed = JSON.parse(body) as { Browser?: unknown; webSocketDebuggerUrl?: unknown }
            resolve({
              port,
              accessible: true,
              browser: typeof parsed.Browser === 'string' ? parsed.Browser : '',
              webSocketDebuggerUrl: typeof parsed.webSocketDebuggerUrl === 'string' ? parsed.webSocketDebuggerUrl : '',
              error: '',
            })
          } catch (error) {
            resolve({
              port,
              accessible: false,
              browser: '',
              webSocketDebuggerUrl: '',
              error: error instanceof Error ? `invalid JSON: ${error.message}` : 'invalid JSON response',
            })
          }
        })
      },
    )
    request.on('timeout', () => request.destroy(new Error('timeout')))
    request.on('error', (error) => {
      resolve({ port, accessible: false, browser: '', webSocketDebuggerUrl: '', error: error.message })
    })
  })
}

function renderMarkdown(report: AuthReport): string {
  return [
    '# Market Demand Platform Auth Status',
    '',
    `Generated: ${report.generatedAt}`,
    `CDP: port=${report.cdp.port}, accessible=${report.cdp.accessible}, browser=${report.cdp.browser || 'unknown'}, error=${report.cdp.error || 'none'}`,
    '',
    'Only cookie names are reported. Cookie values are not stored.',
    '',
    '| platform | status | matched cookie names | login URL | next action |',
    '| --- | --- | --- | --- | --- |',
    ...report.platforms.map((platform) =>
      [
        platform.label,
        platform.status,
        platform.matchedCookieNames.join(', ') || '-',
        platform.loginUrl,
        platform.nextAction,
      ]
        .map(escapeMarkdownCell)
        .join(' | '),
    ).map((line) => `| ${line} |`),
    '',
  ].join('\n')
}

function parseArgs(argv: string[]): Args {
  const flags = new Map<string, string>()
  for (let index = 0; index < argv.length; index += 1) {
    const item = argv[index]
    if (item === '--output' || item === '--json-output') flags.set('output', argv[++index] ?? '')
    else if (item === '--markdown-output' || item === '--md-output') flags.set('markdownOutput', argv[++index] ?? '')
  }
  return {
    output: flags.get('output') || `${REPORT_BASE}.json`,
    markdownOutput: flags.get('markdownOutput') || `${REPORT_BASE}.md`,
  }
}

async function writeText(filePath: string, text: string) {
  const absolute = path.resolve(filePath)
  await fs.mkdir(path.dirname(absolute), { recursive: true })
  await fs.writeFile(absolute, text, 'utf-8')
}

function escapeMarkdownCell(value: unknown): string {
  return String(value ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ')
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

void main().catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
})
