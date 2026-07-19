import fs from 'node:fs/promises'
import path from 'node:path'
import {
  getMarketDemandDashboard,
  listMarketDemandSources,
} from '../src/modules/market-demand/market-demand.service.js'
import type { MarketDemandSource, MarketPlatform } from '../src/modules/market-demand/market-demand.types.js'

type Args = {
  exportsRoot: string
  output: string
  jsonOutput: string
  limit: number
}

type SourcePlanRow = {
  sourceId: string
  platform: MarketPlatform
  name: string
  url: string
  rankingSource: string
  rank: string
  heatScore: string
  rankingPublishedAt: string
  totalImported: string
  recommendedFileName: string
}

type ExportFile = {
  platform: MarketPlatform
  filePath: string
  fileName: string
  bytes: number
  matchedPlan?: SourcePlanRow
  matchedSource?: MarketDemandSource
  matchMethod: string
  importReady: boolean
}

type PlatformAudit = {
  platform: MarketPlatform
  label: string
  folder: string
  exists: boolean
  files: ExportFile[]
  sourceCount: number
  pendingSourceCount: number
  rawSamples: number
  demandSignals: number
  priorityRows: Array<SourcePlanRow | MarketDemandSource>
}

const TARGET_PLATFORMS: MarketPlatform[] = ['weibo', 'xiaohongshu', 'zhihu', 'douyin', 'kuaishou']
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
const PLATFORM_FOLDERS: Partial<Record<MarketPlatform, string>> = {
  weibo: 'weibo-raw',
  xiaohongshu: 'xiaohongshu-raw',
  zhihu: 'zhihu-raw',
  douyin: 'douyin-raw',
  kuaishou: 'kuaishou-raw',
}
const IMPORT_EXTS = new Set(['.csv', '.tsv', '.json', '.xlsx', '.txt', '.md', '.markdown'])
const PLAN_FILE_NAMES = [
  'weibo-source-plan-20260711.csv',
  'xiaohongshu-source-plan-20260711.csv',
  'zhihu-source-plan-20260711.csv',
  'zhihu-public-comment-seeds-20260711.csv',
  'douyin-source-plan-20260711.csv',
  'kuaishou-source-plan-20260711.csv',
  'social-source-plan-20260711.csv',
]
const DEFAULT_REPORT_NAME = `social-export-audit-${localDateStamp()}.md`

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const [dashboard, sources, planRows] = await Promise.all([
    getMarketDemandDashboard(),
    listMarketDemandSources(),
    readSourcePlans(args.exportsRoot),
  ])

  const audits = await Promise.all(
    TARGET_PLATFORMS.map((platform) => auditPlatform(platform, args.exportsRoot, sources, planRows, dashboard, args.limit)),
  )
  const markdown = renderMarkdown(audits, args, dashboard)
  const outputPath = path.resolve(args.output)
  await fs.mkdir(path.dirname(outputPath), { recursive: true })
  await fs.writeFile(outputPath, markdown, 'utf-8')

  const summary = {
    output: outputPath,
    jsonOutput: args.jsonOutput ? path.resolve(args.jsonOutput) : undefined,
    platforms: audits.map((audit) => ({
      platform: audit.platform,
      folder: audit.folder,
      exists: audit.exists,
      files: audit.files.length,
      importReady: audit.files.filter((file) => file.importReady).length,
      sourceCount: audit.sourceCount,
      pendingSourceCount: audit.pendingSourceCount,
      rawSamples: audit.rawSamples,
      demandSignals: audit.demandSignals,
    })),
  }

  if (args.jsonOutput) {
    const jsonPath = path.resolve(args.jsonOutput)
    await fs.mkdir(path.dirname(jsonPath), { recursive: true })
    await fs.writeFile(jsonPath, `${JSON.stringify({ ...summary, audits }, null, 2)}\n`, 'utf-8')
  }

  console.log(JSON.stringify(summary, null, 2))
}

