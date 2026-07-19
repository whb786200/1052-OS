import {
  getMarketDemandCollectionExecutionPack,
  type MarketDemandCollectionExecutionTask,
} from './market-demand.collection-execution-pack.js'
import type { MarketPlatform } from './market-demand.types.js'

export type MarketDemandCommentAccessStatus =
  | 'public-page'
  | 'login-required'
  | 'blocked'
  | 'not-found'
  | 'network-error'
  | 'unknown'

export type MarketDemandCommentAccessProbe = {
  platform: MarketPlatform
  platformLabel: string
  taskName: string
  rankingSource: string
  rank: string
  heatScore: string
  url: string
  recommendedFileName: string
  dropFilePath: string
  targetCommentRows: number
  targetReplyRows: number
  httpStatus: number
  finalUrl: string
  contentType: string
  bytesRead: number
  status: MarketDemandCommentAccessStatus
  signals: {
    loginPrompt: boolean
    captchaOrRisk: boolean
    commentText: boolean
    replyText: boolean
    blockedText: boolean
  }
  evidence: string[]
  recommendation: string
}

export type MarketDemandCommentAccessAudit = {
  generatedAt: string
  objective: '客户需求报告'
  completionStatus: string
  summary: {
    probed: number
    publicPage: number
    loginRequired: number
    blocked: number
    notFound: number
    networkError: number
    unknown: number
  }
  probes: MarketDemandCommentAccessProbe[]
  nextActions: string[]
}

export async function getMarketDemandCommentAccessAudit(
  perPlatform = 6,
): Promise<MarketDemandCommentAccessAudit> {
  const pack = await getMarketDemandCollectionExecutionPack(perPlatform)
  const tasks = pack.platforms.flatMap((platform) => platform.tasks)
  const probes: MarketDemandCommentAccessProbe[] = []
  for (const task of tasks) {
    probes.push(await probeTask(task))
  }
  return {
    generatedAt: new Date().toISOString(),
    objective: pack.objective,
    completionStatus: pack.completionStatus,
    summary: {
      probed: probes.length,
      publicPage: probes.filter((probe) => probe.status === 'public-page').length,
      loginRequired: probes.filter((probe) => probe.status === 'login-required').length,
      blocked: probes.filter((probe) => probe.status === 'blocked').length,
      notFound: probes.filter((probe) => probe.status === 'not-found').length,
      networkError: probes.filter((probe) => probe.status === 'network-error').length,
      unknown: probes.filter((probe) => probe.status === 'unknown').length,
    },
    probes,
    nextActions: [
      'public-page 只代表原文页面能打开，不代表评论可自动抓取；仍需授权导出评论/回复文件。',
      'login-required 或 blocked 不得绕过登录、验证码、签名、风控、频率限制或访问控制。',
      'unknown 由操作者人工打开核验，确认能看到评论区后再用授权工具导出。',
      '导出文件回填到投递箱后，先预检 ready，再入库生成报告。',
    ],
  }
}

export function renderMarketDemandCommentAccessAuditMarkdown(
  audit: MarketDemandCommentAccessAudit,
): string {
  return [
    '# 评论可访问性预检',
    '',
    `生成时间：${audit.generatedAt}`,
    `目标：${audit.objective}`,
    `完成状态：${audit.completionStatus}`,
    '',
    '## 总览',
    '',
    `- 已预检：${audit.summary.probed}`,
    `- 公开页面：${audit.summary.publicPage}`,
    `- 需要登录/授权：${audit.summary.loginRequired}`,
    `- 风控/阻断：${audit.summary.blocked}`,
    `- 不存在：${audit.summary.notFound}`,
    `- 网络错误：${audit.summary.networkError}`,
    `- 待人工核验：${audit.summary.unknown}`,
    '',
    '## 任务预检',
    '',
    '| 平台 | 状态 | HTTP | 触点 | 评论/回复信号 | 推荐动作 | 链接 |',
    '| --- | --- | ---: | --- | --- | --- | --- |',
    ...audit.probes.map(
      (probe) =>
        `| ${probe.platformLabel} | ${probe.status} | ${probe.httpStatus || ''} | ${escapeMarkdownCell(probe.taskName)} | ${probe.signals.commentText ? '评论' : '-'} / ${probe.signals.replyText ? '回复' : '-'} | ${escapeMarkdownCell(probe.recommendation)} | ${escapeMarkdownCell(probe.url)} |`,
    ),
    '',
    '## 下一步',
    '',
    ...audit.nextActions.map((action, index) => `${index + 1}. ${action}`),
    '',
  ].join('\n')
}

export function renderMarketDemandCommentAccessAuditCsv(
  audit: MarketDemandCommentAccessAudit,
): string {
  const headers: Array<keyof MarketDemandCommentAccessProbe | 'loginPrompt' | 'captchaOrRisk' | 'commentText' | 'replyText' | 'blockedText'> = [
    'platform',
    'platformLabel',
    'taskName',
    'rankingSource',
    'rank',
    'heatScore',
    'url',
    'recommendedFileName',
    'dropFilePath',
    'targetCommentRows',
    'targetReplyRows',
    'httpStatus',
    'finalUrl',
    'contentType',
    'bytesRead',
    'status',
    'loginPrompt',
    'captchaOrRisk',
    'commentText',
    'replyText',
    'blockedText',
    'recommendation',
  ]
  return `\uFEFF${[
    headers.join(','),
    ...audit.probes.map((probe) =>
      headers
        .map((header) => {
          if (header in probe.signals) return csvCell(probe.signals[header as keyof typeof probe.signals])
          return csvCell(probe[header as keyof MarketDemandCommentAccessProbe])
        })
        .join(','),
    ),
  ].join('\n')}\n`
}

