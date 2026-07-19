import path from 'node:path'
import unzipper from 'unzipper'
import type { MarketPlatform } from './market-demand.types.js'

export type CollectorNormalizeOptions = {
  platform: MarketPlatform
  sourceName?: string
  sourceUrl?: string
  rankingSource?: string
  rank?: string
  heatScore?: string
}

export type NormalizedCollectorRow = {
  platform: MarketPlatform
  sourceName: string
  rankingSource: string
  rank: string
  heatScore: string
  publishedAt: string
  articleTitle: string
  articleUrl: string
  author: string
  content: string
  replyTo: string
}

export type CollectorNormalizeResult = {
  rawRows: number
  normalizedRows: number
  skippedRows: number
  rows: NormalizedCollectorRow[]
  sample: NormalizedCollectorRow[]
}

export function collectorContentWarnings(rows: NormalizedCollectorRow[]): string[] {
  const templateInstructionRows = rows.filter((row) => looksLikeTemplateInstruction(row.content)).length
  const placeholderRows = rows.filter((row) => looksLikePlaceholderContent(row.content)).length
  const collectorErrorRows = rows.filter((row) => looksLikeCollectorErrorContent(row.content)).length
  const unreadableRows = rows.filter((row) => looksLikeUnreadableContent(row.content)).length
  const warnings: string[] = []
  if (templateInstructionRows > 0) {
    warnings.push(`blocking: template instruction copied into content (${templateInstructionRows} rows)`)
  }
  if (placeholderRows > 0) {
    warnings.push(`blocking: placeholder/test content detected (${placeholderRows} rows)`)
  }
  if (collectorErrorRows > 0) {
    warnings.push(`blocking: collector error/login/captcha content detected (${collectorErrorRows} rows)`)
  }
  if (unreadableRows > 0) {
    warnings.push(`blocking: unreadable/mojibake content detected (${unreadableRows} rows)`)
  }
  return warnings
}

