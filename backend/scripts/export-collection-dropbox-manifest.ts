import fs from 'node:fs/promises'
import path from 'node:path'
import type { MarketPlatform } from '../src/modules/market-demand/market-demand.types.js'

type Args = {
  exportsRoot: string
  outputDir: string
  auditJson: string
  date: string
  limitPerPlatform: number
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

type AuditPlatform = {
  platform: MarketPlatform
  rawSamples: number
  demandSignals: number
  pendingSourceCount: number
  files: number
  importReady: number
}

type ManifestRow = SourcePlanRow & {
  priority: number
  targetCommentRows: number
  targetReplyRows: number
  dropFolder: string
  dropFilePath: string
  preflightCommand: string
  normalizeCommand: string
  normalizedOutputPath: string
  importDryRunCommand: string
  importCommand: string
  acceptanceGate: string
}

const DEFAULT_DATE = localDateStamp()
const TARGET_PLATFORMS: MarketPlatform[] = ['weibo', 'xiaohongshu', 'douyin', 'kuaishou']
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
const PLAN_FILE_NAMES = [
  'weibo-source-plan-20260711.csv',
  'xiaohongshu-source-plan-20260711.csv',
  'douyin-source-plan-20260711.csv',
  'kuaishou-source-plan-20260711.csv',
  'social-source-plan-20260711.csv',
]

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const [plans, audit] = await Promise.all([
    readSourcePlans(args.exportsRoot),
    readAudit(args.auditJson),
  ])
  const rows = buildManifest(plans, audit, args)
  const outputDir = path.resolve(args.outputDir)
  await fs.mkdir(outputDir, { recursive: true })

  const jsonPath = path.join(outputDir, 'collection-dropbox-manifest.json')
  const csvPath = path.join(outputDir, 'collection-dropbox-manifest.csv')
  const markdownPath = path.join(outputDir, 'collection-dropbox-runbook.md')
  await fs.writeFile(jsonPath, `${JSON.stringify({ generatedAt: new Date().toISOString(), rows }, null, 2)}\n`, 'utf-8')
  await fs.writeFile(csvPath, renderCsv(rows), 'utf-8')
  await fs.writeFile(markdownPath, renderMarkdown(rows, audit, args), 'utf-8')

  console.log(
    JSON.stringify(
      {
        outputDir,
        rows: rows.length,
        files: {
          json: jsonPath,
          csv: csvPath,
          markdown: markdownPath,
        },
        platforms: TARGET_PLATFORMS.map((platform) => ({
          platform,
          rows: rows.filter((row) => row.platform === platform).length,
          demandSignals: audit.get(platform)?.demandSignals ?? 0,
        })),
      },
      null,
      2,
    ),
  )
}

function buildManifest(
  plans: SourcePlanRow[],
  audit: Map<MarketPlatform, AuditPlatform>,
  args: Args,
): ManifestRow[] {
  return TARGET_PLATFORMS.flatMap((platform) => {
    const platformAudit = audit.get(platform)
    const platformGapRank = platformAudit?.demandSignals === 0 ? 1000 : Math.max(0, 100 - (platformAudit?.demandSignals ?? 0))
    return plans
      .filter((row) => row.platform === platform && Number(row.totalImported || 0) === 0)
      .sort(comparePlanRows)
      .slice(0, args.limitPerPlatform)
      .map((row, index) => toManifestRow(row, args.exportsRoot, platformGapRank + args.limitPerPlatform - index))
  })
}

function toManifestRow(row: SourcePlanRow, exportsRoot: string, priority: number): ManifestRow {
  const dropFolder = path.resolve(exportsRoot, `${row.platform}-raw`)
  const dropFileName = row.recommendedFileName || `${row.platform}-${safeFileName(row.name || row.sourceId)}.csv`
  const dropFilePath = path.join(dropFolder, dropFileName)
  const normalizedOutputPath = path.join(dropFolder, `normalized-${dropFileName.replace(/\.[^.]+$/, '')}.csv`)
  const preflightCommand = `npx tsx scripts/preflight-authorized-collector-exports.ts --folder ..\\data\\market-demand\\exports\\${row.platform}-raw --platform ${row.platform} --output ..\\data\\market-demand\\reports\\authorized-collector-preflight-${row.platform}-20260711.json --markdown-output ..\\data\\market-demand\\reports\\authorized-collector-preflight-${row.platform}-20260711.md`
  const normalizeCommand = `npx tsx scripts/normalize-social-collector-export.ts --input "${dropFilePath}" --platform ${row.platform} --source-name "${escapeCommand(row.name)}" --source-url "${escapeCommand(row.url)}" --ranking-source "${escapeCommand(row.rankingSource)}" --rank "${escapeCommand(row.rank)}" --heat-score "${escapeCommand(row.heatScore)}" --output "${normalizedOutputPath}" --dry-run`
  const importDryRunCommand = `npx tsx scripts/import-market-comment-folder.ts --folder ..\\data\\market-demand\\exports\\${row.platform}-raw --source-plan ..\\data\\market-demand\\exports\\${row.platform}-source-plan-20260711.csv --platform ${row.platform} --dry-run`
  const importCommand = importDryRunCommand.replace(' --dry-run', '')
  const targetCommentRows = row.platform === 'weibo' ? 100 : row.platform === 'xiaohongshu' ? 80 : 50
  const targetReplyRows = row.platform === 'weibo' || row.platform === 'xiaohongshu' ? 20 : 10
  return {
    ...row,
    priority,
    targetCommentRows,
    targetReplyRows,
    dropFolder,
    dropFilePath,
    preflightCommand,
    normalizeCommand,
    normalizedOutputPath,
    importDryRunCommand,
    importCommand,
    acceptanceGate:
      'ready status; normalizedRows > 0; articleUrlRows > 0; content rows are real comments/replies; no captcha/visitor/export error pages',
  }
}

