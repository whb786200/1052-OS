import fs from 'node:fs/promises'
import path from 'node:path'

type Args = {
  url: string
  output: string
  passcode: string
}

type QuarkTokenResponse = {
  status?: number
  code?: number
  message?: string
  data?: {
    stoken?: string
    title?: string
    share_type?: number
    url_type?: number
    expired_type?: number
    expired_at?: number
    author?: {
      nick_name?: string
      member_type?: string
    }
  }
}

type QuarkDetailResponse = {
  status?: number
  code?: number
  message?: string
  data?: {
    share?: {
      title?: string
      share_id?: string
      pwd_id?: string
      share_url?: string
      first_fid?: string
      file_num?: number
      size?: number
      expired_at?: number
      first_file?: QuarkFile
      path_info?: string
    }
    list?: QuarkFile[]
  }
  metadata?: Record<string, unknown>
}

type QuarkFile = {
  fid?: string
  file_name?: string
  size?: number
  file_type?: number | string
  category?: number
  format_type?: string
  dir?: boolean
  file?: boolean
  created_at?: number
  updated_at?: number
}

type ProbeResult = {
  shareUrl: string
  pwdId: string
  fetchedAt: string
  token: {
    ok: boolean
    title: string
    stokenPresent: boolean
    stokenLength: number
    requiresPasscode: boolean
    authorNick: string
    authorMemberType: string
  }
  detail: {
    ok: boolean
    title: string
    fileCount: number
    totalSize: number
    expiredAt: string
    pathInfo: string
    files: Array<{
      fidPrefix: string
      fileName: string
      size: number
      sizeLabel: string
      formatType: string
      isDir: boolean
      createdAt: string
      updatedAt: string
    }>
  }
  safety: {
    downloaded: false
    executed: false
    notes: string[]
  }
}

const QUARK_BASE = 'https://drive-h.quark.cn'

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const pwdId = pwdIdFromUrl(args.url)
  if (!pwdId) throw new Error('请提供有效夸克分享链接，例如 https://pan.quark.cn/s/<pwd_id>')

  const token = await fetchToken(pwdId, args.passcode)
  const stoken = token.data?.stoken ?? ''
  if (!stoken) throw new Error(`夸克分享 token 获取失败：${token.message || token.code || 'unknown'}`)
  const detail = await fetchDetail(pwdId, stoken)
  const result = toProbeResult(args.url, pwdId, token, detail)

  if (args.output) {
    const outputPath = path.resolve(args.output)
    await fs.mkdir(path.dirname(outputPath), { recursive: true })
    await fs.writeFile(outputPath, `${JSON.stringify(result, null, 2)}\n`, 'utf-8')
    console.log(JSON.stringify({ output: outputPath, fileCount: result.detail.fileCount }, null, 2))
    return
  }

  console.log(JSON.stringify(result, null, 2))
}

async function fetchToken(pwdId: string, passcode: string): Promise<QuarkTokenResponse> {
  const response = await fetch(`${QUARK_BASE}/1/clouddrive/share/sharepage/token?pr=ucpro&fr=pc&uc_param_str=`, {
    method: 'POST',
    headers: requestHeaders(),
    body: JSON.stringify({ pwd_id: pwdId, passcode }),
  })
  const text = await response.text()
  if (!response.ok) throw new Error(`夸克 token 请求失败：HTTP ${response.status} ${text.slice(0, 200)}`)
  return JSON.parse(text) as QuarkTokenResponse
}

async function fetchDetail(pwdId: string, stoken: string): Promise<QuarkDetailResponse> {
  const params = new URLSearchParams({
    pwd_id: pwdId,
    stoken,
    pdir_fid: '0',
    force: '0',
    _page: '1',
    _size: '100',
    _fetch_banner: '1',
    _fetch_share: '1',
    _fetch_total: '1',
    fetch_sub_file_cnt: '1',
    _sort: 'file_type:asc,file_name:asc',
    ver: '2',
    format: 'png',
    support_visit_limit_private_share: 'true',
    pr: 'ucpro',
    fr: 'pc',
    uc_param_str: '',
  })
  const response = await fetch(`${QUARK_BASE}/1/clouddrive/share/sharepage/detail?${params.toString()}`, {
    headers: requestHeaders(),
  })
  const text = await response.text()
  if (!response.ok) throw new Error(`夸克详情请求失败：HTTP ${response.status} ${text.slice(0, 200)}`)
  return JSON.parse(text) as QuarkDetailResponse
}

function toProbeResult(
  shareUrl: string,
  pwdId: string,
  token: QuarkTokenResponse,
  detail: QuarkDetailResponse,
): ProbeResult {
  const stoken = token.data?.stoken ?? ''
  const share = detail.data?.share
  const files = detail.data?.list ?? []
  return {
    shareUrl,
    pwdId,
    fetchedAt: new Date().toISOString(),
    token: {
      ok: token.code === 0,
      title: token.data?.title ?? '',
      stokenPresent: Boolean(stoken),
      stokenLength: stoken.length,
      requiresPasscode: token.code === 41017 || /password|passcode|提取码/.test(token.message ?? ''),
      authorNick: token.data?.author?.nick_name ?? '',
      authorMemberType: token.data?.author?.member_type ?? '',
    },
    detail: {
      ok: detail.code === 0,
      title: share?.title ?? token.data?.title ?? '',
      fileCount: share?.file_num ?? files.length,
      totalSize: share?.size ?? files.reduce((sum, file) => sum + numeric(file.size), 0),
      expiredAt: formatEpochMs(share?.expired_at ?? token.data?.expired_at),
      pathInfo: share?.path_info ?? '',
      files: files.map((file) => ({
        fidPrefix: String(file.fid ?? '').slice(0, 8),
        fileName: file.file_name ?? '',
        size: numeric(file.size),
        sizeLabel: sizeLabel(numeric(file.size)),
        formatType: file.format_type ?? '',
        isDir: Boolean(file.dir),
        createdAt: formatEpochMs(file.created_at),
        updatedAt: formatEpochMs(file.updated_at),
      })),
    },
    safety: {
      downloaded: false,
      executed: false,
      notes: [
        'This probe only reads share metadata and does not download or execute files.',
        'Executable files must be reviewed in a sandbox before use in the market-demand collection workflow.',
      ],
    },
  }
}

function requestHeaders(): Record<string, string> {
  return {
    accept: 'application/json,text/plain,*/*',
    'content-type': 'application/json',
    origin: 'https://pan.quark.cn',
    referer: 'https://pan.quark.cn/',
    'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126 Safari/537.36',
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
    url: stringFlag(flags, 'url') || stringFlag(flags, 'share-url') || stringFlag(flags, 'shareUrl'),
    output: stringFlag(flags, 'output') || stringFlag(flags, 'out'),
    passcode: stringFlag(flags, 'passcode') || stringFlag(flags, 'code'),
  }
}

function pwdIdFromUrl(url: string): string {
  return url.match(/pan\.quark\.cn\/s\/([A-Za-z0-9_-]+)/)?.[1] ?? ''
}

function stringFlag(flags: Map<string, string | boolean>, key: string): string {
  const value = flags.get(key)
  return typeof value === 'string' ? value.trim() : ''
}

function numeric(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0
}

function sizeLabel(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${bytes} B`
}

function formatEpochMs(value: unknown): string {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return ''
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '' : date.toISOString()
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
