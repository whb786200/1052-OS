import fs from 'node:fs/promises'
import path from 'node:path'
import { config } from '../src/config.js'
import {
  getMarketDemandCollectorReturnGapChecklist,
  type MarketDemandCollectorReturnGapChecklist,
  type MarketDemandCollectorReturnGapChecklistItem,
} from '../src/modules/market-demand/market-demand.collector-return-gap-checklist.js'

type Args = {
  output: string
  csvOutput: string
  jsonOutput: string
  inbox: string
  date: string
  includeReady: boolean
}

const DEFAULT_DATE = localDateStamp()

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const checklist = await getMarketDemandCollectorReturnGapChecklist()
  const cards = buildTaskCards(checklist, args)

  await writeText(args.output, renderMarkdown(cards))
  await writeText(args.csvOutput, renderCsv(cards.items))
  await writeText(args.jsonOutput, `${JSON.stringify(cards, null, 2)}\n`)

  console.log(
    JSON.stringify(
      {
        output: path.resolve(args.output),
        csvOutput: path.resolve(args.csvOutput),
        jsonOutput: path.resolve(args.jsonOutput),
        total: cards.summary.total,
        missing: cards.summary.missing,
        needsReview: cards.summary.needsReview,
        ready: cards.summary.ready,
        targetCommentRows: cards.summary.targetCommentRows,
        targetReplyRows: cards.summary.targetReplyRows,
        inbox: cards.inbox,
      },
      null,
      2,
    ),
  )
}

type CollectorTaskCards = {
  generatedAt: string
  objective: '客户需求报告'
  inbox: string
  dispatchPack: string
  summary: MarketDemandCollectorReturnGapChecklist['summary']
  items: MarketDemandCollectorReturnGapChecklistItem[]
}

function buildTaskCards(checklist: MarketDemandCollectorReturnGapChecklist, args: Args): CollectorTaskCards {
  const actionableStatuses = new Set(['missing', 'needs-review', 'skipped-empty'])
  const items = checklist.items
    .filter((item) => args.includeReady || actionableStatuses.has(item.status))
    .sort((left, right) => left.order - right.order)

  return {
    generatedAt: new Date().toISOString(),
    objective: '客户需求报告',
    inbox: path.resolve(args.inbox),
    dispatchPack: checklist.dispatchPack?.outputDir ?? '',
    summary: checklist.summary,
    items,
  }
}

function renderMarkdown(cards: CollectorTaskCards): string {
  const byPlatform = new Map<string, MarketDemandCollectorReturnGapChecklistItem[]>()
  for (const item of cards.items) {
    const list = byPlatform.get(item.platform) ?? []
    list.push(item)
    byPlatform.set(item.platform, list)
  }

  return [
    '# 客户需求报告采集回传任务卡',
    '',
    `生成时间：${cards.generatedAt}`,
    `回传 inbox：${cards.inbox}`,
    `派发包：${cards.dispatchPack || '尚未生成'}`,
    '',
    '## 总览',
    '',
    `- 触点任务：${cards.summary.total}`,
    `- 缺回传：${cards.summary.missing}`,
    `- 需复核：${cards.summary.needsReview}`,
    `- ready：${cards.summary.ready}`,
    `- 目标评论/回复：${cards.summary.targetCommentRows} / ${cards.summary.targetReplyRows}`,
    '',
    '## 平台缺口',
    '',
    '| 平台 | 任务 | 缺回传 | 需复核 | ready | 目标评论 | 目标回复 |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: |',
    ...cards.summary.platforms.map(
      (platform) =>
        `| ${platform.label} | ${platform.total} | ${platform.missing} | ${platform.needsReview} | ${platform.ready} | ${platform.targetCommentRows} | ${platform.targetReplyRows} |`,
    ),
    '',
    '## 执行规则',
    '',
    '1. 只使用账号正常可见、已授权导出的真实评论和回复。',
    '2. 不绕过登录、验证码、签名、风控、频率限制、付费权限或平台访问控制。',
    '3. 导出文件必须包含真实评论正文和可追溯原文链接；作者、时间、replyTo 尽量保留。',
    '4. 不接收榜单标题、搜索结果、模板文件、关键词文件、登录页、验证码页、错误页或工具日志。',
    '5. 优先按下面的“推荐文件名”保存；也可以多个文件打 ZIP 后放入 inbox。',
    '',
    ...[...byPlatform.entries()].flatMap(([platform, items]) => renderPlatformSection(platform, items)),
    '',
    '## 回传后',
    '',
    '1. 先运行 `tools\\market-demand-inbox-closeout-dry-run.cmd`。',
    '2. 确认 acceptedCount 与预期一致后，运行 `tools\\market-demand-inbox-closeout-commit.cmd`。',
    '3. 查看完成度审计；只有微博、小红书、抖音、快手都补到真实评论/回复后，客户需求报告才可收口。',
    '',
  ].join('\n')
}

