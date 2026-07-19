import path from 'node:path'
import { config } from '../../config.js'
import { getMarketDemandCompletionAudit } from './market-demand.completion.js'
import { getMarketDemandDropboxStatus } from './market-demand.dropbox.js'
import { getMarketDemandTrafficRadarMatrixFull } from './market-demand.traffic-radar-matrix.js'
import type { MarketPlatform } from './market-demand.types.js'

export type MarketDemandCollectionHandoffArtifact = {
  label: string
  purpose: string
  downloadUrl: string
  localPath: string
}

export type MarketDemandCollectionHandoffPlatform = {
  platform: MarketPlatform
  label: string
  rawSamples: number
  demandSignals: number
  replies: number
  taskCount: number
  filesPresent: number
  ready: number
  missing: number
  touchpointSlots: number
  targetCommentRows: number
  targetReplyRows: number
  nextAction: string
}

export type MarketDemandCollectionHandoff = {
  generatedAt: string
  objective: '客户需求报告'
  status: 'complete' | 'incomplete'
  latestReport?: string
  totals: {
    observations: number
    demandSignals: number
    sources: number
  }
  missingRequiredPlatforms: MarketPlatform[]
  artifactDate: string
  artifacts: MarketDemandCollectionHandoffArtifact[]
  platformPlan: MarketDemandCollectionHandoffPlatform[]
  executionChecklist: string[]
  acceptanceGates: string[]
}

const REPORT_DIR = path.join(config.dataDir, 'market-demand', 'reports')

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

export async function getMarketDemandCollectionHandoff(): Promise<MarketDemandCollectionHandoff> {
  const [audit, dropbox, matrix] = await Promise.all([
    getMarketDemandCompletionAudit(),
    getMarketDemandDropboxStatus(),
    getMarketDemandTrafficRadarMatrixFull(),
  ])
  const artifactDate = dateStamp()
  const missingRequiredPlatforms = audit.platforms
    .filter((platform) => platform.requiredForCompletion && platform.status === 'fail')
    .map((platform) => platform.platform)

  return {
    generatedAt: new Date().toISOString(),
    objective: '客户需求报告',
    status: audit.status,
    latestReport: audit.latestReport?.fileName,
    totals: audit.totals,
    missingRequiredPlatforms,
    artifactDate,
    artifacts: buildArtifacts(artifactDate),
    platformPlan: buildPlatformPlan({
      auditPlatforms: audit.platforms,
      dropboxPlatforms: dropbox.platforms,
      matrixRows: matrix.rows,
      missingRequiredPlatforms,
    }),
    executionChecklist: [
      '从“全网流量雷达源”选高流量榜单和爆款内容，不限制工程 AI / CAD AI。',
      '下载“评论模板 CSV”，按 slotId 回填已映射投递箱的真实 articleTitle、articleUrl、author、content、replyTo、publishedAt。',
      '缺口平台优先顺序：微博、小红书、抖音、快手；每个平台至少出现真实评论和真实回复链。',
      '回填后可先运行 audit-market-demand-filled-template.ts 做离线审计，确认能路由、能标准化、能追踪原文链接。',
      '回填后通过“预检总模板”检查字段、空内容、登录/验证码/错误页和示例文案。',
      '预检 ready 后再“回传总模板”写入投递箱，然后执行 ready 批量入库。',
      '入库后重新生成客户需求报告和完成度审计，只有缺口平台都通过后才能声明完整。',
    ],
    acceptanceGates: [
      '评论/回复必须来自授权可访问的原平台页面或用户提供导出。',
      '不得绕过登录、验证码、签名、频率限制、访问控制或平台风控。',
      'content 不能是模板说明、榜单标题、采集失败页、登录提示或占位文案。',
      'articleUrl 必须能追溯到原文、微博正文、笔记、视频或作品。',
      'replyTo 用于保留二级回复关系；没有回复链的平台文件不能满足完整报告门槛。',
      '完成度审计仍为 incomplete 时，报告只能作为阶段性假设和补采清单。',
    ],
  }
}

