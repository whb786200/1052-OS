import fs from 'node:fs/promises'
import path from 'node:path'
import { config } from '../../config.js'
import {
  getMarketDemandCollectorRunLedger,
  renderMarketDemandCollectorRunLedgerCsv,
  renderMarketDemandCollectorRunLedgerMarkdown,
  type MarketDemandCollectorRunLedger,
} from './market-demand.collector-run-ledger.js'
import {
  getMarketDemandCollectorSeedPack,
  renderMarketDemandCollectorSeedPackCsv,
  type MarketDemandCollectorSeedPack,
  type MarketDemandCollectorSeedTask,
} from './market-demand.collector-seed-pack.js'
import {
  getMarketDemandDropboxStatus,
  renderMarketDemandDropboxBulkTemplateCsv,
  type MarketDemandDropboxTask,
} from './market-demand.dropbox.js'
import type { MarketPlatform } from './market-demand.types.js'

export type MarketDemandCollectorDispatchPackFile = {
  label: string
  path: string
  bytes: number
}

export type MarketDemandCollectorDispatchPlatform = {
  platform: MarketPlatform
  label: string
  directory: string
  seedCount: number
  targetCommentRows: number
  targetReplyRows: number
  returnTemplateRows: number
  files: MarketDemandCollectorDispatchPackFile[]
}

export type MarketDemandCollectorDispatchPack = {
  generatedAt: string
  objective: '客户需求报告'
  completionStatus: string
  outputDir: string
  summary: {
    platforms: number
    seeds: number
    queued: number
    stalled: number
    partial: number
    completed: number
    targetCommentRows: number
    targetReplyRows: number
  }
  files: MarketDemandCollectorDispatchPackFile[]
  platforms: MarketDemandCollectorDispatchPlatform[]
}

export type MarketDemandCollectorDispatchPackOptions = {
  date?: string
  outputDir?: string
  perPlatform?: number
}

const DISPATCH_ROOT = path.join(config.dataDir, 'market-demand', 'dispatch')
const DISPATCH_PREFIX = 'market-demand-collector-dispatch-pack-'

