import { getMarketDemandCompletionAudit } from './market-demand.completion.js'
import { discoverMarketDemandLocalSocialExports } from './market-demand.local-export-discovery.js'
import { getMarketDemandCollectionWorkorder } from './market-demand.workorder.js'
import type { MarketPlatform } from './market-demand.types.js'

export type MarketDemandIntakeChecklistTask = {
  order: number
  status: string
  taskName: string
  rankingSource: string
  rank: string
  heatScore: string
  recommendedFileName: string
  dropFilePath: string
  touchpointUrl: string
  targetCommentRows: number
  targetReplyRows: number
  currentRows: number
  currentReplies: number
  action: string
  acceptanceGate: string
}

export type MarketDemandIntakeChecklistPlatform = {
  platform: MarketPlatform
  label: string
  auditStatus: string
  rawSamples: number
  demandSignals: number
  replies: number
  localReady: number
  localStageable: number
  taskCount: number
  missingCount: number
  readyCount: number
  targetCommentRows: number
  targetReplyRows: number
  tasks: MarketDemandIntakeChecklistTask[]
}

export type MarketDemandIntakeChecklist = {
  generatedAt: string
  objective: '客户需求报告'
  completionStatus: string
  latestReport?: string
  readiness: {
    score: number
    status: string
    summary: string
  }
  missingRequiredPlatforms: MarketPlatform[]
  localDiscovery: {
    scannedFiles: number
    candidates: number
    ready: number
    stageable: number
  }
  platforms: MarketDemandIntakeChecklistPlatform[]
}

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

const TARGET_PLATFORMS: MarketPlatform[] = ['weibo', 'xiaohongshu', 'douyin', 'kuaishou']

export async function getMarketDemandIntakeChecklist(
  perPlatform = 6,
): Promise<MarketDemandIntakeChecklist> {
  const taskLimit = Math.max(1, perPlatform)
  const [audit, workorder, discovery] = await Promise.all([
    getMarketDemandCompletionAudit(),
    getMarketDemandCollectionWorkorder(200),
    discoverMarketDemandLocalSocialExports(),
  ])

  const platforms = TARGET_PLATFORMS.map((platform) => {
    const auditPlatform = audit.platforms.find((item) => item.platform === platform)
    const platformItems = workorder.items.filter((item) => item.platform === platform)
    const discoveryPlatform = discovery.platforms.find((item) => item.platform === platform)
    const tasks = platformItems.slice(0, taskLimit).map((item, index) => ({
      order: index + 1,
      status: item.status,
      taskName: item.taskName,
      rankingSource: item.rankingSource,
      rank: item.rank,
      heatScore: item.heatScore,
      recommendedFileName: item.recommendedFileName,
      dropFilePath: item.dropFilePath,
      touchpointUrl: item.touchpointUrl,
      targetCommentRows: item.targetCommentRows,
      targetReplyRows: item.targetReplyRows,
      currentRows: item.normalizedRows,
      currentReplies: item.replyRows,
      action: item.action,
      acceptanceGate: item.acceptanceGate,
    }))

    return {
      platform,
      label: PLATFORM_LABELS[platform],
      auditStatus: auditPlatform?.status ?? 'missing',
      rawSamples: auditPlatform?.rawSamples ?? 0,
      demandSignals: auditPlatform?.demandSignals ?? 0,
      replies: auditPlatform?.replies ?? 0,
      localReady: discoveryPlatform?.ready ?? 0,
      localStageable: discovery.files.filter((file) => file.platform === platform && file.canStage).length,
      taskCount: platformItems.length,
      missingCount: platformItems.filter((item) => item.status === 'missing').length,
      readyCount: platformItems.filter((item) => item.status === 'ready').length,
      targetCommentRows: platformItems.reduce((sum, item) => sum + item.targetCommentRows, 0),
      targetReplyRows: platformItems.reduce((sum, item) => sum + item.targetReplyRows, 0),
      tasks,
    } satisfies MarketDemandIntakeChecklistPlatform
  })

  return {
    generatedAt: new Date().toISOString(),
    objective: '客户需求报告',
    completionStatus: audit.status,
    latestReport: audit.latestReport?.fileName,
    readiness: audit.readiness,
    missingRequiredPlatforms: audit.platforms
      .filter((platform) => platform.requiredForCompletion && platform.status === 'fail')
      .map((platform) => platform.platform),
    localDiscovery: {
      scannedFiles: discovery.scannedFiles,
      candidates: discovery.candidates,
      ready: discovery.ready,
      stageable: discovery.files.filter((file) => file.canStage).length,
    },
    platforms,
  }
}