async function auditPlatform(
  platform: MarketPlatform,
  exportsRoot: string,
  sources: MarketDemandSource[],
  planRows: SourcePlanRow[],
  dashboard: Awaited<ReturnType<typeof getMarketDemandDashboard>>,
  limit: number,
): Promise<PlatformAudit> {
  const folder = path.resolve(exportsRoot, PLATFORM_FOLDERS[platform] ?? `${platform}-raw`)
  const exists = await pathExists(folder)
  const platformSources = sources.filter((source) => source.platform === platform).sort(compareSourceLike)
  const platformPlans = planRows.filter((row) => row.platform === platform).sort(compareSourceLike)
  const files = exists
    ? await listExportFiles(folder, platform, sources, platformPlans)
    : []
  const pendingSources = platformSources.filter((source) => source.totalImported === 0)
  const priorityRows = pickPriorityRows(platform, pendingSources, platformPlans, limit)

  return {
    platform,
    label: PLATFORM_LABELS[platform],
    folder,
    exists,
    files,
    sourceCount: platformSources.length,
    pendingSourceCount: pendingSources.length,
    rawSamples: metricValue(dashboard.platformDistribution, platform),
    demandSignals: metricValue(dashboard.signalPlatformDistribution, platform),
    priorityRows,
  }
}

async function listExportFiles(
  folder: string,
  platform: MarketPlatform,
  sources: MarketDemandSource[],
  planRows: SourcePlanRow[],
): Promise<ExportFile[]> {
  const entries = await fs.readdir(folder, { withFileTypes: true })
  const files: ExportFile[] = []
  for (const entry of entries) {
    if (!entry.isFile()) continue
    if (entry.name.toLowerCase() === 'readme' || entry.name === '.gitkeep') continue
    if (/source-plan|template|manifest|audit/i.test(entry.name)) continue
    if (!IMPORT_EXTS.has(path.extname(entry.name).toLowerCase())) continue
    const filePath = path.join(folder, entry.name)
    const stat = await fs.stat(filePath)
    const match = matchExportFile(entry.name, platform, sources, planRows)
    files.push({
      platform,
      filePath,
      fileName: entry.name,
      bytes: stat.size,
      matchedPlan: match.plan,
      matchedSource: match.source,
      matchMethod: match.method,
      importReady: Boolean(match.source || match.plan?.sourceId || match.plan?.name),
    })
  }
  return files.sort((a, b) => a.fileName.localeCompare(b.fileName, 'zh-CN'))
}

function matchExportFile(
  fileName: string,
  platform: MarketPlatform,
  sources: MarketDemandSource[],
  planRows: SourcePlanRow[],
): { source?: MarketDemandSource; plan?: SourcePlanRow; method: string } {
  const normalizedFile = normalizeMatchText(fileName)
  const sourceById = new Map(sources.map((source) => [source.id, source]))
  const platformSources = sources.filter((source) => source.platform === platform)

  for (const row of planRows) {
    const source = row.sourceId ? sourceById.get(row.sourceId) : undefined
    const answerId = answerIdFromUrl(row.url)
    if (row.recommendedFileName && fileName === row.recommendedFileName) {
      return { source, plan: row, method: 'plan:recommendedFileName' }
    }
    if (answerId && normalizedFile.includes(answerId)) {
      return { source, plan: row, method: 'plan:answerId' }
    }
    if (row.sourceId && fileName.includes(row.sourceId)) return { source, plan: row, method: 'plan:sourceId' }
    if (row.sourceId && fileName.includes(row.sourceId.slice(0, 8))) {
      return { source, plan: row, method: 'plan:sourceIdPrefix' }
    }
    if (row.name && normalizedFile.includes(normalizeMatchText(row.name))) {
      return { source, plan: row, method: 'plan:name' }
    }
  }

  for (const source of platformSources) {
    const answerId = answerIdFromUrl(source.url)
    if (answerId && normalizedFile.includes(answerId)) return { source, method: 'source:answerId' }
    if (fileName.includes(source.id)) return { source, method: 'sourceId' }
    if (fileName.includes(source.id.slice(0, 8))) return { source, method: 'sourceIdPrefix' }
    if (normalizeMatchText(source.name).length >= 2 && normalizedFile.includes(normalizeMatchText(source.name))) {
      return { source, method: 'sourceName' }
    }
  }
  return { method: 'unmatched' }
}