export async function exportMarketDemandCollectorDispatchPack(
  options: MarketDemandCollectorDispatchPackOptions = {},
): Promise<MarketDemandCollectorDispatchPack> {
  const date = options.date || localDateStamp()
  const outputDir =
    options.outputDir ||
    path.join(DISPATCH_ROOT, `${DISPATCH_PREFIX}${date}`)
  const [seedPack, runLedger, dropbox] = await Promise.all([
    getMarketDemandCollectorSeedPack(options.perPlatform ?? 6),
    getMarketDemandCollectorRunLedger(options.perPlatform ?? 6),
    getMarketDemandDropboxStatus(),
  ])
  const targetPlatforms = new Set(seedPack.platforms.map((platform) => platform.platform))
  const rootTasks = dropbox.tasks.filter((task) => targetPlatforms.has(task.platform))
  const files: MarketDemandCollectorDispatchPackFile[] = []
  const platforms: MarketDemandCollectorDispatchPlatform[] = []

  await fs.mkdir(outputDir, { recursive: true })

  files.push(await writeFile(outputDir, 'README.md', renderRootReadme(seedPack, runLedger)))
  files.push(await writeFile(outputDir, '00-all-seeds.csv', renderMarketDemandCollectorSeedPackCsv(seedPack)))
  files.push(await writeFile(outputDir, '00-all-octopus-seeds.csv', renderOctopusSeedsCsv(allSeedTasks(seedPack))))
  files.push(await writeFile(outputDir, '00-all-mediacrawler-seeds.csv', renderMediaCrawlerSeedsCsv(allSeedTasks(seedPack))))
  files.push(await writeFile(outputDir, '00-all-mediacrawler-seeds.json', renderMediaCrawlerSeedsJson(allSeedTasks(seedPack))))
  files.push(await writeFile(outputDir, '00-all-run-ledger.csv', renderMarketDemandCollectorRunLedgerCsv(runLedger)))
  files.push(await writeFile(outputDir, '00-all-run-ledger.md', renderMarketDemandCollectorRunLedgerMarkdown(runLedger)))
  files.push(await writeFile(outputDir, '00-all-return-template.csv', renderMarketDemandDropboxBulkTemplateCsv(rootTasks)))

  for (const [index, platform] of seedPack.platforms.entries()) {
    const platformDir = path.join(outputDir, `${String(index + 1).padStart(2, '0')}-${platform.platform}`)
    await fs.mkdir(platformDir, { recursive: true })
    const platformSeedPack = filterSeedPack(seedPack, platform.platform)
    const platformRunLedger = filterRunLedger(runLedger, platform.platform)
    const platformSeeds = platformSeedPack.platforms.flatMap((item) => item.tasks)
    const platformDropboxTasks = matchDropboxTasks(rootTasks, platformSeeds)
    const platformFiles = [
      await writeFile(platformDir, 'README.md', renderPlatformReadme(platform.label, platformSeedPack, platformRunLedger)),
      await writeFile(platformDir, 'seeds.csv', renderMarketDemandCollectorSeedPackCsv(platformSeedPack)),
      await writeFile(platformDir, 'octopus-seeds.csv', renderOctopusSeedsCsv(platformSeeds)),
      await writeFile(platformDir, 'mediacrawler-seeds.csv', renderMediaCrawlerSeedsCsv(platformSeeds)),
      await writeFile(platformDir, 'mediacrawler-keywords.txt', renderMediaCrawlerKeywords(platformSeeds)),
      await writeFile(platformDir, 'run-ledger.csv', renderMarketDemandCollectorRunLedgerCsv(platformRunLedger)),
      await writeFile(platformDir, 'run-ledger.md', renderMarketDemandCollectorRunLedgerMarkdown(platformRunLedger)),
      await writeFile(platformDir, 'return-template.csv', renderMarketDemandDropboxBulkTemplateCsv(platformDropboxTasks)),
      await writeFile(
        path.join(platformDir, 'returns'),
        'README.md',
        renderReturnsReadme(platform.label, platformSeeds),
      ),
    ]
    platforms.push({
      platform: platform.platform,
      label: platform.label,
      directory: platformDir,
      seedCount: platformSeeds.length,
      targetCommentRows: platform.targetCommentRows,
      targetReplyRows: platform.targetReplyRows,
      returnTemplateRows: platformDropboxTasks.length * 2,
      files: platformFiles,
    })
    files.push(...platformFiles)
  }

  const summary = {
    platforms: platforms.length,
    seeds: seedPack.totals.seeds,
    queued: runLedger.summary.queued,
    stalled: runLedger.summary.stalled,
    partial: runLedger.summary.partial,
    completed: runLedger.summary.completed,
    targetCommentRows: seedPack.totals.targetCommentRows,
    targetReplyRows: seedPack.totals.targetReplyRows,
  }
  const manifest: MarketDemandCollectorDispatchPack = {
    generatedAt: new Date().toISOString(),
    objective: seedPack.objective,
    completionStatus: seedPack.completionStatus,
    outputDir,
    summary,
    files: [],
    platforms,
  }
  const manifestFile = await writeFile(outputDir, 'manifest.json', `${JSON.stringify({ ...manifest, files }, null, 2)}\n`)
  const finalFiles = [manifestFile, ...files]
  return { ...manifest, files: finalFiles }
}

