import path from 'node:path'
import { config } from '../../config.js'
import {
  getMarketDemandCollectorReturnGapChecklist,
  type MarketDemandCollectorReturnGapChecklist,
  type MarketDemandCollectorReturnGapChecklistItem,
} from './market-demand.collector-return-gap-checklist.js'

export type MarketDemandCollectorTaskCards = {
  generatedAt: string
  objective: '客户需求报告'
  inbox: string
  dispatchPack: string
  summary: MarketDemandCollectorReturnGapChecklist['summary']
  items: MarketDemandCollectorReturnGapChecklistItem[]
}

export async function getMarketDemandCollectorTaskCards(options: { includeReady?: boolean } = {}) {
  const checklist = await getMarketDemandCollectorReturnGapChecklist()
  return buildMarketDemandCollectorTaskCards(checklist, options)
}

export function buildMarketDemandCollectorTaskCards(
  checklist: MarketDemandCollectorReturnGapChecklist,
  options: { includeReady?: boolean } = {},
): MarketDemandCollectorTaskCards {
  const actionableStatuses = new Set(['missing', 'needs-review', 'skipped-empty'])
  const items = checklist.items
    .filter((item) => options.includeReady || actionableStatuses.has(item.status))
    .sort((left, right) => left.order - right.order)

  return {
    generatedAt: new Date().toISOString(),
    objective: '客户需求报告',
    inbox: path.resolve(config.dataDir, 'market-demand', 'collector-return-inbox'),
    dispatchPack: checklist.dispatchPack?.outputDir ?? '',
    summary: checklist.summary,
    items,
  }
}

export function renderMarketDemandCollectorTaskCardsMarkdown(cards: MarketDemandCollectorTaskCards): string {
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

export function renderMarketDemandCollectorTaskCardsCsv(items: MarketDemandCollectorReturnGapChecklistItem[]): string {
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
        .map((header) => csvCell(header === 'status' ? statusLabel(item.status) : item[header as keyof typeof item]))
        .join(','),
    ),
  ].join('\n')}\n`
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

function statusLabel(status: string): string {
  if (status === 'missing') return '缺回传'
  if (status === 'needs-review') return '需复核'
  if (status === 'ready') return 'ready'
  if (status === 'staged') return '已投递'
  if (status === 'already-present') return '已存在'
  if (status === 'skipped-empty') return '空文件'
  return status
}

function csvCell(input: unknown): string {
  const text = String(input ?? '')
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}