export function renderMarketDemandCollectionHandoffMarkdown(
  handoff: MarketDemandCollectionHandoff,
): string {
  return [
    '# 客户需求报告采集交付包',
    '',
    `生成时间：${handoff.generatedAt}`,
    `目标：${handoff.objective}`,
    `完成状态：${handoff.status}`,
    `最新报告：${handoff.latestReport ?? '暂无'}`,
    `当前样本/需求证据：${handoff.totals.observations} / ${handoff.totals.demandSignals}`,
    `缺口平台：${handoff.missingRequiredPlatforms.map((platform) => PLATFORM_LABELS[platform] ?? platform).join('、') || '暂无'}`,
    '',
    handoff.status === 'complete'
      ? '> 当前证据已满足完成门槛。'
      : '> 当前交付包用于补齐真实授权评论/回复，不能替代真实采集数据。',
    '',
    '## 文件清单',
    '',
    '| 文件 | 用途 | 下载入口 | 本地建议路径 |',
    '| --- | --- | --- | --- |',
    ...handoff.artifacts.map((artifact) =>
      `| ${escapeMarkdownCell(artifact.label)} | ${escapeMarkdownCell(artifact.purpose)} | ${escapeMarkdownCell(artifact.downloadUrl)} | ${escapeMarkdownCell(artifact.localPath)} |`,
    ),
    '',
    '## 平台补采计划',
    '',
    '| 平台 | 样本 | 需求证据 | 回复链 | 投递任务 | 已投递 | ready | 缺文件 | 触点槽位 | 目标评论/回复 | 下一步 |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |',
    ...handoff.platformPlan.map((platform) =>
      [
        platform.label,
        platform.rawSamples,
        platform.demandSignals,
        platform.replies,
        platform.taskCount,
        platform.filesPresent,
        platform.ready,
        platform.missing,
        platform.touchpointSlots,
        `${platform.targetCommentRows}/${platform.targetReplyRows}`,
        escapeMarkdownCell(platform.nextAction),
      ].join(' | '),
    ).map((row) => `| ${row} |`),
    '',
    '## 执行清单',
    '',
    ...handoff.executionChecklist.map((item, index) => `${index + 1}. ${item}`),
    '',
    '## 验收门槛',
    '',
    ...handoff.acceptanceGates.map((item) => `- ${item}`),
    '',
  ].join('\n')
}

function buildArtifacts(date: string): MarketDemandCollectionHandoffArtifact[] {
  const repoRoot = path.resolve(config.dataDir, '..')
  return [
    artifact('完成度审计', '确认报告是否能声明完整', '/api/market-demand/completion-audit/download.md', `customer-demand-completion-audit-${date}.md`),
    artifact('补采作战单', '按缺口平台查看优先任务', '/api/market-demand/gap-playbook/download.md?limit=8', `customer-demand-gap-playbook-${date}.md`),
    artifact('采集阻塞战情单', '四个平台首采触点、命令路径、保存目录和验收条件', '/api/market-demand/collection-blockers/download.md', `market-demand-collection-blockers-${date}.md`),
    artifact('采集阻塞 CSV', '按平台分派首采任务并回填断点台账', '/api/market-demand/collection-blockers/download.csv', `market-demand-collection-blockers-${date}.csv`),
    artifact('战情单刷新器', '本地一键刷新采集阻塞战情单', '/api/market-demand/collection-blockers/download.cmd', path.join(repoRoot, 'tools', 'market-demand-collection-blockers.cmd')),
    artifact('八爪鱼线路分析包', '按采集线路查看触点、目标样本、粗分析和高维汇总', '/api/market-demand/octopus-analysis/download.md', `market-demand-octopus-analysis-${date}.md`),
    artifact('八爪鱼线路 CSV', '按线路排序、分派采集员和跟踪缺口', '/api/market-demand/octopus-analysis/download.csv', `market-demand-octopus-analysis-${date}.csv`),
    artifact('优先采集作业 CSV', '按投递箱任务执行采集', '/api/market-demand/collection-workorder/download.csv?limit=30', `market-demand-collection-workorder-${date}.csv`),
    artifact('全网流量雷达源', '从高流量榜单选择触点', '/api/market-demand/traffic-radar/download.md', `market-demand-traffic-radar-${date}.md`),
    artifact('触点矩阵 CSV', '逐触点分派采集槽位', '/api/market-demand/traffic-radar/matrix/download.csv', `market-demand-traffic-radar-matrix-${date}.csv`),
    artifact('评论模板 CSV', '回填已映射投递箱的真实评论和回复', '/api/market-demand/traffic-radar/matrix/template.csv', `market-demand-traffic-radar-collection-template-${date}.csv`),
    artifact('分平台评论模板', '按微博/小红书/抖音/快手分别派单', '/api/market-demand/traffic-radar/matrix/template.csv?platform=weibo', `market-demand-traffic-radar-collection-template-${date}-{platform}.csv`),
    artifact('回填模板离线审计', '上传前检查路由、字段和质量门', 'backend/scripts/audit-market-demand-filled-template.ts --input <filled-template.csv>', `market-demand-filled-template-audit-${date}.md`),
    artifact('采集收口流水线', '批量入库 ready 文件并刷新报告、审计、线路分析和交付包', 'backend/scripts/run-market-demand-closeout.ts --import-ready --generate-report', `market-demand-closeout-${date}.md`),
    artifact('投递箱总模板', '按投递箱批量回传', '/api/market-demand/collection-dropbox/templates.csv', `market-demand-collection-templates-${date}.csv`),
  ]
}