export function hasBlockingCollectorContentWarning(warnings: string[]): boolean {
  return warnings.some((warning) => warning.startsWith('blocking:'))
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

const OUTPUT_HEADERS: Array<keyof NormalizedCollectorRow> = [
  'platform',
  'sourceName',
  'rankingSource',
  'rank',
  'heatScore',
  'publishedAt',
  'articleTitle',
  'articleUrl',
  'author',
  'content',
  'replyTo',
]

export async function normalizeCollectorExport(
  fileName: string,
  buffer: Buffer,
  options: CollectorNormalizeOptions,
): Promise<CollectorNormalizeResult> {
  const rawRows = await parseCollectorRowsAsync(fileName, buffer)
  const rows = rawRows.map((row) => normalizeCollectorRow(row, options)).filter((row) => row.content)
  return {
    rawRows: rawRows.length,
    normalizedRows: rows.length,
    skippedRows: rawRows.length - rows.length,
    rows,
    sample: rows.slice(0, 5),
  }
}

export function parseCollectorExportRows(fileName: string, buffer: Buffer): Record<string, string>[] {
  return parseCollectorRows(fileName, buffer)
}

export async function parseCollectorExportRowsAsync(fileName: string, buffer: Buffer): Promise<Record<string, string>[]> {
  return parseCollectorRowsAsync(fileName, buffer)
}

export function renderNormalizedCollectorCsv(rows: NormalizedCollectorRow[]): string {
  return [OUTPUT_HEADERS.join(','), ...rows.map((row) => OUTPUT_HEADERS.map((header) => csvCell(row[header])).join(','))].join('\n') + '\n'
}

function parseCollectorRows(fileName: string, buffer: Buffer): Record<string, string>[] {
  const ext = path.extname(fileName).toLowerCase()
  if (ext === '.xlsx') throw new Error('XLSX 文件需要使用异步解析入口')
  if (ext === '.xls') throw new Error('暂不支持旧版 XLS 二进制格式，请另存为 XLSX 或 CSV 后上传')
  const text = decodeBufferText(buffer).replace(/^\uFEFF/, '')
  if (ext === '.json') return parseJsonRows(text)
  if (ext === '.jsonl' || ext === '.ndjson') return parseJsonLines(text)
  return parseDelimitedRows(text, ext === '.tsv' ? '\t' : detectDelimiter(text))
}

async function parseCollectorRowsAsync(fileName: string, buffer: Buffer): Promise<Record<string, string>[]> {
  const ext = path.extname(fileName).toLowerCase()
  if (ext === '.xlsx') return parseXlsxRows(buffer)
  return parseCollectorRows(fileName, buffer)
}

function normalizeCollectorRow(row: Record<string, string>, options: CollectorNormalizeOptions): NormalizedCollectorRow {
  const platform = parsePlatform(firstValue(row, ['platform', 'platformName', 'platform_name', '平台', '平台名称'])) ?? options.platform
  const articleUrl =
    firstValue(row, [
      'articleUrl',
      'article_url',
      'postUrl',
      'post_url',
      'noteUrl',
      'note_url',
      'note_url_h5',
      'sourceUrl',
      'source_url',
      'originalUrl',
      'original_url',
      'pageUrl',
      'page_url',
      'webUrl',
      'web_url',
      'currentUrl',
      'current_url',
      'shareUrl',
      'share_url',
      'contentUrl',
      'content_url',
      'awemeUrl',
      'aweme_url',
      'videoUrl',
      'video_url',
      'displayUrl',
      'display_url',
      'shortUrl',
      'short_url',
      'urlM',
      'url_m',
      'url',
      'link',
      'href',
      '原文链接',
      '作品链接',
      '详情页链接',
      '微博链接',
      '页面网址',
      '网页网址',
      '当前网址',
      '当前页面网址',
      '采集网址',
      '文章链接',
      '帖子链接',
      '笔记链接',
      '视频链接',
    ]) || buildPlatformUrl(platform, row)

  return {
    platform,
    sourceName:
      firstValue(row, [
        'sourceName',
        'source_name',
        'source',
        'sourceKeyword',
        'source_keyword',
        'keyword',
        'searchKeyword',
        'search_keyword',
        'query',
        '搜索词',
        '关键词',
        '采集关键词',
        '来源',
        '来源名称',
      ]) || clean(options.sourceName),
    rankingSource:
      firstValue(row, [
        'rankingSource',
        'ranking_source',
        'hotSource',
        'hot_source',
        'sourceKeyword',
        'source_keyword',
        'keyword',
        'searchKeyword',
        'search_keyword',
        'query',
        'topic',
        '热榜来源',
        '榜单来源',
        '话题',
      ]) || clean(options.rankingSource),
    rank: firstValue(row, ['rank', 'rankingRank', 'ranking_rank', 'position', 'order', 'index', '序号', '榜单排名', '排名']) || clean(options.rank),
    heatScore:
      firstValue(row, [
        'heatScore',
        'heat_score',
        'score',
        'likedCount',
        'liked_count',
        'likes',
        'like_count',
        'commentLikeCount',
        'comment_like_count',
        'comment_count',
        'commentsCount',
        'comments_count',
        'subCommentCount',
        'sub_comment_count',
        'sub_comments_count',
        'share_count',
        'reposts_count',
        'attitudes_count',
        'video_play_count',
        'viewd_count',
        '热度',
        '点赞数',
        '评论点赞数',
        '评论数',
        '回复数',
        '播放量',
        '转发数',
        '收藏数',
      ]) || clean(options.heatScore),
    publishedAt: normalizeTime(firstValue(row, [
      'publishedAt',
      'published_at',
      'createdAt',
      'created_at',
      'createdTime',
      'created_time',
      'createTime',
      'create_time',
      'commentTime',
      'comment_time',
      'commentDateTime',
      'comment_date_time',
      'createDateTime',
      'create_date_time',
      'lastModifyTs',
      'last_modify_ts',
      'lastModifyTime',
      'last_modify_time',
      'publishTime',
      'publish_time',
      'time',
      'timestamp',
      'date',
      '采集时间',
      '评论时间',
      '回复时间',
      '发布时间',
      '创建时间',
      '时间',
    ])),
    articleTitle: firstValue(row, [
      'articleTitle',
      'article_title',
      'postTitle',
      'post_title',
      'noteTitle',
      'note_title',
      'videoTitle',
      'video_title',
      'awemeDesc',
      'aweme_desc',
      'sourceKeyword',
      'source_keyword',
      'keyword',
      'desc',
      'description',
      'title',
      '页面标题',
      '文章标题',
      '作品标题',
      '标题',
      '帖子标题',
      '笔记标题',
      '视频标题',
    ]),
    articleUrl: articleUrl || clean(options.sourceUrl),
    author: firstValue(row, [
      'author',
      'authorName',
      'author_name',
      'nickname',
      'nickName',
      'nick_name',
      'userName',
      'user_name',
      'userNickname',
      'user_nickname',
      'screenName',
      'screen_name',
      'user.screen_name',
      'user.nickname',
      'name',
      '用户',
      '用户名',
      '用户昵称',
      '昵称',
      '评论用户',
      '评论人',
      '作者',
      '博主',
      '发布者',
    ]),
    content: stripHtml(firstValue(row, [
      'content',
      'contentText',
      'content_text',
      'commentContent',
      'comment_content',
      'commentText',
      'comment_text',
      'replyContent',
      'reply_content',
      'replyText',
      'reply_text',
      'text',
      'textRaw',
      'text_raw',
      'rawText',
      'raw_text',
      'fullText',
      'full_text',
      'message',
      'body',
      '评论',
      '评论内容',
      '评论文本',
      '回复',
      '回复内容',
      '回复文本',
      '文本',
      '文本内容',
      '内容',
      '正文',
    ])),
    replyTo: normalizeReplyTo(
      firstValue(row, [
        'replyTo',
        'reply_to',
        'replyUser',
        'reply_user',
        'replyUserName',
        'reply_user_name',
        'parentUser',
        'parent_user',
        'parentCommentId',
        'parent_comment_id',
        'rootCommentId',
        'root_comment_id',
        'parentId',
        'parent_id',
        'rootId',
        'root_id',
        'targetCommentId',
        'target_comment_id',
        'parent',
        '回复对象',
        '回复给',
        '回复用户名',
        '被回复人',
        '被回复用户',
        '父评论',
        '父评论ID',
        '父级评论',
        '上级评论',
        '根评论',
        '根评论ID',
      ]),
      row,
    ),
  }
}

function buildPlatformUrl(platform: MarketPlatform, row: Record<string, string>): string {
  const noteId = firstValue(row, ['noteId', 'note_id'])
  if (platform === 'xiaohongshu' && noteId) {
    const xsecToken = firstValue(row, ['xsecToken', 'xsec_token'])
    const query = xsecToken ? `?xsec_token=${encodeURIComponent(xsecToken)}` : ''
    return `https://www.xiaohongshu.com/explore/${noteId}${query}`
  }
  const awemeId = firstValue(row, ['awemeId', 'aweme_id', 'videoId', 'video_id'])
  if (platform === 'douyin' && awemeId) return `https://www.douyin.com/video/${awemeId}`
  const photoId = firstValue(row, ['photoId', 'photo_id', 'videoId', 'video_id'])
  if (platform === 'kuaishou' && photoId) return `https://www.kuaishou.com/short-video/${photoId}`
  const mid = firstValue(row, ['mid', 'mblogid', 'mblogId', 'weiboId', 'weibo_id', 'noteId', 'note_id'])
  const userId = firstValue(row, ['userId', 'user_id', 'uid'])
  if (platform === 'weibo' && mid && userId) return `https://weibo.com/${userId}/${mid}`
  if (platform === 'weibo' && mid) return `https://weibo.com/detail/${mid}`
  return ''
}

function parseJsonRows(text: string): Record<string, string>[] {
  const parsed = JSON.parse(text) as unknown
  const rows = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === 'object'
      ? rowsFromJsonObject(parsed as Record<string, unknown>)
      : []
  if (!Array.isArray(rows)) return []
  return rows
    .filter((row): row is Record<string, unknown> => Boolean(row) && typeof row === 'object')
    .map((row) => mapObjectToStrings(row))
}

function rowsFromJsonObject(parsed: Record<string, unknown>): unknown[] {
  const recordArray = findRecordArray(parsed)
  if (recordArray) return recordArray
  const objectValues = Object.values(parsed).filter(
    (value): value is Record<string, unknown> => Boolean(value) && typeof value === 'object' && !Array.isArray(value),
  )
  return objectValues.length ? objectValues : []
}

function findRecordArray(value: unknown, depth = 0): unknown[] | null {
  if (depth > 5 || !value) return null
  if (Array.isArray(value)) {
    if (value.some(looksLikeCollectorRecord)) return value
    for (const item of value) {
      const nested = findRecordArray(item, depth + 1)
      if (nested) return nested
    }
    return null
  }
  if (typeof value !== 'object') return null
  const entries = Object.entries(value as Record<string, unknown>)
  const preferredKeys = [
    'comments',
    'comment_list',
    'commentList',
    'sub_comments',
    'subCommentList',
    'items',
    'list',
    'records',
    'rows',
    'data',
  ]
  for (const key of preferredKeys) {
    const found = entries.find(([entryKey]) => normalizeKey(entryKey) === normalizeKey(key))
    if (!found) continue
    const nested = findRecordArray(found[1], depth + 1)
    if (nested) return nested
  }
  for (const [, child] of entries) {
    const nested = findRecordArray(child, depth + 1)
    if (nested) return nested
  }
  return null
}

function looksLikeCollectorRecord(value: unknown): boolean {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const keys = Object.keys(value as Record<string, unknown>).map(normalizeKey)
  return [
    'content',
    'commentcontent',
    'commenttext',
    'commentid',
    'commentidstr',
    'noteid',
    'awemeid',
    'videoid',
    'parentcommentid',
    'sourcekeyword',
  ].some((key) => keys.includes(key))
}

function parseJsonLines(text: string): Record<string, string>[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => mapObjectToStrings(JSON.parse(line) as Record<string, unknown>))
}

