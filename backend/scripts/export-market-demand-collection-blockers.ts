import fs from 'node:fs/promises'
import path from 'node:path'
import { config } from '../src/config.js'
import { overlayMarketDemandCollectionBlockersDropboxStatus } from '../src/modules/market-demand/market-demand.collection-blockers.js'
import { getMarketDemandDropboxStatus } from '../src/modules/market-demand/market-demand.dropbox.js'
import type { MarketPlatform } from '../src/modules/market-demand/market-demand.types.js'

type Args = {
  date: string
  output: string
  csvOutput: string
  jsonOutput: string
}

type CompletionAudit = {
  status?: string
  failedGates?: number
  missingRequiredPlatforms?: MarketPlatform[]
  platforms?: Array<{
    platform: MarketPlatform
    label: string
    rawSamples: number
    demandSignals: number
    replies: number
    requiredForCompletion: boolean
    status: 'pass' | 'warn' | 'fail'
  }>
}

type OutputAudit = {
  summary?: {
    seeds: number
    ready: number
    needsReview: number
    missing: number
    supportedFiles: number
    normalizedRows: number
    replyRows: number
    platformsMissing: MarketPlatform[]
  }
  seeds?: Array<{
    platform: MarketPlatform
    seedId: string
    mode: 'search' | 'detail'
    status: 'missing' | 'ready' | 'needs-review'
    commandFile: string
    saveDataPath: string
    expectedOutputFileName: string
    supportedFiles: number
    normalizedRows: number
    articleUrlRows: number
    replyRows: number
    warnings: string[]
    nextAction: string
  }>
}

type FirstSampleWorkbench = {
  generatedAt?: string
  runnerDir?: string
  dispatchDir?: string
  summary?: {
    seeds: number
    platforms: number
    targetCommentRows: number
    targetReplyRows: number
    currentOutputReady: number
    currentOutputMissing: number
  }
  rows?: Array<{
    platform: MarketPlatform
    platformLabel: string
    seedId: string
    mode: 'search' | 'detail'
    taskName: string
    rankingSource: string
    rank: string
    heatScore: string
    keyword: string
    seedUrl: string
    commandPath: string
    seedCommandPath?: string
    saveDataPath: string
    expectedOutputFileName: string
    dropFilePath: string
    targetCommentRows: number
    targetReplyRows: number
    auditStatus: string
    normalizedRows: number
    replyRows: number
    warnings: string[]
  }>
  acceptanceChecks?: string[]
}

type LedgerRow = {
  seedId: string
  platform: MarketPlatform
  status: string
  currentPage: string
  resumeFromPage: string
  currentCommentRows: string
  currentReplyRows: string
  targetCommentRows: string
  targetReplyRows: string
  outputFilePath: string
  notes: string
  nextAction: string
}

type BlockerRow = {
  platform: MarketPlatform
  platformLabel: string
  platformStatus: 'pass' | 'warn' | 'fail' | 'unknown'
  seedId: string
  mode: 'search' | 'detail' | ''
  taskName: string
  rankingSource: string
  rank: string
  heatScore: string
  seedUrl: string
  commandPath: string
  saveDataPath: string
  expectedOutputFileName: string
  dropFilePath: string
  auditStatus: 'missing' | 'ready' | 'needs-review' | 'not-planned'
  ledgerStatus: string
  currentPage: string
  resumeFromPage: string
  normalizedRows: number
  replyRows: number
  targetCommentRows: number
  targetReplyRows: number
  warnings: string[]
  action: string
}

type CollectionBlockers = {
  generatedAt: string
  objective: '客户需求报告'
  status: 'ready-for-closeout' | 'blocked-by-missing-returns' | 'blocked-by-review' | 'missing-workbench'
  paths: {
    completionAudit: string
    outputAudit: string
    firstSampleWorkbench: string
    ledgerCsv: string
  }
  summary: {
    completionStatus: string
    failedGates: number
    missingRequiredPlatforms: MarketPlatform[]
    readyOutputs: number
    needsReviewOutputs: number
    missingOutputs: number
    blockerRows: number
    targetCommentRows: number
    targetReplyRows: number
  }
  rows: BlockerRow[]
  acceptanceChecks: string[]
  nextActions: string[]
}