export function renderMarketDemandIntakeChecklistMarkdown(
  summary: MarketDemandIntakeChecklist,
): string {
  return [
    '# 社媒评论采集投递缺口清单',
    '',
    `生成时间：${summary.generatedAt}`,
    `目标：${summary.objective}`,
    `完成状态：${summary.completionStatus}`,
    `最新报告：${summary.latestReport ?? '暂无'}`,
    `成熟度：${summary.readiness.score}/100 ${summary.readiness.status}`,
    `缺口平台：${summary.missingRequiredPlatforms.map((platform) => PLATFORM_LABELS[platform] ?? platform).join('、') || '暂无'}`,
    `本机发现：ready ${summary.localDiscovery.ready}，可投递 ${summary.localDiscovery.stageable}，候选 ${summary.localDiscovery.candidates}`,
    '',
    '## 平台概览',
    '',
    '| 平台 | 审计 | 样本/信号/回复 | 本机 ready/可投递 | 任务 | 缺文件 | 目标评论/回复 |',
    '| --- | --- | ---: | ---: | ---: | ---: | ---: |',
    ...summary.platforms.map(
      (platform) =>
        `| ${platform.label} | ${platform.auditStatus} | ${platform.rawSamples}/${platform.demandSignals}/${platform.replies} | ${platform.localReady}/${platform.localStageable} | ${platform.taskCount} | ${platform.missingCount} | ${platform.targetCommentRows}/${platform.targetReplyRows} |`,
    ),
    '',
    ...summary.platforms.flatMap((platform) => [
      `## ${platform.label}`,
      '',
      '| 优先级 | 状态 | 触点 | 榜单 | 目标评论/回复 | 当前有效/回复 | 推荐文件名 | 投递路径 | 采集链接 |',
      '| ---: | --- | --- | --- | ---: | ---: | --- | --- | --- |',
      ...platform.tasks.map(
        (task) =>
          `| ${task.order} | ${task.status} | ${escapeMarkdownCell(task.taskName)} | ${escapeMarkdownCell(task.rankingSource)} ${escapeMarkdownCell(task.rank)} | ${task.targetCommentRows}/${task.targetReplyRows} | ${task.currentRows}/${task.currentReplies} | ${escapeMarkdownCell(task.recommendedFileName)} | ${escapeMarkdownCell(task.dropFilePath)} | ${escapeMarkdownCell(task.touchpointUrl)} |`,
      ),
      '',
    ]),
    '## 执行口径',
    '',
    '1. 只投递公开可见、已授权或用户提供的评论/回复导出文件。',
    '2. 文件内容必须包含真实评论正文和可追踪 articleUrl/postUrl/noteUrl/videoUrl/link 字段。',
    '3. 文件名优先使用清单中的推荐文件名；无法改名时，至少保留 sourceId 前缀或原始链接，便于系统高置信匹配。',
    '4. 文件进入投递箱后执行“扫描投递 + 报告”，系统会先预检再入库。',
    '',
  ].join('\n')
}

export function renderMarketDemandIntakeChecklistCsv(
  summary: MarketDemandIntakeChecklist,
): string {
  const headers = [
    'platform',
    'platformLabel',
    'auditStatus',
    'taskOrder',
    'taskStatus',
    'taskName',
    'rankingSource',
    'rank',
    'heatScore',
    'targetCommentRows',
    'targetReplyRows',
    'currentRows',
    'currentReplies',
    'recommendedFileName',
    'dropFilePath',
    'touchpointUrl',
    'action',
    'acceptanceGate',
  ]
  const rows = summary.platforms.flatMap((platform) =>
    platform.tasks.map((task) => ({
      platform: platform.platform,
      platformLabel: platform.label,
      auditStatus: platform.auditStatus,
      taskOrder: task.order,
      taskStatus: task.status,
      taskName: task.taskName,
      rankingSource: task.rankingSource,
      rank: task.rank,
      heatScore: task.heatScore,
      targetCommentRows: task.targetCommentRows,
      targetReplyRows: task.targetReplyRows,
      currentRows: task.currentRows,
      currentReplies: task.currentReplies,
      recommendedFileName: task.recommendedFileName,
      dropFilePath: task.dropFilePath,
      touchpointUrl: task.touchpointUrl,
      action: task.action,
      acceptanceGate: task.acceptanceGate,
    })),
  )
  return `\uFEFF${[
    headers.join(','),
    ...rows.map((row) => headers.map((header) => csvCell(row[header as keyof typeof row])).join(',')),
  ].join('\n')}\n`
}

function escapeMarkdownCell(value: string): string {
  return String(value ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ')
}

function csvCell(value: unknown): string {
  const text = String(value ?? '')
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}
