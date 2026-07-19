import fs from 'node:fs/promises'
import path from 'node:path'
import {
  createMarketDemandSource,
  importMarketDemandObservations,
  listMarketDemandSources,
} from '../src/modules/market-demand/market-demand.service.js'

type Args = {
  folder: string
  dryRun: boolean
  recursive: boolean
  sourceName: string
  keyword: string
  limit: number
}

type CommentRow = {
  platform: 'wechat'
  sourceName: string
  rankingSource: string
  publishedAt: string
  articleTitle: string
  articleUrl: string
  author: string
  content: string
  replyTo: string
}

type ArticleScan = {
  file: string
  account: string
  title: string
  url: string
  publishedAt: string
  hasCommentSection: boolean
  commentBlocks: number
  rows: number
}

type LogStats = {
  files: number
  commentDownloadFailed: number
  completed: number
}

const HTML_EXTS = new Set(['.html', '.htm'])
const DEFAULT_WECHAT_FOLDER =
  'D:\\ruanjian\\微信公众号文章批量下载工具\\微信公众号批量下载工具4.6\\下载'
const RANKING_SOURCE = '微信公众号下载工具4.6'

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const files = await listHtmlFiles(args.folder, args.recursive)
  const selectedFiles = args.limit > 0 ? files.slice(0, args.limit) : files
  const scans: ArticleScan[] = []
  const rows: CommentRow[] = []

  for (const file of selectedFiles) {
    const html = await fs.readFile(file, 'utf-8')
    const article = parseArticle(file, html)
    const articleRows = extractCommentRows(article, html)
    rows.push(...articleRows)
    scans.push({
      file,
      account: article.account,
      title: article.title,
      url: article.url,
      publishedAt: article.publishedAt,
      hasCommentSection: /精选留言|留言/.test(html),
      commentBlocks: extractElementBlocks(html, 'comment-item').length,
      rows: articleRows.length,
    })
  }

  const logStats = await scanLogs(args.folder)
  const summary = {
    folder: args.folder,
    dryRun: args.dryRun,
    recursive: args.recursive,
    scannedHtml: selectedFiles.length,
    htmlWithCommentSection: scans.filter((item) => item.hasCommentSection).length,
    htmlWithCommentRows: scans.filter((item) => item.rows > 0).length,
    extractedRows: rows.length,
    rootComments: rows.filter((item) => !item.replyTo).length,
    replies: rows.filter((item) => item.replyTo).length,
    logStats,
  }

  if (args.dryRun || rows.length === 0) {
    console.log(
      JSON.stringify(
        {
          ...summary,
          imported: 0,
          topArticles: scans
            .filter((item) => item.hasCommentSection || item.rows > 0)
            .sort((a, b) => b.rows - a.rows)
            .slice(0, 20),
        },
        null,
        2,
      ),
    )
    return
  }

  const source = await getOrCreateSource(args)
  const batch = await importMarketDemandObservations({
    platform: 'wechat',
    sourceId: source.id,
    sourceName: source.name,
    fileName: 'wechat-downloader-comments.json',
    buffer: Buffer.from(JSON.stringify(rows), 'utf-8'),
  })

  console.log(
    JSON.stringify(
      {
        ...summary,
        sourceId: source.id,
        sourceName: source.name,
        imported: 1,
        accepted: batch.acceptedCount,
        skipped: batch.skippedCount,
        rowCount: batch.rowCount,
      },
      null,
      2,
    ),
  )
}

async function getOrCreateSource(args: Args) {
  const sources = await listMarketDemandSources()
  const existing = sources.find((source) => source.platform === 'wechat' && source.name === args.sourceName)
  if (existing) return existing
  return createMarketDemandSource({
    platform: 'wechat',
    name: args.sourceName,
    url: 'https://mp.weixin.qq.com/',
    keyword: args.keyword,
    priority: 4,
    tags: ['公众号', '精选留言', '本地下载器'],
    notes: `由 ${args.folder} 中的微信公众号下载工具 HTML 抽取精选留言。`,
  })
}

async function listHtmlFiles(folder: string, recursive: boolean): Promise<string[]> {
  const root = path.resolve(folder)
  const files: string[] = []
  const visit = async (directory: string) => {
    for (const entry of await fs.readdir(directory, { withFileTypes: true })) {
      const fullPath = path.join(directory, entry.name)
      if (entry.isDirectory()) {
        if (recursive) await visit(fullPath)
        continue
      }
      if (!entry.isFile()) continue
      if (!HTML_EXTS.has(path.extname(entry.name).toLowerCase())) continue
      files.push(fullPath)
    }
  }
  await visit(root)
  return files.sort((a, b) => a.localeCompare(b, 'zh-CN'))
}

async function scanLogs(folder: string): Promise<LogStats> {
  const root = path.resolve(folder)
  let files = 0
  let commentDownloadFailed = 0
  let completed = 0

  for (const entry of await fs.readdir(root, { withFileTypes: true })) {
    if (!entry.isFile() || !/^log.*\.txt$/i.test(entry.name)) continue
    files += 1
    const text = await fs.readFile(path.join(root, entry.name), 'utf-8')
    commentDownloadFailed += countMatches(text, /评论下载失败/g)
    completed += countMatches(text, /下载完成!!!/g)
  }
  return { files, commentDownloadFailed, completed }
}