async function probeTask(task: MarketDemandCollectionExecutionTask): Promise<MarketDemandCommentAccessProbe> {
  const startedAt = Date.now()
  if (!task.touchpointUrl) {
    return baseProbe(task, {
      httpStatus: 0,
      finalUrl: '',
      contentType: '',
      bytesRead: 0,
      status: 'unknown',
      signals: emptySignals(),
      evidence: ['missing touchpointUrl'],
      recommendation: '先补充可追溯原文链接，再导出评论/回复。',
    })
  }
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 12000)
  try {
    const response = await fetch(task.touchpointUrl, {
      signal: controller.signal,
      redirect: 'follow',
      headers: {
        accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'accept-language': 'zh-CN,zh;q=0.9,en;q=0.7',
        'user-agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36',
      },
    })
    const contentType = response.headers.get('content-type') ?? ''
    const text = await response.text()
    const sample = text.slice(0, 240_000)
    const signals = detectSignals(sample)
    return baseProbe(task, {
      httpStatus: response.status,
      finalUrl: response.url,
      contentType,
      bytesRead: sample.length,
      status: classifyStatus(response.status, signals),
      signals,
      evidence: evidenceFor(response.status, signals, Date.now() - startedAt),
      recommendation: recommendationFor(classifyStatus(response.status, signals)),
    })
  } catch (error) {
    return baseProbe(task, {
      httpStatus: 0,
      finalUrl: '',
      contentType: '',
      bytesRead: 0,
      status: 'network-error',
      signals: emptySignals(),
      evidence: [error instanceof Error ? error.message : String(error)],
      recommendation: '网络预检失败；人工打开触点核验后再用授权工具导出。',
    })
  } finally {
    clearTimeout(timer)
  }
}

function baseProbe(
  task: MarketDemandCollectionExecutionTask,
  result: Omit<
    MarketDemandCommentAccessProbe,
    | 'platform'
    | 'platformLabel'
    | 'taskName'
    | 'rankingSource'
    | 'rank'
    | 'heatScore'
    | 'url'
    | 'recommendedFileName'
    | 'dropFilePath'
    | 'targetCommentRows'
    | 'targetReplyRows'
  >,
): MarketDemandCommentAccessProbe {
  return {
    platform: task.platform,
    platformLabel: task.platformLabel,
    taskName: task.taskName,
    rankingSource: task.rankingSource,
    rank: task.rank,
    heatScore: task.heatScore,
    url: task.touchpointUrl,
    recommendedFileName: task.recommendedFileName,
    dropFilePath: task.dropFilePath,
    targetCommentRows: task.targetCommentRows,
    targetReplyRows: task.targetReplyRows,
    ...result,
  }
}

function classifyStatus(status: number, signals: MarketDemandCommentAccessProbe['signals']): MarketDemandCommentAccessStatus {
  if (status === 404) return 'not-found'
  if (status === 401 || status === 403) return signals.captchaOrRisk || signals.blockedText ? 'blocked' : 'login-required'
  if (signals.captchaOrRisk || signals.blockedText) return 'blocked'
  if (signals.loginPrompt) return 'login-required'
  if (status >= 200 && status < 400 && signals.commentText) return 'public-page'
  if (status >= 200 && status < 400) return 'unknown'
  return 'network-error'
}

function detectSignals(text: string): MarketDemandCommentAccessProbe['signals'] {
  return {
    loginPrompt: /登录|登陆|login|sign in|signin|请先登录/i.test(text),
    captchaOrRisk: /验证码|captcha|安全验证|访问频繁|风险|风控|verify/i.test(text),
    commentText: /评论|comment|评论区|全部评论/i.test(text),
    replyText: /回复|reply|二级评论|展开回复/i.test(text),
    blockedText: /403|forbidden|access denied|拒绝访问|不可访问|访问被拒绝|请求被拒绝/i.test(text),
  }
}

function emptySignals(): MarketDemandCommentAccessProbe['signals'] {
  return {
    loginPrompt: false,
    captchaOrRisk: false,
    commentText: false,
    replyText: false,
    blockedText: false,
  }
}

function evidenceFor(status: number, signals: MarketDemandCommentAccessProbe['signals'], elapsedMs: number): string[] {
  const evidence = [`http=${status}`, `elapsedMs=${elapsedMs}`]
  if (signals.loginPrompt) evidence.push('login prompt text')
  if (signals.captchaOrRisk) evidence.push('captcha/risk text')
  if (signals.commentText) evidence.push('comment text')
  if (signals.replyText) evidence.push('reply text')
  if (signals.blockedText) evidence.push('blocked text')
  return evidence
}

function recommendationFor(status: MarketDemandCommentAccessStatus): string {
  if (status === 'public-page') return '页面公开可打开；用授权工具或人工导出评论/回复，保留原文链接。'
  if (status === 'login-required') return '需要登录态或授权后台；不要绕过登录，改用操作者账号正常导出。'
  if (status === 'blocked') return '存在风控/验证码/阻断信号；不要绕过，改为人工授权导出或更换公开触点。'
  if (status === 'not-found') return '触点不存在或已失效；先替换为新的真实高流量内容。'
  if (status === 'network-error') return '网络预检失败；人工核验后再采集。'
  return '页面可访问性不明确；人工打开确认评论区后再导出。'
}

function csvCell(value: unknown): string {
  const text = String(value ?? '')
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

function escapeMarkdownCell(value: string): string {
  return value.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ')
}
