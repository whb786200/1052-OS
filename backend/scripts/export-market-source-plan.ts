import fs from 'node:fs/promises'
import path from 'node:path'
import { listMarketDemandSources } from '../src/modules/market-demand/market-demand.service.js'
import type { MarketDemandSource, MarketPlatform } from '../src/modules/market-demand/market-demand.types.js'

type Args = {
  platform: MarketPlatform
  limit: number
  output: string
  format: 'csv' | 'md'
  unimportedOnly: boolean
  rankingSource: string
  publishedAt: string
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

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const sources = (await listMarketDemandSources())
    .filter((source) => source.platform === args.platform)
    .filter((source) => !args.unimportedOnly || source.totalImported === 0)
    .filter((source) => !args.rankingSource || source.rankingSource === args.rankingSource)
    .filter((source) => !args.publishedAt || source.rankingPublishedAt === args.publishedAt)
    .sort(compareSources)
    .slice(0, args.limit)

  const text = args.format === 'md' ? renderMarkdown(sources, args) : renderCsv(sources)
  if (args.output) {
    const outputPath = path.resolve(args.output)
    await fs.mkdir(path.dirname(outputPath), { recursive: true })
    await fs.writeFile(outputPath, text, 'utf-8')
    console.log(
      JSON.stringify(
        {
          output: outputPath,
          platform: args.platform,
          format: args.format,
          exported: sources.length,
        },
        null,
        2,
      ),
    )
    return
  }
  process.stdout.write(text)
}

function renderCsv(sources: MarketDemandSource[]): string {
  const headers = [
    'sourceId',
    'platform',
    'name',
    'url',
    'rankingSource',
    'rank',
    'heatScore',
    'rankingPublishedAt',
    'totalImported',
    'recommendedFileName',
    'importCommand',
  ]
  const rows = sources.map((source) => {
    const recommendedFileName = recommendedExportName(source)
    return [
      source.id,
      source.platform,
      source.name,
      source.url,
      source.rankingSource,
      source.rank,
      source.heatScore,
      source.rankingPublishedAt,
      String(source.totalImported),
      recommendedFileName,
      importCommand(source),
    ]
  })
  return [headers, ...rows].map((row) => row.map(csvCell).join(',')).join('\n') + '\n'
}

function renderMarkdown(sources: MarketDemandSource[], args: Args): string {
  const rows = sources.map((source) =>
    [
      '|',
      source.rank || '-',
      '|',
      escapeMarkdown(source.name),
      '|',
      source.heatScore || '-',
      '|',
      source.totalImported,
      '|',
      source.id,
      '|',
      recommendedExportName(source),
      '|',
    ].join(' '),
  )
  return [
    `# ${platformLabel(args.platform)}采集任务清单`,
    '',
    `- 平台：${platformLabel(args.platform)}`,
    `- 导出数量：${sources.length}`,
    `- 只含未导入来源：${args.unimportedOnly ? '是' : '否'}`,
    args.rankingSource ? `- 榜单来源：${args.rankingSource}` : '',
    args.publishedAt ? `- 榜单日期：${args.publishedAt}` : '',
    '',
    '| 排名 | 触点 | 热度 | 已导入 | sourceId | 建议文件名 |',
    '| --- | --- | ---: | ---: | --- | --- |',
    ...rows,
    '',
    '导入示例：',
    '',
    '```powershell',
    'cd D:\\1052-OS\\backend',
    'npx tsx scripts/import-weibo-comments.ts --file <导出文件.csv|xlsx|json> --source-id <sourceId> --keyword 微博热搜 --dry-run',
    'npx tsx scripts/import-weibo-comments.ts --file <导出文件.csv|xlsx|json> --source-id <sourceId> --keyword 微博热搜',
    '```',
    '',
  ]
    .filter((line) => line !== '')
    .join('\n')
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
    platform: parsePlatform(stringFlag(flags, 'platform')) ?? 'weibo',
    limit: clampLimit(flags.get('limit')),
    output: stringFlag(flags, 'output') || stringFlag(flags, 'out'),
    format: parseFormat(stringFlag(flags, 'format')),
    unimportedOnly: !flags.has('all') && !flags.has('include-imported'),
    rankingSource: stringFlag(flags, 'ranking-source') || stringFlag(flags, 'rankingSource'),
    publishedAt: stringFlag(flags, 'published-at') || stringFlag(flags, 'publishedAt') || stringFlag(flags, 'date'),
  }
}

function compareSources(a: MarketDemandSource, b: MarketDemandSource): number {
  const rankDiff = numericRank(a.rank) - numericRank(b.rank)
  if (rankDiff !== 0) return rankDiff
  const heatDiff = numericHeat(b.heatScore) - numericHeat(a.heatScore)
  if (heatDiff !== 0) return heatDiff
  return b.createdAt.localeCompare(a.createdAt)
}

function numericRank(value: string): number {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : Number.MAX_SAFE_INTEGER
}

function numericHeat(value: string): number {
  const parsed = Number(String(value).replace(/[^\d.]/g, ''))
  return Number.isFinite(parsed) ? parsed : 0
}

function recommendedExportName(source: MarketDemandSource): string {
  const rank = source.rank ? `rank-${source.rank}-` : ''
  const slug = source.name
    .replace(/[\\/:*?"<>|]+/g, ' ')
    .replace(/\s+/g, '-')
    .slice(0, 48)
  return `${source.platform}-${rank}${slug}-${source.id.slice(0, 8)}.csv`
}

function importCommand(source: MarketDemandSource): string {
  const planDate = (source.rankingPublishedAt || localDateStamp()).replace(/-/g, '')
  const folder = `${source.platform}-raw`
  const plan = `${source.platform}-source-plan-${planDate}.csv`
  return [
    'npx tsx scripts/import-market-comment-folder.ts',
    `--folder ..\\data\\market-demand\\exports\\${folder}`,
    `--source-plan ..\\data\\market-demand\\exports\\${plan}`,
    `--platform ${source.platform}`,
    '--dry-run',
  ].join(' ')
}

function parsePlatform(value: string): MarketPlatform | undefined {
  return PLATFORMS.has(value as MarketPlatform) ? (value as MarketPlatform) : undefined
}

function parseFormat(value: string): 'csv' | 'md' {
  return value === 'md' || value === 'markdown' ? 'md' : 'csv'
}

function clampLimit(value: unknown): number {
  const parsed = typeof value === 'string' ? Number(value) : NaN
  if (!Number.isFinite(parsed)) return 50
  return Math.max(1, Math.min(100, Math.floor(parsed)))
}

function stringFlag(flags: Map<string, string | boolean>, key: string): string {
  const value = flags.get(key)
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''
}

function csvCell(value: unknown): string {
  const text = String(value ?? '')
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

function escapeMarkdown(value: string): string {
  return value.replace(/\|/g, '/')
}

function platformLabel(platform: MarketPlatform): string {
  const labels: Record<MarketPlatform, string> = {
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
  return labels[platform]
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