const DEFAULT_DATE = localDateStamp()
const DEFAULT_BASE = path.join(
  config.dataDir,
  'market-demand',
  'reports',
  `market-demand-collection-blockers-${DEFAULT_DATE}`,
)
const REQUIRED_PLATFORMS: MarketPlatform[] = ['weibo', 'xiaohongshu', 'douyin', 'kuaishou']
const PLATFORM_LABELS: Record<MarketPlatform, string> = {
  wechat: '公众号',
  weibo: '微博',
  xiaohongshu: '小红书',
  douyin: '抖音',
  kuaishou: '快手',
  bilibili: 'B站',
  zhihu: '知乎',
  v2ex: 'V2EX',
  stackexchange: 'StackExchange',
  other: '其他',
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const baseBlockers = await buildCollectionBlockers(args)
  const blockers = overlayMarketDemandCollectionBlockersDropboxStatus(
    baseBlockers,
    await getMarketDemandDropboxStatus(),
  ) as CollectionBlockers
  await writeText(args.jsonOutput, `${JSON.stringify(blockers, null, 2)}\n`)
  await writeText(args.output, renderMarkdown(blockers))
  await writeText(args.csvOutput, renderCsv(blockers.rows))

  console.log(
    JSON.stringify(
      {
        output: path.resolve(args.output),
        csvOutput: path.resolve(args.csvOutput),
        jsonOutput: path.resolve(args.jsonOutput),
        status: blockers.status,
        missingRequiredPlatforms: blockers.summary.missingRequiredPlatforms,
        readyOutputs: blockers.summary.readyOutputs,
        needsReviewOutputs: blockers.summary.needsReviewOutputs,
        missingOutputs: blockers.summary.missingOutputs,
        blockerRows: blockers.summary.blockerRows,
      },
      null,
      2,
    ),
  )
}

async function buildCollectionBlockers(args: Args): Promise<CollectionBlockers> {
  const reportDir = path.join(config.dataDir, 'market-demand', 'reports')
  const completionAuditPath = path.join(reportDir, `customer-demand-completion-audit-${args.date}.json`)
  const outputAuditPath = path.join(reportDir, `market-demand-mediacrawler-output-audit-${args.date}.json`)
  const firstSampleWorkbenchPath = path.join(reportDir, `market-demand-first-sample-workbench-${args.date}.json`)
  const ledgerCsvPath = path.join(reportDir, `market-demand-collector-run-ledger-${args.date}.csv`)

  const [completionAudit, outputAudit, workbench, ledgerRows] = await Promise.all([
    readJson<CompletionAudit>(completionAuditPath),
    readJson<OutputAudit>(outputAuditPath),
    readJson<FirstSampleWorkbench>(firstSampleWorkbenchPath),
    readLedgerRows(ledgerCsvPath),
  ])

  const requiredFailures = requiredMissingPlatforms(completionAudit, outputAudit)
  const workbenchRows = workbench?.rows ?? []
  const auditBySeed = new Map((outputAudit?.seeds ?? []).map((seed) => [seed.seedId, seed]))
  const ledgerBySeed = new Map(ledgerRows.map((row) => [row.seedId, row]))
  const completionByPlatform = new Map((completionAudit?.platforms ?? []).map((item) => [item.platform, item]))

  const rows = requiredFailures.map((platform) => {
    const plannedRows = workbenchRows.filter((row) => row.platform === platform)
    const selected =
      plannedRows.find((row) => {
        const audit = auditBySeed.get(row.seedId)
        return audit?.status === 'needs-review' || audit?.status === 'missing' || row.auditStatus !== 'ready'
      }) ?? plannedRows[0]
    return blockerRow(platform, selected, auditBySeed.get(selected?.seedId ?? ''), ledgerBySeed.get(selected?.seedId ?? ''), completionByPlatform.get(platform))
  })

  const status = collectionStatus(rows, workbenchRows.length)
  const summary = {
    completionStatus: completionAudit?.status ?? 'unknown',
    failedGates: completionAudit?.failedGates ?? requiredFailures.length,
    missingRequiredPlatforms: requiredFailures,
    readyOutputs: outputAudit?.summary?.ready ?? 0,
    needsReviewOutputs: outputAudit?.summary?.needsReview ?? 0,
    missingOutputs: outputAudit?.summary?.missing ?? 0,
    blockerRows: rows.length,
    targetCommentRows: rows.reduce((sum, row) => sum + row.targetCommentRows, 0),
    targetReplyRows: rows.reduce((sum, row) => sum + row.targetReplyRows, 0),
  }

  const blockers: CollectionBlockers = {
    generatedAt: new Date().toISOString(),
    objective: '客户需求报告',
    status,
    paths: {
      completionAudit: completionAuditPath,
      outputAudit: outputAuditPath,
      firstSampleWorkbench: firstSampleWorkbenchPath,
      ledgerCsv: ledgerCsvPath,
    },
    summary,
    rows,
    acceptanceChecks: readableAcceptanceChecks(workbench),
    nextActions: [],
  }
  blockers.nextActions = readableNextActions(blockers)
  return blockers
}

