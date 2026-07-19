import path from 'node:path'
import fs from 'node:fs/promises'
import {
  getLatestMarketDemandCollectorDispatchPack,
  type MarketDemandCollectorDispatchPack,
} from './market-demand.collector-dispatch-pack.js'
import {
  stageMarketDemandCollectorDispatchReturns,
  type MarketDemandCollectorDispatchReturnStageResult,
  type MarketDemandCollectorDispatchReturnStatus,
} from './market-demand.collector-dispatch-returns.js'
import { parseCollectorExportRows } from './market-demand.normalize.js'
import type { MarketPlatform } from './market-demand.types.js'

export type MarketDemandCollectorReturnGapChecklistItem = {
  order: number
  platform: MarketPlatform
  platformLabel: string
  seedId: string
  taskName: string
  seedUrl: string
  rankingSource: string
  rank: string
  heatScore: string
  expectedFileName: string
  returnFilePath: string
  dropFilePath: string
  targetCommentRows: number
  targetReplyRows: number
  status: MarketDemandCollectorDispatchReturnStatus
  normalizedRows: number
  replyRows: number
  warnings: string[]
  collectorRoute: string
  nextAction: string
  acceptanceGate: string
}

export type MarketDemandCollectorReturnGapChecklist = {
  generatedAt: string
  objective: '客户需求报告'
  dispatchPack: MarketDemandCollectorDispatchPack | null
  returnStage: MarketDemandCollectorDispatchReturnStageResult
  summary: {
    total: number
    missing: number
    needsReview: number
    ready: number
    staged: number
    alreadyPresent: number
    skippedEmpty: number
    targetCommentRows: number
    targetReplyRows: number
    platforms: Array<{
      platform: MarketPlatform
      label: string
      total: number
      missing: number
      needsReview: number
      ready: number
      staged: number
      alreadyPresent: number
      skippedEmpty: number
      targetCommentRows: number
      targetReplyRows: number
    }>
  }
  items: MarketDemandCollectorReturnGapChecklistItem[]
}

type SeedRow = {
  platform: MarketPlatform
  platformLabel: string
  seedId: string
  taskName: string
  seedUrl: string
  rankingSource: string
  rank: string
  heatScore: string
  collectorRoute: string
  expectedFileName: string
  dropFilePath: string
  targetCommentRows: number
  targetReplyRows: number
}

export async function getMarketDemandCollectorReturnGapChecklist(): Promise<MarketDemandCollectorReturnGapChecklist> {
  const [dispatchPack, returnStage] = await Promise.all([
    getLatestMarketDemandCollectorDispatchPack(),
    stageMarketDemandCollectorDispatchReturns({ dryRun: true }),
  ])
  const seeds = dispatchPack ? await readDispatchSeeds(dispatchPack) : []
  const seedByKey = new Map(seeds.map((seed) => [itemKey(seed.platform, seed.seedId, seed.expectedFileName), seed]))

  const items = returnStage.items.map((item, index) => {
    const seed =
      seedByKey.get(itemKey(item.platform, item.seedId, item.expectedFileName)) ??
      seeds.find((candidate) => candidate.platform === item.platform && candidate.expectedFileName === item.expectedFileName)
    return {
      order: index + 1,
      platform: item.platform,
      platformLabel: item.platformLabel,
      seedId: item.seedId,
      taskName: item.taskName,
      seedUrl: seed?.seedUrl ?? '',
      rankingSource: seed?.rankingSource ?? '',
      rank: seed?.rank ?? '',
      heatScore: seed?.heatScore ?? '',
      expectedFileName: item.expectedFileName,
      returnFilePath: item.returnFilePath,
      dropFilePath: item.dropFilePath,
      targetCommentRows: seed?.targetCommentRows ?? 0,
      targetReplyRows: seed?.targetReplyRows ?? 0,
      status: item.status,
      normalizedRows: item.normalizedRows,
      replyRows: item.replyRows,
      warnings: item.warnings,
      collectorRoute: seed?.collectorRoute || collectorRoute(item.platform),
      nextAction: nextAction(item.status, item.platform, item.expectedFileName),
      acceptanceGate:
        '只接收真实评论/回复正文；必须有可追溯原文链接；不得是榜单标题、搜索结果、模板、登录页、验证码页、错误页或工具日志。',
    } satisfies MarketDemandCollectorReturnGapChecklistItem
  })

  return {
    generatedAt: new Date().toISOString(),
    objective: '客户需求报告',
    dispatchPack,
    returnStage,
    summary: summarize(items),
    items,
  }
}