export async function getLatestMarketDemandCollectorDispatchPack(): Promise<MarketDemandCollectorDispatchPack | null> {
  let entries: Array<{ directory: string; manifestPath: string; mtimeMs: number }> = []
  try {
    const children = await fs.readdir(DISPATCH_ROOT, { withFileTypes: true })
    entries = await Promise.all(
      children
        .filter((entry) => entry.isDirectory() && entry.name.startsWith(DISPATCH_PREFIX))
        .map(async (entry) => {
          const directory = path.join(DISPATCH_ROOT, entry.name)
          const manifestPath = path.join(directory, 'manifest.json')
          const stats = await fs.stat(manifestPath).catch(() => null)
          return stats ? { directory, manifestPath, mtimeMs: stats.mtimeMs } : null
        }),
    ).then((rows) => rows.filter((row): row is { directory: string; manifestPath: string; mtimeMs: number } => Boolean(row)))
  } catch {
    return null
  }
  entries.sort((left, right) => right.mtimeMs - left.mtimeMs)
  for (const entry of entries) {
    const pack = await readManifest(entry.manifestPath)
    if (pack) return pack
  }
  return null
}

export async function buildMarketDemandCollectorDispatchPackZip(
  pack: MarketDemandCollectorDispatchPack,
): Promise<{ fileName: string; buffer: Buffer }> {
  const files: Array<{ relativePath: string; buffer: Buffer; mtime: Date }> = []
  const root = path.resolve(pack.outputDir)
  const seen = new Set<string>()

  for (const file of pack.files) {
    const absolutePath = path.resolve(file.path)
    if (!isPathInside(absolutePath, root)) continue
    const stats = await fs.stat(absolutePath).catch(() => null)
    if (!stats?.isFile()) continue
    const relativePath = path.relative(root, absolutePath).replace(/\\/g, '/')
    if (!relativePath || seen.has(relativePath)) continue
    seen.add(relativePath)
    files.push({
      relativePath,
      buffer: await fs.readFile(absolutePath),
      mtime: stats.mtime,
    })
  }

  return {
    fileName: `${path.basename(pack.outputDir)}.zip`,
    buffer: makeZipBuffer(files),
  }
}

function renderRootReadme(seedPack: MarketDemandCollectorSeedPack, runLedger: MarketDemandCollectorRunLedger): string {
  return [
    '# 客户需求报告采集派发包',
    '',
    `生成时间：${new Date().toISOString()}`,
    `完成状态：${seedPack.completionStatus}`,
    `平台：${seedPack.platforms.map((platform) => platform.label).join(' / ')}`,
    `种子任务：${seedPack.totals.seeds}`,
    `目标评论/回复：${seedPack.totals.targetCommentRows}/${seedPack.totals.targetReplyRows}`,
    `当前采集进度：queued ${runLedger.summary.queued} / stalled ${runLedger.summary.stalled} / partial ${runLedger.summary.partial} / completed ${runLedger.summary.completed}`,
    '',
    '## 文件说明',
    '',
    '- `00-all-octopus-seeds.csv`：八爪鱼批量导入 URL 种子，入口列为 seedUrl。',
    '- `00-all-mediacrawler-seeds.csv/json`：MediaCrawler 本地授权评估线路的种子清单，包含 keyword、seedUrl、recommendedOutputFileName 和 dropFilePath。',
    '- `00-all-run-ledger.csv`：采集进度/断点台账，卡住时回填 currentPage、resumeFromPage、lastCursor。',
    '- `00-all-return-template.csv`：评论/回复回传总模板，导出结果可按 dropFilePath 拆分投递。',
    '- 各平台子目录：平台采集员只需要处理自己目录下的 CSV、README 和 returns 目录；也可以把多个真实导出文件打成 ZIP 回传。',
    '',
    '## 操作顺序',
    '',
    '1. 打开对应平台目录，先看 README。',
    '2. 将 `octopus-seeds.csv` 导入八爪鱼，或将 `mediacrawler-keywords.txt` / `mediacrawler-seeds.csv` 交给 MediaCrawler 本地授权评估线路。',
    '3. 采集评论及回复，遇卡住先回填 `run-ledger.csv`，下次从 resumeFromPage 或 lastCursor 恢复。',
    '4. 导出真实评论/回复后，优先保留 articleUrl、author、content、replyTo、publishedAt；文件可为 CSV/TSV/XLSX/JSON/JSONL/NDJSON，MediaCrawler 嵌套 JSON 评论数组也会尝试识别，多个文件可打成 ZIP。',
    '5. 本地命令可先预检整目录：`npx tsx scripts/import-market-demand-collector-dispatch-return-folder.ts --folder <采集员导出目录>`；确认匹配后加 `--write` 写入 returns。',
    '6. 回到驾驶舱点击“上传回传”预检，或点击“上传并扫描”自动投递到 dropFilePath，或点击“上传入库报告”完成 ready 文件入库并生成报告。',
    '7. 文件名使用 recommendedOutputFileName 最稳；如果文件名不一致，系统会尝试按 seedId、内容链接、内容标题唯一匹配。',
    '',
    '## 可选采集线路',
    '',
    '- 八爪鱼：适合把 `00-all-octopus-seeds.csv` 或平台 `octopus-seeds.csv` 作为 URL 触点批量派发。',
    '- MediaCrawler：可作为微博、小红书、抖音、快手等平台的本地授权评估线路；上游项目声明偏学习/非商业，商业生产前必须完成许可和合规审查。',
    '- 官方后台/API/授权数据商/人工整理：生产证据优先级高于未验证开源工具。',
    '- 不论使用哪条线路，最终只接收 CSV/TSV/XLSX/JSON/JSONL/NDJSON 中可追溯的真实评论和回复；嵌套 JSON 必须能解析出真实评论数组。',
    '',
    '## 红线',
    '',
    '- 不绕过登录、验证码、签名、风控、设备校验、频率限制、访问控制或付费权限。',
    '- 不把榜单标题、搜索结果、AI 示例、登录页、错误页或工具日志当作评论。',
    '- 每条数据必须尽量保留 articleUrl、author、content、replyTo、publishedAt。',
    '',
  ].join('\n')
}