async function readSourcePlans(exportsRoot: string): Promise<SourcePlanRow[]> {
  const rows: SourcePlanRow[] = []
  for (const fileName of PLAN_FILE_NAMES) {
    const filePath = path.resolve(exportsRoot, fileName)
    if (!(await pathExists(filePath))) continue
    const text = (await fs.readFile(filePath, 'utf-8')).replace(/^\uFEFF/, '')
    rows.push(...parseDelimitedRows(text, detectDelimiter(text)).map(toSourcePlanRow))
  }
  return rows.filter((row) => row.platform)
}

function toSourcePlanRow(row: Record<string, string>): SourcePlanRow {
  return {
    sourceId: firstValue(row, ['sourceId', 'source_id', '来源ID', '来源id']),
    platform: parsePlatform(firstValue(row, ['platform', '平台'])) ?? 'weibo',
    name: firstValue(row, [
      'name',
      'sourceName',
      'source_name',
      'title',
      'articleTitle',
      'postTitle',
      '来源',
      '来源名称',
      '触点',
      '标题',
    ]),
    url: firstValue(row, ['url', 'link', '链接']),
    rankingSource: firstValue(row, ['rankingSource', 'ranking_source', '榜单来源']),
    rank: firstValue(row, ['rank', 'rankingRank', '排名']),
    heatScore: firstValue(row, ['heatScore', 'heat_score', '热度']),
    rankingPublishedAt: firstValue(row, [
      'rankingPublishedAt',
      'ranking_published_at',
      'publishedAt',
      'date',
      '榜单日期',
      '日期',
    ]),
    totalImported: firstValue(row, ['totalImported', 'total_imported', '已导入']),
    recommendedFileName: firstValue(row, ['recommendedFileName', 'recommended_file_name', 'file', '建议文件名']),
  }
}

function renderMarkdown(
  audits: PlatformAudit[],
  args: Args,
  dashboard: Awaited<ReturnType<typeof getMarketDemandDashboard>>,
): string {
  const totalFiles = audits.reduce((sum, audit) => sum + audit.files.length, 0)
  const importReady = audits.reduce((sum, audit) => sum + audit.files.filter((file) => file.importReady).length, 0)
  const highFlowSignals = audits.reduce((sum, audit) => sum + audit.demandSignals, 0)
  const now = new Date().toLocaleString('zh-CN', { hour12: false })

  return [
    '# 高流量社媒评论导出审计',
    '',
    `生成时间：${now}`,
    '',
    '## 总览',
    '',
    `- 审计目录：\`${path.resolve(args.exportsRoot)}\``,
    `- 目标平台：${audits.map((audit) => audit.label).join('、')}`,
    `- 已发现可导入文件：${totalFiles} 个，其中可匹配来源/清单 ${importReady} 个`,
    `- 高流量社媒有效需求证据：${highFlowSignals} 条`,
    `- 当前系统样本：${metric(dashboard, 'observations')} 条；有效需求证据：${metric(dashboard, 'demandSignals')} 条；成熟度：${metric(dashboard, 'readinessScore')}/100`,
    '',
    highFlowSignals > 0
      ? '> 已经有高流量社媒评论证据，可以导入后重新生成客户需求报告。'
      : '> 目前微博/小红书/知乎/抖音/快手评论证据仍为 0，不能把当前报告当成中文全网终局结论。',
    '',
    '## 平台状态',
    '',
    '| 平台 | 原始样本 | 有效需求 | 来源池触点 | 未导入触点 | 导出文件 | 可导入文件 | 导出目录 |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |',
    ...audits.map((audit) =>
      [
        '|',
        audit.label,
        '|',
        audit.rawSamples,
        '|',
        audit.demandSignals,
        '|',
        audit.sourceCount,
        '|',
        audit.pendingSourceCount,
        '|',
        audit.files.length,
        '|',
        audit.files.filter((file) => file.importReady).length,
        '|',
        `\`${audit.folder}\``,
        '|',
      ].join(' '),
    ),
    '',
    ...audits.flatMap((audit) => renderPlatformSection(audit)),
    '## 通用导入命令',
    '',
    '微博按 source plan 自动匹配：',
    '',
    '```powershell',
    'cd D:\\1052-OS\\backend',
    'npx tsx scripts/import-market-comment-folder.ts --folder ..\\data\\market-demand\\exports\\weibo-raw --source-plan ..\\data\\market-demand\\exports\\weibo-source-plan-20260711.csv --platform weibo --dry-run',
    '```',
    '',
    '小红书/知乎/抖音/快手按批量 manifest 导入。先把模板中的示例行替换为真实导出文件：',
    '',
    '```powershell',
    'cd D:\\1052-OS\\backend',
    'npx tsx scripts/import-market-comment-batch.ts --manifest ..\\data\\market-demand\\exports\\social-comment-manifest-template-20260711.csv --dry-run',
    '```',
    '',
    '导入后重新生成客户需求报告：',
    '',
    '```powershell',
    'cd D:\\1052-OS\\backend',
    'node --input-type=module -e "import { generateMarketDemandReport } from \'./dist/modules/market-demand/market-demand.service.js\'; const result = await generateMarketDemandReport(); console.log(result.report.fileName); setTimeout(()=>process.exit(0),100);"',
    '```',
    '',
    '## 合规边界',
    '',
    '- 只处理公开可见或已授权可访问的评论及回复导出。',
    '- 不绕过登录、验证码、风控或平台访问限制。',
    '- 榜单标题、热度、阅读量只作为采样权重；评论和回复正文才计入客户需求证据。',
    '',
  ].join('\n')
}

