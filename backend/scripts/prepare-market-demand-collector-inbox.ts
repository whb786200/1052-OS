import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { config } from '../src/config.js'

type Args = {
  runnerDir: string
  output: string
  markdownOutput: string
  mapCsvOutput: string
  mapJsonOutput: string
  overwrite: boolean
}

type RunnerManifest = {
  generatedAt: string
  objective: string
  dispatchDir: string
  outputDir: string
  saveRoot: string
  summary: {
    seeds: number
    platforms: number
    searchCommands: number
    detailCommands: number
    targetCommentRows: number
    targetReplyRows: number
  }
  commands: RunnerCommand[]
}

type RunnerCommand = {
  seedId: string
  platform: string
  mediaCrawlerPlatform: string
  mode: 'search' | 'detail'
  commandFile: string
  saveDataPath: string
  expectedOutputFileName: string
}

type PreparedSeed = RunnerCommand & {
  commandPath: string
  directoryCreated: boolean
  readmePath: string
  readmeWritten: boolean
  existingSupportedFiles: number
}

type PrepareSummary = {
  generatedAt: string
  runnerDir: string
  saveRoot: string
  overwrite: boolean
  seeds: number
  directoriesCreated: number
  readmesWritten: number
  existingSupportedFiles: number
  platformSummary: Array<{
    platform: string
    seeds: number
    existingSupportedFiles: number
  }>
  seedsDetail: PreparedSeed[]
  nextActions: string[]
}

const SUPPORTED_OUTPUT_EXTENSIONS = new Set(['.csv', '.tsv', '.xlsx', '.json', '.jsonl', '.ndjson', '.zip'])
const GENERATED_MARKER = '<!-- generated-by: prepare-market-demand-collector-inbox -->'
const DEFAULT_DATE = localDateStamp()
const DEFAULT_REPORT_BASE = path.join(
  config.dataDir,
  'market-demand',
  'reports',
  `market-demand-collector-inbox-prep-${DEFAULT_DATE}`,
)

async function main() {
  const args = await parseArgs(process.argv.slice(2))
  const summary = await prepareCollectorInbox(args)
  await writeText(args.output, `${JSON.stringify(summary, null, 2)}\n`)
  await writeText(args.markdownOutput, renderMarkdown(summary))
  console.log(
    JSON.stringify(
      {
        output: path.resolve(args.output),
        markdownOutput: path.resolve(args.markdownOutput),
        saveRoot: summary.saveRoot,
        seeds: summary.seeds,
        directoriesCreated: summary.directoriesCreated,
        readmesWritten: summary.readmesWritten,
        existingSupportedFiles: summary.existingSupportedFiles,
      },
      null,
      2,
    ),
  )
}

export async function prepareCollectorInbox(args: Args): Promise<PrepareSummary> {
  const runnerDir = path.resolve(args.runnerDir)
  const manifest = JSON.parse(await fs.readFile(path.join(runnerDir, 'manifest.json'), 'utf-8')) as RunnerManifest
  const saveRoot = path.resolve(manifest.saveRoot)
  await fs.mkdir(saveRoot, { recursive: true })

  const seedsDetail: PreparedSeed[] = []
  for (const command of manifest.commands) {
    const saveDataPath = path.resolve(command.saveDataPath)
    const existed = await pathExists(saveDataPath)
    await fs.mkdir(saveDataPath, { recursive: true })
    const readmePath = path.join(saveDataPath, 'README.md')
    const readmeWritten = await writeGeneratedReadme(readmePath, renderSeedReadme(runnerDir, command), args.overwrite)
    seedsDetail.push({
      ...command,
      commandPath: path.join(runnerDir, command.commandFile),
      saveDataPath,
      directoryCreated: !existed,
      readmePath,
      readmeWritten,
      existingSupportedFiles: await countSupportedFiles(saveDataPath),
    })
  }

  await writeGeneratedReadme(
    path.join(saveRoot, 'README.md'),
    renderRootReadme(runnerDir, manifest, seedsDetail),
    args.overwrite,
  )
  await removeGeneratedInboxMapFiles(saveRoot)
  await writeText(args.mapCsvOutput, renderCsv(seedsDetail))
  await writeText(
    args.mapJsonOutput,
    `${JSON.stringify({ generatedAt: new Date().toISOString(), runnerDir, saveRoot, seeds: seedsDetail }, null, 2)}\n`,
  )

  const platformSummary = [...new Set(seedsDetail.map((seed) => seed.platform))].map((platform) => {
    const seeds = seedsDetail.filter((seed) => seed.platform === platform)
    return {
      platform,
      seeds: seeds.length,
      existingSupportedFiles: seeds.reduce((sum, seed) => sum + seed.existingSupportedFiles, 0),
    }
  })

  const summary: PrepareSummary = {
    generatedAt: new Date().toISOString(),
    runnerDir,
    saveRoot,
    overwrite: args.overwrite,
    seeds: seedsDetail.length,
    directoriesCreated: seedsDetail.filter((seed) => seed.directoryCreated).length,
    readmesWritten: seedsDetail.filter((seed) => seed.readmeWritten).length,
    existingSupportedFiles: seedsDetail.reduce((sum, seed) => sum + seed.existingSupportedFiles, 0),
    platformSummary,
    seedsDetail,
    nextActions: [],
  }
  summary.nextActions = nextActions(summary)
  return summary
}

