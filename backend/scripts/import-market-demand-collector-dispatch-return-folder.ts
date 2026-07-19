import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { config } from '../src/config.js'
import {
  stageMarketDemandCollectorDispatchReturns,
  uploadMarketDemandCollectorDispatchReturnFiles,
  type MarketDemandCollectorDispatchReturnUploadFile,
  type MarketDemandCollectorDispatchReturnUploadResult,
} from '../src/modules/market-demand/market-demand.collector-dispatch-returns.js'

export type MarketDemandCollectorDispatchReturnFolderImportArgs = {
  inputs: string[]
  recursive: boolean
  overwrite: boolean
  dryRun: boolean
  maxFiles: number
  output: string
  markdownOutput: string
}

export type MarketDemandCollectorDispatchReturnFolderImportSummary = {
  generatedAt: string
  inputs: string[]
  recursive: boolean
  overwrite: boolean
  dryRun: boolean
  scannedFiles: number
  skippedLocalFiles: Array<{ filePath: string; reason: string }>
  upload: MarketDemandCollectorDispatchReturnUploadResult
}

const DEFAULT_DATE = localDateStamp()
const DEFAULT_BASE = path.join(
  config.dataDir,
  'market-demand',
  'reports',
  `market-demand-collector-dispatch-return-folder-import-${DEFAULT_DATE}`,
)
const RETURN_FILE_EXTENSIONS = new Set(['.csv', '.tsv', '.xlsx', '.xls', '.json', '.jsonl', '.ndjson', '.zip'])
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

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const summary = await importMarketDemandCollectorDispatchReturnFolder(args)

  console.log(
    JSON.stringify(
      consoleSummary(summary, args),
      null,
      2,
    ),
  )
}

export async function importMarketDemandCollectorDispatchReturnFolder(
  args: MarketDemandCollectorDispatchReturnFolderImportArgs,
): Promise<MarketDemandCollectorDispatchReturnFolderImportSummary> {
  const listed = await listInputFiles(args.inputs, args)
  const uploadFiles: MarketDemandCollectorDispatchReturnUploadFile[] = []
  const skippedLocalFiles: MarketDemandCollectorDispatchReturnFolderImportSummary['skippedLocalFiles'] = []

  for (const filePath of listed.slice(0, args.maxFiles)) {
    const fileName = path.basename(filePath)
    const normalizedFileName = fileName.toLowerCase()
    if (fileName.startsWith('.') || LOCAL_DOC_FILE_NAMES.has(normalizedFileName)) {
      continue
    }
    if (SKIP_FILE_NAMES.has(normalizedFileName)) {
      skippedLocalFiles.push({ filePath, reason: '说明/派发包种子/模板文件，不作为评论回传。' })
      continue
    }
    const ext = path.extname(fileName).toLowerCase()
    if (!RETURN_FILE_EXTENSIONS.has(ext)) {
      skippedLocalFiles.push({ filePath, reason: '文件类型不是支持的回传格式。' })
      continue
    }
    const buffer = await fs.readFile(filePath)
    uploadFiles.push({
      originalname: originalName(filePath, args.inputs),
      buffer,
      size: buffer.byteLength,
    })
  }

  const upload = await uploadMarketDemandCollectorDispatchReturnFiles(uploadFiles, {
    overwrite: args.overwrite,
    dryRun: args.dryRun,
  })
  const summary: MarketDemandCollectorDispatchReturnFolderImportSummary = {
    generatedAt: new Date().toISOString(),
    inputs: args.inputs.map((item) => path.resolve(item)),
    recursive: args.recursive,
    overwrite: args.overwrite,
    dryRun: args.dryRun,
    scannedFiles: uploadFiles.length + skippedLocalFiles.length,
    skippedLocalFiles,
    upload,
  }

  await writeText(args.output, `${JSON.stringify(summary, null, 2)}\n`)
  await writeText(args.markdownOutput, renderMarkdown(summary))
  return summary
}