function blockerRow(
  platform: MarketPlatform,
  selected: FirstSampleWorkbench['rows'][number] | undefined,
  audit: OutputAudit['seeds'][number] | undefined,
  ledger: LedgerRow | undefined,
  completionPlatform: CompletionAudit['platforms'][number] | undefined,
): BlockerRow {
  const auditStatus = audit?.status ?? (selected ? normalizeAuditStatus(selected.auditStatus) : 'not-planned')
  const normalizedRows = audit?.normalizedRows ?? selected?.normalizedRows ?? 0
  const replyRows = audit?.replyRows ?? selected?.replyRows ?? 0
  const targetCommentRows = selected?.targetCommentRows ?? numberText(ledger?.targetCommentRows)
  const targetReplyRows = selected?.targetReplyRows ?? numberText(ledger?.targetReplyRows)
  return {
    platform,
    platformLabel: selected?.platformLabel ?? completionPlatform?.label ?? PLATFORM_LABELS[platform],
    platformStatus: completionPlatform?.status ?? 'unknown',
    seedId: selected?.seedId ?? '',
    mode: selected?.mode ?? '',
    taskName: selected?.taskName ?? '',
    rankingSource: selected?.rankingSource ?? '',
    rank: selected?.rank ?? '',
    heatScore: selected?.heatScore ?? '',
    seedUrl: selected?.seedUrl ?? '',
    commandPath: safePlatformRunCommand(platform, selected),
    saveDataPath: audit?.saveDataPath ?? selected?.saveDataPath ?? '',
    expectedOutputFileName: audit?.expectedOutputFileName ?? selected?.expectedOutputFileName ?? '',
    dropFilePath: selected?.dropFilePath ?? '',
    auditStatus,
    ledgerStatus: ledger?.status ?? '',
    currentPage: ledger?.currentPage ?? '',
    resumeFromPage: ledger?.resumeFromPage ?? '',
    normalizedRows,
    replyRows,
    targetCommentRows,
    targetReplyRows,
    warnings: [...(selected?.warnings ?? []), ...(audit?.warnings ?? [])].filter(Boolean),
    action: readableRowAction(auditStatus, platform, selected, audit, ledger),
  }
}

function requiredMissingPlatforms(completionAudit: CompletionAudit | null, outputAudit: OutputAudit | null): MarketPlatform[] {
  const fromCompletion =
    completionAudit?.platforms
      ?.filter((item) => item.requiredForCompletion && item.status !== 'pass')
      .map((item) => item.platform) ?? []
  if (fromCompletion.length) return uniquePlatforms(fromCompletion)
  const explicitMissing = completionAudit?.missingRequiredPlatforms ?? outputAudit?.summary?.platformsMissing ?? []
  return uniquePlatforms(explicitMissing.length ? explicitMissing : REQUIRED_PLATFORMS)
}

function collectionStatus(rows: BlockerRow[], workbenchRowCount: number): CollectionBlockers['status'] {
  if (workbenchRowCount === 0) return 'missing-workbench'
  if (rows.length === 0 || rows.every((row) => row.auditStatus === 'ready')) return 'ready-for-closeout'
  if (rows.some((row) => row.auditStatus === 'needs-review')) return 'blocked-by-review'
  return 'blocked-by-missing-returns'
}

function safePlatformRunCommand(
  platform: MarketPlatform,
  selected: FirstSampleWorkbench['rows'][number] | undefined,
): string {
  const launcher = path.join(path.resolve(config.dataDir, '..'), 'tools', 'market-demand-run-required-platform-sample.cmd')
  const seedCommandPath = selected?.seedCommandPath || (selected?.commandPath?.includes(`${path.sep}seeds${path.sep}`) ? selected.commandPath : '')
  if (!seedCommandPath) return `${launcher} ${platform}`
  const runnerDir = path.dirname(path.dirname(seedCommandPath))
  return `${launcher} ${platform} --runner "${runnerDir}"`
}

