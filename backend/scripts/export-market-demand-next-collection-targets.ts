import fs from 'node:fs/promises'
import path from 'node:path'
import { config } from '../src/config.js'
import {
  getMarketDemandCollectorReturnGapChecklist,
  type MarketDemandCollectorReturnGapChecklist,
  type MarketDemandCollectorReturnGapChecklistItem,
} from '../src/modules/market-demand/market-demand.collector-return-gap-checklist.js'
import { getMarketDemandEvidenceSnapshot } from '../src/modules/market-demand/market-demand.evidence-snapshot.js'

type Args = {
  outputDir: string
  output: string
  markdownOutput: string
  csvOutput: string
  perPlatform: number
  date: string
}

type CollectionTarget = {
  isNextTarget: boolean
  priority: number
  order: number
  platform: string
  platformLabel: string
  seedId: string
  status: string
  rank: string
  heatScore: string
  taskName: string
  seedUrl: string
  targetCommentRows: number
  targetReplyRows: number
  normalizedRows: number
  replyRows: number
  expectedFileName: string
  templatePath: string
  templateExists: boolean
  returnFilePath: string
  dropFilePath: string
  collectorRoute: string
  nextAction: string
  acceptanceGate: string
  authStatus: string
  diagnosisStatus: string
  loginConfirmed: boolean
  loginConfirmedAfterFailure: boolean
  authNextAction: string
  loginConfirmationNextAction: string
  warnings: string[]
}

type NextCollectionTargetsReport = {
  generatedAt: string
  dispatchDir: string
  templateDir: string
  inbox: string
  outputs: {
    json: string
    markdown: string
    csv: string
  }
  summary: {
    totalTasks: number
    gapTasks: number
    nextTargets: number
    targetCommentRows: number
    targetReplyRows: number
    nextTargetCommentRows: number
    nextTargetReplyRows: number
    authReadyNextTargets: number
    loginBlockedNextTargets: number
    platforms: Array<{
      platform: string
      label: string
      total: number
      missing: number
      needsReview: number
      ready: number
      nextTargets: number
      authReadyNextTargets: number
      loginBlockedNextTargets: number
      targetCommentRows: number
      targetReplyRows: number
    }>
  }
  nextTargets: CollectionTarget[]
  allGaps: CollectionTarget[]
  nextCommands: string[]
  acceptanceRules: string[]
}

const DATE = localDateStamp()

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const report = await exportNextCollectionTargets(args)
  console.log(
    JSON.stringify(
      {
        output: path.resolve(report.outputs.json),
        markdownOutput: path.resolve(report.outputs.markdown),
        csvOutput: path.resolve(report.outputs.csv),
        dispatchDir: path.resolve(report.dispatchDir),
        templateDir: path.resolve(report.templateDir),
        inbox: path.resolve(report.inbox),
        gapTasks: report.summary.gapTasks,
        nextTargets: report.summary.nextTargets,
        nextTargetCommentRows: report.summary.nextTargetCommentRows,
        nextTargetReplyRows: report.summary.nextTargetReplyRows,
        platforms: report.summary.platforms.map((platform) => ({
          platform: platform.platform,
          missing: platform.missing,
          needsReview: platform.needsReview,
          nextTargets: platform.nextTargets,
        })),
      },
      null,
      2,
    ),
  )
}

async function exportNextCollectionTargets(args: Args): Promise<NextCollectionTargetsReport> {
  await fs.mkdir(args.outputDir, { recursive: true })
  const [checklist, evidenceSnapshot] = await Promise.all([
    getMarketDemandCollectorReturnGapChecklist(),
    getMarketDemandEvidenceSnapshot({ date: args.date }),
  ])
  const dispatchDir = checklist.dispatchPack?.outputDir ?? ''
  const templateDir = dispatchDir ? path.join(dispatchDir, '98-return-file-templates') : ''
  const inbox = path.join(config.dataDir, 'market-demand', 'collector-return-inbox')
  const authByPlatform = new Map(evidenceSnapshot.requiredPlatforms.map((platform) => [platform.platform, platform]))

  const allGaps = await buildTargets(checklist, templateDir, authByPlatform)
  const nextTargets = selectNextTargets(allGaps, args.perPlatform)
  const nextKeys = new Set(nextTargets.map((target) => targetKey(target)))
  const rows = allGaps.map((target) => ({ ...target, isNextTarget: nextKeys.has(targetKey(target)) }))
  const report: NextCollectionTargetsReport = {
    generatedAt: new Date().toISOString(),
    dispatchDir,
    templateDir,
    inbox,
    outputs: {
      json: path.resolve(args.output),
      markdown: path.resolve(args.markdownOutput),
      csv: path.resolve(args.csvOutput),
    },
    summary: summarize(checklist, rows),
    nextTargets: rows.filter((row) => row.isNextTarget),
    allGaps: rows,
    nextCommands: [
      'tools\\market-demand-operator-console.cmd',
      'tools\\market-demand-login-confirm-and-collect.cmd --iterations 1 --interval 300',
      'tools\\market-demand-after-export.cmd --check-only --no-pause',
      'tools\\market-demand-after-export.cmd --commit',
    ],
    acceptanceRules: [
      '只接收正常授权可见范围内导出的真实评论及回复。',
      '每行必须有可追溯 articleUrl/sourceUrl/postUrl/noteUrl/videoUrl 之一。',
      '回复行必须保留 replyTo 或等价父评论关系。',
      '不要上传空模板、榜单标题、搜索结果页、登录页、验证码页、错误页或工具日志。',
      '先 dry-run 预检，acceptedPreview 或 localReady 大于 0 后再 commit。',
    ],
  }

  await writeText(args.output, `${JSON.stringify(report, null, 2)}\n`)
  await writeText(args.markdownOutput, renderMarkdown(report))
  await writeText(args.csvOutput, renderCsv(report.allGaps))
  return report
}