function makeZipBuffer(files: Array<{ relativePath: string; buffer: Buffer; mtime: Date }>): Buffer {
  const chunks: Buffer[] = []
  const centralDirectory: Buffer[] = []
  let offset = 0

  for (const file of files) {
    const fileName = Buffer.from(file.relativePath, 'utf8')
    const crc = crc32(file.buffer)
    const { dosTime, dosDate } = dateToDos(file.mtime)
    const localHeader = Buffer.alloc(30)
    localHeader.writeUInt32LE(0x04034b50, 0)
    localHeader.writeUInt16LE(20, 4)
    localHeader.writeUInt16LE(0x0800, 6)
    localHeader.writeUInt16LE(0, 8)
    localHeader.writeUInt16LE(dosTime, 10)
    localHeader.writeUInt16LE(dosDate, 12)
    localHeader.writeUInt32LE(crc, 14)
    localHeader.writeUInt32LE(file.buffer.byteLength, 18)
    localHeader.writeUInt32LE(file.buffer.byteLength, 22)
    localHeader.writeUInt16LE(fileName.byteLength, 26)
    localHeader.writeUInt16LE(0, 28)

    chunks.push(localHeader, fileName, file.buffer)

    const centralHeader = Buffer.alloc(46)
    centralHeader.writeUInt32LE(0x02014b50, 0)
    centralHeader.writeUInt16LE(20, 4)
    centralHeader.writeUInt16LE(20, 6)
    centralHeader.writeUInt16LE(0x0800, 8)
    centralHeader.writeUInt16LE(0, 10)
    centralHeader.writeUInt16LE(dosTime, 12)
    centralHeader.writeUInt16LE(dosDate, 14)
    centralHeader.writeUInt32LE(crc, 16)
    centralHeader.writeUInt32LE(file.buffer.byteLength, 20)
    centralHeader.writeUInt32LE(file.buffer.byteLength, 24)
    centralHeader.writeUInt16LE(fileName.byteLength, 28)
    centralHeader.writeUInt16LE(0, 30)
    centralHeader.writeUInt16LE(0, 32)
    centralHeader.writeUInt16LE(0, 34)
    centralHeader.writeUInt16LE(0, 36)
    centralHeader.writeUInt32LE(0, 38)
    centralHeader.writeUInt32LE(offset, 42)
    centralDirectory.push(centralHeader, fileName)

    offset += localHeader.byteLength + fileName.byteLength + file.buffer.byteLength
  }

  const centralDirectorySize = centralDirectory.reduce((sum, chunk) => sum + chunk.byteLength, 0)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(0, 4)
  end.writeUInt16LE(0, 6)
  end.writeUInt16LE(files.length, 8)
  end.writeUInt16LE(files.length, 10)
  end.writeUInt32LE(centralDirectorySize, 12)
  end.writeUInt32LE(offset, 16)
  end.writeUInt16LE(0, 20)

  return Buffer.concat([...chunks, ...centralDirectory, end])
}