function artifact(
  label: string,
  purpose: string,
  downloadUrl: string,
  fileNameOrPath: string,
): MarketDemandCollectionHandoffArtifact {
  return {
    label,
    purpose,
    downloadUrl,
    localPath: path.isAbsolute(fileNameOrPath) ? fileNameOrPath : path.join(REPORT_DIR, fileNameOrPath),
  }
}

function buildPlatformPlan(input: {
  auditPlatforms: Array<{
    platform: MarketPlatform
    label: string
    rawSamples: number
    demandSignals: number
    replies: number
  }>
  dropboxPlatforms: Array<{
    platform: MarketPlatform
    tasks: number
    filesPresent: number
    ready: number
    missing: number
    targetCommentRows: number
    targetReplyRows: number
  }>
  matrixRows: Array<{
    platform: MarketPlatform
    targetCommentRows: number
    targetReplyRows: number
  }>
  missingRequiredPlatforms: MarketPlatform[]
}): MarketDemandCollectionHandoffPlatform[] {
  const requiredOrder: MarketPlatform[] = ['wechat', 'weibo', 'xiaohongshu', 'douyin', 'kuaishou']
  const missing = new Set(input.missingRequiredPlatforms)
  return requiredOrder.map((platform) => {
    const audit = input.auditPlatforms.find((item) => item.platform === platform)
    const dropbox = input.dropboxPlatforms.find((item) => item.platform === platform)
    const rows = input.matrixRows.filter((item) => item.platform === platform)
    return {
      platform,
      label: PLATFORM_LABELS[platform],
      rawSamples: audit?.rawSamples ?? 0,
      demandSignals: audit?.demandSignals ?? 0,
      replies: audit?.replies ?? 0,
      taskCount: dropbox?.tasks ?? 0,
      filesPresent: dropbox?.filesPresent ?? 0,
      ready: dropbox?.ready ?? 0,
      missing: dropbox?.missing ?? 0,
      touchpointSlots: rows.length,
      targetCommentRows: sum(rows, 'targetCommentRows') || dropbox?.targetCommentRows || 0,
      targetReplyRows: sum(rows, 'targetReplyRows') || dropbox?.targetReplyRows || 0,
      nextAction: nextAction(platform, missing.has(platform), dropbox?.ready ?? 0, dropbox?.missing ?? 0),
    }
  })
}

function nextAction(platform: MarketPlatform, missing: boolean, ready: number, missingFiles: number): string {
  if (!missing) return '保持补充高流量触点，优先补回复链和新爆文。'
  if (ready > 0) return '先入库 ready 文件，再重新生成报告和完成度审计。'
  if (missingFiles > 0) return `按评论模板补齐${PLATFORM_LABELS[platform]}真实评论/回复并投递。`
  return '复核已投递文件的字段质量，修正到 ready。'
}

function sum<T extends Record<string, unknown>>(items: T[], key: keyof T): number {
  return items.reduce((total, item) => total + (typeof item[key] === 'number' ? item[key] : 0), 0)
}

function dateStamp(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]))
  return `${values.year}${values.month}${values.day}`
}

function escapeMarkdownCell(value: string): string {
  return value.replace(/\|/g, '\\|').replace(/\n/g, ' ')
}