function consoleSummary(
  summary: MarketDemandCollectorDispatchReturnFolderImportSummary,
  args: MarketDemandCollectorDispatchReturnFolderImportArgs,
) {
  return {
    output: path.resolve(args.output),
    markdownOutput: path.resolve(args.markdownOutput),
    dryRun: summary.dryRun,
    scannedFiles: summary.scannedFiles,
    localUploadCandidates: summary.upload.rawFiles,
    acceptedCount: summary.upload.acceptedCount,
    skippedCount: summary.upload.skippedCount + summary.skippedLocalFiles.length,
    readyAfterUpload: summary.upload.returns.summary.ready,
    missingAfterUpload: summary.upload.returns.summary.missing,
  }
}

async function listInputFiles(
  inputs: string[],
  args: Pick<MarketDemandCollectorDispatchReturnFolderImportArgs, 'recursive'>,
): Promise<string[]> {
  const files: string[] = []
  for (const input of inputs) {
    const absolute = path.resolve(input)
    const stats = await fs.stat(absolute).catch(() => null)
    if (!stats) throw new Error(`未找到输入路径：${input}`)
    if (stats.isFile()) {
      files.push(absolute)
      continue
    }
    if (stats.isDirectory()) {
      files.push(...(await listDirectoryFiles(absolute, args.recursive, 0)))
    }
  }
  return [...new Set(files)].sort((left, right) => left.localeCompare(right))
}

async function listDirectoryFiles(directory: string, recursive: boolean, depth: number): Promise<string[]> {
  const entries = await fs.readdir(directory, { withFileTypes: true })
  const files: string[] = []
  for (const entry of entries) {
    const normalizedName = entry.name.toLowerCase()
    if (
      entry.name.startsWith('.') ||
      entry.name === 'node_modules' ||
      entry.name === '__MACOSX' ||
      LOCAL_DOC_FILE_NAMES.has(normalizedName)
    ) {
      continue
    }
    const filePath = path.join(directory, entry.name)
    if (entry.isFile()) {
      files.push(filePath)
    } else if (entry.isDirectory() && recursive && depth < 8) {
      files.push(...(await listDirectoryFiles(filePath, recursive, depth + 1)))
    }
  }
  return files
}

function originalName(filePath: string, inputs: string[]): string {
  const parent = inputs
    .map((input) => path.resolve(input))
    .filter((input) => filePath.toLowerCase().startsWith(input.toLowerCase() + path.sep))
    .sort((left, right) => right.length - left.length)[0]
  const value = parent ? path.relative(parent, filePath) : path.basename(filePath)
  return value.replace(/\\/g, '/')
}

