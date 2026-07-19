import { getMarketDemandCompletionAudit } from './market-demand.completion.js'
import { getMarketDemandDropboxStatus, type MarketDemandDropboxTask } from './market-demand.dropbox.js'
import type { MarketPlatform } from './market-demand.types.js'

export type MarketDemandRankingSourceGuide = {
  name: string
  url: string
  usage: string
}

export type MarketDemandPlatformGap = {
  platform: MarketPlatform
  label: string
  auditStatus: string
  rawSamples: number
  demandSignals: number
  replies: number
  taskCount: number
  filesPresent: number
  ready: number
  imported: number
  needsReview: number
  missing: number
  targetCommentRows: number
  targetReplyRows: number
  acceptance: string[]
  rankingSources: MarketDemandRankingSourceGuide[]
  topTasks: Array<{
    status: string
    name: string
    rankingSource: string
    rank: string
    heatScore: string
    url: string
    recommendedFileName: string
    dropFilePath: string
    targetCommentRows: number
    targetReplyRows: number
    rawRows: number
    normalizedRows: number
    replyRows: number
    warnings: string[]
  }>
}

export type MarketDemandGapPlaybook = {
  generatedAt: string
  objective: string
  status: string
  latestReport?: string
  latestImportAt?: string
  readiness: {
    status: string
    score: number
    summary: string
  }
  aggregate: {
    taskCount: number
    filesPresent: number
    ready: number
    imported: number
    needsReview: number
    missing: number
    targetCommentRows: number
    targetReplyRows: number
  }
  missingRequiredPlatforms: MarketPlatform[]
  platformGaps: MarketDemandPlatformGap[]
  failedGates: Array<{
    id: string
    requirement: string
    evidence: string
    nextAction?: string
  }>
  operatorChecklist: string[]
}

const REQUIRED_PLATFORMS: MarketPlatform[] = ['weibo', 'xiaohongshu', 'douyin', 'kuaishou']

const PLATFORM_LABELS: Partial<Record<MarketPlatform, string>> = {
  wechat: '公众号',
  weibo: '微博',
  xiaohongshu: '小红书',
  douyin: '抖音',
  kuaishou: '快手',
  bilibili: 'B站',
  zhihu: '知乎',
  v2ex: 'V2EX',
  stackexchange: 'Stack Exchange',
  other: '其他',
}

const RANKING_SOURCE_GUIDES: Partial<Record<MarketPlatform, MarketDemandRankingSourceGuide[]>> = {
  weibo: [
    {
      name: '微博热搜榜',
      url: 'https://s.weibo.com/top/summary',
      usage: '取实时或指定时段排名靠前的话题，再进入话题下高互动微博采集评论及回复。',
    },
    {
      name: '热搜时光机',
      url: 'https://www.weibotop.cn/',
      usage: '回看历史日榜和关键词上榜记录，避免只抓某一刻的瞬时热点。',
    },
  ],
  xiaohongshu: [
    {
      name: '小红书数据 - 新榜',
      url: 'https://xh.newrank.cn/',
      usage: '用于寻找高热账号、话题和笔记线索，实际评论仍以授权导出为准。',
    },
    {
      name: '小红书热榜聚合',
      url: 'https://tophub.today/n/L4MdA5ldxD',
      usage: '快速发现公开热榜词条，再回到小红书笔记页采集评论及回复。',
    },
  ],
  douyin: [
    {
      name: '抖音热点榜',
      url: 'https://www.douyin.com/hot',
      usage: '按热榜视频或热点话题选触点，采集视频评论区及楼中楼回复。',
    },
    {
      name: '巨量算数',
      url: 'https://trendinsight.oceanengine.com/',
      usage: '用于补充趋势关键词和行业热度判断，不替代真实评论样本。',
    },
  ],
  kuaishou: [
    {
      name: '快手指数',
      url: 'https://index.e.kuaishou.com/',
      usage: '查询关键词、达人和热门话题，登录状态下按平台规则查看榜单。',
    },
    {
      name: '飞瓜快手热榜说明',
      url: 'https://ks.feigua.cn/help/menu/21030003.html',
      usage: '用于理解快手热榜、话题热榜、小时榜和日榜的选题口径。',
    },
  ],
}