async function buildTargets(
  checklist: MarketDemandCollectorReturnGapChecklist,
  templateDir: string,
  authByPlatform: Map<string, Awaited<ReturnType<typeof getMarketDemandEvidenceSnapshot>>['requiredPlatforms'][number]>,
): Promise<CollectionTarget[]> {
  const gaps = checklist.items
    .filter((item) => item.status === 'missing' || item.status === 'needs-review')
    .sort((left, right) => itemPriority(left) - itemPriority(right) || left.order - right.order)

  return Promise.all(
    gaps.map(async (item, index) => {
      const templatePath = templateDir ? path.join(templateDir, item.platform, path.basename(item.expectedFileName)) : ''
      const auth = authByPlatform.get(item.platform)
      return {
        isNextTarget: false,
        priority: index + 1,
        order: item.order,
        platform: item.platform,
        platformLabel: item.platformLabel,
        seedId: item.seedId,
        status: item.status,
        rank: item.rank,
        heatScore: item.heatScore,
        taskName: item.taskName,
        seedUrl: item.seedUrl,
        targetCommentRows: item.targetCommentRows,
        targetReplyRows: item.targetReplyRows,
        normalizedRows: item.normalizedRows,
        replyRows: item.replyRows,
        expectedFileName: item.expectedFileName,
        templatePath,
        templateExists: templatePath ? await exists(templatePath) : false,
        returnFilePath: item.returnFilePath,
        dropFilePath: item.dropFilePath,
        collectorRoute: item.collectorRoute,
        nextAction: item.nextAction,
        acceptanceGate: item.acceptanceGate,
        authStatus: auth?.authStatus ?? '',
        diagnosisStatus: auth?.diagnosisStatus ?? '',
        loginConfirmed: Boolean(auth?.loginConfirmed),
        loginConfirmedAfterFailure: Boolean(auth?.loginConfirmedAfterFailure),
        authNextAction: auth?.authNextAction ?? '',
        loginConfirmationNextAction: auth?.loginConfirmationNextAction ?? '',
        warnings: item.warnings,
      }
    }),
  )
}

function selectNextTargets(rows: CollectionTarget[], perPlatform: number): CollectionTarget[] {
  const byPlatform = new Map<string, CollectionTarget[]>()
  for (const row of rows) {
    const platformRows = byPlatform.get(row.platform) ?? []
    platformRows.push(row)
    byPlatform.set(row.platform, platformRows)
  }
  return [...byPlatform.values()].flatMap((platformRows) => platformRows.slice(0, perPlatform))
}