function parseDelimitedRows(text: string, delimiter: string): Record<string, string>[] {
  const records = parseCsvLike(text, delimiter)
  if (records.length < 2) return []
  const headers = records[0].map((header, index) => clean(header) || `column_${index + 1}`)
  return records.slice(1).map((cells) => {
    const row: Record<string, string> = {}
    headers.forEach((header, index) => {
      row[header] = clean(cells[index] ?? '')
    })
    return row
  })
}

async function parseXlsxRows(buffer: Buffer): Promise<Record<string, string>[]> {
  const directory = await unzipper.Open.buffer(buffer)
  const readEntry = async (entryPath: string) => {
    const normalizedPath = normalizeZipPath(entryPath)
    const entry = directory.files.find((item) => normalizeZipPath(item.path) === normalizedPath)
    return entry ? (await entry.buffer()).toString('utf8') : ''
  }
  const sharedStrings = parseXlsxSharedStrings(await readEntry('xl/sharedStrings.xml'))
  const sheetPath = (await findFirstXlsxWorksheetPath(readEntry)) ?? 'xl/worksheets/sheet1.xml'
  const sheetXml = await readEntry(sheetPath)
  if (!sheetXml) throw new Error('XLSX 中没有可读取的工作表')

  const grid = parseXlsxWorksheetGrid(sheetXml, sharedStrings)
  const rows = [...grid.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([, values]) => values.map((value) => clean(value)))
    .filter((values) => values.some(Boolean))
  if (rows.length < 2) return []

  const headers = rows[0].map((header, index) => clean(header) || `column_${index + 1}`)
  return rows.slice(1).map((cells) => {
    const row: Record<string, string> = {}
    headers.forEach((header, index) => {
      row[header] = clean(cells[index] ?? '')
    })
    return row
  })
}