function renderMarkdown(summary: MarketDemandCollectorDispatchReturnFolderImportSummary): string {
  return [
    '# 采集员回传文件夹预检',
    '',
    `生成时间：${summary.generatedAt}`,
    `模式：${summary.dryRun ? 'dry-run，只预检不写入 returns' : 'write，已写入可匹配回传文件'}`,
    `输入：${summary.inputs.join('；')}`,
    '',
    '## 总览',
    '',
    `- 扫描文件：${summary.scannedFiles}`,
    `- 本地跳过：${summary.skippedLocalFiles.length}`,
    `- 展开文件：${summary.upload.expandedFileCount}`,
    `- 接收匹配：${summary.upload.acceptedCount}`,
    `- 上传跳过：${summary.upload.skippedCount}`,
    `- 回传 ready：${summary.upload.returns.summary.ready}`,
    `- 仍缺回传：${summary.upload.returns.summary.missing}`,
    '',
    '## 接收明细',
    '',
    '| 平台 | seedId | 匹配方式 | 推荐文件名 | 来源文件 | returns 路径 |',
    '| --- | --- | --- | --- | --- | --- |',
    ...summary.upload.writtenFiles.map((file) =>
      `| ${file.platformLabel} | ${file.seedId} | ${file.matchMethod} | ${escapePipe(file.expectedFileName)} | ${escapePipe(file.originalFileName)} | ${escapePipe(file.returnFilePath)} |`,
    ),
    summary.upload.writtenFiles.length ? '' : '| - | - | - | - | - | - |',
    '',
    '## 跳过原因',
    '',
    '| 文件 | 原因 |',
    '| --- | --- |',
    ...summary.skippedLocalFiles.map((file) => `| ${escapePipe(file.filePath)} | ${escapePipe(file.reason)} |`),
    ...summary.upload.skippedFiles.map((file) =>
      `| ${escapePipe(file.sourceArchive ? `${file.sourceArchive}/${file.originalFileName}` : file.originalFileName)} | ${escapePipe(file.reason)} |`,
    ),
    summary.skippedLocalFiles.length + summary.upload.skippedFiles.length ? '' : '| - | - |',
    '',
    '## 下一步',
    '',
    summary.dryRun
      ? '1. 如果接收匹配数符合预期，重新运行本脚本并添加 `--write` 写入 returns 目录。'
      : '1. 运行 `npx tsx scripts/stage-market-demand-collector-dispatch-returns.ts --dry-run` 复核 ready 状态。',
    '2. ready 后在驾驶舱点击“扫描回传”或运行正式投递/入库流水线。',
    '3. 任何登录页、验证码页、榜单标题、工具日志、模板文件都不能进入客户需求报告。',
    '',
  ].join('\n')
}

function parseArgs(argv: string[]): MarketDemandCollectorDispatchReturnFolderImportArgs {
  const flags = new Map<string, string[]>()
  for (let index = 0; index < argv.length; index += 1) {
    const value = argv[index]
    if (!value.startsWith('--')) continue
    const key = value.slice(2)
    const next = argv[index + 1]
    if (!next || next.startsWith('--')) {
      addFlag(flags, key, 'true')
    } else {
      addFlag(flags, key, next)
      index += 1
    }
  }
  const inputs = values(flags, 'input')
    .concat(values(flags, 'file'), values(flags, 'folder'), values(flags, 'root'))
    .filter(Boolean)
  if (inputs.length === 0) throw new Error('请提供 --folder <采集员导出目录> 或 --input <回传文件/ZIP>')
  const write = hasFlag(flags, 'write') || hasFlag(flags, 'commit') || hasFlag(flags, 'no-dry-run')
  return {
    inputs,
    recursive: !hasFlag(flags, 'no-recursive'),
    overwrite: hasFlag(flags, 'overwrite'),
    dryRun: !write,
    maxFiles: numberFlag(flags, 'max-files', 200),
    output: first(flags, 'output') || first(flags, 'json-output') || `${DEFAULT_BASE}.json`,
    markdownOutput: first(flags, 'markdown-output') || first(flags, 'md-output') || `${DEFAULT_BASE}.md`,
  }
}

function addFlag(flags: Map<string, string[]>, key: string, value: string) {
  const list = flags.get(key) ?? []
  list.push(value)
  flags.set(key, list)
}

function values(flags: Map<string, string[]>, key: string): string[] {
  return flags.get(key) ?? []
}

function first(flags: Map<string, string[]>, key: string): string {
  return values(flags, key)[0] ?? ''
}

function hasFlag(flags: Map<string, string[]>, key: string): boolean {
  return flags.has(key)
}

function numberFlag(flags: Map<string, string[]>, key: string, fallback: number): number {
  const parsed = Number(first(flags, key))
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback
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

async function writeText(filePath: string, text: string) {
  const absolute = path.resolve(filePath)
  await fs.mkdir(path.dirname(absolute), { recursive: true })
  await fs.writeFile(absolute, text, 'utf-8')
}

function escapePipe(value: string): string {
  return value.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ')
}

if (isDirectRun()) {
  void main().catch((error) => {
    console.error(error)
    process.exit(1)
  })
}

function isDirectRun(): boolean {
  return Boolean(process.argv[1]) && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
}