function parseArticle(file: string, html: string) {
  const fallbackTitle = path.basename(file, path.extname(file)).replace(/^\[[^\]]+\]/, '')
  const account = extractMeta(html, 'name', 'author') || path.basename(path.dirname(file))
  return {
    account,
    title: extractMeta(html, 'property', 'og:title') || fallbackTitle,
    url: extractMeta(html, 'property', 'og:url'),
    publishedAt: extractDateFromFileName(file),
  }
}

function extractCommentRows(
  article: { account: string; title: string; url: string; publishedAt: string },
  html: string,
): CommentRow[] {
  const rows: CommentRow[] = []
  for (const block of extractElementBlocks(html, 'comment-item')) {
    const author = firstElementText(block, 'nick-name') || firstElementText(block, 'comment-author')
    const nativePlace = firstElementText(block, 'native-place')
    const content = firstElementText(block, 'content') || firstElementText(block, 'comment-content')
    if (author && content) {
      rows.push(toRow(article, nativePlace ? `${author}(${nativePlace})` : author, content, ''))
    }

    for (const replyBlock of extractElementBlocks(block, 'reply')) {
      const replyAuthor = firstElementText(replyBlock, 'nick-name') || article.account
      const replyNativePlace = firstElementText(replyBlock, 'native-place')
      const reply = firstElementText(replyBlock, 'content') || cleanText(replyBlock)
      if (reply && reply !== content) {
        rows.push(
          toRow(
            article,
            replyNativePlace ? `${replyAuthor}(${replyNativePlace})` : replyAuthor,
            reply,
            author,
          ),
        )
      }
    }
  }
  return rows
}

function toRow(
  article: { account: string; title: string; url: string; publishedAt: string },
  author: string,
  content: string,
  replyTo: string,
): CommentRow {
  return {
    platform: 'wechat',
    sourceName: article.account,
    rankingSource: RANKING_SOURCE,
    publishedAt: article.publishedAt,
    articleTitle: article.title,
    articleUrl: article.url,
    author: cleanText(author),
    content: cleanText(content),
    replyTo: cleanText(replyTo),
  }
}

function extractElementBlocks(html: string, className: string): string[] {
  const blocks: string[] = []
  const tokenPattern = /<div\b[^>]*>|<\/div>/gi
  let match: RegExpExecArray | null
  let captureStart = -1
  let depth = 0

  while ((match = tokenPattern.exec(html))) {
    const token = match[0]
    const isClosing = /^<\//.test(token)
    if (!isClosing && captureStart < 0 && hasClass(token, className)) {
      captureStart = tokenPattern.lastIndex
      depth = 1
      continue
    }
    if (captureStart < 0) continue

    if (isClosing) {
      depth -= 1
      if (depth === 0) {
        blocks.push(html.slice(captureStart, match.index))
        captureStart = -1
      }
    } else {
      depth += 1
    }
  }
  return blocks
}

function firstElementText(html: string, className: string): string {
  const [inlineBlock] = extractInlineElementBlocks(html, className)
  if (inlineBlock) return cleanText(inlineBlock)
  const [block] = extractElementBlocks(html, className)
  return cleanText(block ?? '')
}

function extractInlineElementBlocks(html: string, className: string): string[] {
  const blocks: string[] = []
  const pattern = /<(span|em|strong|a)\b[^>]*>([\s\S]*?)<\/\1>/gi
  let match: RegExpExecArray | null
  while ((match = pattern.exec(html))) {
    if (hasClass(match[0], className)) blocks.push(match[2])
  }
  return blocks
}

function hasClass(tag: string, className: string): boolean {
  const match = tag.match(/\bclass\s*=\s*["']([^"']+)["']/i)
  if (!match) return false
  return match[1].split(/\s+/).includes(className)
}

function extractMeta(html: string, attrName: string, attrValue: string): string {
  const metas = html.match(/<meta\b[^>]*>/gi) ?? []
  for (const meta of metas) {
    const attr = getAttr(meta, attrName)
    if (attr !== attrValue) continue
    return decodeHtml(getAttr(meta, 'content')).trim()
  }
  return ''
}

function getAttr(tag: string, name: string): string {
  const pattern = new RegExp(`\\b${escapeRegExp(name)}\\s*=\\s*(["'])(.*?)\\1`, 'i')
  return tag.match(pattern)?.[2] ?? ''
}

function extractDateFromFileName(file: string): string {
  const match = path.basename(file).match(/\[(\d{4}-\d{2}-\d{2})[-\]]/)
  return match?.[1] ?? ''
}

function cleanText(value: string): string {
  if (!value) return ''
  return decodeHtml(
    value
      .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim(),
  )
}

function decodeHtml(value: string): string {
  return value
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCodePoint(Number.parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, decimal: string) => String.fromCodePoint(Number.parseInt(decimal, 10)))
}

function countMatches(text: string, pattern: RegExp): number {
  return text.match(pattern)?.length ?? 0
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
    folder: path.resolve(stringFlag(flags, 'folder') || stringFlag(flags, 'dir') || DEFAULT_WECHAT_FOLDER),
    dryRun: flags.has('dry-run') || flags.has('dryRun'),
    recursive: !flags.has('no-recursive'),
    sourceName: stringFlag(flags, 'source-name') || stringFlag(flags, 'sourceName') || '微信公众号下载工具4.6 本地精选留言',
    keyword: stringFlag(flags, 'keyword') || '公众号 精选留言 客户需求',
    limit: Number.parseInt(stringFlag(flags, 'limit') || '0', 10) || 0,
  }
}

function stringFlag(flags: Map<string, string | boolean>, key: string): string {
  const value = flags.get(key)
  return typeof value === 'string' ? value : ''
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
