import {
  getMarketDemandAuthorizedExportPack,
  type MarketDemandAuthorizedExportPack,
  type MarketDemandAuthorizedExportTask,
} from './market-demand.authorized-export-pack.js'
import type { MarketPlatform } from './market-demand.types.js'

export type MarketDemandCollectorSeedTask = {
  seedId: string
  platform: MarketPlatform
  platformLabel: string
  order: number
  taskName: string
  rankingSource: string
  rank: string
  heatScore: string
  seedUrl: string
  accessStatus: string
  collectorRoute: string
  octopusProjectName: string
  octopusSeedColumn: 'seedUrl'
  recommendedOutputFileName: string
  dropFilePath: string
  targetCommentRows: number
  targetReplyRows: number
  requiredOutputFields: string[]
  collectionHints: string[]
  resumePolicy: string[]
  complianceRedLines: string[]
  acceptanceChecks: string[]
  afterExport: string[]
}

export type MarketDemandCollectorSeedPlatform = {
  platform: MarketPlatform
  label: string
  taskCount: number
  targetCommentRows: number
  targetReplyRows: number
  collectorRoute: string
  tasks: MarketDemandCollectorSeedTask[]
}

export type MarketDemandCollectorSeedPack = {
  generatedAt: string
  objective: '客户需求报告'
  completionStatus: string
  sourceSummary: MarketDemandAuthorizedExportPack['summary']
  totals: {
    seeds: number
    targetCommentRows: number
    targetReplyRows: number
  }
  importInstructions: string[]
  operatorRules: string[]
  outputContract: string[]
  closeoutSteps: string[]
  platforms: MarketDemandCollectorSeedPlatform[]
}

const REQUIRED_OUTPUT_FIELDS = [
  'platform',
  'sourceName',
  'articleTitle',
  'articleUrl',
  'author',
  'content',
  'replyTo',
  'publishedAt',
]

export async function getMarketDemandCollectorSeedPack(perPlatform = 6): Promise<MarketDemandCollectorSeedPack> {
  const authorizedPack = await getMarketDemandAuthorizedExportPack(perPlatform)
  const platforms = authorizedPack.platforms.map((platform) => {
    const tasks = platform.tasks.map((task, index) => buildSeedTask(task, index + 1))
    return {
      platform: platform.platform,
      label: platform.label,
      taskCount: tasks.length,
      targetCommentRows: tasks.reduce((sum, task) => sum + task.targetCommentRows, 0),
      targetReplyRows: tasks.reduce((sum, task) => sum + task.targetReplyRows, 0),
      collectorRoute: platform.routeSummary,
      tasks,
    } satisfies MarketDemandCollectorSeedPlatform
  })

  return {
    generatedAt: new Date().toISOString(),
    objective: authorizedPack.objective,
    completionStatus: authorizedPack.completionStatus,
    sourceSummary: authorizedPack.summary,
    totals: {
      seeds: platforms.reduce((sum, platform) => sum + platform.tasks.length, 0),
      targetCommentRows: platforms.reduce((sum, platform) => sum + platform.targetCommentRows, 0),
      targetReplyRows: platforms.reduce((sum, platform) => sum + platform.targetReplyRows, 0),
    },
    importInstructions: [
      '将 CSV 导入八爪鱼、人工派单表或其他授权采集工具，入口列使用 seedUrl。',
      '每个 seedUrl 单独成一个采集任务，输出文件名使用 recommendedOutputFileName。',
      '采集工具只处理操作者本人正常可见的页面和评论区，遇登录、验证码、风控、空评论或权限限制即记录并停止。',
      '导出后按 dropFilePath 投递；字段满足 outputContract 后，再进入驾驶舱预检和入库。',
    ],
    operatorRules: [
      '本种子包只做 URL 派发和字段约束，不代表可绕过平台访问控制。',
      '不得绕过登录、验证码、签名、风控、设备校验、频率限制、访问控制或付费权限。',
      '不得把榜单页、标题列表、AI 示例、登录页、错误页或工具日志导入为评论数据。',
      '优先保留高赞评论、购买/询价/抱怨/替代品/场景描述评论，以及能形成需求链条的二级回复。',
    ],
    outputContract: [
      'platform：平台代码，必须与本行 platform 一致。',
      'sourceName：账号名、博主名、作者名或来源名。',
      'articleTitle：原文、笔记、微博或视频标题；无标题时填写可识别摘要。',
      'articleUrl：可追溯原文链接；也可额外保留 postUrl、noteUrl、videoUrl、link。',
      'author：评论人昵称或账号标识；可见范围内尽量保留。',
      'content：真实评论/回复正文，不得为空，不得是模板说明或采集失败提示。',
      'replyTo：二级回复所回复的评论人或评论内容摘要；普通评论可为空。',
      'publishedAt：评论发布时间；无法精确时保留页面可见时间文本。',
    ],
    closeoutSteps: [
      '按 recommendedOutputFileName 保存采集结果。',
      '把结果文件放入 dropFilePath 对应投递位置，或通过驾驶舱回传总模板。',
      '执行投递箱预检，确认 ready 后入库。',
      '运行完成度审计；仍 incomplete 时按缺口平台继续补采。',
    ],
    platforms,
  }
}