async function findFirstXlsxWorksheetPath(readEntry: (entryPath: string) => Promise<string>) {
  const workbookXml = await readEntry('xl/workbook.xml')
  const relsXml = await readEntry('xl/_rels/workbook.xml.rels')
  const sheetMatch = workbookXml.match(/<sheet\b[^>]*r:id="([^"]+)"/)
  if (!sheetMatch) return null

  const relRegex = /<Relationship\b[^>]*Id="([^"]+)"[^>]*Target="([^"]+)"/g
  let match: RegExpExecArray | null
  while ((match = relRegex.exec(relsXml))) {
    if (match[1] === sheetMatch[1]) {
      const target = match[2].replace(/^\/+/, '')
      return target.startsWith('xl/') ? target : `xl/${target}`
    }
  }
  return null
}

function parseXlsxSharedStrings(xml: string) {
  const strings: string[] = []
  const siRegex = /<si\b[\s\S]*?<\/si>/g
  const tRegex = /<t\b[^>]*>([\s\S]*?)<\/t>/g
  let siMatch: RegExpExecArray | null
  while ((siMatch = siRegex.exec(xml))) {
    const parts: string[] = []
    let tMatch: RegExpExecArray | null
    while ((tMatch = tRegex.exec(siMatch[0]))) parts.push(decodeXmlText(tMatch[1]))
    strings.push(parts.join(''))
  }
  return strings
}

function parseXlsxWorksheetGrid(xml: string, sharedStrings: string[]) {
  const grid = new Map<number, string[]>()
  const rowRegex = /<row\b[^>]*r="(\d+)"[^>]*>([\s\S]*?)<\/row>/g
  let rowMatch: RegExpExecArray | null
  while ((rowMatch = rowRegex.exec(xml))) {
    const rowNumber = Number(rowMatch[1])
    const values: string[] = []
    const cellRegex = /<c\b([^>]*)>([\s\S]*?)<\/c>/g
    let cellMatch: RegExpExecArray | null
    while ((cellMatch = cellRegex.exec(rowMatch[2]))) {
      const attrs = cellMatch[1]
      const body = cellMatch[2]
      const ref = attrs.match(/\br="([A-Z]+\d+)"/)?.[1]
      const colIndex = ref ? columnNameToIndex(ref.replace(/\d+/g, '')) : values.length
      values[colIndex] = readXlsxCellValue(attrs, body, sharedStrings)
    }
    grid.set(rowNumber, values.map((value) => value ?? ''))
  }
  return grid
}

function readXlsxCellValue(attrs: string, body: string, sharedStrings: string[]) {
  const type = attrs.match(/\bt="([^"]+)"/)?.[1]
  if (type === 'inlineStr') {
    return [...body.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)]
      .map((match) => decodeXmlText(match[1]))
      .join('')
  }
  const value = body.match(/<v>([\s\S]*?)<\/v>/)?.[1] ?? ''
  if (type === 's') return sharedStrings[Number(value)] ?? ''
  return decodeXmlText(value)
}

