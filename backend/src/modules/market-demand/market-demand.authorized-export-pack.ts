import {
  getMarketDemandCommentAccessAudit,
  type MarketDemandCommentAccessProbe,
  type MarketDemandCommentAccessStatus,
} from './market-demand.comment-access-audit.js'
import type { MarketPlatform } from './market-demand.types.js'

export type MarketDemandAuthorizedExportTask = {
  platform: MarketPlatform
  platformLabel: string
  taskName: string
  rankingSource: string
  rank: string
  heatScore: string
  url: string
  accessStatus: MarketDemandCommentAccessStatus
  recommendedFileName: string
  dropFilePath: string
  targetCommentRows: number
  targetReplyRows: number
  authorizedRoute: string
  toolHint: string
  exportFormat: string
  operatorSteps: string[]
  acceptanceChecks: string[]
  prohibitedActions: string[]
  afterExport: string[]
}

export type MarketDemandAuthorizedExportPlatform = {
  platform: MarketPlatform
  label: string
  taskCount: number
  loginRequired: number
  blocked: number
  unknown: number
  targetCommentRows: number
  targetReplyRows: number
  routeSummary: string
  tasks: MarketDemandAuthorizedExportTask[]
}

export type MarketDemandAuthorizedExportPack = {
  generatedAt: string
  objective: '客户需求报告'
  completionStatus: string
  summary: {
    tasks: number
    loginRequired: number
    blocked: number
    unknown: number
    publicPage: number
    targetCommentRows: number
    targetReplyRows: number
  }
  platforms: MarketDemandAuthorizedExportPlatform[]
  operatorRules: string[]
  closeoutSteps: string[]
}

const PLATFORM_ORDER: MarketPlatform[] = ['weibo', 'xiaohongshu', 'douyin', 'kuaishou']

export async function getMarketDemandAuthorizedExportPack(
  perPlatform = 6,
): Promise<MarketDemandAuthorizedExportPack> {
  const accessAudit = await getMarketDemandCommentAccessAudit(perPlatform)
  const probes = accessAudit.probes.filter((probe) => PLATFORM_ORDER.includes(probe.platform))
  const platforms = PLATFORM_ORDER.map((platform) => {
    const rows = probes.filter((probe) => probe.platform === platform)
    const tasks = rows.map((probe) => buildTask(probe))
    return {
      platform,
      label: rows[0]?.platformLabel ?? platform,
      taskCount: tasks.length,
      loginRequired: rows.filter((probe) => probe.status === 'login-required').length,
      blocked: rows.filter((probe) => probe.status === 'blocked').length,
      unknown: rows.filter((probe) => probe.status === 'unknown').length,
      targetCommentRows: rows.reduce((sum, probe) => sum + probe.targetCommentRows, 0),
      targetReplyRows: rows.reduce((sum, probe) => sum + probe.targetReplyRows, 0),
      routeSummary: platformRoute(platform),
      tasks,
    } satisfies MarketDemandAuthorizedExportPlatform
  })

  return {
    generatedAt: new Date().toISOString(),
    objective: accessAudit.objective,
    completionStatus: accessAudit.completionStatus,
    summary: {
      tasks: probes.length,
      loginRequired: probes.filter((probe) => probe.status === 'login-required').length,
      blocked: probes.filter((probe) => probe.status === 'blocked').length,
      unknown: probes.filter((probe) => probe.status === 'unknown').length,
      publicPage: probes.filter((probe) => probe.status === 'public-page').length,
      targetCommentRows: probes.reduce((sum, probe) => sum + probe.targetCommentRows, 0),
      targetReplyRows: probes.reduce((sum, probe) => sum + probe.targetReplyRows, 0),
    },
    platforms,
    operatorRules: [
      '必须使用操作者本人正常可访问的账号、平台后台、授权工具或用户提供导出文件。',
      '不得绕过登录、验证码、签名、风控、频率限制、访问控制或付费权限。',
      '导出文件必须包含真实评论/回复正文和可追溯原文链接，不能使用页面标题、搜索结果或工具日志冒充评论。',
      '单个文件先达到最低字段质量，再进入投递箱预检；ready 后再批量入库。',
    ],
    closeoutSteps: [
      '把导出文件保存为推荐文件名或上传到对应投递路径。',
      '在驾驶舱执行单文件投递或总模板回传。',
      '预检 ready 后执行“入库 ready”或“扫描投递 + 报告”。',
      '重新运行完成度审计；仍 incomplete 时继续按本包补采。',
    ],
  }
}