export async function getCustomerDemandGapPlaybook(limit = 8): Promise<MarketDemandGapPlaybook> {
  const [audit, dropbox] = await Promise.all([
    getMarketDemandCompletionAudit(),
    getMarketDemandDropboxStatus(),
  ])
  const missingRequiredPlatforms = audit.platforms
    .filter((platform) => platform.requiredForCompletion && platform.status === 'fail')
    .map((platform) => platform.platform)
  const tasksByPlatform = new Map<MarketPlatform, MarketDemandDropboxTask[]>()
  for (const task of dropbox.tasks) {
    const list = tasksByPlatform.get(task.platform) ?? []
    list.push(task)
    tasksByPlatform.set(task.platform, list)
  }

  const platformGaps = REQUIRED_PLATFORMS.map((platform) => {
    const platformEvidence = audit.platforms.find((item) => item.platform === platform)
    const tasks = [...(tasksByPlatform.get(platform) ?? [])].sort(taskPriority)
    return {
      platform,
      label: PLATFORM_LABELS[platform] ?? platform,
      auditStatus: platformEvidence?.status ?? 'fail',
      rawSamples: platformEvidence?.rawSamples ?? 0,
      demandSignals: platformEvidence?.demandSignals ?? 0,
      replies: platformEvidence?.replies ?? 0,
      taskCount: tasks.length,
      filesPresent: tasks.filter((task) => task.exists).length,
      ready: tasks.filter((task) => task.status === 'ready').length,
      imported: tasks.filter((task) => task.status === 'imported').length,
      needsReview: tasks.filter((task) => task.status === 'needs-review').length,
      missing: tasks.filter((task) => task.status === 'missing').length,
      targetCommentRows: sum(tasks, (task) => task.targetCommentRows),
      targetReplyRows: sum(tasks, (task) => task.targetReplyRows),
      acceptance: [
        '平台 rawSamples > 0',
        '平台 demandSignals > 0',
        '平台 replies > 0',
        '每个投递文件为 ready 或 imported',
        '评论正文、原文链接、作者、时间、回复关系字段可追溯',
      ],
      rankingSources: RANKING_SOURCE_GUIDES[platform] ?? [],
      topTasks: tasks.slice(0, Math.max(1, limit)).map((task) => ({
        status: task.status,
        name: task.name,
        rankingSource: task.rankingSource,
        rank: task.rank,
        heatScore: task.heatScore,
        url: task.url,
        recommendedFileName: task.recommendedFileName,
        dropFilePath: task.dropFilePath,
        targetCommentRows: task.targetCommentRows,
        targetReplyRows: task.targetReplyRows,
        rawRows: task.rawRows,
        normalizedRows: task.normalizedRows,
        replyRows: task.replyRows,
        warnings: task.warnings,
      })),
    } satisfies MarketDemandPlatformGap
  })

  return {
    generatedAt: new Date().toISOString(),
    objective: '客户需求报告',
    status: audit.status,
    latestReport: audit.latestReport?.fileName,
    latestImportAt: audit.latestImportAt,
    readiness: {
      status: audit.readiness.status,
      score: audit.readiness.score,
      summary: audit.readiness.summary,
    },
    aggregate: {
      taskCount: dropbox.summary.tasks,
      filesPresent: dropbox.summary.filesPresent,
      ready: dropbox.summary.ready,
      imported: dropbox.summary.imported,
      needsReview: dropbox.summary.needsReview,
      missing: dropbox.summary.missing,
      targetCommentRows: dropbox.summary.targetCommentRows,
      targetReplyRows: dropbox.summary.targetReplyRows,
    },
    missingRequiredPlatforms,
    platformGaps,
    failedGates: audit.gates
      .filter((gate) => gate.status === 'fail')
      .map((gate) => ({
        id: gate.id,
        requirement: gate.requirement,
        evidence: gate.evidence,
        nextAction: gate.nextAction,
      })),
    operatorChecklist: [
      '先按平台热榜或高流量账号选触点，再进入具体帖子/笔记/视频页面采集评论及回复。',
      '只使用公开可访问、已登录授权、平台允许导出或用户提供的文件，不绕过验证码、签名、风控和访问限制。',
      '优先填总模板字段：dropFilePath、platform、sourceName、articleUrl、author、publishedAt、content、replyTo。',
      '在前端点击“预检总模板”，确认 ready、needs-review、conflicts 后再回传。',
      '回传后先导入 ready 文件，再重新生成客户需求报告和完成度审计。',
    ],
  }
}

