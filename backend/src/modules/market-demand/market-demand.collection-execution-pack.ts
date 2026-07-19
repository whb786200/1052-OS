import {
  getMarketDemandIntakeChecklist,
  type MarketDemandIntakeChecklist,
  type MarketDemandIntakeChecklistTask,
} from './market-demand.intake-checklist.js'
import type { MarketPlatform } from './market-demand.types.js'

export type MarketDemandCollectionExecutionTask = {
  platform: MarketPlatform
  platformLabel: string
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
  radarStatus: 'live' | 'placeholder'
  radarWarning: string
  replacementAction: string
  ownerRole: string
  allowedCollection: string[]
  blockedCollection: string[]
  captureSteps: string[]
  evidenceChecklist: string[]
  uploadSteps: string[]
  qualityGate: string
  doneDefinition: string
}

export type MarketDemandCollectionExecutionPlatform = {
  platform: MarketPlatform
  label: string
  auditStatus: string
  taskCount: number
  missingCount: number
  readyCount: number
  localReady: number
  localStageable: number
  targetCommentRows: number
  targetReplyRows: number
  nextAction: string
  tasks: MarketDemandCollectionExecutionTask[]
}

export type MarketDemandCollectionExecutionPack = {
  generatedAt: string
  objective: '客户需求报告'
  completionStatus: string
  latestReport?: string
  missingRequiredPlatforms: MarketPlatform[]
  readiness: MarketDemandIntakeChecklist['readiness']
  localDiscovery: MarketDemandIntakeChecklist['localDiscovery']
  totals: {
    taskCards: number
    missingTasks: number
    readyTasks: number
    placeholderTasks: number
    targetCommentRows: number
    targetReplyRows: number
  }
  operatorRules: string[]
  closeoutCommands: string[]
  platforms: MarketDemandCollectionExecutionPlatform[]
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

export async function getMarketDemandCollectionExecutionPack(
  perPlatform = 6,
): Promise<MarketDemandCollectionExecutionPack> {
  const checklist = await getMarketDemandIntakeChecklist(perPlatform)
  const platforms = checklist.platforms.map((platform) => {
    const tasks = platform.tasks.map((task) => buildTask(platform.platform, platform.label, task))
    return {
      platform: platform.platform,
      label: platform.label,
      auditStatus: platform.auditStatus,
      taskCount: platform.taskCount,
      missingCount: platform.missingCount,
      readyCount: platform.readyCount,
      localReady: platform.localReady,
      localStageable: platform.localStageable,
      targetCommentRows: platform.targetCommentRows,
      targetReplyRows: platform.targetReplyRows,
      nextAction: platformNextAction(platform),
      tasks,
    } satisfies MarketDemandCollectionExecutionPlatform
  })

  return {
    generatedAt: new Date().toISOString(),
    objective: checklist.objective,
    completionStatus: checklist.completionStatus,
    latestReport: checklist.latestReport,
    missingRequiredPlatforms: checklist.missingRequiredPlatforms,
    readiness: checklist.readiness,
    localDiscovery: checklist.localDiscovery,
    totals: {
      taskCards: platforms.reduce((sum, platform) => sum + platform.tasks.length, 0),
      missingTasks: platforms.reduce((sum, platform) => sum + platform.missingCount, 0),
      readyTasks: platforms.reduce((sum, platform) => sum + platform.readyCount, 0),
      placeholderTasks: platforms.reduce(
        (sum, platform) => sum + platform.tasks.filter((task) => task.radarStatus === 'placeholder').length,
        0,
      ),
      targetCommentRows: platforms.reduce((sum, platform) => sum + platform.targetCommentRows, 0),
      targetReplyRows: platforms.reduce((sum, platform) => sum + platform.targetReplyRows, 0),
    },
    operatorRules: [
      '只采集公开可见、账号有权访问或用户提供授权导出的评论/回复。',
      '不得绕过登录、验证码、签名、频率限制、访问控制、平台风控或付费权限。',
      '每条记录必须尽量保留平台、来源名、原文标题、原文链接、评论人、评论正文、回复对象和发布时间。',
      '导出文件不能是模板、榜单页、登录页、错误页、占位文案或工具运行日志。',
      '先完成投递箱预检和 dry-run，再执行入库与报告生成。',
    ],
    closeoutCommands: [
      'npx tsx scripts/discover-local-social-comment-exports.ts',
      'npx tsx scripts/run-market-demand-closeout.ts --stage-local-ready --import-ready --generate-report',
      'npx tsx scripts/audit-customer-demand-completion.ts',
    ],
    platforms,
  }
}

export function renderMarketDemandCollectionExecutionPackMarkdown(
  pack: MarketDemandCollectionExecutionPack,
): string {
  return [
    '# 社媒评论采集执行包',
    '',
    `生成时间：${pack.generatedAt}`,
    `目标：${pack.objective}`,
    `完成状态：${pack.completionStatus}`,
    `最新报告：${pack.latestReport ?? '暂无'}`,
    `成熟度：${pack.readiness.score}/100 ${pack.readiness.status}`,
    `缺口平台：${pack.missingRequiredPlatforms.map((platform) => PLATFORM_LABELS[platform] ?? platform).join('、') || '暂无'}`,
    `任务卡：${pack.totals.taskCards}，缺文件：${pack.totals.missingTasks}，ready：${pack.totals.readyTasks}，样例触点：${pack.totals.placeholderTasks}`,
    `目标评论/回复：${pack.totals.targetCommentRows}/${pack.totals.targetReplyRows}`,
    '',
    '## 操作红线',
    '',
    ...pack.operatorRules.map((rule, index) => `${index + 1}. ${rule}`),
    '',
    '## 平台派发',
    '',
    '| 平台 | 审计 | 任务/缺文件/ready | 本机 ready/可投递 | 目标评论/回复 | 下一步 |',
    '| --- | --- | ---: | ---: | ---: | --- |',
    ...pack.platforms.map(
      (platform) =>
        `| ${platform.label} | ${platform.auditStatus} | ${platform.taskCount}/${platform.missingCount}/${platform.readyCount} | ${platform.localReady}/${platform.localStageable} | ${platform.targetCommentRows}/${platform.targetReplyRows} | ${escapeMarkdownCell(platform.nextAction)} |`,
    ),
    '',
    ...pack.platforms.flatMap((platform) => [
      `## ${platform.label}任务卡`,
      '',
      ...platform.tasks.flatMap((task) => [
        `### ${task.order}. ${task.taskName}`,
        '',
        `- 状态：${task.status}`,
        `- 榜单：${task.rankingSource || '未注明'} ${task.rank || ''}`.trim(),
        `- 热度：${task.heatScore || '未注明'}`,
        `- 雷达触点：${task.radarStatus}${task.radarWarning ? `，${task.radarWarning}` : ''}`,
        `- 替换动作：${task.replacementAction}`,
        `- 采集链接：${task.touchpointUrl || '暂无'}`,
        `- 推荐文件名：${task.recommendedFileName}`,
        `- 投递路径：${task.dropFilePath}`,
        `- 目标评论/回复：${task.targetCommentRows}/${task.targetReplyRows}`,
        `- 当前有效/回复：${task.currentRows}/${task.currentReplies}`,
        `- 完成定义：${task.doneDefinition}`,
        '',
        '允许方式：',
        ...task.allowedCollection.map((item) => `- ${item}`),
        '',
        '禁止方式：',
        ...task.blockedCollection.map((item) => `- ${item}`),
        '',
        '执行步骤：',
        ...task.captureSteps.map((item, index) => `${index + 1}. ${item}`),
        '',
        '验收字段：',
        ...task.evidenceChecklist.map((item) => `- ${item}`),
        '',
        '回传步骤：',
        ...task.uploadSteps.map((item, index) => `${index + 1}. ${item}`),
        '',
      ]),
    ]),
    '## 收口命令',
    '',
    ...pack.closeoutCommands.map((command) => `- \`${command}\``),
    '',
  ].join('\n')
}

export function renderMarketDemandCollectionExecutionPackCsv(
  pack: MarketDemandCollectionExecutionPack,
): string {
  const headers = [
    'platform',
    'platformLabel',
    'order',
    'status',
    'taskName',
    'rankingSource',
    'rank',
    'heatScore',
    'targetCommentRows',
    'targetReplyRows',
    'currentRows',
    'currentReplies',
    'radarStatus',
    'radarWarning',
    'replacementAction',
    'recommendedFileName',
    'dropFilePath',
    'touchpointUrl',
    'ownerRole',
    'doneDefinition',
    'qualityGate',
    'captureSteps',
    'evidenceChecklist',
    'uploadSteps',
  ]
  const rows = pack.platforms.flatMap((platform) =>
    platform.tasks.map((task) => ({
      platform: task.platform,
      platformLabel: task.platformLabel,
      order: task.order,
      status: task.status,
      taskName: task.taskName,
      rankingSource: task.rankingSource,
      rank: task.rank,
      heatScore: task.heatScore,
      targetCommentRows: task.targetCommentRows,
      targetReplyRows: task.targetReplyRows,
      currentRows: task.currentRows,
      currentReplies: task.currentReplies,
      radarStatus: task.radarStatus,
      radarWarning: task.radarWarning,
      replacementAction: task.replacementAction,
      recommendedFileName: task.recommendedFileName,
      dropFilePath: task.dropFilePath,
      touchpointUrl: task.touchpointUrl,
      ownerRole: task.ownerRole,
      doneDefinition: task.doneDefinition,
      qualityGate: task.qualityGate,
      captureSteps: task.captureSteps.join('\n'),
      evidenceChecklist: task.evidenceChecklist.join('\n'),
      uploadSteps: task.uploadSteps.join('\n'),
    })),
  )
  return `\uFEFF${[
    headers.join(','),
    ...rows.map((row) => headers.map((header) => csvCell(row[header as keyof typeof row])).join(',')),
  ].join('\n')}\n`
}

function buildTask(
  platform: MarketPlatform,
  platformLabel: string,
  task: MarketDemandIntakeChecklistTask,
): MarketDemandCollectionExecutionTask {
  const radarStatus = placeholderTask(task) ? 'placeholder' : 'live'
  const radarWarning =
    radarStatus === 'placeholder'
      ? '该触点疑似模板/样例，不能直接作为客户需求报告证据。'
      : ''
  const replacementAction =
    radarStatus === 'placeholder'
      ? `先用${platformLabel}真实高流量榜单/爆款内容替换该触点，再采集评论与回复。`
      : '按当前真实触点采集评论与回复。'
  return {
    platform,
    platformLabel,
    order: task.order,
    status: task.status,
    taskName: task.taskName,
    rankingSource: task.rankingSource,
    rank: task.rank,
    heatScore: task.heatScore,
    recommendedFileName: task.recommendedFileName,
    dropFilePath: task.dropFilePath,
    touchpointUrl: task.touchpointUrl,
    targetCommentRows: task.targetCommentRows,
    targetReplyRows: task.targetReplyRows,
    currentRows: task.currentRows,
    currentReplies: task.currentReplies,
    radarStatus,
    radarWarning,
    replacementAction,
    ownerRole: `${platformLabel}采集员`,
    allowedCollection: allowedCollection(platform),
    blockedCollection: blockedCollection(),
    captureSteps: captureSteps(platform, task),
    evidenceChecklist: evidenceChecklist(platform),
    uploadSteps: [
      `将导出文件命名为 ${task.recommendedFileName}`,
      `投递到 ${task.dropFilePath}`,
      '在驾驶舱执行“预检总模板”或单文件预检，确认状态为 ready。',
      'ready 后执行“入库 ready”或“扫描投递 + 报告”。',
    ],
    qualityGate: task.acceptanceGate,
    doneDefinition:
      radarStatus === 'placeholder'
        ? `先替换为真实高流量${platformLabel}触点；再投递真实评论/回复文件，预检 ready，入库后当前有效数不低于 ${task.targetCommentRows} 且回复链尽量接近 ${task.targetReplyRows}。`
        : `投递路径存在真实评论/回复文件，预检 ready，入库后当前有效数不低于 ${task.targetCommentRows} 且回复链尽量接近 ${task.targetReplyRows}。`,
  }
}

function allowedCollection(platform: MarketPlatform): string[] {
  const platformLabel = PLATFORM_LABELS[platform] ?? platform
  return [
    `使用${platformLabel}公开页面、官方后台、用户授权导出或已获授权的本地工具。`,
    '对无法导出的页面，可人工整理为 CSV，但必须保留原文链接和评论原文。',
    '可以使用八爪鱼等可视化采集工具处理操作者本人可正常访问的公开内容。',
  ]
}

function blockedCollection(): string[] {
  return [
    '不得绕过登录、验证码、签名、加密接口、设备校验、频率限制或平台访问控制。',
    '不得把榜单标题、搜索结果、AI 生成示例或工具日志当作评论数据。',
    '不得导入无法追溯原文链接或明显来自错误页/登录页的内容。',
  ]
}

function captureSteps(platform: MarketPlatform, task: MarketDemandIntakeChecklistTask): string[] {
  const base = [
    ...(placeholderTask(task)
      ? ['先从真实热榜、搜索热词、爆款内容页或用户指定来源替换该样例触点，并记录新的原文链接。']
      : []),
    `打开触点链接：${task.touchpointUrl || '清单未提供链接时，按榜单来源手工定位原文。'}`,
    '确认页面为真实原文、笔记、视频或微博正文，并且评论区对当前账号合法可见。',
    `采集目标：评论 ${task.targetCommentRows} 条，回复 ${task.targetReplyRows} 条；优先保留高赞评论、争议评论、购买咨询、价格/功能/替代品讨论和二级回复。`,
    '导出或整理为 CSV/JSON/JSONL，字段至少包含 platform、sourceName、articleTitle、articleUrl、author、content、replyTo、publishedAt。',
  ]
  if (platform === 'weibo') {
    return [
      ...base,
      '微博优先保留正文评论和评论回复；使用本地微博下载工具时，只处理操作者正常打开可见的链接。',
    ]
  }
  if (platform === 'xiaohongshu') {
    return [
      ...base,
      '小红书优先保留笔记评论、求链接、价格、避坑、替代方案、购买决策相关回复。',
    ]
  }
  if (platform === 'douyin' || platform === 'kuaishou') {
    return [
      ...base,
      `${PLATFORM_LABELS[platform]}优先保留视频评论、追评式回复、同类产品询价和使用场景描述。`,
    ]
  }
  return base
}

function placeholderTask(task: MarketDemandIntakeChecklistTask): boolean {
  const primaryText = [
    task.taskName,
    task.rankingSource,
    task.rank,
    task.heatScore,
    task.touchpointUrl,
  ]
    .join(' ')
    .toLowerCase()
  if (/样例|示例|模板|placeholder|example|sample|待替换|求推荐样例/.test(primaryText)) return true
  return !task.touchpointUrl && /样例|示例|模板|placeholder|example|sample|待替换|求推荐样例/.test(task.recommendedFileName)
}

function evidenceChecklist(platform: MarketPlatform): string[] {
  return [
    `platform=${platform}`,
    'articleUrl/postUrl/noteUrl/videoUrl/link 至少一个可追溯字段非空。',
    'content 为真实评论正文，不是模板说明、页面标题或采集失败提示。',
    'replyTo 能体现二级回复关系；没有回复时保持空值。',
    'author 与 publishedAt 尽量保留，便于去重、时效判断和画像分析。',
  ]
}

function platformNextAction(platform: {
  label: string
  localStageable: number
  readyCount: number
  missingCount: number
}) {
  if (platform.localStageable > 0) return '先投递本机可投递文件，再跑收口。'
  if (platform.readyCount > 0) return '先入库 ready 文件，再重新审计。'
  if (platform.missingCount > 0) return `按任务卡补采${platform.label}真实评论/回复。`
  return '复核已投递文件质量，补足回复链。'
}

function escapeMarkdownCell(value: string): string {
  return String(value ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ')
}

function csvCell(value: unknown): string {
  const text = String(value ?? '')
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}