function renderSeedReadme(runnerDir: string, command: RunnerCommand): string {
  const commandPath = path.join(runnerDir, command.commandFile)
  return [
    GENERATED_MARKER,
    `# ${command.seedId} 输出目录`,
    '',
    `平台：${command.platform}`,
    `MediaCrawler 平台参数：${command.mediaCrawlerPlatform}`,
    `模式：${command.mode}`,
    `执行命令：${commandPath}`,
    `预期文件名：${command.expectedOutputFileName}`,
    '',
    '## 放什么',
    '',
    '- 放当前 seed 真实采集到的评论/回复导出文件。',
    '- 支持 CSV、TSV、XLSX、JSON、JSONL、NDJSON、ZIP。',
    '- 推荐直接保存为上面的预期文件名；ZIP 内也可以包含这个文件。',
    '',
    '## 不放什么',
    '',
    '- 不放登录页、验证码页、工具日志、搜索结果截图、模板示例、榜单标题。',
    '- 不放无法追溯到原文链接或原文 ID 的孤立评论文本。',
    '',
    '## 检查',
    '',
    `1. 运行：${path.join(runnerDir, '00-audit-output.cmd')}`,
    `2. 如果本 seed 变为 ready，再运行：${path.join(runnerDir, '00-dry-run-closeout.cmd')}`,
    `3. dry-run 无异常后，运行：${path.join(runnerDir, '00-commit-closeout.cmd')}`,
    '',
  ].join('\n')
}

function renderRootReadme(runnerDir: string, manifest: RunnerManifest, seeds: PreparedSeed[]): string {
  return [
    GENERATED_MARKER,
    '# MediaCrawler 输出收件箱',
    '',
    `生成时间：${new Date().toISOString()}`,
    `命令包：${runnerDir}`,
    `派发包：${manifest.dispatchDir}`,
    `触点：${manifest.summary.seeds}`,
    `目标评论/回复：${manifest.summary.targetCommentRows}/${manifest.summary.targetReplyRows}`,
    '',
    '## 使用方式',
    '',
    `1. 先运行 \`${firstSampleLauncherCommand(runnerDir)}\` 做四个平台首轮小样本。`,
    '2. 每个 seed 的导出结果放到对应子目录。',
    '3. 每轮采集后运行 `00-audit-output.cmd`。',
    '4. ready 后运行 `00-dry-run-closeout.cmd`，确认无误再运行 `00-commit-closeout.cmd`。',
    '',
    '## 子目录',
    '',
    ...seeds.map((seed) => `- ${seed.seedId}：${seed.expectedOutputFileName}`),
    '',
  ].join('\n')
}

function renderMarkdown(summary: PrepareSummary): string {
  return [
    '# 采集输出收件箱准备报告',
    '',
    `生成时间：${summary.generatedAt}`,
    `runner：${summary.runnerDir}`,
    `saveRoot：${summary.saveRoot}`,
    `seed 目录：${summary.seeds}`,
    `本次新建目录：${summary.directoriesCreated}`,
    `README 写入：${summary.readmesWritten}`,
    `当前已有支持格式文件：${summary.existingSupportedFiles}`,
    '',
    '## 平台',
    '',
    '| 平台 | seed | 已有支持格式文件 |',
    '| --- | ---: | ---: |',
    ...summary.platformSummary.map((item) => `| ${item.platform} | ${item.seeds} | ${item.existingSupportedFiles} |`),
    '',
    '## Seed 目录',
    '',
    '| seedId | 平台 | 模式 | 已有文件 | 预期文件名 | 输出目录 |',
    '| --- | --- | --- | ---: | --- | --- |',
    ...summary.seedsDetail.map(
      (seed) =>
        `| ${seed.seedId} | ${seed.platform} | ${seed.mode} | ${seed.existingSupportedFiles} | ${escapePipe(seed.expectedOutputFileName)} | ${escapePipe(seed.saveDataPath)} |`,
    ),
    '',
    '## 下一步',
    '',
    ...summary.nextActions.map((item, index) => `${index + 1}. ${item}`),
    '',
  ].join('\n')
}

function renderCsv(seeds: PreparedSeed[]): string {
  const headers: Array<keyof PreparedSeed> = [
    'seedId',
    'platform',
    'mediaCrawlerPlatform',
    'mode',
    'commandPath',
    'saveDataPath',
    'expectedOutputFileName',
    'existingSupportedFiles',
  ]
  return `\uFEFF${[
    headers.join(','),
    ...seeds.map((seed) => headers.map((header) => csvCell(seed[header])).join(',')),
  ].join('\n')}\n`
}