function renderPlatformSection(audit: PlatformAudit): string[] {
  return [
    `## ${audit.label}`,
    '',
    audit.files.length ? renderFilesTable(audit.files) : '- 当前目录没有真实评论/回复导出文件。',
    '',
    audit.priorityRows.length ? renderPriorityTable(audit) : '- 当前没有可排序的来源池或 source plan 触点。',
    '',
  ]
}

function renderFilesTable(files: ExportFile[]): string {
  return [
    '| 文件 | 大小 | 匹配方式 | 匹配来源 | 可导入 |',
    '| --- | ---: | --- | --- | --- |',
    ...files.map((file) =>
      [
        '|',
        `\`${file.fileName}\``,
        '|',
        file.bytes,
        '|',
        file.matchMethod,
        '|',
        escapeMarkdown(file.matchedSource?.name ?? file.matchedPlan?.name ?? ''),
        '|',
        file.importReady ? '是' : '否',
        '|',
      ].join(' '),
    ),
  ].join('\n')
}

function renderPriorityTable(audit: PlatformAudit): string {
  return [
    '- 优先补采触点：',
    '',
    '| 优先级 | 排名 | 触点 | 热度 | 建议文件名/sourceId |',
    '| ---: | ---: | --- | ---: | --- |',
    ...audit.priorityRows.map((row, index) => {
      const sourceId = 'id' in row ? row.id : row.sourceId
      const fileName = 'recommendedFileName' in row ? row.recommendedFileName : recommendedExportName(row)
      return [
        '|',
        index + 1,
        '|',
        row.rank || '-',
        '|',
        escapeMarkdown(row.name),
        '|',
        row.heatScore || '-',
        '|',
        fileName ? `\`${fileName}\`` : sourceId,
        '|',
      ].join(' ')
    }),
  ].join('\n')
}