function summarize(
  checklist: MarketDemandCollectorReturnGapChecklist,
  rows: CollectionTarget[],
): NextCollectionTargetsReport['summary'] {
  return {
    totalTasks: checklist.summary.total,
    gapTasks: rows.length,
    nextTargets: rows.filter((row) => row.isNextTarget).length,
    targetCommentRows: rows.reduce((sum, row) => sum + row.targetCommentRows, 0),
    targetReplyRows: rows.reduce((sum, row) => sum + row.targetReplyRows, 0),
    nextTargetCommentRows: rows
      .filter((row) => row.isNextTarget)
      .reduce((sum, row) => sum + row.targetCommentRows, 0),
    nextTargetReplyRows: rows
      .filter((row) => row.isNextTarget)
      .reduce((sum, row) => sum + row.targetReplyRows, 0),
    authReadyNextTargets: rows.filter((row) => row.isNextTarget && isAuthReady(row)).length,
    loginBlockedNextTargets: rows.filter((row) => row.isNextTarget && !isAuthReady(row)).length,
    platforms: checklist.summary.platforms.map((platform) => {
      const platformRows = rows.filter((row) => row.platform === platform.platform)
      const nextRows = platformRows.filter((row) => row.isNextTarget)
      return {
        platform: platform.platform,
        label: platform.label,
        total: platform.total,
        missing: platform.missing,
        needsReview: platform.needsReview,
        ready: platform.ready,
        nextTargets: nextRows.length,
        authReadyNextTargets: nextRows.filter(isAuthReady).length,
        loginBlockedNextTargets: nextRows.filter((row) => !isAuthReady(row)).length,
        targetCommentRows: platformRows.reduce((sum, row) => sum + row.targetCommentRows, 0),
        targetReplyRows: platformRows.reduce((sum, row) => sum + row.targetReplyRows, 0),
      }
    }),
  }
}

function renderMarkdown(report: NextCollectionTargetsReport): string {
  return [
    '# 市场需求下一批采集目标',
    '',
    `生成时间：${report.generatedAt}`,
    `派发包：${report.dispatchDir || '未生成'}`,
    `模板目录：${report.templateDir || '未生成'}`,
    `回传箱：${report.inbox}`,
    '',
    '## 总览',
    '',
    `- 缺口任务：${report.summary.gapTasks}/${report.summary.totalTasks}`,
    `- 下一批触点：${report.summary.nextTargets}`,
    `- 下一批目标评论/回复：${report.summary.nextTargetCommentRows}/${report.summary.nextTargetReplyRows}`,
    `- 下一批授权可尝试/需登录确认：${report.summary.authReadyNextTargets}/${report.summary.loginBlockedNextTargets}`,
    `- 全部缺口目标评论/回复：${report.summary.targetCommentRows}/${report.summary.targetReplyRows}`,
    '',
    '## 平台缺口',
    '',
    '| 平台 | 缺口 | 需复核 | ready | 下一批 | 授权可尝试 | 需登录确认 | 目标评论 | 目标回复 |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
    ...report.summary.platforms.map(
      (platform) =>
        `| ${platform.label} | ${platform.missing} | ${platform.needsReview} | ${platform.ready} | ${platform.nextTargets} | ${platform.authReadyNextTargets} | ${platform.loginBlockedNextTargets} | ${platform.targetCommentRows} | ${platform.targetReplyRows} |`,
    ),
    '',
    '## 下一批优先采集',
    '',
    '| 平台 | seed | 授权 | 诊断 | 登录确认 | 排名 | 标题 | 目标评论/回复 | 模板 | 回传文件名 | 入口 |',
    '| --- | --- | --- | --- | --- | ---: | --- | ---: | --- | --- | --- |',
    ...(report.nextTargets.length
      ? report.nextTargets.map(
          (target) =>
            `| ${target.platformLabel} | ${target.seedId} | ${escapePipe(authLabel(target))} | ${escapePipe(target.diagnosisStatus || 'none')} | ${target.loginConfirmedAfterFailure ? '已确认' : '未确认'} | ${escapePipe(target.rank)} | ${escapePipe(target.taskName)} | ${target.targetCommentRows}/${target.targetReplyRows} | ${target.templateExists ? '有' : '缺'} | ${escapePipe(target.expectedFileName)} | ${escapePipe(target.seedUrl)} |`,
        )
      : ['| - | - | - | - | - | - | - | 0/0 | - | - | - |']),
    '',
    '## 登录/授权处理',
    '',
    ...report.nextTargets.map((target, index) =>
      `${index + 1}. ${target.platformLabel} ${target.seedId}: ${authLabel(target)}；${target.authNextAction || target.loginConfirmationNextAction || '等待正常授权后采集。'}`,
    ),
    '',
    '## 操作顺序',
    '',
    '1. 打开上表 seedUrl，用正常登录账号在可见范围内采集评论和回复。',
    '2. 优先用对应 templatePath 填充；如果工具直接导出，文件名优先保存为 expectedFileName。',
    '3. 填好的 CSV/XLSX/JSON/JSONL 放入回传箱，先执行 dry-run 预检。',
    '4. 预检 acceptedPreview 或 localReady 大于 0 后，再执行 commit 入库。',
    '',
    '## 验收规则',
    '',
    ...report.acceptanceRules.map((rule, index) => `${index + 1}. ${rule}`),
    '',
    '## 命令',
    '',
    ...report.nextCommands.map((command, index) => `${index + 1}. \`${command}\``),
    '',
    '## 全部缺口文件',
    '',
    '| 下一批 | 平台 | seed | 状态 | 目标评论/回复 | 模板 | 回传文件名 |',
    '| --- | --- | --- | --- | ---: | --- | --- |',
    ...report.allGaps.map(
      (target) =>
        `| ${target.isNextTarget ? 'yes' : ''} | ${target.platformLabel} | ${target.seedId} | ${target.status} | ${target.targetCommentRows}/${target.targetReplyRows} | ${target.templateExists ? escapePipe(target.templatePath) : '缺模板'} | ${escapePipe(target.expectedFileName)} |`,
    ),
    '',
  ].join('\n')
}