export function renderMarketDemandAuthorizedExportPackMarkdown(
  pack: MarketDemandAuthorizedExportPack,
): string {
  return [
    '# 授权评论导出任务包',
    '',
    `生成时间：${pack.generatedAt}`,
    `目标：${pack.objective}`,
    `完成状态：${pack.completionStatus}`,
    `任务：${pack.summary.tasks}`,
    `目标评论/回复：${pack.summary.targetCommentRows}/${pack.summary.targetReplyRows}`,
    `预检状态：public ${pack.summary.publicPage} / login ${pack.summary.loginRequired} / blocked ${pack.summary.blocked} / unknown ${pack.summary.unknown}`,
    '',
    '## 操作规则',
    '',
    ...pack.operatorRules.map((rule, index) => `${index + 1}. ${rule}`),
    '',
    '## 平台总览',
    '',
    '| 平台 | 任务 | 登录 | 阻断 | 待核验 | 目标评论/回复 | 授权路线 |',
    '| --- | ---: | ---: | ---: | ---: | ---: | --- |',
    ...pack.platforms.map(
      (platform) =>
        `| ${platform.label} | ${platform.taskCount} | ${platform.loginRequired} | ${platform.blocked} | ${platform.unknown} | ${platform.targetCommentRows}/${platform.targetReplyRows} | ${escapeMarkdownCell(platform.routeSummary)} |`,
    ),
    '',
    ...pack.platforms.flatMap((platform) => [
      `## ${platform.label}`,
      '',
      ...platform.tasks.flatMap((task, index) => [
        `### ${index + 1}. ${task.taskName}`,
        '',
        `- 预检状态：${task.accessStatus}`,
        `- 榜单：${[task.rankingSource, task.rank ? `#${task.rank}` : '', task.heatScore].filter(Boolean).join(' / ') || '未注明'}`,
        `- 链接：${task.url}`,
        `- 推荐文件名：${task.recommendedFileName}`,
        `- 投递路径：${task.dropFilePath}`,
        `- 目标评论/回复：${task.targetCommentRows}/${task.targetReplyRows}`,
        `- 授权路线：${task.authorizedRoute}`,
        `- 工具提示：${task.toolHint}`,
        `- 导出格式：${task.exportFormat}`,
        '',
        '执行步骤：',
        ...task.operatorSteps.map((step, stepIndex) => `${stepIndex + 1}. ${step}`),
        '',
        '验收检查：',
        ...task.acceptanceChecks.map((check) => `- ${check}`),
        '',
        '禁止动作：',
        ...task.prohibitedActions.map((action) => `- ${action}`),
        '',
      ]),
    ]),
    '## 收口步骤',
    '',
    ...pack.closeoutSteps.map((step, index) => `${index + 1}. ${step}`),
    '',
  ].join('\n')
}

export function renderMarketDemandAuthorizedExportPackCsv(
  pack: MarketDemandAuthorizedExportPack,
): string {
  const headers = [
    'platform',
    'platformLabel',
    'taskName',
    'rankingSource',
    'rank',
    'heatScore',
    'url',
    'accessStatus',
    'recommendedFileName',
    'dropFilePath',
    'targetCommentRows',
    'targetReplyRows',
    'authorizedRoute',
    'toolHint',
    'exportFormat',
    'operatorSteps',
    'acceptanceChecks',
    'prohibitedActions',
  ]
  const rows = pack.platforms.flatMap((platform) =>
    platform.tasks.map((task) => ({
      platform: task.platform,
      platformLabel: task.platformLabel,
      taskName: task.taskName,
      rankingSource: task.rankingSource,
      rank: task.rank,
      heatScore: task.heatScore,
      url: task.url,
      accessStatus: task.accessStatus,
      recommendedFileName: task.recommendedFileName,
      dropFilePath: task.dropFilePath,
      targetCommentRows: task.targetCommentRows,
      targetReplyRows: task.targetReplyRows,
      authorizedRoute: task.authorizedRoute,
      toolHint: task.toolHint,
      exportFormat: task.exportFormat,
      operatorSteps: task.operatorSteps.join('\n'),
      acceptanceChecks: task.acceptanceChecks.join('\n'),
      prohibitedActions: task.prohibitedActions.join('\n'),
    })),
  )
  return `\uFEFF${[
    headers.join(','),
    ...rows.map((row) => headers.map((header) => csvCell(row[header as keyof typeof row])).join(',')),
  ].join('\n')}\n`
}

