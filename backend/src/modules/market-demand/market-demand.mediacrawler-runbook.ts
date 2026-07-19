import path from 'node:path'
import { config } from '../../config.js'
import {
  getMarketDemandCollectorReturnGapChecklist,
  type MarketDemandCollectorReturnGapChecklistItem,
} from './market-demand.collector-return-gap-checklist.js'
import type { MarketPlatform } from './market-demand.types.js'

export type MarketDemandMediaCrawlerPlatformRun = {
  platform: MarketPlatform
  platformLabel: string
  mediaCrawlerPlatform: string
  taskCount: number
  targetCommentRows: number
  targetReplyRows: number
  keywords: string[]
  detailUrls: string[]
  commands: string[]
  expectedFiles: string[]
}

export type MarketDemandMediaCrawlerRunbook = {
  generatedAt: string
  objective: '客户需求报告'
  mediaCrawlerRepo: string
  mediaCrawlerDir: string
  inbox: string
  outputDataDir: string
  summary: {
    taskCount: number
    targetCommentRows: number
    targetReplyRows: number
    platforms: number
  }
  platforms: MarketDemandMediaCrawlerPlatformRun[]
}

const PLATFORM_ARGS: Partial<Record<MarketPlatform, string>> = {
  weibo: 'wb',
  xiaohongshu: 'xhs',
  douyin: 'dy',
  kuaishou: 'ks',
}

export async function getMarketDemandMediaCrawlerRunbook(
  options: { mediaCrawlerDir?: string; outputDataDir?: string } = {},
) {
  const checklist = await getMarketDemandCollectorReturnGapChecklist()
  return buildMarketDemandMediaCrawlerRunbook(checklist.items, {
    mediaCrawlerDir: options.mediaCrawlerDir || path.join(config.dataDir, 'tools', 'MediaCrawler'),
    outputDataDir:
      options.outputDataDir ||
      path.join(config.dataDir, 'market-demand', 'collector-return-inbox', 'mediacrawler-output'),
    inbox: path.join(config.dataDir, 'market-demand', 'collector-return-inbox'),
  })
}

export function buildMarketDemandMediaCrawlerRunbook(
  items: MarketDemandCollectorReturnGapChecklistItem[],
  options: { mediaCrawlerDir: string; outputDataDir: string; inbox: string },
): MarketDemandMediaCrawlerRunbook {
  const actionable = items.filter((item) => item.status === 'missing' || item.status === 'needs-review')
  const platforms = [...new Set(actionable.map((item) => item.platform))]
    .filter((platform) => PLATFORM_ARGS[platform])
    .map((platform) => platformRun(platform, actionable.filter((item) => item.platform === platform), options))

  return {
    generatedAt: new Date().toISOString(),
    objective: '客户需求报告',
    mediaCrawlerRepo: 'https://github.com/NanmiCoder/MediaCrawler',
    mediaCrawlerDir: path.resolve(options.mediaCrawlerDir),
    inbox: path.resolve(options.inbox),
    outputDataDir: path.resolve(options.outputDataDir),
    summary: {
      taskCount: actionable.length,
      targetCommentRows: actionable.reduce((sum, item) => sum + item.targetCommentRows, 0),
      targetReplyRows: actionable.reduce((sum, item) => sum + item.targetReplyRows, 0),
      platforms: platforms.length,
    },
    platforms,
  }
}

export function renderMarketDemandMediaCrawlerRunbookMarkdown(runbook: MarketDemandMediaCrawlerRunbook): string {
  return [
    '# MediaCrawler 本地授权采集运行手册',
    '',
    `生成时间：${runbook.generatedAt}`,
    `目标：${runbook.objective}`,
    `MediaCrawler：${runbook.mediaCrawlerRepo}`,
    `MediaCrawler 本地目录：${runbook.mediaCrawlerDir}`,
    `采集结果临时目录：${runbook.outputDataDir}`,
    `最终回传 inbox：${runbook.inbox}`,
    '',
    '## 合规边界',
    '',
    '1. 只用于本地授权评估和学习研究，不作为未审查的商业化采集方案。',
    '2. 只采集当前账号正常可见、已获授权导出的评论和回复。',
    '3. 不绕过登录、验证码、签名、风控、设备校验、频率限制、访问控制或付费权限。',
    '4. 控制频率和规模；不要对平台造成运营干扰。',
    '5. 导出后必须经过本项目 inbox dry-run 预检，通过后才进入客户需求报告证据库。',
    '',
    '## 官方参数对齐',
    '',
    '- 平台参数：微博 `wb`，小红书 `xhs`，抖音 `dy`，快手 `ks`。',
    '- 采集类型：`search` 用关键词搜索；`detail` 用帖子/视频/笔记 URL 或 ID。',
    '- 评论参数：`--get_comment true --get_sub_comment true`。',
    '- 存储参数：建议 `--save_data_option jsonl`，后续把导出文件或 ZIP 放入 inbox。',
    '- 登录参数：建议 `--lt qrcode` 并人工完成平台正常登录确认。',
    '',
    '## 总览',
    '',
    `- 平台：${runbook.summary.platforms}`,
    `- 触点任务：${runbook.summary.taskCount}`,
    `- 目标评论/回复：${runbook.summary.targetCommentRows} / ${runbook.summary.targetReplyRows}`,
    '',
    ...runbook.platforms.flatMap(renderPlatform),
    '',
    '## 回传步骤',
    '',
    '1. 在 MediaCrawler 输出目录中找到本轮真实评论/回复导出。',
    '2. 按任务卡推荐文件名重命名，或把一批导出打成 ZIP。',
    `3. 放入 inbox：${runbook.inbox}`,
    '4. 运行 `tools\\market-demand-inbox-closeout-dry-run.cmd`。',
    '5. acceptedCount 符合预期后运行 `tools\\market-demand-inbox-closeout-commit.cmd`。',
    '',
  ].join('\n')
}

