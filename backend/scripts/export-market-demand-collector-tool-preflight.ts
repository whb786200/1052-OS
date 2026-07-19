import fs from 'node:fs/promises'
import path from 'node:path'
import { config } from '../src/config.js'

type Args = {
  date: string
  output: string
  jsonOutput: string
}

type ToolCandidate = {
  name: string
  path: string
  size: number
  sizeLabel: string
  platformHint: string
  capabilityHint: string
  usableForCommentEvidence: boolean
  reason: string
}

type QuarkProbeSummary = {
  present: boolean
  file: string
  title: string
  fileCount: number
  files: Array<{
    fileName: string
    sizeLabel: string
    formatType: string
  }>
  usableForCommentEvidence: boolean
  reason: string
}

type ToolPreflight = {
  generatedAt: string
  objective: '客户需求报告'
  status: 'needs-authorized-comment-export' | 'ready-for-closeout'
  summary: {
    localToolCandidates: number
    commentEvidenceTools: number
    weiboCommentTools: number
    wechatCommentTools: number
    mediaCrawlerTools: number
    inboxFiles: number
    inboxSupportedFiles: number
  }
  quarkProbe: QuarkProbeSummary
  toolCandidates: ToolCandidate[]
  inboxFiles: Array<{
    name: string
    path: string
    size: number
    sizeLabel: string
    supported: boolean
  }>
  decisions: string[]
  nextActions: string[]
}

const TOOL_ROOTS = [
  'C:\\Users\\19586\\Downloads',
  'D:\\Downloads',
  'D:\\ruanjian',
  path.join(config.dataDir, 'tools'),
  path.join(config.dataDir, 'market-demand', 'tools'),
  path.join(process.cwd(), '..', 'downloads'),
  path.join(process.cwd(), '..', 'vendor'),
]

const TOOL_EXTENSIONS = new Set(['.exe', '.zip', '.7z', '.rar', '.msi', '.bat', '.cmd'])
const SUPPORTED_EXPORT_EXTENSIONS = new Set(['.csv', '.tsv', '.xlsx', '.json', '.jsonl', '.ndjson', '.txt', '.md', '.markdown'])

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const preflight = await buildPreflight()

  await writeFile(args.jsonOutput, `${toAsciiJson(preflight)}\n`)
  await writeFile(args.output, renderMarkdown(preflight))

  console.log(
    toAsciiJson(
      {
        output: path.resolve(args.output),
        jsonOutput: path.resolve(args.jsonOutput),
        status: preflight.status,
        summary: preflight.summary,
        quarkUsableForComments: preflight.quarkProbe.usableForCommentEvidence,
      },
      null,
      2,
    ),
  )
}

async function buildPreflight(): Promise<ToolPreflight> {
  const [quarkProbe, toolCandidates, inboxFiles] = await Promise.all([
    readLatestQuarkProbe(),
    discoverToolCandidates(),
    discoverInboxFiles(),
  ])
  const commentEvidenceTools = toolCandidates.filter((tool) => tool.usableForCommentEvidence)
  const weiboCommentTools = commentEvidenceTools.filter((tool) => tool.platformHint === 'weibo')
  const wechatCommentTools = commentEvidenceTools.filter((tool) => tool.platformHint === 'wechat')
  const mediaCrawlerTools = commentEvidenceTools.filter((tool) => tool.platformHint === 'multi-platform')
  const inboxSupportedFiles = inboxFiles.filter((file) => file.supported)
  const readyForCloseout = inboxSupportedFiles.length > 0

  return {
    generatedAt: new Date().toISOString(),
    objective: '客户需求报告',
    status: readyForCloseout ? 'ready-for-closeout' : 'needs-authorized-comment-export',
    summary: {
      localToolCandidates: toolCandidates.length,
      commentEvidenceTools: commentEvidenceTools.length,
      weiboCommentTools: weiboCommentTools.length,
      wechatCommentTools: wechatCommentTools.length,
      mediaCrawlerTools: mediaCrawlerTools.length,
      inboxFiles: inboxFiles.length,
      inboxSupportedFiles: inboxSupportedFiles.length,
    },
    quarkProbe,
    toolCandidates,
    inboxFiles,
    decisions: [
      quarkProbe.usableForCommentEvidence
        ? '夸克分享可作为评论证据工具候选，但仍需人工授权运行和导出文件审计。'
        : '夸克分享不作为评论/回复采集入口；当前只保留只读元数据审计结果。',
      weiboCommentTools.length
        ? '本机存在微博评论证据工具候选，下一步只允许处理账号正常可见页面并导出到回传箱。'
        : mediaCrawlerTools.length
          ? '本机存在 MediaCrawler 多平台采集器候选，但当前尚无微博评论/回复输出文件。'
          : '本机未发现可直接确认的微博评论/回复下载工具；微博仍走授权样本或人工导出回传。',
      wechatCommentTools.length
        ? '本机存在公众号评论工具，可继续服务公众号线路，但不能替代微博/小红书/抖音/快手缺口。'
        : '本机未发现可确认的公众号评论工具。',
      inboxSupportedFiles.length
        ? '回传箱已有可审计文件，下一步先 dry-run closeout，确认字段和来源映射。'
        : '回传箱尚无可导入评论文件，不能生成完成版客户需求报告。',
    ],
    nextActions: [
      '运行 tools\\market-demand-operator-console.cmd，选择 2 先跑每个平台首个授权样本。',
      '将微博、小红书、抖音、快手导出的评论/回复文件放入 data\\market-demand\\collector-return-inbox 或 MediaCrawler runner output 目录。',
      '回传后先运行 tools\\market-demand-collector-watch-dry-run.cmd 或 operator console 选项 1，确认匹配关系。',
      'dry-run 确认无误后再运行 tools\\market-demand-closeout-after-collection.cmd --commit 收口入库并刷新报告。',
    ],
  }
}