function buildTask(probe: MarketDemandCommentAccessProbe): MarketDemandAuthorizedExportTask {
  return {
    platform: probe.platform,
    platformLabel: probe.platformLabel,
    taskName: probe.taskName,
    rankingSource: probe.rankingSource,
    rank: probe.rank,
    heatScore: probe.heatScore,
    url: probe.url,
    accessStatus: probe.status,
    recommendedFileName: probe.recommendedFileName,
    dropFilePath: probe.dropFilePath,
    targetCommentRows: probe.targetCommentRows,
    targetReplyRows: probe.targetReplyRows,
    authorizedRoute: platformRoute(probe.platform),
    toolHint: platformToolHint(probe.platform),
    exportFormat: 'CSV / TSV / JSON / JSONL，字段含 platform、sourceName、articleTitle、articleUrl、author、content、replyTo、publishedAt。',
    operatorSteps: operatorSteps(probe),
    acceptanceChecks: [
      'content 是真实评论/回复正文，不是标题、搜索结果、登录页、错误页或工具日志。',
      'articleUrl/postUrl/noteUrl/videoUrl/link 至少一个可追溯字段非空。',
      'replyTo 尽量保留二级回复关系；没有回复时可为空。',
      'author 与 publishedAt 尽量保留，便于去重、时效和画像分析。',
      `目标不少于 ${probe.targetCommentRows} 条评论，尽量补足 ${probe.targetReplyRows} 条回复。`,
    ],
    prohibitedActions: [
      '不得绕过登录、验证码、签名、风控、频率限制或访问控制。',
      '不得把搜索页、榜单页、标题列表或 AI 生成示例导入为评论。',
      '不得导入无法追溯原文链接的匿名文本集合。',
    ],
    afterExport: [
      `保存为 ${probe.recommendedFileName}`,
      `投递到 ${probe.dropFilePath}`,
      '运行投递箱预检，ready 后入库。',
    ],
  }
}

function operatorSteps(probe: MarketDemandCommentAccessProbe): string[] {
  return [
    `用操作者正常账号打开：${probe.url}`,
    '确认页面为真实原文、微博正文、笔记、视频或作品，并且评论区对当前账号合法可见。',
    `按授权路线导出评论和回复，目标 ${probe.targetCommentRows}/${probe.targetReplyRows}。`,
    '导出后打开文件抽查 5 行，确认正文、链接、作者、时间、回复关系字段有效。',
    `上传或保存到投递路径：${probe.dropFilePath}`,
  ]
}

function platformRoute(platform: MarketPlatform): string {
  if (platform === 'weibo') return '微博登录态下正常打开搜索/正文页，用用户授权的微博下载工具或人工导出评论和回复。'
  if (platform === 'xiaohongshu') return '小红书 App/网页登录后正常打开笔记或搜索结果，人工/八爪鱼在可见范围内导出评论和回复。'
  if (platform === 'douyin') return '抖音网页登录或创作者/授权工具正常打开视频/搜索结果，在可见范围内导出评论和回复。'
  if (platform === 'kuaishou') return '快手网页登录或授权工具正常打开短视频/搜索结果，在可见范围内导出评论和回复。'
  return '使用平台允许的公开页面、授权后台或用户提供导出文件。'
}

function platformToolHint(platform: MarketPlatform): string {
  if (platform === 'weibo') return '优先使用用户提供的微博下载工具；只处理账号正常可见页面。'
  if (platform === 'xiaohongshu') return '可用八爪鱼可视化采集或人工整理；遇登录/风控即停止，改用正常账号导出。'
  if (platform === 'douyin') return '可用八爪鱼/授权导出工具；不调用未授权签名接口。'
  if (platform === 'kuaishou') return '可用八爪鱼/授权导出工具；不调用未授权签名接口。'
  return '按平台允许方式导出。'
}

function csvCell(value: unknown): string {
  const text = String(value ?? '')
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

function escapeMarkdownCell(value: string): string {
  return value.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ')
}
