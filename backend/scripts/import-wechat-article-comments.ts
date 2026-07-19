import fs from 'node:fs/promises'
import path from 'node:path'
import {
  createMarketDemandSource,
  importMarketDemandObservations,
  listMarketDemandSources,
} from '../src/modules/market-demand/market-demand.service.js'

type WechatArticle = {
  title?: string
  url?: string
  folder?: string
  full_content?: string
}

type CommentRow = {
  '评论内容': string
  '昵称': string
  '文章标题': string
  '文章链接': string
  '来源': string
}

const marker = '\u7cbe\u9009\u7559\u8a00'
const authorPattern = /^(.{1,40})\u6765\u81ea(.{2,12})$/

async function main() {
  const inputPath = await resolveInputPath()
  const text = await fs.readFile(inputPath, 'utf-8')
  const articles = JSON.parse(text) as WechatArticle[]
  const rows = extractCommentRows(articles)
  const sources = await listMarketDemandSources()
  const existing = sources.find((source) => source.name === '土木工程Ai')
  const source =
    existing ??
    (await createMarketDemandSource({
      platform: 'wechat',
      name: '土木工程Ai',
      url: 'https://mp.weixin.qq.com/',
      keyword: '工程AI 建筑AI',
      priority: 4,
      tags: ['工程AI', '建筑AI', '公众号留言'],
      notes: '由 wechat_articles_data.json 抽取的公众号精选留言导入。',
    }))

  const batch = await importMarketDemandObservations({
    platform: 'wechat',
    sourceId: source.id,
    fileName: 'wechat-article-comments.json',
    buffer: Buffer.from(JSON.stringify(rows), 'utf-8'),
  })

  console.log(
    JSON.stringify(
      {
        inputPath,
        extracted: rows.length,
        accepted: batch.acceptedCount,
        skipped: batch.skippedCount,
        sourceId: source.id,
      },
      null,
      2,
    ),
  )
}

async function resolveInputPath() {
  const candidates = [
    process.env.WECHAT_ARTICLES_JSON,
    path.resolve(process.cwd(), '..', 'wechat_articles_data.json'),
    path.resolve(process.cwd(), 'wechat_articles_data.json'),
  ].filter((item): item is string => Boolean(item))

  for (const candidate of candidates) {
    try {
      await fs.access(candidate)
      return candidate
    } catch {
      // Try the next candidate.
    }
  }
  throw new Error('未找到 wechat_articles_data.json')
}

function extractCommentRows(articles: WechatArticle[]): CommentRow[] {
  const rows: CommentRow[] = []
  for (const article of articles) {
    const title = clean(article.title)
    const fullContent = article.full_content ?? ''
    const markerIndex = fullContent.indexOf(marker)
    if (markerIndex < 0) continue

    const lines = fullContent
      .slice(markerIndex + marker.length)
      .split(/\r?\n/)
      .map((line) => clean(line))
      .filter(Boolean)

    let author = ''
    let buffer: string[] = []
    for (const line of lines) {
      const match = line.match(authorPattern)
      if (match) {
        pushRow(rows, article, title, author, buffer)
        author = `${match[1]}(${match[2]})`
        buffer = []
      } else if (author && !isUiNoise(line)) {
        buffer.push(line)
      }
    }
    pushRow(rows, article, title, author, buffer)
  }
  return rows
}

function pushRow(
  rows: CommentRow[],
  article: WechatArticle,
  title: string,
  author: string,
  buffer: string[],
) {
  const content = clean(buffer.join(' '))
  if (!author || content.length < 2) return
  rows.push({
    '评论内容': content,
    '昵称': author,
    '文章标题': title,
    '文章链接': clean(article.url),
    '来源': clean(article.folder) || '土木工程Ai',
  })
}

function clean(value: unknown) {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''
}

function isUiNoise(value: string) {
  return new Set(['赞', '在看', '分享', '留言', '收藏', '听过']).has(value)
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