function parseCsvLike(text: string, delimiter: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]
    const next = text[index + 1]
    if (char === '"' && quoted && next === '"') {
      cell += '"'
      index += 1
    } else if (char === '"') {
      quoted = !quoted
    } else if (char === delimiter && !quoted) {
      row.push(cell)
      cell = ''
    } else if ((char === '\n' || char === '\r') && !quoted) {
      if (char === '\r' && next === '\n') index += 1
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
    } else {
      cell += char
    }
  }
  if (cell || row.length) {
    row.push(cell)
    rows.push(row)
  }
  return rows.filter((item) => item.some((cellValue) => clean(cellValue)))
}

function normalizeZipPath(value: string): string {
  return value.replace(/\\/g, '/').replace(/^\/+/, '')
}

function columnNameToIndex(name: string): number {
  return name
    .split('')
    .reduce((total, char) => total * 26 + char.charCodeAt(0) - 64, 0) - 1
}

function decodeXmlText(value: string): string {
  return value
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
}

function mapObjectToStrings(row: Record<string, unknown>): Record<string, string> {
  const mapped: Record<string, string> = {}
  const visit = (key: string, value: unknown, depth: number) => {
    if (value && typeof value === 'object' && !Array.isArray(value) && depth < 4) {
      for (const [childKey, childValue] of Object.entries(value)) visit(key ? `${key}.${childKey}` : childKey, childValue, depth + 1)
      return
    }
    if (!key) return
    mapped[key] = clean(stringifyCell(value))
  }
  for (const [key, value] of Object.entries(row)) visit(key, value, 0)
  return mapped
}

function firstValue(row: Record<string, string>, aliases: string[]): string {
  const entries = Object.entries(row).map(([key, value]) => ({
    key: normalizeKey(key),
    value: clean(value),
  }))
  const normalized = new Map(entries.map((entry) => [entry.key, entry.value]))
  for (const alias of aliases) {
    const value = normalized.get(normalizeKey(alias))
    if (value) return value
  }
  for (const alias of aliases.map(normalizeKey).filter((item) => item.length >= 3)) {
    const match = entries.find((entry) => entry.value && entry.key.includes(alias))
    if (match) return match.value
  }
  return ''
}

function normalizeReplyTo(value: string, row: Record<string, string>): string {
  const text = clean(value)
  if (!text || /^(0|null|none|nil|undefined|root|顶级|一级)$/i.test(text)) return ''
  const ownIds = [
    'commentId',
    'comment_id',
    'commentIdStr',
    'comment_id_str',
    'id',
  ].map((key) => normalizeToken(firstValue(row, [key]))).filter(Boolean)
  if (ownIds.includes(normalizeToken(text))) return ''
  return text
}