async function readLatestQuarkProbe(): Promise<QuarkProbeSummary> {
  const reportDir = path.join(config.dataDir, 'market-demand', 'reports')
  const files = await safeReadDir(reportDir)
  const probeFiles = files
    .filter((file) => /^quark-share-probe-b1a3b38577c2-\d{8}\.json$/.test(file.name))
    .sort((left, right) => right.name.localeCompare(left.name))
  if (!probeFiles.length) {
    return {
      present: false,
      file: '',
      title: '',
      fileCount: 0,
      files: [],
      usableForCommentEvidence: false,
      reason: '未找到夸克分享只读探测结果。',
    }
  }

  const filePath = path.join(reportDir, probeFiles[0].name)
  const raw = await fs.readFile(filePath, 'utf-8')
  const data = JSON.parse(raw) as {
    detail?: {
      title?: string
      fileCount?: number
      files?: Array<{ fileName?: string; sizeLabel?: string; formatType?: string }>
    }
  }
  const filesSummary =
    data.detail?.files?.map((file) => ({
      fileName: file.fileName ?? '',
      sizeLabel: file.sizeLabel ?? '',
      formatType: file.formatType ?? '',
    })) ?? []
  const title = data.detail?.title ?? ''
  const hasCommentSignal = /评论|comment|reply|回复/i.test([title, ...filesSummary.map((file) => file.fileName)].join(' '))
  const isMediaDownloader = /无水印|图片|视频|video|image/i.test([title, ...filesSummary.map((file) => file.fileName)].join(' '))

  return {
    present: true,
    file: filePath,
    title,
    fileCount: data.detail?.fileCount ?? filesSummary.length,
    files: filesSummary,
    usableForCommentEvidence: hasCommentSignal && !isMediaDownloader,
    reason:
      hasCommentSignal && !isMediaDownloader
        ? '文件名显示可能与评论/回复有关，仍需人工授权导出后审计。'
        : '文件名显示为无水印图片/视频下载器，不是评论/回复证据工具。',
  }
}

async function discoverToolCandidates(): Promise<ToolCandidate[]> {
  const candidates: ToolCandidate[] = []
  const roots = unique(TOOL_ROOTS.map((root) => path.resolve(root)))
  for (const root of roots) {
    if (!(await exists(root))) continue
    for await (const filePath of walkFiles(root)) {
      const extension = path.extname(filePath).toLowerCase()
      if (!TOOL_EXTENSIONS.has(extension)) continue
      const baseName = path.basename(filePath)
      const fullText = `${baseName} ${filePath}`
      if (!/微博|weibo|公众号|微信|wechat|小红书|xiaohongshu|抖音|douyin|快手|kuaishou|评论|comment|reply|采集|下载|crawler/i.test(fullText)) {
        continue
      }
      const stats = await fs.stat(filePath)
      candidates.push(toToolCandidate(filePath, stats.size))
    }
  }
  return candidates.sort((left, right) => Number(right.usableForCommentEvidence) - Number(left.usableForCommentEvidence) || left.path.localeCompare(right.path))
}