function pickPriorityRows(
  platform: MarketPlatform,
  pendingSources: MarketDemandSource[],
  platformPlans: SourcePlanRow[],
  limit: number,
): Array<MarketDemandSource | SourcePlanRow> {
  if (platform === 'weibo' && platformPlans.length) {
    return platformPlans
      .filter((row) => row.rankingSource === '微博热搜')
      .filter((row) => row.recommendedFileName)
      .sort(compareSourceLike)
      .slice(0, limit)
  }

  const rankedPending = pendingSources
    .filter((source) => source.rankingSource || source.rank || source.heatScore)
    .sort(compareSourceLike)
  if (rankedPending.length) return rankedPending.slice(0, limit)
  return platformPlans.sort(compareSourceLike).slice(0, limit)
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
    exportsRoot: path.resolve(stringFlag(flags, 'exports-root') || stringFlag(flags, 'exportsRoot') || '../data/market-demand/exports'),
    output: stringFlag(flags, 'output') || stringFlag(flags, 'out') || `../data/market-demand/reports/${DEFAULT_REPORT_NAME}`,
    jsonOutput: stringFlag(flags, 'json-output') || stringFlag(flags, 'jsonOutput'),
    limit: clampLimit(flags.get('limit')),
  }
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

function detectDelimiter(text: string): string {
  const firstLine = text.split(/\r?\n/, 1)[0] ?? ''
  return (firstLine.match(/\t/g) ?? []).length > (firstLine.match(/,/g) ?? []).length ? '\t' : ','
}

function firstValue(row: Record<string, string>, aliases: string[]): string {
  const normalized = new Map(Object.entries(row).map(([key, value]) => [normalizeKey(key), clean(value)]))
  for (const alias of aliases) {
    const value = normalized.get(normalizeKey(alias))
    if (value) return value
  }
  return ''
}

function compareSourceLike(
  a: Pick<MarketDemandSource, 'rank' | 'heatScore' | 'name'> | Pick<SourcePlanRow, 'rank' | 'heatScore' | 'name'>,
  b: Pick<MarketDemandSource, 'rank' | 'heatScore' | 'name'> | Pick<SourcePlanRow, 'rank' | 'heatScore' | 'name'>,
): number {
  const rankDiff = numericRank(a.rank) - numericRank(b.rank)
  if (rankDiff !== 0) return rankDiff
  const heatDiff = numericHeat(b.heatScore) - numericHeat(a.heatScore)
  if (heatDiff !== 0) return heatDiff
  return a.name.localeCompare(b.name, 'zh-CN')
}

function recommendedExportName(source: MarketDemandSource): string {
  const rank = source.rank ? `rank-${source.rank}-` : ''
  const slug = source.name
    .replace(/[\\/:*?"<>|]+/g, ' ')
    .replace(/\s+/g, '-')
    .slice(0, 48)
  return `${source.platform}-${rank}${slug}-${source.id.slice(0, 8)}.csv`
}

function metric(dashboard: Awaited<ReturnType<typeof getMarketDemandDashboard>>, key: string): number {
  return Number(dashboard.metrics.find((item) => item.key === key)?.value ?? 0)
}

function metricValue(items: Array<{ key: string; value: number }>, key: string): number {
  return items.find((item) => item.key === key)?.value ?? 0
}

function numericRank(value: string): number {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : Number.MAX_SAFE_INTEGER
}

function numericHeat(value: string): number {
  const parsed = Number(String(value).replace(/[^\d.]/g, ''))
  return Number.isFinite(parsed) ? parsed : 0
}

function parsePlatform(value: string): MarketPlatform | undefined {
  return TARGET_PLATFORMS.includes(value as MarketPlatform) ? (value as MarketPlatform) : undefined
}

function normalizeKey(value: string): string {
  return value.toLowerCase().replace(/[\s_-]/g, '')
}

function normalizeMatchText(value: string): string {
  return value.toLowerCase().replace(/[\s_-]+/g, '')
}

function answerIdFromUrl(url: string): string {
  return url.match(/\/answer\/(\d+)/)?.[1] ?? ''
}

function stringFlag(flags: Map<string, string | boolean>, key: string): string {
  const value = flags.get(key)
  return typeof value === 'string' ? value.trim() : ''
}

function clean(value: unknown): string {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''
}

function clampLimit(value: unknown): number {
  const parsed = typeof value === 'string' ? Number(value) : NaN
  if (!Number.isFinite(parsed)) return 10
  return Math.max(1, Math.min(50, Math.floor(parsed)))
}

function escapeMarkdown(value: string): string {
  return value.replace(/\|/g, '\\|')
}

async function pathExists(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath)
    return true
  } catch {
    return false
  }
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