export function renderMarketDemandCollectorSeedPackMarkdown(pack: MarketDemandCollectorSeedPack): string {
  return [
    '# 八爪鱼/人工采集 URL 种子包',
    '',
    `生成时间：${pack.generatedAt}`,
    `目标：${pack.objective}`,
    `完成状态：${pack.completionStatus}`,
    `种子任务：${pack.totals.seeds}`,
    `目标评论/回复：${pack.totals.targetCommentRows}/${pack.totals.targetReplyRows}`,
    `来源预检：public ${pack.sourceSummary.publicPage} / login ${pack.sourceSummary.loginRequired} / blocked ${pack.sourceSummary.blocked} / unknown ${pack.sourceSummary.unknown}`,
    '',
    '## 导入说明',
    '',
    ...pack.importInstructions.map((item, index) => `${index + 1}. ${item}`),
    '',
    '## 操作红线',
    '',
    ...pack.operatorRules.map((item, index) => `${index + 1}. ${item}`),
    '',
    '## 输出字段契约',
    '',
    ...pack.outputContract.map((item) => `- ${item}`),
    '',
    '## 平台总览',
    '',
    '| 平台 | 种子 | 目标评论/回复 | 授权采集路线 |',
    '| --- | ---: | ---: | --- |',
    ...pack.platforms.map(
      (platform) =>
        `| ${platform.label} | ${platform.taskCount} | ${platform.targetCommentRows}/${platform.targetReplyRows} | ${escapeMarkdownCell(platform.collectorRoute)} |`,
    ),
    '',
    ...pack.platforms.flatMap((platform) => [
      `## ${platform.label}种子`,
      '',
      ...platform.tasks.flatMap((task) => [
        `### ${task.order}. ${task.taskName}`,
        '',
        `- seedId：${task.seedId}`,
        `- seedUrl：${task.seedUrl}`,
        `- 榜单：${[task.rankingSource, task.rank ? `#${task.rank}` : '', task.heatScore].filter(Boolean).join(' / ') || '未注明'}`,
        `- 预检状态：${task.accessStatus}`,
        `- 八爪鱼项目名：${task.octopusProjectName}`,
        `- 推荐输出文件：${task.recommendedOutputFileName}`,
        `- 投递路径：${task.dropFilePath}`,
        `- 目标评论/回复：${task.targetCommentRows}/${task.targetReplyRows}`,
        `- 采集路线：${task.collectorRoute}`,
        '',
        '采集提示：',
        ...task.collectionHints.map((item) => `- ${item}`),
        '',
        '卡住/断点策略：',
        ...task.resumePolicy.map((item) => `- ${item}`),
        '',
        '验收检查：',
        ...task.acceptanceChecks.map((item) => `- ${item}`),
        '',
      ]),
    ]),
    '## 收口步骤',
    '',
    ...pack.closeoutSteps.map((item, index) => `${index + 1}. ${item}`),
    '',
  ].join('\n')
}

