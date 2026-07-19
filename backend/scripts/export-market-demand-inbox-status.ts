import fs from 'node:fs/promises'
import path from 'node:path'
import { config } from '../src/config.js'
import {
  importMarketDemandCollectorDispatchReturnFolder,
  type MarketDemandCollectorDispatchReturnFolderImportSummary,
} from './import-market-demand-collector-dispatch-return-folder.js'
import {
  discoverMarketDemandLocalSocialExports,
  type MarketDemandLocalExportDiscoverySummary,
} from '../src/modules/market-demand/market-demand.local-export-discovery.js'

type Args = {
  inbox: string
  outputDir: string
  output: string
  markdownOutput: string
  importPreviewOutput: string
  importPreviewMarkdownOutput: string
  date: string
  maxFiles: number
  maxDepth: number
  maxBytes: number
}

type ListedInboxFile = {
  filePath: string
  relativePath: string
  fileName: string
  extension: string
  bytes: number
  modifiedAt: string
  dispatchImportStatus: 'accepted-preview' | 'skipped-preview' | 'candidate' | 'ignored-doc' | 'ignored-template' | 'unsupported'
  dispatchImportReason: string
  localDiscoveryStatus?: string
  localPlatform?: string
  localNormalizedRows?: number
  localReplyRows?: number
  localArticleUrlRows?: number
  localCanStage?: boolean
  localStagingReason?: string
}

type InboxStatusSummary = {
  generatedAt: string
  inbox: string
  outputs: {
    json: string
    markdown: string
    importPreviewJson: string
    importPreviewMarkdown: string
  }
  files: {
    total: number
    acceptedPreview: number
    skippedPreview: number
    dispatchCandidates: number
    ignoredDocs: number
    ignoredTemplates: number
    unsupported: number
    items: ListedInboxFile[]
  }
  dispatchPreview: {
    dryRun: boolean
    scannedFiles: number
    rawFiles: number
    expandedFileCount: number
    archiveCount: number
    acceptedCount: number
    skippedCount: number
    readyAfterUpload: number
    missingAfterUpload: number
    needsReviewAfterUpload: number
    accepted: Array<{
      platform: string
      seedId: string
      matchMethod: string
      sourceFile: string
      expectedFileName: string
      returnFilePath: string
    }>
    skipped: Array<{
      file: string
      reason: string
    }>
  }
  localDiscovery: {
    scannedFiles: number
    candidates: number
    ready: number
    needsTraceUrl: number
    needsReview: number
    ignoredArtifacts: number
    platforms: MarketDemandLocalExportDiscoverySummary['platforms']
    actionableFiles: Array<{
      status: string
      platform: string
      normalizedRows: number
      replyRows: number
      articleUrlRows: number
      canStage: boolean
      stagingReason: string
      filePath: string
    }>
  }
  nextCommands: string[]
  nextActions: string[]
}

const DISPATCH_RETURN_EXTENSIONS = new Set(['.csv', '.tsv', '.xlsx', '.xls', '.json', '.jsonl', '.ndjson', '.zip'])
const LOCAL_DOC_FILE_NAMES = new Set(['.gitkeep', 'readme.md'])
const SKIP_FILE_NAMES = new Set([
  '00-all-seeds.csv',
  '00-all-octopus-seeds.csv',
  '00-all-mediacrawler-seeds.csv',
  '00-all-return-template.csv',
  '00-all-run-ledger.csv',
  'manifest.json',
  'mediacrawler-seeds.csv',
  'octopus-seeds.csv',
  'return-template.csv',
  'run-ledger.csv',
  'seeds.csv',
])
const ACTIONABLE_LOCAL_STATUSES = new Set(['ready', 'needs-trace-url', 'needs-review'])