export function renderMarketDemandCollectorReturnGapChecklistMarkdown(
  checklist: MarketDemandCollectorReturnGapChecklist,
): string {
  const gapItems = checklist.items.filter((item) => item.status === 'missing' || item.status === 'needs-review')
  return [
    '# 采集回传缺口执行清单',
    '',
    `生成时间：${checklist.generatedAt}`,
    `目标：${checklist.objective}`,
    `派发包：${checklist.dispatchPack?.outputDir ?? '尚未生成'}`,
    '',
    '## 总览',
    '',
    `- 种子：${checklist.summary.total}`,
    `- 缺回传：${checklist.summary.missing}`,
    `- 需复核：${checklist.summary.needsReview}`,
    `- ready：${checklist.summary.ready}`,
    `- 空文件：${checklist.summary.skippedEmpty}`,
    `- 已投递/已存在：${checklist.summary.staged + checklist.summary.alreadyPresent}`,
    `- 目标评论/回复：${checklist.summary.targetCommentRows} / ${checklist.summary.targetReplyRows}`,
    '',
    '## 平台缺口',
    '',
    '| 平台 | 总数 | 缺回传 | 需复核 | ready | 已投递/已存在 | 空文件 | 目标评论 | 目标回复 |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
    ...checklist.summary.platforms.map((platform) =>
      `| ${platform.label} | ${platform.total} | ${platform.missing} | ${platform.needsReview} | ${platform.ready} | ${platform.staged + platform.alreadyPresent} | ${platform.skippedEmpty} | ${platform.targetCommentRows} | ${platform.targetReplyRows} |`,
    ),
    '',
    '## 执行顺序',
    '',
    '1. 按下面清单逐条打开 seedUrl，用当前账号正常可见页面采集评论及回复。',
    '2. 八爪鱼使用 `octopus-seeds.csv` 的 seedUrl；MediaCrawler 使用 `mediacrawler-seeds.csv/json` 或关键词文件，仅限本地授权评估。',
    '3. 导出文件名优先使用 expectedFileName；多个文件可以打 ZIP 上传。',
    '4. 回传文件放入对应平台 `returns/` 目录，或在驾驶舱点击“上传回传 / 上传并扫描”。',
    '5. 每个文件至少要有 content 和可追溯 URL；replyTo、author、publishedAt 尽量保留。',
    '',
    '## 缺口明细',
    '',
    '| # | 平台 | 状态 | seedId | 排名 | 热度 | 标题 | 目标评论/回复 | 回传文件名 | 采集入口 | 下一步 |',
    '| ---: | --- | --- | --- | ---: | --- | --- | ---: | --- | --- | --- |',
    ...gapItems.map((item) =>
      [
        item.order,
        item.platformLabel,
        statusLabel(item.status),
        item.seedId,
        item.rank,
        escapePipe(item.heatScore),
        escapePipe(item.taskName),
        `${item.targetCommentRows}/${item.targetReplyRows}`,
        escapePipe(item.expectedFileName),
        escapePipe(item.seedUrl),
        escapePipe(item.nextAction),
      ].join(' | '),
    ).map((row) => `| ${row} |`),
    '',
    '## 验收红线',
    '',
    '- 不绕过登录、验证码、签名、风控、频率限制、访问控制或付费权限。',
    '- 不把榜单标题、搜索结果、AI 示例、登录页、错误页或工具日志当作评论。',
    '- 回传预检通过后，才进入 ready 入库和客户需求报告生成。',
    '',
  ].join('\n')
}

export function renderMarketDemandCollectorReturnGapChecklistCsv(
  items: MarketDemandCollectorReturnGapChecklistItem[],
): string {
  const headers = [
    'order',
    'platform',
    'platformLabel',
    'status',
    'seedId',
    'taskName',
    'seedUrl',
    'rankingSource',
    'rank',
    'heatScore',
    'expectedFileName',
    'returnFilePath',
    'dropFilePath',
    'targetCommentRows',
    'targetReplyRows',
    'normalizedRows',
    'replyRows',
    'collectorRoute',
    'nextAction',
    'acceptanceGate',
    'warnings',
  ]
  return `\uFEFF${[
    headers.join(','),
    ...items.map((item) =>
      headers
        .map((header) =>
          csvCell(header === 'warnings' ? item.warnings.join('；') : item[header as keyof typeof item]),
        )
        .join(','),
    ),
  ].join('\n')}\n`
}

async function readDispatchSeeds(pack: MarketDemandCollectorDispatchPack): Promise<SeedRow[]> {
  const allSeeds: SeedRow[] = []
  for (const platform of pack.platforms) {
    const seedsPath = path.join(platform.directory, 'seeds.csv')
    const rows = parseCollectorExportRows('seeds.csv', await fs.readFile(seedsPath))
    for (const row of rows) {
      allSeeds.push({
        platform: platform.platform,
        platformLabel: platform.label,
        seedId: value(row, ['seedId', 'seed_id']),
        taskName: value(row, ['taskName', '任务', '标题']),
        seedUrl: value(row, ['seedUrl', 'url', 'link']),
        rankingSource: value(row, ['rankingSource', '榜单来源']),
        rank:
          value(row, ['rank', '排名']) ||
          rankFromFileName(value(row, ['recommendedOutputFileName', 'recommendedFileName'])) ||
          value(row, ['order', '序号']),
        heatScore: value(row, ['heatScore', '热度']),
        collectorRoute: value(row, ['collectorRoute', 'authorizedRoute', '采集路线', '授权路线']),
        expectedFileName: value(row, ['recommendedOutputFileName', 'recommendedFileName']),
        dropFilePath: value(row, ['dropFilePath']),
        targetCommentRows: numberValue(value(row, ['targetCommentRows'])),
        targetReplyRows: numberValue(value(row, ['targetReplyRows'])),
      })
    }
  }
  return allSeeds
}