function renderPlatformSection(platform: string, items: MarketDemandCollectorReturnGapChecklistItem[]): string[] {
  const label = items[0]?.platformLabel ?? platform
  return [
    `## ${label}`,
    '',
    ...items.flatMap((item) => [
      `### ${item.order}. ${item.taskName}`,
      '',
      `- 状态：${statusLabel(item.status)}`,
      `- 榜单：${item.rankingSource || '-'}；排名：${item.rank || '-'}；热度：${item.heatScore || '-'}`,
      `- 采集入口：${item.seedUrl}`,
      `- 目标评论/回复：${item.targetCommentRows} / ${item.targetReplyRows}`,
      `- 推荐文件名：${item.expectedFileName}`,
      `- 推荐回传：放入 inbox，或放入派发包 returns 路径：${item.returnFilePath}`,
      `- 采集路线：${item.collectorRoute}`,
      `- 验收：${item.acceptanceGate}`,
      '',
    ]),
  ]
}

function renderCsv(items: MarketDemandCollectorReturnGapChecklistItem[]): string {
  const headers = [
    'order',
    'platform',
    'platformLabel',
    'status',
    'rankingSource',
    'rank',
    'heatScore',
    'taskName',
    'seedUrl',
    'targetCommentRows',
    'targetReplyRows',
    'expectedFileName',
    'returnFilePath',
    'dropFilePath',
    'collectorRoute',
    'acceptanceGate',
  ]
  return `\uFEFF${[
    headers.join(','),
    ...items.map((item) =>
      headers
        .map((header) =>
          csvCell(header === 'status' ? statusLabel(item.status) : item[header as keyof typeof item]),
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
  const date = stringFlag(flags, 'date') || DEFAULT_DATE
  const outputDir =
    stringFlag(flags, 'output-dir') ||
    stringFlag(flags, 'outputDir') ||
    path.join(config.dataDir, 'market-demand', 'reports')
  return {
    output:
      stringFlag(flags, 'output') ||
      path.join(outputDir, `market-demand-collector-task-cards-${date}.md`),
    csvOutput:
      stringFlag(flags, 'csv-output') ||
      stringFlag(flags, 'csvOutput') ||
      path.join(outputDir, `market-demand-collector-task-cards-${date}.csv`),
    jsonOutput:
      stringFlag(flags, 'json-output') ||
      stringFlag(flags, 'jsonOutput') ||
      path.join(outputDir, `market-demand-collector-task-cards-${date}.json`),
    inbox:
      stringFlag(flags, 'inbox') ||
      path.join(config.dataDir, 'market-demand', 'collector-return-inbox'),
    date,
    includeReady: booleanFlag(flags, 'include-ready') || booleanFlag(flags, 'includeReady'),
  }
}

function statusLabel(status: string): string {
  if (status === 'missing') return '缺回传'
  if (status === 'needs-review') return '需复核'
  if (status === 'ready') return 'ready'
  if (status === 'staged') return '已投递'
  if (status === 'already-present') return '已存在'
  if (status === 'skipped-empty') return '空文件'
  return status
}

function booleanFlag(flags: Map<string, string | boolean>, key: string): boolean {
  const value = flags.get(key)
  return value === true || value === 'true' || value === '1' || value === 'yes'
}

function stringFlag(flags: Map<string, string | boolean>, key: string): string {
  const value = flags.get(key)
  return typeof value === 'string' ? value.trim() : ''
}

function csvCell(input: unknown): string {
  const text = String(input ?? '')
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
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
  process.exitCode = 1
})