function rowAction(
  auditStatus: BlockerRow['auditStatus'],
  selected: FirstSampleWorkbench['rows'][number] | undefined,
  audit: OutputAudit['seeds'][number] | undefined,
  ledger: LedgerRow | undefined,
): string {
  if (!selected) return '先重新生成首轮样本工作台，再补齐该平台的种子命令。'
  if (auditStatus === 'ready') {
    return '输出已通过审计；运行 closeout dry-run，确认匹配后再 stage/import。'
  }
  if (auditStatus === 'needs-review') {
    const warning = audit?.warnings?.[0] || selected.warnings?.[0] || '字段或内容需要复核'
    return `复核输出：${warning}；修正后重跑输出审计。`
  }
  if (ledger?.status === 'stalled' || ledger?.status === 'partial') {
    const resume = ledger.resumeFromPage || ledger.currentPage
    return resume
      ? `从第 ${resume} 页继续采集，补足评论/回复后把文件放入保存目录。`
      : '按台账断点继续采集，补足评论/回复后把文件放入保存目录。'
  }
  return `运行 ${selected.commandPath || selected.seedId}，完成正常登录/授权后导出真实评论及回复到保存目录。`
}

function acceptanceChecks(workbench: FirstSampleWorkbench | null): string[] {
  const fromWorkbench = workbench?.acceptanceChecks?.filter(Boolean) ?? []
  const base = [
    '必须是真实评论/回复行，不接受截图、热榜标题、搜索页摘要或水印下载器输出替代。',
    '每行至少保留 platform/sourceName/articleTitle/articleUrl/author/content/replyTo/publishedAt。',
    'replyTo 用于证明二级回复关系；平台确实没有回复时才可为空。',
    '导出后先跑输出审计和 closeout dry-run，确认 ready 后再写入投递箱并导入分析层。',
  ]
  return [...new Set([...fromWorkbench, ...base])]
}

function nextActions(blockers: CollectionBlockers): string[] {
  if (blockers.status === 'ready-for-closeout') {
    return [
      '运行 tools\\market-demand-closeout-after-collection.cmd --check-only 复核匹配。',
      '复核无误后运行 tools\\market-demand-closeout-after-collection.cmd --commit 导入证据并刷新报告。',
    ]
  }
  if (blockers.status === 'missing-workbench') {
    return ['运行 tools\\market-demand-operator-console.cmd --check-only 重新生成首轮样本工作台和命令包。']
  }
  const actions = blockers.rows.map((row) => `${row.platformLabel}: ${row.action}`)
  actions.push('完成任一平台采集后，把导出文件放入对应 saveDataPath 或 collector-return-inbox，再重跑本战情单。')
  actions.push('不要把外部下载器、截图、热榜页或搜索结果当作客户需求证据；只有可追溯评论/回复行能进入最终报告。')
  return actions
}

function readableRowAction(
  auditStatus: BlockerRow['auditStatus'],
  platform: MarketPlatform,
  selected: FirstSampleWorkbench['rows'][number] | undefined,
  audit: OutputAudit['seeds'][number] | undefined,
  ledger: LedgerRow | undefined,
): string {
  if (!selected) return '先重新生成首轮样本工作台，再补齐该平台的种子命令。'
  if (auditStatus === 'ready') {
    return '输出已通过审计；运行 closeout dry-run，确认匹配后再 stage/import。'
  }
  if (auditStatus === 'needs-review') {
    const warning = audit?.warnings?.[0] || selected.warnings?.[0] || '字段或内容需要复核'
    return `复核输出：${warning}；修正后重跑输出审计。`
  }
  if (ledger?.status === 'stalled' || ledger?.status === 'partial') {
    const resume = ledger.resumeFromPage || ledger.currentPage
    return resume
      ? `从第 ${resume} 页继续采集，补足评论/回复后把文件放入保存目录。`
      : '按台账断点继续采集，补足评论/回复后把文件放入保存目录。'
  }
  return `运行 ${safePlatformRunCommand(platform, selected)}，完成正常登录/授权后导出真实评论及回复到保存目录。`
}