async function readSourcePlans(exportsRoot: string): Promise<SourcePlanRow[]> {
  const rows: SourcePlanRow[] = []
  for (const fileName of PLAN_FILE_NAMES) {
    const filePath = path.resolve(exportsRoot, fileName)
    if (!(await pathExists(filePath))) continue
    const text = (await fs.readFile(filePath, 'utf-8')).replace(/^\uFEFF/, '')
    rows.push(...parseDelimitedRows(text, detectDelimiter(text)).map(toSourcePlanRow))
  }
  const seen = new Set<string>()
  return rows.filter((row) => {
    if (!TARGET_PLATFORMS.includes(row.platform)) return false
    const key = row.sourceId || `${row.platform}:${row.url}:${row.name}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

async function readAudit(filePath: string): Promise<Map<MarketPlatform, AuditPlatform>> {
  const audit = new Map<MarketPlatform, AuditPlatform>()
  if (!(await pathExists(filePath))) return audit
  const parsed = JSON.parse(await fs.readFile(filePath, 'utf-8')) as {
    platforms?: Array<Partial<AuditPlatform>>
  }
  for (const item of parsed.platforms ?? []) {
    if (!item.platform || !TARGET_PLATFORMS.includes(item.platform)) continue
    audit.set(item.platform, {
      platform: item.platform,
      rawSamples: Number(item.rawSamples ?? 0),
      demandSignals: Number(item.demandSignals ?? 0),
      pendingSourceCount: Number(item.pendingSourceCount ?? 0),
      files: Number(item.files ?? 0),
      importReady: Number(item.importReady ?? 0),
    })
  }
  return audit
}

function toSourcePlanRow(row: Record<string, string>): SourcePlanRow {
  return {
    sourceId: firstValue(row, ['sourceId', 'source_id']),
    platform: parsePlatform(firstValue(row, ['platform'])) ?? 'other',
    name: firstValue(row, ['name', 'sourceName', 'source_name', 'title']),
    url: firstValue(row, ['url', 'link']),
    rankingSource: firstValue(row, ['rankingSource', 'ranking_source']),
    rank: firstValue(row, ['rank', 'rankingRank']),
    heatScore: firstValue(row, ['heatScore', 'heat_score']),
    rankingPublishedAt: firstValue(row, ['rankingPublishedAt', 'ranking_published_at', 'date']),
    totalImported: firstValue(row, ['totalImported', 'total_imported']),
    recommendedFileName: firstValue(row, ['recommendedFileName', 'recommended_file_name', 'file']),
  }
}

function comparePlanRows(a: SourcePlanRow, b: SourcePlanRow): number {
  const rankA = Number(a.rank || Number.MAX_SAFE_INTEGER)
  const rankB = Number(b.rank || Number.MAX_SAFE_INTEGER)
  if (Number.isFinite(rankA) && Number.isFinite(rankB) && rankA !== rankB) return rankA - rankB
  const heatA = Number(a.heatScore || 0)
  const heatB = Number(b.heatScore || 0)
  if (heatA !== heatB) return heatB - heatA
  return a.name.localeCompare(b.name, 'zh-CN')
}

function renderCsv(rows: ManifestRow[]): string {
  const headers: Array<keyof ManifestRow> = [
    'priority',
    'platform',
    'sourceId',
    'name',
    'url',
    'rankingSource',
    'rank',
    'heatScore',
    'rankingPublishedAt',
    'targetCommentRows',
    'targetReplyRows',
    'recommendedFileName',
    'dropFolder',
    'dropFilePath',
    'normalizedOutputPath',
    'acceptanceGate',
    'preflightCommand',
    'importDryRunCommand',
  ]
  return [headers.join(','), ...rows.map((row) => headers.map((header) => csvCell(row[header])).join(','))].join('\n') + '\n'
}

function renderMarkdown(rows: ManifestRow[], audit: Map<MarketPlatform, AuditPlatform>, args: Args): string {
  const lines = [
    '# 采集投递包',
    '',
    `生成时间：${new Date().toISOString()}`,
    '',
    '## 当前缺口',
    '',
    '| 平台 | 已有原始样本 | 有效需求信号 | 待采来源 | 导出文件 | 可导入文件 |',
    '| --- | ---: | ---: | ---: | ---: | ---: |',
    ...TARGET_PLATFORMS.map((platform) => {
      const item = audit.get(platform)
      return `| ${PLATFORM_LABELS[platform]} | ${item?.rawSamples ?? 0} | ${item?.demandSignals ?? 0} | ${
        item?.pendingSourceCount ?? 0
      } | ${item?.files ?? 0} | ${item?.importReady ?? 0} |`
    }),
    '',
    '## 操作顺序',
    '',
    '1. 按下方任务表进入平台，使用公开可见或用户授权登录态导出评论及回复。',
    '2. 导出文件放到对应 `dropFolder`，文件名尽量使用 `recommendedFileName`。',
    '3. 先运行批量预检，只有 `ready` 且内容确认为真实评论/回复后，才进入导入 dry-run。',
    '4. dry-run 匹配来源无误后再执行正式导入。',
    '5. 导入后重跑 `audit-social-comment-exports.ts` 和报告生成命令。',
    '',
    '## 平台预检命令',
    '',
    '```powershell',
    'cd D:\\1052-OS\\backend',
    ...TARGET_PLATFORMS.map(
      (platform) =>
        `npx tsx scripts/preflight-authorized-collector-exports.ts --folder ..\\data\\market-demand\\exports\\${platform}-raw --platform ${platform} --output ..\\data\\market-demand\\reports\\authorized-collector-preflight-${platform}-${args.date}.json --markdown-output ..\\data\\market-demand\\reports\\authorized-collector-preflight-${platform}-${args.date}.md`,
    ),
    '```',
    '',
    '## 优先任务',
    '',
  ]

  for (const platform of TARGET_PLATFORMS) {
    const platformRows = rows.filter((row) => row.platform === platform)
    lines.push(`### ${PLATFORM_LABELS[platform]}`)
    lines.push('')
    lines.push('| 优先级 | 排名 | 热度 | 目标评论 | 目标回复 | 文件名 | 触点 |')
    lines.push('| ---: | ---: | ---: | ---: | ---: | --- | --- |')
    for (const row of platformRows) {
      lines.push(
        `| ${row.priority} | ${row.rank || '-'} | ${row.heatScore || '-'} | ${row.targetCommentRows} | ${
          row.targetReplyRows
        } | \`${row.recommendedFileName}\` | [${escapeMarkdown(row.name || row.url)}](${row.url}) |`,
      )
    }
    lines.push('')
  }

  return `${lines.join('\n')}\n`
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
  const date = stringFlag(flags, 'date') || DEFAULT_DATE
  return {
    exportsRoot: stringFlag(flags, 'exports-root') || stringFlag(flags, 'exportsRoot') || path.resolve('..', 'data', 'market-demand', 'exports'),
    outputDir:
      stringFlag(flags, 'output-dir') ||
      stringFlag(flags, 'outputDir') ||
      path.resolve('..', 'data', 'market-demand', 'exports', 'collection-dropbox', date),
    auditJson:
      stringFlag(flags, 'audit-json') ||
      stringFlag(flags, 'auditJson') ||
      path.resolve('..', 'data', 'market-demand', 'reports', 'social-export-audit-20260711.json'),
    date,
    limitPerPlatform: Number(stringFlag(flags, 'limit-per-platform') || stringFlag(flags, 'limitPerPlatform') || 10),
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

function parsePlatform(value: string): MarketPlatform | undefined {
  return TARGET_PLATFORMS.includes(value as MarketPlatform) ? (value as MarketPlatform) : undefined
}

async function pathExists(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath)
    return true
  } catch {
    return false
  }
}

function safeFileName(value: string): string {
  return clean(value).replace(/[<>:"/\\|?*\x00-\x1F]+/g, '-').replace(/\s+/g, '-').slice(0, 80) || 'source'
}

function escapeCommand(value: string): string {
  return value.replace(/"/g, '\\"')
}

function escapeMarkdown(value: string): string {
  return value.replace(/\|/g, '\\|').replace(/\[/g, '\\[').replace(/\]/g, '\\]').trim()
}

function normalizeKey(value: string): string {
  return value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')
}

function csvCell(value: unknown): string {
  const text = String(value ?? '')
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

function clean(value: unknown): string {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''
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