async function main() {
  const args = parseArgs(process.argv.slice(2))
  await fs.mkdir(args.inbox, { recursive: true })
  await fs.mkdir(args.outputDir, { recursive: true })

  const [listedFiles, importPreview, localDiscovery] = await Promise.all([
    listInboxFiles(args.inbox, args.maxDepth, args.maxFiles),
    importMarketDemandCollectorDispatchReturnFolder({
      inputs: [args.inbox],
      recursive: true,
      overwrite: false,
      dryRun: true,
      maxFiles: args.maxFiles,
      output: args.importPreviewOutput,
      markdownOutput: args.importPreviewMarkdownOutput,
    }),
    discoverMarketDemandLocalSocialExports({
      roots: [args.inbox],
      maxDepth: args.maxDepth,
      maxFiles: args.maxFiles,
      maxBytes: args.maxBytes,
    }),
  ])

  const summary = buildSummary(args, listedFiles, importPreview, localDiscovery)
  await fs.writeFile(args.output, `${JSON.stringify(summary, null, 2)}\n`, 'utf-8')
  await fs.writeFile(args.markdownOutput, renderMarkdown(summary), 'utf-8')

  console.log(
    JSON.stringify(
      {
        output: path.resolve(args.output),
        markdownOutput: path.resolve(args.markdownOutput),
        inbox: path.resolve(args.inbox),
        files: summary.files.total,
        acceptedPreview: summary.dispatchPreview.acceptedCount,
        dispatchReady: summary.dispatchPreview.readyAfterUpload,
        localReady: summary.localDiscovery.ready,
        localNeedsTraceUrl: summary.localDiscovery.needsTraceUrl,
        localNeedsReview: summary.localDiscovery.needsReview,
        nextCommands: summary.nextCommands,
      },
      null,
      2,
    ),
  )
}

function buildSummary(
  args: Args,
  listedFiles: Array<Omit<ListedInboxFile, 'dispatchImportStatus' | 'dispatchImportReason'>>,
  importPreview: MarketDemandCollectorDispatchReturnFolderImportSummary,
  localDiscovery: MarketDemandLocalExportDiscoverySummary,
): InboxStatusSummary {
  const acceptedByRelativePath = new Map(
    importPreview.upload.writtenFiles.map((file) => [normalizeRelative(file.originalFileName), file]),
  )
  const skippedByRelativePath = new Map(
    importPreview.skippedLocalFiles.map((file) => [
      normalizeRelative(path.relative(path.resolve(args.inbox), path.resolve(file.filePath))),
      file.reason,
    ]),
  )
  for (const file of importPreview.upload.skippedFiles) {
    skippedByRelativePath.set(
      normalizeRelative(file.sourceArchive ? `${file.sourceArchive}/${file.originalFileName}` : file.originalFileName),
      file.reason,
    )
  }

  const localByPath = new Map(
    localDiscovery.files
      .filter((file) => !file.archivePath)
      .map((file) => [path.resolve(file.filePath).toLowerCase(), file]),
  )

  const items = listedFiles.map((file) => {
    const relativeKey = normalizeRelative(file.relativePath)
    const accepted = acceptedByRelativePath.get(relativeKey)
    const skippedReason = skippedByRelativePath.get(relativeKey)
    const local = localByPath.get(path.resolve(file.filePath).toLowerCase())
    const localActionable = local ? ACTIONABLE_LOCAL_STATUSES.has(local.status) : false
    const dispatch = dispatchStatus(file, Boolean(accepted), skippedReason)
    return {
      ...file,
      dispatchImportStatus: dispatch.dispatchImportStatus,
      dispatchImportReason: dispatch.dispatchImportReason,
      localDiscoveryStatus: local?.status,
      localPlatform: localActionable ? local?.platform : undefined,
      localNormalizedRows: localActionable ? local?.normalizedRows : undefined,
      localReplyRows: localActionable ? local?.replyRows : undefined,
      localArticleUrlRows: localActionable ? local?.articleUrlRows : undefined,
      localCanStage: localActionable ? local?.canStage : undefined,
      localStagingReason: localActionable ? local?.stagingReason : undefined,
    }
  })

  const actionableLocalFiles = localDiscovery.files
    .filter((file) => ACTIONABLE_LOCAL_STATUSES.has(file.status))
    .slice(0, 80)
    .map((file) => ({
      status: file.status,
      platform: file.platform,
      normalizedRows: file.normalizedRows,
      replyRows: file.replyRows,
      articleUrlRows: file.articleUrlRows,
      canStage: file.canStage,
      stagingReason: file.stagingReason,
      filePath: file.filePath,
    }))

  const summary: InboxStatusSummary = {
    generatedAt: new Date().toISOString(),
    inbox: path.resolve(args.inbox),
    outputs: {
      json: path.resolve(args.output),
      markdown: path.resolve(args.markdownOutput),
      importPreviewJson: path.resolve(args.importPreviewOutput),
      importPreviewMarkdown: path.resolve(args.importPreviewMarkdownOutput),
    },
    files: {
      total: items.length,
      acceptedPreview: items.filter((file) => file.dispatchImportStatus === 'accepted-preview').length,
      skippedPreview: items.filter((file) => file.dispatchImportStatus === 'skipped-preview').length,
      dispatchCandidates: items.filter((file) => file.dispatchImportStatus === 'candidate').length,
      ignoredDocs: items.filter((file) => file.dispatchImportStatus === 'ignored-doc').length,
      ignoredTemplates: items.filter((file) => file.dispatchImportStatus === 'ignored-template').length,
      unsupported: items.filter((file) => file.dispatchImportStatus === 'unsupported').length,
      items,
    },
    dispatchPreview: {
      dryRun: importPreview.dryRun,
      scannedFiles: importPreview.scannedFiles,
      rawFiles: importPreview.upload.rawFiles,
      expandedFileCount: importPreview.upload.expandedFileCount,
      archiveCount: importPreview.upload.archiveCount,
      acceptedCount: importPreview.upload.acceptedCount,
      skippedCount: importPreview.upload.skippedCount + importPreview.skippedLocalFiles.length,
      readyAfterUpload: importPreview.upload.returns.summary.ready,
      missingAfterUpload: importPreview.upload.returns.summary.missing,
      needsReviewAfterUpload: importPreview.upload.returns.summary.needsReview,
      accepted: importPreview.upload.writtenFiles.map((file) => ({
        platform: file.platform,
        seedId: file.seedId,
        matchMethod: file.matchMethod,
        sourceFile: file.sourceArchive ? `${file.sourceArchive}/${file.originalFileName}` : file.originalFileName,
        expectedFileName: file.expectedFileName,
        returnFilePath: file.returnFilePath,
      })),
      skipped: [
        ...importPreview.skippedLocalFiles.map((file) => ({
          file: file.filePath,
          reason: file.reason,
        })),
        ...importPreview.upload.skippedFiles.map((file) => ({
          file: file.sourceArchive ? `${file.sourceArchive}/${file.originalFileName}` : file.originalFileName,
          reason: file.reason,
        })),
      ],
    },
    localDiscovery: {
      scannedFiles: localDiscovery.scannedFiles,
      candidates: localDiscovery.candidates,
      ready: localDiscovery.ready,
      needsTraceUrl: localDiscovery.needsTraceUrl,
      needsReview: localDiscovery.needsReview,
      ignoredArtifacts: localDiscovery.ignoredArtifacts,
      platforms: localDiscovery.platforms,
      actionableFiles: actionableLocalFiles,
    },
    nextCommands: [],
    nextActions: [],
  }
  summary.nextCommands = nextCommands(summary)
  summary.nextActions = nextActions(summary)
  return summary
}