function readableAcceptanceChecks(workbench: FirstSampleWorkbench | null): string[] {
  const fromWorkbench = workbench?.acceptanceChecks?.filter(Boolean) ?? []
  const base = [
    '必须是真实评论/回复行，不接受截图、热榜标题、搜索页摘要或媒体下载器输出替代。',
    '每行至少保留 platform/sourceName/articleTitle/articleUrl/author/content/replyTo/publishedAt。',
    'replyTo 用于证明二级回复关系；平台确实没有回复时才可为空。',
    '导出后先跑输出审计和 closeout dry-run，确认 ready 后再写入投递箱并导入分析层。',
  ]
  return [...new Set([...fromWorkbench, ...base])]
}

function readableNextActions(blockers: CollectionBlockers): string[] {
  if (blockers.status === 'ready-for-closeout') {
    return [
      '运行 tools\\market-demand-closeout-after-collection.cmd --check-only 复核匹配。',
      '复核无误后运行 tools\\market-demand-closeout-after-collection.cmd --commit 导入证据并刷新报告。',
    ]
  }
  if (blockers.status === 'missing-workbench') {
    return ['运行 tools\\market-demand-operator-console.cmd --check-only 重新生成首轮样本工作台和命令包。']
  }
  const actions = blockers.rows.map((row) => `${row.platformLabel}: ${row.action}`)
  actions.push('完成任一平台采集后，把导出文件放入对应 saveDataPath 或 collector-return-inbox，再重跑本阻塞清单。')
  actions.push('不要把外部下载器、截图、热榜页或搜索结果当作客户需求证据；只有可追溯评论/回复行能进入最终报告。')
  return actions
}

function renderMarkdown(blockers: CollectionBlockers): string {
  const lines = [
    '# Market Demand Collection Blockers',
    '',
    `Generated: ${blockers.generatedAt}`,
    `Objective: ${blockers.objective}`,
    `Status: ${blockers.status}`,
    '',
    '## Summary',
    '',
    `- completion status: ${blockers.summary.completionStatus}`,
    `- failed gates: ${blockers.summary.failedGates}`,
    `- missing required platforms: ${blockers.summary.missingRequiredPlatforms.map((platform) => PLATFORM_LABELS[platform] ?? platform).join(', ') || 'none'}`,
    `- MediaCrawler outputs ready / needs review / missing: ${blockers.summary.readyOutputs} / ${blockers.summary.needsReviewOutputs} / ${blockers.summary.missingOutputs}`,
    `- first unblock target rows: ${blockers.summary.targetCommentRows} comments / ${blockers.summary.targetReplyRows} replies`,
    '',
    '## Blocking Platforms',
    '',
    '| Platform | Seed | Status | Target | Current | Command | Save path | Action |',
    '| --- | --- | --- | ---: | ---: | --- | --- | --- |',
    ...blockers.rows.map(
      (row) =>
        `| ${escapePipe(row.platformLabel)} | ${escapePipe(row.seedId || row.taskName || 'unplanned')} | ${escapePipe(row.auditStatus)} | ${row.targetCommentRows}/${row.targetReplyRows} | ${row.normalizedRows}/${row.replyRows} | ${escapePipe(row.commandPath)} | ${escapePipe(row.saveDataPath)} | ${escapePipe(row.action)} |`,
    ),
    '',
    '## Acceptance Checks',
    '',
    ...blockers.acceptanceChecks.map((item, index) => `${index + 1}. ${item}`),
    '',
    '## Next Actions',
    '',
    ...blockers.nextActions.map((item, index) => `${index + 1}. ${item}`),
    '',
    '## Source Files',
    '',
    `- completion audit: ${blockers.paths.completionAudit}`,
    `- output audit: ${blockers.paths.outputAudit}`,
    `- first sample workbench: ${blockers.paths.firstSampleWorkbench}`,
    `- ledger CSV: ${blockers.paths.ledgerCsv}`,
    '',
  ]
  return lines.join('\n')
}