function nextActions(summary: PrepareSummary): string[] {
  const actions = [
    `运行 ${firstSampleLauncherCommand(summary.runnerDir)} 做每个平台首轮小样本。`,
    `每轮真实导出后运行 ${path.join(summary.runnerDir, '00-audit-output.cmd')}。`,
  ]
  if (summary.existingSupportedFiles > 0) {
    actions.push(`当前已发现 ${summary.existingSupportedFiles} 个支持格式文件，可以先跑 dry-run closeout。`)
  } else {
    actions.push('当前还没有真实评论/回复导出文件，先完成微博/小红书/抖音/快手首采。')
  }
  return actions
}

function firstSampleLauncherCommand(runnerDir: string): string {
  return `${path.join(path.resolve(config.dataDir, '..'), 'tools', 'market-demand-run-first-sample.cmd')} --runner "${runnerDir}"`
}

async function countSupportedFiles(directory: string): Promise<number> {
  const entries = await fs.readdir(directory, { withFileTypes: true }).catch(() => [])
  const nested = await Promise.all(
    entries.map(async (entry) => {
      const filePath = path.join(directory, entry.name)
      if (entry.name.startsWith('.') || entry.name === '__MACOSX') return 0
      if (entry.isDirectory()) return countSupportedFiles(filePath)
      if (!entry.isFile()) return 0
      return SUPPORTED_OUTPUT_EXTENSIONS.has(path.extname(entry.name).toLowerCase()) ? 1 : 0
    }),
  )
  return nested.reduce((sum, value) => sum + value, 0)
}

async function writeGeneratedReadme(filePath: string, content: string, overwrite: boolean): Promise<boolean> {
  const existing = await fs.readFile(filePath, 'utf-8').catch(() => '')
  if (existing && !overwrite && !existing.includes(GENERATED_MARKER)) return false
  await writeText(filePath, content)
  return true
}

async function writeText(filePath: string, content: string) {
  await fs.mkdir(path.dirname(path.resolve(filePath)), { recursive: true })
  await fs.writeFile(filePath, content, 'utf-8')
}

async function pathExists(filePath: string): Promise<boolean> {
  return Boolean(await fs.stat(filePath).catch(() => null))
}

async function parseArgs(argv: string[]): Promise<Args> {
  const flags = new Map<string, string | boolean>()
  for (let index = 0; index < argv.length; index += 1) {
    const item = argv[index]
    if (!item.startsWith('--')) continue
    const key = item.slice(2)
    const next = argv[index + 1]
    if (!next || next.startsWith('--')) {
      flags.set(key, true)
    } else {
      flags.set(key, next)
      index += 1
    }
  }
  return {
    runnerDir: stringFlag(flags, 'runner') || stringFlag(flags, 'runner-dir') || (await latestRunnerDir()),
    output: stringFlag(flags, 'output') || stringFlag(flags, 'json-output') || `${DEFAULT_REPORT_BASE}.json`,
    markdownOutput: stringFlag(flags, 'markdown-output') || stringFlag(flags, 'md-output') || `${DEFAULT_REPORT_BASE}.md`,
    mapCsvOutput: stringFlag(flags, 'map-csv-output') || `${DEFAULT_REPORT_BASE}-seed-output-map.csv`,
    mapJsonOutput: stringFlag(flags, 'map-json-output') || `${DEFAULT_REPORT_BASE}-seed-output-map.json`,
    overwrite: Boolean(flags.get('overwrite')),
  }
}

async function removeGeneratedInboxMapFiles(saveRoot: string) {
  await Promise.all(
    ['00-seed-output-map.csv', '00-seed-output-map.json'].map((fileName) =>
      fs.rm(path.join(saveRoot, fileName), { force: true }),
    ),
  )
}

async function latestRunnerDir(): Promise<string> {
  const root = path.join(config.dataDir, 'market-demand', 'dispatch')
  const entries = await fs.readdir(root, { withFileTypes: true })
  const candidates = await Promise.all(
    entries
      .filter((entry) => entry.isDirectory() && entry.name.startsWith('market-demand-collector-dispatch-pack-'))
      .map(async (entry) => {
        const runnerDir = path.join(root, entry.name, '99-mediacrawler-runner')
        const stats = await fs.stat(path.join(runnerDir, 'manifest.json')).catch(() => null)
        return stats?.isFile() ? { runnerDir, mtimeMs: stats.mtimeMs } : null
      }),
  )
  const latest = candidates
    .filter((item): item is { runnerDir: string; mtimeMs: number } => Boolean(item))
    .sort((left, right) => right.mtimeMs - left.mtimeMs)[0]
  if (!latest) throw new Error(`No MediaCrawler runner manifest found under ${root}`)
  return latest.runnerDir
}

function stringFlag(flags: Map<string, string | boolean>, key: string): string {
  const value = flags.get(key)
  return typeof value === 'string' ? value.trim() : ''
}

function csvCell(value: unknown): string {
  const text = String(value ?? '')
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

function escapePipe(value: string): string {
  return value.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ')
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

if (isDirectRun()) {
  void main().catch((error) => {
    console.error(error)
    process.exitCode = 1
  })
}

function isDirectRun(): boolean {
  return Boolean(process.argv[1]) && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
}