function dispatchStatus(
  file: Omit<ListedInboxFile, 'dispatchImportStatus' | 'dispatchImportReason'>,
  accepted: boolean,
  skippedReason?: string,
): Pick<ListedInboxFile, 'dispatchImportStatus' | 'dispatchImportReason'> {
  if (accepted) {
    return {
      dispatchImportStatus: 'accepted-preview',
      dispatchImportReason: 'dry-run matched this file to a dispatch return task',
    }
  }
  if (skippedReason) {
    return {
      dispatchImportStatus: 'skipped-preview',
      dispatchImportReason: skippedReason,
    }
  }
  const normalizedFileName = file.fileName.toLowerCase()
  if (file.fileName.startsWith('.') || LOCAL_DOC_FILE_NAMES.has(normalizedFileName)) {
    return {
      dispatchImportStatus: 'ignored-doc',
      dispatchImportReason: 'local documentation/control file',
    }
  }
  if (SKIP_FILE_NAMES.has(normalizedFileName)) {
    return {
      dispatchImportStatus: 'ignored-template',
      dispatchImportReason: 'dispatch seed/template/ledger file',
    }
  }
  if (!DISPATCH_RETURN_EXTENSIONS.has(file.extension)) {
    return {
      dispatchImportStatus: 'unsupported',
      dispatchImportReason: 'unsupported dispatch return file type',
    }
  }
  return {
    dispatchImportStatus: 'candidate',
    dispatchImportReason: 'supported file type, but not matched in dry-run preview',
  }
}

function nextCommands(summary: InboxStatusSummary): string[] {
  const commands: string[] = ['tools\\market-demand-inbox-status.cmd']
  if (summary.dispatchPreview.acceptedCount > 0 || summary.localDiscovery.ready > 0) {
    commands.push('tools\\market-demand-after-export.cmd --commit')
  } else {
    commands.push('tools\\market-demand-after-export.cmd')
  }
  if (summary.localDiscovery.needsTraceUrl > 0 || summary.localDiscovery.needsReview > 0) {
    commands.push('notepad "%DATA_DIR%\\market-demand\\reports\\market-demand-inbox-status-YYYYMMDD.md"')
  }
  return commands
}

