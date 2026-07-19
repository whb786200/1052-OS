import fs from 'node:fs/promises'
import path from 'node:path'
import {
  createMarketDemandSource,
  importMarketDemandObservations,
  listMarketDemandSources,
} from '../src/modules/market-demand/market-demand.service.js'

type Args = {
  file: string
  sourceId: string
  sourceName: string
  sourceUrl: string
  keyword: string
  dryRun: boolean
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const filePath = path.resolve(args.file)
  const buffer = await fs.readFile(filePath)
  const source = await resolveSource(args)

  if (args.dryRun) {
    console.log(
      JSON.stringify(
        {
          file: filePath,
          platform: 'weibo',
          sourceId: source?.id,
          sourceName: source?.name ?? args.sourceName,
          bytes: buffer.byteLength,
          dryRun: true,
        },
        null,
        2,
      ),
    )
    return
  }

  const batch = await importMarketDemandObservations({
    platform: 'weibo',
    sourceId: source?.id || args.sourceId || undefined,
    sourceName: source?.name || args.sourceName || '微博评论导入',
    fileName: path.basename(filePath),
    buffer,
  })

  console.log(
    JSON.stringify(
      {
        file: filePath,
        sourceId: source?.id || args.sourceId || undefined,
        sourceName: source?.name || args.sourceName || '微博评论导入',
        rowCount: batch.rowCount,
        accepted: batch.acceptedCount,
        skipped: batch.skippedCount,
      },
      null,
      2,
    ),
  )
}

async function resolveSource(args: Args) {
  if (!args.sourceId && !args.sourceName && !args.sourceUrl) return undefined
  const sources = await listMarketDemandSources()
  if (args.sourceId) {
    const source = sources.find((item) => item.id === args.sourceId)
    if (!source) throw new Error(`未找到来源：${args.sourceId}`)
    return source
  }

  const existing = sources.find((item) => {
    if (item.platform !== 'weibo') return false
    return (args.sourceUrl && item.url === args.sourceUrl) || (args.sourceName && item.name === args.sourceName)
  })
  if (existing) return existing

  return createMarketDemandSource({
    platform: 'weibo',
    name: args.sourceName || '微博评论导入',
    url: args.sourceUrl || 'https://weibo.com/',
    keyword: args.keyword || '微博热榜评论',
    priority: 4,
    tags: ['微博', '评论', '回复', '热榜'],
    notes: '由微博下载器或授权导出文件导入；仅处理公开可见或已授权可访问的评论/回复。',
  })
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

  const file = stringFlag(flags, 'file') || stringFlag(flags, 'input')
  if (!file) throw new Error('请提供 --file <微博评论/回复导出文件>')

  return {
    file,
    sourceId: stringFlag(flags, 'source-id') || stringFlag(flags, 'sourceId'),
    sourceName: stringFlag(flags, 'source-name') || stringFlag(flags, 'sourceName'),
    sourceUrl: stringFlag(flags, 'source-url') || stringFlag(flags, 'sourceUrl'),
    keyword: stringFlag(flags, 'keyword'),
    dryRun: flags.has('dry-run') || flags.has('dryRun'),
  }
}

function stringFlag(flags: Map<string, string | boolean>, key: string): string {
  const value = flags.get(key)
  return typeof value === 'string' ? clean(value) : ''
}

function clean(value: unknown): string {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