function dateToDos(date: Date): { dosTime: number; dosDate: number } {
  const year = Math.max(1980, date.getFullYear())
  const dosTime = (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2)
  const dosDate = ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate()
  return { dosTime, dosDate }
}

function crc32(buffer: Buffer): number {
  let crc = 0xffffffff
  for (const byte of buffer) {
    crc = CRC32_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8)
  }
  return (crc ^ 0xffffffff) >>> 0
}

const CRC32_TABLE = Array.from({ length: 256 }, (_, index) => {
  let value = index
  for (let bit = 0; bit < 8; bit += 1) {
    value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1
  }
  return value >>> 0
})

function isPathInside(child: string, parent: string): boolean {
  const relative = path.relative(parent, child)
  return Boolean(relative) && !relative.startsWith('..') && !path.isAbsolute(relative)
}

function renderPlatformReadme(
  label: string,
  seedPack: MarketDemandCollectorSeedPack,
  runLedger: MarketDemandCollectorRunLedger,
): string {
  const platform = seedPack.platforms[0]
  return [
    `# ${label}采集派发包`,
    '',
    `种子任务：${platform?.taskCount ?? 0}`,
    `目标评论/回复：${platform?.targetCommentRows ?? 0}/${platform?.targetReplyRows ?? 0}`,
    `当前完成：${runLedger.summary.completed}/${runLedger.summary.seeds}`,
    '',
    '## 本目录文件',
    '',
    '- `octopus-seeds.csv`：导入八爪鱼，入口列 seedUrl。',
    '- `mediacrawler-keywords.txt`：MediaCrawler 关键词文件，每行一个 keyword；仅用于授权可见内容的小样本评估。',
    '- `mediacrawler-seeds.csv`：MediaCrawler 种子清单，保留 seedUrl、推荐输出文件名和投递路径。',
    '- `seeds.csv`：完整采集要求、推荐输出文件名、投递路径、验收检查。',
    '- `run-ledger.csv`：采集进度和断点回填文件。',
    '- `return-template.csv`：评论/回复回传字段模板。',
    '- `returns/`：可把真实导出的评论/回复文件按 recommendedOutputFileName 放到这里；也可以直接在驾驶舱上传文件或 ZIP 包。',
    '',
    '## 交付要求',
    '',
    '1. 每个 seedId 单独采集，推荐输出文件名使用 recommendedOutputFileName。',
    '2. 只采集当前账号合法可见的评论区。',
    '3. 卡住时记录 currentPage、resumeFromPage、lastCursor 和 notes。',
    '4. 导出 CSV/TSV/XLSX/JSON/JSONL/NDJSON；MediaCrawler 原生 JSON 如含 comments/comment_list/items/records/rows 等评论数组也可预检；多个文件可压缩成 ZIP，压缩包内无关文件会被跳过并显示原因。',
    '5. 整个导出文件夹可先跑：`npx tsx scripts/import-market-demand-collector-dispatch-return-folder.ts --folder <目录>`；确认匹配后加 `--write` 写入 returns。',
    '6. 回到驾驶舱可选“上传回传”“上传并扫描”“上传入库报告”；系统只会入库通过 ready 质检的真实评论/回复。',
    '7. 如果文件名不一致，系统会尝试按 seedId、内容链接、内容标题唯一匹配。',
    '',
    '## 工具线路提示',
    '',
    '- 首选八爪鱼、官方后台/API、授权数据商或人工整理形成可追溯导出。',
    '- MediaCrawler 可用于本地授权评估；如进入商业生产，先完成许可、账号授权、频控和审计确认。',
    '- 所有工具导出都必须通过驾驶舱质检，登录页、验证码页、错误页、工具日志和占位内容不会入库。',
    '',
  ].join('\n')
}