function renderCsv(rows: BlockerRow[]): string {
  const headers: Array<keyof BlockerRow> = [
    'platform',
    'platformLabel',
    'platformStatus',
    'seedId',
    'mode',
    'taskName',
    'rankingSource',
    'rank',
    'heatScore',
    'seedUrl',
    'commandPath',
    'saveDataPath',
    'expectedOutputFileName',
    'dropFilePath',
    'auditStatus',
    'ledgerStatus',
    'currentPage',
    'resumeFromPage',
    'normalizedRows',
    'replyRows',
    'targetCommentRows',
    'targetReplyRows',
    'warnings',
    'action',
  ]
  return `${[headers.join(','), ...rows.map((row) => headers.map((header) => csvCell(row[header])).join(','))].join('\n')}\n`
}

async function readLedgerRows(filePath: string): Promise<LedgerRow[]> {
  const text = await fs.readFile(filePath, 'utf-8').catch(() => '')
  if (!text.trim()) return []
  const records = parseCsv(text)
  const [headers = [], ...rows] = records
  return rows
    .map((cells) => {
      const value = Object.fromEntries(headers.map((header, index) => [header.replace(/^\uFEFF/, ''), cells[index] ?? '']))
      return {
        seedId: value.seedId ?? '',
        platform: (value.platform || 'other') as MarketPlatform,
        status: value.status ?? '',
        currentPage: value.currentPage ?? '',
        resumeFromPage: value.resumeFromPage ?? '',
        currentCommentRows: value.currentCommentRows ?? '',
        currentReplyRows: value.currentReplyRows ?? '',
        targetCommentRows: value.targetCommentRows ?? '',
        targetReplyRows: value.targetReplyRows ?? '',
        outputFilePath: value.outputFilePath ?? '',
        notes: value.notes ?? '',
        nextAction: value.nextAction ?? '',
      }
    })
    .filter((row) => row.seedId)
}

function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let inQuotes = false
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]
    const next = text[index + 1]
    if (char === '"') {
      if (inQuotes && next === '"') {
        cell += '"'
        index += 1
      } else {
        inQuotes = !inQuotes
      }
      continue
    }
    if (char === ',' && !inQuotes) {
      row.push(cell)
      cell = ''
      continue
    }
    if ((char === '\n' || char === '\r') && !inQuotes) {
      if (char === '\r' && next === '\n') index += 1
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
      continue
    }
    cell += char
  }
  if (cell || row.length) {
    row.push(cell)
    rows.push(row)
  }
  return rows.filter((item) => item.some((cellValue) => cellValue.trim()))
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
  const base = path.join(config.dataDir, 'market-demand', 'reports', `market-demand-collection-blockers-${date}`)
  return {
    date,
    output: stringFlag(flags, 'output') || stringFlag(flags, 'markdown-output') || (date === DEFAULT_DATE ? `${DEFAULT_BASE}.md` : `${base}.md`),
    csvOutput: stringFlag(flags, 'csv-output') || stringFlag(flags, 'csvOutput') || (date === DEFAULT_DATE ? `${DEFAULT_BASE}.csv` : `${base}.csv`),
    jsonOutput: stringFlag(flags, 'json-output') || stringFlag(flags, 'jsonOutput') || (date === DEFAULT_DATE ? `${DEFAULT_BASE}.json` : `${base}.json`),
  }
}

async function readJson<T>(filePath: string): Promise<T | null> {
  try {
    return JSON.parse(await fs.readFile(filePath, 'utf-8')) as T
  } catch {
    return null
  }
}

function uniquePlatforms(platforms: MarketPlatform[]): MarketPlatform[] {
  return [...new Set(platforms)].filter((platform) => REQUIRED_PLATFORMS.includes(platform))
}

function normalizeAuditStatus(value: string): BlockerRow['auditStatus'] {
  if (value === 'ready' || value === 'needs-review' || value === 'missing') return value
  return 'missing'
}

function numberText(value: string | undefined): number {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : 0
}

function stringFlag(flags: Map<string, string | boolean>, key: string): string {
  const value = flags.get(key)
  return typeof value === 'string' ? value.trim() : ''
}

function csvCell(value: unknown): string {
  const text = Array.isArray(value) ? value.join('; ') : String(value ?? '')
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

function escapePipe(value: unknown): string {
  return String(value ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ')
}

async function writeText(filePath: string, text: string) {
  const absolute = path.resolve(filePath)
  await fs.mkdir(path.dirname(absolute), { recursive: true })
  await fs.writeFile(absolute, text, 'utf-8')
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
  console.error(error)
  process.exit(1)
})