export function renderMarketDemandCollectorSeedPackCsv(pack: MarketDemandCollectorSeedPack): string {
  const headers = [
    'seedId',
    'platform',
    'platformLabel',
    'order',
    'taskName',
    'rankingSource',
    'rank',
    'heatScore',
    'seedUrl',
    'accessStatus',
    'collectorRoute',
    'octopusProjectName',
    'octopusSeedColumn',
    'recommendedOutputFileName',
    'dropFilePath',
    'targetCommentRows',
    'targetReplyRows',
    'requiredOutputFields',
    'collectionHints',
    'resumePolicy',
    'complianceRedLines',
    'acceptanceChecks',
    'afterExport',
  ]
  const rows = pack.platforms.flatMap((platform) =>
    platform.tasks.map((task) => ({
      seedId: task.seedId,
      platform: task.platform,
      platformLabel: task.platformLabel,
      order: task.order,
      taskName: task.taskName,
      rankingSource: task.rankingSource,
      rank: task.rank,
      heatScore: task.heatScore,
      seedUrl: task.seedUrl,
      accessStatus: task.accessStatus,
      collectorRoute: task.collectorRoute,
      octopusProjectName: task.octopusProjectName,
      octopusSeedColumn: task.octopusSeedColumn,
      recommendedOutputFileName: task.recommendedOutputFileName,
      dropFilePath: task.dropFilePath,
      targetCommentRows: task.targetCommentRows,
      targetReplyRows: task.targetReplyRows,
      requiredOutputFields: task.requiredOutputFields.join('\n'),
      collectionHints: task.collectionHints.join('\n'),
      resumePolicy: task.resumePolicy.join('\n'),
      complianceRedLines: task.complianceRedLines.join('\n'),
      acceptanceChecks: task.acceptanceChecks.join('\n'),
      afterExport: task.afterExport.join('\n'),
    })),
  )
  return `\uFEFF${[
    headers.join(','),
    ...rows.map((row) => headers.map((header) => csvCell(row[header as keyof typeof row])).join(',')),
  ].join('\n')}\n`
}

function buildSeedTask(task: MarketDemandAuthorizedExportTask, order: number): MarketDemandCollectorSeedTask {
  return {
    seedId: `${task.platform}-${String(order).padStart(2, '0')}`,
    platform: task.platform,
    platformLabel: task.platformLabel,
    order,
    taskName: task.taskName,
    rankingSource: task.rankingSource,
    rank: task.rank,
    heatScore: task.heatScore,
    seedUrl: task.url,
    accessStatus: task.accessStatus,
    collectorRoute: task.authorizedRoute,
    octopusProjectName: `WHB-${task.platformLabel}-评论回复-${String(order).padStart(2, '0')}`,
    octopusSeedColumn: 'seedUrl',
    recommendedOutputFileName: task.recommendedFileName,
    dropFilePath: task.dropFilePath,
    targetCommentRows: task.targetCommentRows,
    targetReplyRows: task.targetReplyRows,
    requiredOutputFields: REQUIRED_OUTPUT_FIELDS,
    collectionHints: collectionHints(task),
    resumePolicy: resumePolicy(task),
    complianceRedLines: task.prohibitedActions,
    acceptanceChecks: task.acceptanceChecks,
    afterExport: task.afterExport,
  }
}

function collectionHints(task: MarketDemandAuthorizedExportTask): string[] {
  return [
    `打开 seedUrl：${task.url}`,
    '确认页面为真实原文、微博正文、笔记、视频或作品页，并且评论区对当前账号合法可见。',
    `只勾选或整理评论及回复数据，目标评论 ${task.targetCommentRows} 条、回复 ${task.targetReplyRows} 条。`,
    '优先保留高赞、争议、询价、求方案、购买决策、替代品比较、吐槽和明确场景描述。',
    '导出字段按 requiredOutputFields 对齐；平台工具给出的额外字段可以保留。',
  ]
}

function resumePolicy(task: MarketDemandAuthorizedExportTask): string[] {
  return [
    '采集前记录任务 seedId、平台、seedUrl、开始时间和采集工具项目名。',
    '八爪鱼或人工滚动卡住时，记录已完成评论数、回复数、页码/滚动位置/最后一条评论时间。',
    '下一轮从工具支持的断点、继续页码或最后一条评论之后恢复；不能恢复时保留已导出部分并标记 partial。',
    `文件仍保存为 ${task.recommendedFileName}，在备注中说明断点；投递箱会按真实有效行数判断是否 ready。`,
  ]
}

function csvCell(value: unknown): string {
  const text = String(value ?? '')
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

function escapeMarkdownCell(value: string): string {
  return String(value ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ')
}