function summarize(items: MarketDemandCollectorReturnGapChecklistItem[]): MarketDemandCollectorReturnGapChecklist['summary'] {
  const platforms = new Map<MarketPlatform, MarketDemandCollectorReturnGapChecklist['summary']['platforms'][number]>()
  for (const item of items) {
    const platform = platforms.get(item.platform) ?? {
      platform: item.platform,
      label: item.platformLabel,
      total: 0,
      missing: 0,
      needsReview: 0,
      ready: 0,
      staged: 0,
      alreadyPresent: 0,
      skippedEmpty: 0,
      targetCommentRows: 0,
      targetReplyRows: 0,
    }
    platform.total += 1
    if (item.status === 'missing') platform.missing += 1
    if (item.status === 'needs-review') platform.needsReview += 1
    if (item.status === 'ready') platform.ready += 1
    if (item.status === 'staged') platform.staged += 1
    if (item.status === 'already-present') platform.alreadyPresent += 1
    if (item.status === 'skipped-empty') platform.skippedEmpty += 1
    platform.targetCommentRows += item.targetCommentRows
    platform.targetReplyRows += item.targetReplyRows
    platforms.set(item.platform, platform)
  }
  return {
    total: items.length,
    missing: items.filter((item) => item.status === 'missing').length,
    needsReview: items.filter((item) => item.status === 'needs-review').length,
    ready: items.filter((item) => item.status === 'ready').length,
    staged: items.filter((item) => item.status === 'staged').length,
    alreadyPresent: items.filter((item) => item.status === 'already-present').length,
    skippedEmpty: items.filter((item) => item.status === 'skipped-empty').length,
    targetCommentRows: items.reduce((sum, item) => sum + item.targetCommentRows, 0),
    targetReplyRows: items.reduce((sum, item) => sum + item.targetReplyRows, 0),
    platforms: [...platforms.values()],
  }
}

function collectorRoute(platform: MarketPlatform): string {
  if (platform === 'weibo') return '微博热搜/正文页授权导出；可用 MediaCrawler 本地授权评估线路。'
  if (platform === 'xiaohongshu') return '小红书 App/网页授权可见笔记导出；保留 noteId/xsec_token。'
  if (platform === 'douyin') return '抖音热榜/视频页授权导出；优先导出一级评论和二级回复。'
  if (platform === 'kuaishou') return '快手热榜/作品页授权导出；优先保留作品链接和回复关系。'
  return '按授权可见范围导出真实评论及回复。'
}

function nextAction(status: MarketDemandCollectorDispatchReturnStatus, platform: MarketPlatform, expectedFileName: string): string {
  if (status === 'missing') return `${collectorRoute(platform)} 导出后命名为 ${expectedFileName}，上传或放入 returns 目录。`
  if (status === 'needs-review') return '已有回传但未过质量门；检查是否为空、是否缺 content/articleUrl、是否为登录/验证码/错误页。'
  if (status === 'ready') return '已通过预检，可执行入库 ready 或上传入库报告。'
  if (status === 'staged') return '本轮已投递到正式 dropFilePath，等待入库。'
  if (status === 'already-present') return '正式投递文件已存在；如需补采请覆盖并重新预检。'
  return '跳过空文件，重新导出真实评论及回复。'
}

function statusLabel(status: MarketDemandCollectorDispatchReturnStatus): string {
  if (status === 'missing') return '缺回传'
  if (status === 'needs-review') return '需复核'
  if (status === 'ready') return 'ready'
  if (status === 'staged') return '已投递'
  if (status === 'already-present') return '已存在'
  return '空文件'
}

function itemKey(platform: MarketPlatform, seedId: string, fileName: string): string {
  return `${platform}|${seedId}|${fileName}`.toLowerCase()
}

function value(row: Record<string, string>, aliases: string[]): string {
  const entries = Object.entries(row).map(([key, entryValue]) => [normalizeKey(key), clean(entryValue)] as const)
  for (const alias of aliases) {
    const normalized = normalizeKey(alias)
    const match = entries.find(([key, entryValue]) => key === normalized && entryValue)
    if (match) return match[1]
  }
  return ''
}

function normalizeKey(input: string): string {
  return input.replace(/[\s_./（）()：:-]+/g, '').toLowerCase()
}

function clean(input: unknown): string {
  return typeof input === 'string' ? input.trim() : ''
}

function numberValue(input: unknown): number {
  const parsed = Number(input)
  return Number.isFinite(parsed) ? parsed : 0
}

function rankFromFileName(input: string): string {
  const match = input.match(/(?:^|-|_)rank[-_](\d+)(?:-|_|$)/i)
  return match?.[1] ?? ''
}

function csvCell(input: unknown): string {
  const text = String(input ?? '')
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

function escapePipe(input: string): string {
  return input.replace(/\|/g, '\\|')
}