function nextActions(summary: InboxStatusSummary): string[] {
  const actions: string[] = []
  if (summary.files.total === 0) {
    actions.push('回传箱为空：把正常授权导出的评论/回复 CSV、XLSX、JSON/JSONL 或 ZIP 放入回传箱后重跑。')
  }
  if (summary.dispatchPreview.acceptedCount > 0) {
    actions.push('已有文件能匹配派发任务。复核来源和行数后，运行 after-export commit 写入 returns/dropbox 并刷新报告。')
  }
  if (summary.localDiscovery.ready > 0) {
    actions.push('本地通用导出发现 ready 文件。若平台、原文 URL、评论正文和回复关系正确，可运行 after-export commit。')
  }
  if (summary.localDiscovery.needsTraceUrl > 0) {
    actions.push('有文件缺少 articleUrl/postUrl/noteUrl/videoUrl 等可追溯原文链接，需要补齐后再入库。')
  }
  if (summary.localDiscovery.needsReview > 0 || summary.dispatchPreview.needsReviewAfterUpload > 0) {
    actions.push('有文件需要人工复核，通常是空内容、模板内容、登录页/验证码页、或字段无法规范化。')
  }
  if (summary.dispatchPreview.acceptedCount === 0 && summary.localDiscovery.ready === 0 && summary.files.total > 0) {
    actions.push('当前没有可直接入库的评论/回复证据。优先检查 skipped/review 明细，必要时按字段模板重新导出。')
  }
  return actions.length ? actions : ['继续采集缺口平台的真实评论和回复链，然后回传到 inbox。']
}

async function listInboxFiles(
  inbox: string,
  maxDepth: number,
  maxFiles: number,
): Promise<Array<Omit<ListedInboxFile, 'dispatchImportStatus' | 'dispatchImportReason'>>> {
  const root = path.resolve(inbox)
  const files: Array<Omit<ListedInboxFile, 'dispatchImportStatus' | 'dispatchImportReason'>> = []
  await walkFiles(root, root, 0, maxDepth, maxFiles, files)
  return files.sort((left, right) => left.relativePath.localeCompare(right.relativePath))
}

async function walkFiles(
  root: string,
  directory: string,
  depth: number,
  maxDepth: number,
  maxFiles: number,
  output: Array<Omit<ListedInboxFile, 'dispatchImportStatus' | 'dispatchImportReason'>>,
) {
  if (depth > maxDepth || output.length >= maxFiles) return
  const entries = await fs.readdir(directory, { withFileTypes: true }).catch(() => [])
  for (const entry of entries) {
    if (output.length >= maxFiles) return
    if (entry.name === 'node_modules' || entry.name === '__MACOSX') continue
    const filePath = path.join(directory, entry.name)
    if (entry.isDirectory()) {
      await walkFiles(root, filePath, depth + 1, maxDepth, maxFiles, output)
      continue
    }
    if (!entry.isFile()) continue
    const stats = await fs.stat(filePath)
    output.push({
      filePath,
      relativePath: normalizeRelative(path.relative(root, filePath)),
      fileName: entry.name,
      extension: path.extname(entry.name).toLowerCase(),
      bytes: stats.size,
      modifiedAt: stats.mtime.toISOString(),
    })
  }
}