function renderCsv(rows: CollectionTarget[]): string {
  const headers = [
    'isNextTarget',
    'priority',
    'platform',
    'platformLabel',
    'seedId',
    'status',
    'rank',
    'heatScore',
    'taskName',
    'seedUrl',
    'targetCommentRows',
    'targetReplyRows',
    'normalizedRows',
    'replyRows',
    'expectedFileName',
    'templatePath',
    'templateExists',
    'returnFilePath',
    'dropFilePath',
    'collectorRoute',
    'nextAction',
    'acceptanceGate',
    'authStatus',
    'diagnosisStatus',
    'loginConfirmed',
    'loginConfirmedAfterFailure',
    'authNextAction',
    'loginConfirmationNextAction',
    'warnings',
  ]
  return `\uFEFF${[
    headers.join(','),
    ...rows.map((row) =>
      headers
        .map((header) =>
          csvCell(header === 'warnings' ? row.warnings.join('; ') : row[header as keyof CollectionTarget]),
        )
        .join(','),
    ),
  ].join('\n')}\n`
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
  const date = stringFlag(flags, 'date') || DATE
  const outputDir = stringFlag(flags, 'output-dir') || path.join(config.dataDir, 'market-demand', 'reports')
  return {
    outputDir,
    output: stringFlag(flags, 'output') || path.join(outputDir, `market-demand-next-collection-targets-${date}.json`),
    markdownOutput:
      stringFlag(flags, 'markdown-output') ||
      stringFlag(flags, 'md-output') ||
      path.join(outputDir, `market-demand-next-collection-targets-${date}.md`),
    csvOutput:
      stringFlag(flags, 'csv-output') || path.join(outputDir, `market-demand-next-collection-targets-${date}.csv`),
    perPlatform: numberFlag(flags, 'per-platform', 1),
    date,
  }
}

function itemPriority(item: MarketDemandCollectorReturnGapChecklistItem): number {
  if (item.status === 'needs-review') return 0
  if (item.status === 'missing') return 1
  return 2
}

function isAuthReady(target: Pick<CollectionTarget, 'authStatus' | 'diagnosisStatus' | 'loginConfirmedAfterFailure'>): boolean {
  if (target.authStatus !== 'cookie-hint-present') return false
  if (['failed-login', 'failed-risk-verification', 'failed-qrcode'].includes(target.diagnosisStatus)) {
    return target.loginConfirmedAfterFailure
  }
  return true
}

function authLabel(target: Pick<CollectionTarget, 'authStatus' | 'diagnosisStatus' | 'loginConfirmedAfterFailure'>): string {
  if (isAuthReady(target)) return '可尝试'
  if (target.authStatus !== 'cookie-hint-present') return target.authStatus || 'no-auth-status'
  if (['failed-login', 'failed-risk-verification', 'failed-qrcode'].includes(target.diagnosisStatus)) {
    return target.loginConfirmedAfterFailure ? '可尝试' : `${target.diagnosisStatus}/未确认`
  }
  return target.authStatus
}

function targetKey(target: Pick<CollectionTarget, 'platform' | 'seedId' | 'expectedFileName'>): string {
  return `${target.platform}|${target.seedId}|${target.expectedFileName}`.toLowerCase()
}

async function exists(filePath: string): Promise<boolean> {
  return Boolean(await fs.stat(filePath).catch(() => null))
}

async function writeText(filePath: string, text: string) {
  const absolute = path.resolve(filePath)
  await fs.mkdir(path.dirname(absolute), { recursive: true })
  await fs.writeFile(absolute, text, 'utf-8')
}

function booleanString(value: string | boolean | undefined): string {
  return typeof value === 'boolean' ? String(value) : value ?? ''
}

function stringFlag(flags: Map<string, string | boolean>, key: string): string {
  return booleanString(flags.get(key)).trim()
}

function numberFlag(flags: Map<string, string | boolean>, key: string, fallback: number): number {
  const parsed = Number(stringFlag(flags, key))
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback
}

function csvCell(value: unknown): string {
  const text = String(value ?? '')
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

function escapePipe(value: unknown): string {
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
  console.error(error)
  process.exitCode = 1
})