function platformRun(
  platform: MarketPlatform,
  items: MarketDemandCollectorReturnGapChecklistItem[],
  options: { mediaCrawlerDir: string; outputDataDir: string },
): MarketDemandMediaCrawlerPlatformRun {
  const mediaCrawlerPlatform = PLATFORM_ARGS[platform] ?? platform
  const keywords = unique(items.map((item) => item.taskName).filter(Boolean))
  const detailUrls = unique(items.map((item) => item.seedUrl).filter((url) => isDetailUrl(platform, url)))
  const outputPath = path.join(options.outputDataDir, platform)
  const maxComments = Math.max(10, ...items.map((item) => item.targetCommentRows))
  const searchKeywords = keywords.join(',')
  const commands = [
    `cd /d "${path.resolve(options.mediaCrawlerDir)}"`,
    'uv sync',
    `uv run main.py --platform ${mediaCrawlerPlatform} --lt qrcode --type search --keywords "${escapeCommand(searchKeywords)}" --get_comment true --get_sub_comment true --max_comments_count_singlenotes ${maxComments} --crawler_max_notes_count ${items.length} --save_data_option jsonl --save_data_path "${path.resolve(outputPath)}"`,
  ]
  if (detailUrls.length) {
    commands.push(
      `uv run main.py --platform ${mediaCrawlerPlatform} --lt qrcode --type detail --specified_id "${escapeCommand(detailUrls.join(','))}" --get_comment true --get_sub_comment true --max_comments_count_singlenotes ${maxComments} --crawler_max_notes_count ${detailUrls.length} --save_data_option jsonl --save_data_path "${path.resolve(outputPath)}"`,
    )
  }
  return {
    platform,
    platformLabel: items[0]?.platformLabel ?? platform,
    mediaCrawlerPlatform,
    taskCount: items.length,
    targetCommentRows: items.reduce((sum, item) => sum + item.targetCommentRows, 0),
    targetReplyRows: items.reduce((sum, item) => sum + item.targetReplyRows, 0),
    keywords,
    detailUrls,
    commands,
    expectedFiles: items.map((item) => item.expectedFileName),
  }
}

function renderPlatform(platform: MarketDemandMediaCrawlerPlatformRun): string[] {
  return [
    `## ${platform.platformLabel}`,
    '',
    `- MediaCrawler 平台参数：${platform.mediaCrawlerPlatform}`,
    `- 任务数：${platform.taskCount}`,
    `- 目标评论/回复：${platform.targetCommentRows} / ${platform.targetReplyRows}`,
    `- 关键词数：${platform.keywords.length}`,
    `- detail URL 数：${platform.detailUrls.length}`,
    '',
    '### 建议命令',
    '',
    '```bat',
    ...platform.commands,
    '```',
    '',
    '### 推荐回传文件名',
    '',
    ...platform.expectedFiles.map((fileName) => `- ${fileName}`),
    '',
  ]
}

function isDetailUrl(platform: MarketPlatform, url: string): boolean {
  if (!url) return false
  if (platform === 'xiaohongshu') return /xiaohongshu\.com\/explore\//i.test(url)
  if (platform === 'douyin') return /douyin\.com\/video\//i.test(url)
  if (platform === 'weibo') return /weibo\.com\/\d+|weibo\.com\/detail/i.test(url)
  if (platform === 'kuaishou') return /kuaishou\.com\/short-video|kuaishou\.com\/photo/i.test(url)
  return false
}

function unique(values: string[]): string[] {
  return [...new Set(values.map((item) => item.trim()).filter(Boolean))]
}

function escapeCommand(value: string): string {
  return value.replace(/"/g, '\\"')
}