function toToolCandidate(filePath: string, size: number): ToolCandidate {
  const text = `${path.basename(filePath)} ${filePath}`
  const platformHint = platformHintFor(text)
  const hasCommentSignal = /评论|comment|reply|回复/i.test(text)
  const isMediaOnly = /无水印|图片|视频|video|image/i.test(text)
  const isMediaCrawler = /MediaCrawler/i.test(text)
  const isWechatBatchTool = /微信公众号文章批量下载工具/i.test(text)
  const usableForCommentEvidence = hasCommentSignal || isWechatBatchTool || isMediaCrawler

  return {
    name: path.basename(filePath),
    path: filePath,
    size,
    sizeLabel: sizeLabel(size),
    platformHint,
    capabilityHint: hasCommentSignal || isWechatBatchTool ? 'comments-or-replies' : isMediaOnly ? 'media-download-only' : 'unknown',
    usableForCommentEvidence,
    reason: usableForCommentEvidence
      ? isMediaCrawler
        ? 'MediaCrawler 是多平台采集器候选；只能在授权登录、正常可见内容和限速规则内导出评论/回复后入库。'
        : '名称或既有工作流显示可导出评论/回复，仍需人工授权导出后 dry-run 审计。'
      : isMediaOnly
        ? '名称显示偏图片/视频下载，不足以作为评论/回复证据工具。'
        : '名称无法确认评论/回复导出能力。',
  }
}

function platformHintFor(text: string): string {
  if (/MediaCrawler/i.test(text)) return 'multi-platform'
  if (/微博|weibo/i.test(text)) return 'weibo'
  if (/公众号|微信|wechat/i.test(text)) return 'wechat'
  if (/小红书|xiaohongshu/i.test(text)) return 'xiaohongshu'
  if (/抖音|douyin/i.test(text)) return 'douyin'
  if (/快手|kuaishou/i.test(text)) return 'kuaishou'
  return 'unknown'
}

async function discoverInboxFiles() {
  const inbox = path.join(config.dataDir, 'market-demand', 'collector-return-inbox')
  const files: Array<{ name: string; path: string; size: number; sizeLabel: string; supported: boolean }> = []
  if (!(await exists(inbox))) return files
  for await (const filePath of walkFiles(inbox)) {
    const stats = await fs.stat(filePath)
    const extension = path.extname(filePath).toLowerCase()
    files.push({
      name: path.basename(filePath),
      path: filePath,
      size: stats.size,
      sizeLabel: sizeLabel(stats.size),
      supported: SUPPORTED_EXPORT_EXTENSIONS.has(extension) && path.basename(filePath).toLowerCase() !== 'readme.md',
    })
  }
  return files.sort((left, right) => left.path.localeCompare(right.path))
}

async function* walkFiles(root: string): AsyncGenerator<string> {
  const entries = await safeReadDir(root)
  for (const entry of entries) {
    const filePath = path.join(root, entry.name)
    if (entry.isDirectory()) {
      if (shouldSkipDirectory(entry.name)) continue
      yield* walkFiles(filePath)
      continue
    }
    if (entry.isFile()) yield filePath
  }
}

function shouldSkipDirectory(name: string): boolean {
  return ['node_modules', '.git', '.venv', 'dist', 'build', '.pnpm'].includes(name)
}

async function safeReadDir(dir: string) {
  try {
    return await fs.readdir(dir, { withFileTypes: true })
  } catch {
    return []
  }
}

async function exists(targetPath: string): Promise<boolean> {
  try {
    await fs.access(targetPath)
    return true
  } catch {
    return false
  }
}