function renderReturnsReadme(label: string, seeds: MarketDemandCollectorSeedTask[]): string {
  return [
    `# ${label}回传目录`,
    '',
    '把授权采集得到的真实评论/回复文件放到本目录，或在驾驶舱直接上传文件/ZIP 回传包。',
    '',
    '## 命名与格式',
    '',
    '- 推荐文件名与 seeds.csv 中的 recommendedOutputFileName 完全一致。',
    '- 文件名不一致时，系统会尝试按 seedId、内容链接、内容标题唯一匹配。',
    '- 支持 CSV、TSV、XLSX、JSON、JSONL、NDJSON；JSON 可为扁平数组或包含 comments/comment_list/items/records/rows 的嵌套对象；多个文件可打成 ZIP。',
    '- 旧版 XLS 请另存为 XLSX 或 CSV。',
    '',
    '## 本平台期望文件',
    '',
    ...seeds.map((seed) => `- ${seed.recommendedOutputFileName}`),
    '',
    '## 投递方式',
    '',
    '1. 方式一：放入文件后回到驾驶舱，点击“扫描回传”。',
    '2. 方式二：直接在驾驶舱点击“上传回传”预检，或“上传并扫描”自动投递到 dropFilePath。',
    '3. 方式三：点击“上传入库报告”，系统会上传、扫描、导入 ready 文件并生成报告。',
    '4. 方式四：把采集员导出的整个文件夹交给本地脚本：`npx tsx scripts/import-market-demand-collector-dispatch-return-folder.ts --folder <目录>` 先 dry-run；确认后加 `--write`。',
    '5. 登录页、验证码页、模板示例、乱码、错误页会进入需复核，不会入库。',
    '',
  ].join('\n')
}

function filterSeedPack(seedPack: MarketDemandCollectorSeedPack, platform: MarketPlatform): MarketDemandCollectorSeedPack {
  const platforms = seedPack.platforms.filter((item) => item.platform === platform)
  return {
    ...seedPack,
    totals: {
      seeds: platforms.reduce((sum, item) => sum + item.tasks.length, 0),
      targetCommentRows: platforms.reduce((sum, item) => sum + item.targetCommentRows, 0),
      targetReplyRows: platforms.reduce((sum, item) => sum + item.targetReplyRows, 0),
    },
    platforms,
  }
}

function filterRunLedger(
  runLedger: MarketDemandCollectorRunLedger,
  platform: MarketPlatform,
): MarketDemandCollectorRunLedger {
  const platforms = runLedger.platforms.filter((item) => item.platform === platform)
  const tasks = platforms.flatMap((item) => item.tasks)
  return {
    ...runLedger,
    sourceSeedSummary: {
      seeds: tasks.length,
      targetCommentRows: tasks.reduce((sum, task) => sum + task.targetCommentRows, 0),
      targetReplyRows: tasks.reduce((sum, task) => sum + task.targetReplyRows, 0),
    },
    summary: {
      seeds: tasks.length,
      queued: tasks.filter((task) => task.status === 'queued').length,
      running: tasks.filter((task) => task.status === 'running').length,
      stalled: tasks.filter((task) => task.status === 'stalled').length,
      partial: tasks.filter((task) => task.status === 'partial').length,
      completed: tasks.filter((task) => task.status === 'completed').length,
      failed: tasks.filter((task) => task.status === 'failed').length,
      needsResume: tasks.filter((task) => task.needsResume).length,
      targetCommentRows: tasks.reduce((sum, task) => sum + task.targetCommentRows, 0),
      targetReplyRows: tasks.reduce((sum, task) => sum + task.targetReplyRows, 0),
      currentCommentRows: tasks.reduce((sum, task) => sum + task.currentCommentRows, 0),
      currentReplyRows: tasks.reduce((sum, task) => sum + task.currentReplyRows, 0),
    },
    platforms,
  }
}