function renderMarkdown(summary: InboxStatusSummary): string {
  const fileRows = summary.files.items.slice(0, 120).map(
    (file) =>
      `| ${file.dispatchImportStatus} | ${file.localDiscoveryStatus ?? '-'} | ${file.localPlatform ?? '-'} | ${file.localNormalizedRows ?? 0} | ${file.localReplyRows ?? 0} | ${escapeCell(file.relativePath)} | ${escapeCell(file.dispatchImportReason)} |`,
  )
  const acceptedRows = summary.dispatchPreview.accepted.slice(0, 80).map(
    (file) =>
      `| ${file.platform} | ${file.seedId} | ${file.matchMethod} | ${escapeCell(file.sourceFile)} | ${escapeCell(file.expectedFileName)} |`,
  )
  const skippedRows = summary.dispatchPreview.skipped.slice(0, 80).map(
    (file) => `| ${escapeCell(file.file)} | ${escapeCell(file.reason)} |`,
  )
  const localRows = summary.localDiscovery.actionableFiles.slice(0, 80).map(
    (file) =>
      `| ${file.status} | ${file.platform} | ${file.normalizedRows} | ${file.articleUrlRows} | ${file.replyRows} | ${file.canStage ? 'yes' : 'no'} | ${escapeCell(file.filePath)} | ${escapeCell(file.stagingReason)} |`,
  )
  return [
    '# 市场需求回传箱状态',
    '',
    `生成时间：${summary.generatedAt}`,
    `回传箱：${summary.inbox}`,
    '',
    '## 总览',
    '',
    `- 文件总数：${summary.files.total}`,
    `- 派发任务 dry-run 可接收：${summary.dispatchPreview.acceptedCount}`,
    `- 派发任务 ready：${summary.dispatchPreview.readyAfterUpload}`,
    `- 派发任务 missing：${summary.dispatchPreview.missingAfterUpload}`,
    `- 本地通用导出 ready：${summary.localDiscovery.ready}`,
    `- 本地通用导出缺原文链接：${summary.localDiscovery.needsTraceUrl}`,
    `- 本地通用导出需复核：${summary.localDiscovery.needsReview}`,
    '',
    '## 文件明细',
    '',
    '| dispatch 状态 | local 状态 | 平台 | 规范行 | 回复行 | 文件 | 原因 |',
    '| --- | --- | --- | ---: | ---: | --- | --- |',
    ...(fileRows.length ? fileRows : ['| none | - | - | 0 | 0 | - | - |']),
    '',
    '## 派发任务匹配',
    '',
    '| 平台 | seedId | 匹配方式 | 来源文件 | 推荐文件名 |',
    '| --- | --- | --- | --- | --- |',
    ...(acceptedRows.length ? acceptedRows : ['| - | - | - | - | - |']),
    '',
    '## 跳过/需处理',
    '',
    '| 文件 | 原因 |',
    '| --- | --- |',
    ...(skippedRows.length ? skippedRows : ['| - | - |']),
    '',
    '## 本地通用导出候选',
    '',
    '| 状态 | 平台 | 规范行 | 原文链接行 | 回复行 | 可投递 | 文件 | 原因 |',
    '| --- | --- | ---: | ---: | ---: | --- | --- | --- |',
    ...(localRows.length ? localRows : ['| - | - | 0 | 0 | 0 | no | - | - |']),
    '',
    '## 下一步命令',
    '',
    ...summary.nextCommands.map((item, index) => `${index + 1}. \`${item}\``),
    '',
    '## 下一步动作',
    '',
    ...summary.nextActions.map((item, index) => `${index + 1}. ${item}`),
    '',
    '## 输出',
    '',
    `- 状态 JSON：${summary.outputs.json}`,
    `- 状态 Markdown：${summary.outputs.markdown}`,
    `- 派发预检 JSON：${summary.outputs.importPreviewJson}`,
    `- 派发预检 Markdown：${summary.outputs.importPreviewMarkdown}`,
    '',
  ].join('\n')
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
  const outputDir = stringFlag(flags, 'output-dir') || path.join(config.dataDir, 'market-demand', 'reports')
  return {
    inbox: stringFlag(flags, 'inbox') || path.join(config.dataDir, 'market-demand', 'collector-return-inbox'),
    outputDir,
    output: stringFlag(flags, 'output') || path.join(outputDir, `market-demand-inbox-status-${date}.json`),
    markdownOutput:
      stringFlag(flags, 'markdown-output') ||
      stringFlag(flags, 'md-output') ||
      path.join(outputDir, `market-demand-inbox-status-${date}.md`),
    importPreviewOutput:
      stringFlag(flags, 'import-preview-output') ||
      path.join(outputDir, `market-demand-inbox-status-import-preview-${date}.json`),
    importPreviewMarkdownOutput:
      stringFlag(flags, 'import-preview-markdown-output') ||
      path.join(outputDir, `market-demand-inbox-status-import-preview-${date}.md`),
    date,
    maxFiles: numberFlag(flags, 'max-files', 300),
    maxDepth: numberFlag(flags, 'max-depth', 8),
    maxBytes: numberFlag(flags, 'max-bytes', 80 * 1024 * 1024),
  }
}

function booleanString(value: string | boolean | undefined): string {
  return typeof value === 'boolean' ? String(value) : value ?? ''
}

function stringFlag(flags: Map<string, string | boolean>, key: string): string {
  return booleanString(flags.get(key)).trim()
}

function numberFlag(flags: Map<string, string | boolean>, key: string, fallback: number): number {
  const parsed = Number(stringFlag(flags, key))
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback
}

function normalizeRelative(value: string): string {
  return value.replace(/\\/g, '/').replace(/^\/+/, '')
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

function escapeCell(value: unknown): string {
  return String(value ?? '').replaceAll('|', '\\|').replace(/\r?\n/g, ' ')
}

void main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