export function renderCustomerDemandGapPlaybookMarkdown(playbook: MarketDemandGapPlaybook): string {
  return `${[
    '# 客户需求报告补采作战单',
    '',
    `生成时间：${playbook.generatedAt}`,
    `当前状态：${playbook.status}`,
    `最新报告：${playbook.latestReport ?? '暂无'}`,
    `最新导入：${playbook.latestImportAt ?? '暂无'}`,
    `成熟度：${playbook.readiness.score}/100 ${playbook.readiness.status}`,
    '',
    '## 当前缺口',
    '',
    `- 缺口平台：${playbook.missingRequiredPlatforms.map(platformLabel).join(' / ') || '暂无'}`,
    `- 投递任务：${playbook.aggregate.taskCount}`,
    `- 已有文件：${playbook.aggregate.filesPresent}`,
    `- ready：${playbook.aggregate.ready}`,
    `- 已入库：${playbook.aggregate.imported}`,
    `- 需复核：${playbook.aggregate.needsReview}`,
    `- 缺文件：${playbook.aggregate.missing}`,
    `- 目标评论/回复：${playbook.aggregate.targetCommentRows}/${playbook.aggregate.targetReplyRows}`,
    '',
    '## 平台补采目标',
    '',
    '| 平台 | 审计 | 现有样本/信号/回复 | 任务 | 已投递/ready/已入库 | 缺文件 | 目标评论/回复 |',
    '| --- | --- | ---: | ---: | ---: | ---: | ---: |',
    ...playbook.platformGaps.map((gap) =>
      `| ${escapeCell(gap.label)} | ${gap.auditStatus} | ${gap.rawSamples}/${gap.demandSignals}/${gap.replies} | ${gap.taskCount} | ${gap.filesPresent}/${gap.ready}/${gap.imported} | ${gap.missing} | ${gap.targetCommentRows}/${gap.targetReplyRows} |`,
    ),
    '',
    '## 选题入口',
    '',
    ...playbook.platformGaps.flatMap((gap) => [
      `### ${gap.label}`,
      '',
      ...gap.rankingSources.map((source) => `- [${source.name}](${source.url})：${source.usage}`),
      '',
    ]),
    '## 优先触点',
    '',
    ...playbook.platformGaps.flatMap((gap) => [
      `### ${gap.label}`,
      '',
      '| 状态 | 触点 | 榜单 | 排名/热度 | 目标评论/回复 | 当前预检 | 推荐文件 |',
      '| --- | --- | --- | --- | ---: | --- | --- |',
      ...gap.topTasks.map((task) =>
        `| ${task.status} | ${escapeCell(task.name)} | ${escapeCell(task.rankingSource)} | ${escapeCell([task.rank, task.heatScore].filter(Boolean).join('/'))} | ${task.targetCommentRows}/${task.targetReplyRows} | ${task.normalizedRows}/${task.rawRows} 行，回复 ${task.replyRows} | ${escapeCell(task.recommendedFileName)} |`,
      ),
      '',
    ]),
    '## 验收门槛',
    '',
    ...playbook.platformGaps.flatMap((gap) => [
      `### ${gap.label}`,
      '',
      ...gap.acceptance.map((item) => `- ${item}`),
      '',
    ]),
    '## 失败门槛',
    '',
    ...playbook.failedGates.map((gate) =>
      `- ${gate.id}：${gate.requirement}\n  证据：${gate.evidence}${gate.nextAction ? `\n  下一步：${gate.nextAction}` : ''}`,
    ),
    '',
    '## 操作清单',
    '',
    ...playbook.operatorChecklist.map((item, index) => `${index + 1}. ${item}`),
    '',
    '## 本地命令',
    '',
    '```powershell',
    'cd D:\\1052-OS\\backend',
    'npx tsx scripts/export-customer-demand-gap-playbook.ts',
    'npx tsx scripts/export-market-demand-collection-workorder.ts --limit 30',
    'npx tsx scripts/run-authorized-collector-pipeline.ts --dry-run',
    'npx tsx scripts/audit-customer-demand-completion.ts --output ..\\data\\market-demand\\reports\\customer-demand-completion-audit-20260712.md --json-output ..\\data\\market-demand\\reports\\customer-demand-completion-audit-20260712.json',
    '```',
  ].join('\n')}\n`
}

function taskPriority(a: MarketDemandDropboxTask, b: MarketDemandDropboxTask): number {
  return statusWeight(b.status) - statusWeight(a.status) || Number(b.heatScore || 0) - Number(a.heatScore || 0)
}

function statusWeight(status: string): number {
  if (status === 'ready') return 5
  if (status === 'present') return 4
  if (status === 'needs-review') return 3
  if (status === 'missing') return 2
  if (status === 'imported') return 1
  return 0
}

function sum<T>(items: T[], getter: (item: T) => number): number {
  return items.reduce((total, item) => total + getter(item), 0)
}

function platformLabel(platform: MarketPlatform): string {
  return PLATFORM_LABELS[platform] ?? platform
}

function escapeCell(value: unknown): string {
  return String(value ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ')
}