function renderOctopusSeedsCsv(tasks: MarketDemandCollectorSeedTask[]): string {
  const headers = [
    'seedUrl',
    'seedId',
    'platform',
    'platformLabel',
    'taskName',
    'rankingSource',
    'rank',
    'heatScore',
    'octopusProjectName',
    'recommendedOutputFileName',
    'dropFilePath',
    'targetCommentRows',
    'targetReplyRows',
  ]
  const rows = tasks.map((task) => ({
    seedUrl: task.seedUrl,
    seedId: task.seedId,
    platform: task.platform,
    platformLabel: task.platformLabel,
    taskName: task.taskName,
    rankingSource: task.rankingSource,
    rank: task.rank,
    heatScore: task.heatScore,
    octopusProjectName: task.octopusProjectName,
    recommendedOutputFileName: task.recommendedOutputFileName,
    dropFilePath: task.dropFilePath,
    targetCommentRows: task.targetCommentRows,
    targetReplyRows: task.targetReplyRows,
  }))
  return `\uFEFF${[
    headers.join(','),
    ...rows.map((row) => headers.map((header) => csvCell(row[header as keyof typeof row])).join(',')),
  ].join('\n')}\n`
}

function renderMediaCrawlerSeedsCsv(tasks: MarketDemandCollectorSeedTask[]): string {
  const headers = [
    'platform',
    'seedId',
    'taskName',
    'rankingSource',
    'rank',
    'heatScore',
    'seedUrl',
    'keyword',
    'recommendedOutputFileName',
    'dropFilePath',
    'targetCommentRows',
    'targetReplyRows',
  ]
  const rows = tasks.map((task) => ({
    platform: task.platform,
    seedId: task.seedId,
    taskName: task.taskName,
    rankingSource: task.rankingSource,
    rank: task.rank,
    heatScore: task.heatScore,
    seedUrl: task.seedUrl,
    keyword: mediaCrawlerKeyword(task),
    recommendedOutputFileName: task.recommendedOutputFileName,
    dropFilePath: task.dropFilePath,
    targetCommentRows: task.targetCommentRows,
    targetReplyRows: task.targetReplyRows,
  }))
  return `\uFEFF${[
    headers.join(','),
    ...rows.map((row) => headers.map((header) => csvCell(row[header as keyof typeof row])).join(',')),
  ].join('\n')}\n`
}

function renderMediaCrawlerSeedsJson(tasks: MarketDemandCollectorSeedTask[]): string {
  return `${JSON.stringify({
    generatedAt: new Date().toISOString(),
    route: 'NanmiCoder/MediaCrawler authorized evaluation seeds',
    licenseNote:
      'Use only for local authorized evaluation unless separate compliant production authorization is confirmed.',
    seeds: tasks.map((task) => ({
      platform: task.platform,
      seedId: task.seedId,
      taskName: task.taskName,
      rankingSource: task.rankingSource,
      rank: task.rank,
      heatScore: task.heatScore,
      seedUrl: task.seedUrl,
      keyword: mediaCrawlerKeyword(task),
      recommendedOutputFileName: task.recommendedOutputFileName,
      dropFilePath: task.dropFilePath,
      targetCommentRows: task.targetCommentRows,
      targetReplyRows: task.targetReplyRows,
    })),
  }, null, 2)}\n`
}