function renderMarkdown(preflight: ToolPreflight): string {
  const lines: string[] = [
    '# 市场需求采集工具预检',
    '',
    `- 生成时间：${preflight.generatedAt}`,
    `- 目标：${preflight.objective}`,
    `- 状态：${preflight.status}`,
    '',
    '## 汇总',
    '',
    `- 本地工具候选：${preflight.summary.localToolCandidates}`,
    `- 可作为评论证据工具候选：${preflight.summary.commentEvidenceTools}`,
    `- 微博评论工具候选：${preflight.summary.weiboCommentTools}`,
    `- 公众号评论工具候选：${preflight.summary.wechatCommentTools}`,
    `- MediaCrawler 多平台工具候选：${preflight.summary.mediaCrawlerTools}`,
    `- 回传箱文件：${preflight.summary.inboxFiles}`,
    `- 回传箱可审计文件：${preflight.summary.inboxSupportedFiles}`,
    '',
    '## 夸克分享结论',
    '',
    `- 探测文件：${preflight.quarkProbe.file || '无'}`,
    `- 分享标题：${preflight.quarkProbe.title || '无'}`,
    `- 文件数：${preflight.quarkProbe.fileCount}`,
    `- 可作为评论证据工具：${preflight.quarkProbe.usableForCommentEvidence ? '是' : '否'}`,
    `- 原因：${preflight.quarkProbe.reason}`,
    '',
    '| 文件名 | 大小 | 类型 |',
    '| --- | ---: | --- |',
    ...preflight.quarkProbe.files.map((file) => `| ${escapeCell(file.fileName)} | ${file.sizeLabel} | ${escapeCell(file.formatType)} |`),
    '',
    '## 本地工具候选',
    '',
    '| 平台 | 能力 | 可作评论证据 | 文件 | 原因 |',
    '| --- | --- | --- | --- | --- |',
    ...preflight.toolCandidates.map(
      (tool) =>
        `| ${tool.platformHint} | ${tool.capabilityHint} | ${tool.usableForCommentEvidence ? '是' : '否'} | ${escapeCell(tool.path)} | ${escapeCell(tool.reason)} |`,
    ),
    '',
    '## 回传箱',
    '',
    '| 可审计 | 文件 | 大小 |',
    '| --- | --- | ---: |',
    ...preflight.inboxFiles.map((file) => `| ${file.supported ? '是' : '否'} | ${escapeCell(file.path)} | ${file.sizeLabel} |`),
    '',
    '## 决策',
    '',
    ...preflight.decisions.map((decision) => `- ${decision}`),
    '',
    '## 下一步',
    '',
    ...preflight.nextActions.map((action) => `- ${action}`),
    '',
  ]
  return `${lines.join('\n')}\n`
}

function escapeCell(value: string): string {
  return value.replaceAll('|', '\\|').replace(/\r?\n/g, ' ')
}

function writeFile(filePath: string, content: string) {
  const output = path.resolve(filePath)
  return fs.mkdir(path.dirname(output), { recursive: true }).then(() => fs.writeFile(output, content, 'utf-8'))
}

function parseArgs(argv: string[]): Args {
  const flags = new Map<string, string | boolean>()
  for (let index = 0; index < argv.length; index += 1) {
    const value = argv[index]
    if (!value.startsWith('--')) continue
    const key = value.slice(2)
    const next = argv[index + 1]
    if (!next || next.startsWith('--')) {
      flags.set(key, true)
    } else {
      flags.set(key, next)
      index += 1
    }
  }
  const date = stringFlag(flags, 'date') || localDateStamp()
  const reportDir = path.join(config.dataDir, 'market-demand', 'reports')
  return {
    date,
    output: stringFlag(flags, 'output') || path.join(reportDir, `market-demand-collector-tool-preflight-${date}.md`),
    jsonOutput:
      stringFlag(flags, 'json-output') ||
      stringFlag(flags, 'jsonOutput') ||
      path.join(reportDir, `market-demand-collector-tool-preflight-${date}.json`),
  }
}

function stringFlag(flags: Map<string, string | boolean>, key: string): string {
  const value = flags.get(key)
  return typeof value === 'string' ? value.trim() : ''
}

function unique(values: string[]): string[] {
  return Array.from(new Set(values))
}

function sizeLabel(bytes: number): string {
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024 / 1024).toFixed(2)} GB`
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${bytes} B`
}

function toAsciiJson(value: unknown): string {
  return JSON.stringify(value, null, 2).replace(/[^\x00-\x7F]/g, (character) => {
    return `\\u${character.charCodeAt(0).toString(16).padStart(4, '0')}`
  })
}

function localDateStamp(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]))
  return `${values.year}${values.month}${values.day}`
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