function normalizeTime(value: string): string {
  const text = clean(value)
  if (!text) return ''
  const numeric = Number(text)
  if (Number.isFinite(numeric) && numeric > 0) {
    const ms = numeric > 10_000_000_000 ? numeric : numeric * 1000
    const date = new Date(ms)
    if (!Number.isNaN(date.getTime())) return date.toISOString().slice(0, 10)
  }
  return text
}

function stripHtml(value: string): string {
  return clean(value)
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim()
}

function looksLikeTemplateInstruction(value: string): boolean {
  const text = normalizeText(value)
  return (
    text.includes('fill real') ||
    text.includes('do not fill sample') ||
    text.includes('content is real') ||
    text.includes('填真实') ||
    text.includes('不要填写示例') ||
    text.includes('content 为真实评论')
  )
}

function looksLikePlaceholderContent(value: string): boolean {
  const text = normalizeText(value)
  if (!text) return false
  if (/dry\s*run|dryrun|placeholder|sample|demo|test comment|test reply/.test(text)) return true
  if (text.length <= 30 && /(测试|測試|示例|样例|樣例|占位|dryrun|demo|sample)/.test(text)) return true
  return /^(comment|reply|test|sample|demo|评论|回复|測試|测试|示例|样例|樣例|占位)[0-9_-]*$/.test(text)
}

function looksLikeCollectorErrorContent(value: string): boolean {
  const text = normalizeText(value)
  return (
    /captcha|forbidden|access denied|error 40[34]|rate limit|login required/.test(text) ||
    /请先登录|请登录|登录后|验证码|访问过于频繁|操作频繁|系统繁忙|页面不存在|无法访问/.test(text)
  )
}

function looksLikeUnreadableContent(value: string): boolean {
  const text = clean(value)
  if (text.length < 4) return false
  const compact = text.replace(/\s+/g, '')
  if (!compact) return false
  const unreadableChars = (compact.match(/[?\uFFFD]/g) ?? []).length
  if (unreadableChars >= 4 && unreadableChars / compact.length >= 0.55) return true
  return /(?:\?{4,}|\uFFFD{2,})/.test(compact)
}

function normalizeText(value: string): string {
  return clean(value).toLowerCase()
}

function detectDelimiter(text: string): string {
  const firstLine = text.split(/\r?\n/, 1)[0] ?? ''
  return (firstLine.match(/\t/g) ?? []).length > (firstLine.match(/,/g) ?? []).length ? '\t' : ','
}

function parsePlatform(value: string): MarketPlatform | undefined {
  const text = clean(value)
  if (PLATFORMS.has(text as MarketPlatform)) return text as MarketPlatform
  const normalized = normalizeToken(text)
  if (!normalized) return undefined
  if (['wechat', 'wx', 'weixin', '公众号', '微信'].includes(normalized)) return 'wechat'
  if (['weibo', 'wb', '微博'].includes(normalized)) return 'weibo'
  if (['xiaohongshu', 'xhs', 'rednote', '小红书'].includes(normalized)) return 'xiaohongshu'
  if (['douyin', 'dy', 'aweme', '抖音'].includes(normalized)) return 'douyin'
  if (['kuaishou', 'ks', '快手'].includes(normalized)) return 'kuaishou'
  if (['bilibili', 'b站', '哔哩哔哩'].includes(normalized)) return 'bilibili'
  if (['zhihu', '知乎'].includes(normalized)) return 'zhihu'
  return undefined
}

function normalizeKey(value: string): string {
  return value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')
}

function normalizeToken(value: string): string {
  return clean(value).toLowerCase().replace(/[^a-z0-9\u4e00-\u9fa5]+/g, '')
}

function stringifyCell(value: unknown): string {
  if (value === null || value === undefined) return ''
  if (typeof value === 'string') return value
  if (typeof value === 'number' || typeof value === 'boolean') return String(value)
  return JSON.stringify(value)
}

function decodeBufferText(buffer: Buffer): string {
  const utf8 = buffer.toString('utf-8')
  if (replacementScore(utf8) === 0) return utf8
  try {
    const gb18030 = new TextDecoder('gb18030').decode(buffer)
    return replacementScore(gb18030) < replacementScore(utf8) ? gb18030 : utf8
  } catch {
    return utf8
  }
}

function replacementScore(value: string): number {
  return (value.match(/\uFFFD/g) ?? []).length
}

function csvCell(value: unknown): string {
  const text = String(value ?? '')
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

function clean(value: unknown): string {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''
}