function renderMediaCrawlerKeywords(tasks: MarketDemandCollectorSeedTask[]): string {
  const keywords = [...new Set(tasks.map(mediaCrawlerKeyword).filter(Boolean))]
  return `${keywords.join('\n')}${keywords.length ? '\n' : ''}`
}

function mediaCrawlerKeyword(task: MarketDemandCollectorSeedTask): string {
  const fromUrl = keywordFromSeedUrl(task.platform, task.seedUrl)
  if (fromUrl) return fromUrl
  return cleanKeyword(task.taskName)
}

function keywordFromSeedUrl(platform: MarketPlatform, rawUrl: string): string {
  try {
    const url = new URL(rawUrl)
    if (platform === 'weibo') return cleanKeyword(url.searchParams.get('q') ?? '')
    if (platform === 'xiaohongshu') return cleanKeyword(url.searchParams.get('keyword') ?? '')
    if (platform === 'kuaishou') return cleanKeyword(url.searchParams.get('searchKey') ?? '')
    if (platform === 'douyin') {
      const [, encoded] = url.pathname.match(/\/search\/([^/?#]+)/) ?? []
      return cleanKeyword(encoded ? decodeURIComponent(encoded) : '')
    }
  } catch {
    return ''
  }
  return ''
}

function cleanKeyword(value: string): string {
  return value
    .replace(/^#|#$/g, '')
    .replace(/^(微博|小红书|抖音|快手)(热搜|热榜|搜索)[:：\s-]*/i, '')
    .replace(/[｜|].*$/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function allSeedTasks(seedPack: MarketDemandCollectorSeedPack): MarketDemandCollectorSeedTask[] {
  return seedPack.platforms.flatMap((platform) => platform.tasks)
}

function matchDropboxTasks(tasks: MarketDemandDropboxTask[], seeds: MarketDemandCollectorSeedTask[]): MarketDemandDropboxTask[] {
  const paths = new Set(seeds.map((seed) => normalizePath(seed.dropFilePath)))
  const fileNames = new Set(seeds.map((seed) => seed.recommendedOutputFileName))
  return tasks.filter((task) => paths.has(normalizePath(task.dropFilePath)) || fileNames.has(task.recommendedFileName))
}

async function writeFile(
  directory: string,
  fileName: string,
  content: string,
): Promise<MarketDemandCollectorDispatchPackFile> {
  await fs.mkdir(directory, { recursive: true })
  const filePath = path.join(directory, fileName)
  await fs.writeFile(filePath, content, 'utf-8')
  const stats = await fs.stat(filePath)
  return { label: fileName, path: filePath, bytes: stats.size }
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

function normalizePath(value: string): string {
  return path.resolve(value).toLowerCase()
}

async function readManifest(manifestPath: string): Promise<MarketDemandCollectorDispatchPack | null> {
  try {
    const parsed = JSON.parse(await fs.readFile(manifestPath, 'utf-8')) as MarketDemandCollectorDispatchPack
    if (!parsed || !parsed.outputDir || !parsed.summary || !Array.isArray(parsed.platforms)) return null
    const parsedFiles = Array.isArray(parsed.files) ? parsed.files : []
    const manifestStats = await fs.stat(manifestPath).catch(() => null)
    const manifestFile = manifestStats?.isFile()
      ? [{ label: 'manifest.json', path: manifestPath, bytes: manifestStats.size }]
      : []
    const files = parsedFiles.some((file) => path.resolve(file.path) === path.resolve(manifestPath))
      ? parsedFiles
      : [...manifestFile, ...parsedFiles]
    return {
      generatedAt: parsed.generatedAt || new Date().toISOString(),
      objective: parsed.objective || '客户需求报告',
      completionStatus: parsed.completionStatus || 'unknown',
      outputDir: parsed.outputDir,
      summary: parsed.summary,
      files,
      platforms: parsed.platforms,
    }
  } catch {
    return null
  }
}

function csvCell(value: unknown): string {
  const text = String(value ?? '')
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}
