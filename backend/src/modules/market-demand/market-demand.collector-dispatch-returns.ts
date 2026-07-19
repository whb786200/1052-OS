import fs from 'node:fs/promises'
import path from 'node:path'
import unzipper from 'unzipper'
import {
  getLatestMarketDemandCollectorDispatchPack,
  type MarketDemandCollectorDispatchPack,
} from './market-demand.collector-dispatch-pack.js'
import {
  collectorContentWarnings,
  hasBlockingCollectorContentWarning,
  normalizeCollectorExport,
  parseCollectorExportRows,
  parseCollectorExportRowsAsync,
  renderNormalizedCollectorCsv,
} from './market-demand.normalize.js'
import type { MarketPlatform } from './market-demand.types.js'

export type MarketDemandCollectorDispatchReturnStatus =
  | 'missing'
  | 'ready'
  | 'staged'
  | 'already-present'
  | 'skipped-empty'
  | 'needs-review'

export type MarketDemandCollectorDispatchReturnItem = {
  platform: MarketPlatform
  platformLabel: string
  seedId: string
  taskName: string
  expectedFileName: string
  returnFilePath: string
  dropFilePath: string
  status: MarketDemandCollectorDispatchReturnStatus
  bytes: number
  rawRows: number
  normalizedRows: number
  skippedRows: number
  articleUrlRows: number
  authorRows: number
  publishedAtRows: number
  replyRows: number
  warnings: string[]
  message: string
}

export type MarketDemandCollectorDispatchReturnStageResult = {
  generatedAt: string
  overwrite: boolean
  dryRun: boolean
  dispatchPack: MarketDemandCollectorDispatchPack | null
  summary: {
    platforms: number
    expected: number
    found: number
    ready: number
    staged: number
    alreadyPresent: number
    missing: number
    skippedEmpty: number
    needsReview: number
  }
  items: MarketDemandCollectorDispatchReturnItem[]
}

export type MarketDemandCollectorDispatchReturnUploadFile = {
  originalname: string
  buffer: Buffer
  size: number
  sourceArchive?: string
}

export type MarketDemandCollectorDispatchReturnUploadMatchMethod =
  | 'file-name'
  | 'seed-id'
  | 'content-seed-id'
  | 'content-url'
  | 'content-title'

export type MarketDemandCollectorDispatchReturnUploadResult = {
  generatedAt: string
  overwrite: boolean
  dryRun: boolean
  dispatchPack: MarketDemandCollectorDispatchPack | null
  rawFiles: number
  expandedFileCount: number
  archiveCount: number
  acceptedCount: number
  skippedCount: number
  overwrittenCount: number
  writtenFiles: Array<{
    originalFileName: string
    sourceArchive?: string
    expectedFileName: string
    platform: MarketPlatform
    platformLabel: string
    seedId: string
    returnFilePath: string
    bytes: number
    overwritten: boolean
    matchMethod: MarketDemandCollectorDispatchReturnUploadMatchMethod
  }>
  skippedFiles: Array<{
    originalFileName: string
    sourceArchive?: string
    reason: string
  }>
  returns: MarketDemandCollectorDispatchReturnStageResult
}

type ExpectedReturn = {
  platform: MarketPlatform
  platformLabel: string
  seedId: string
  taskName: string
  seedUrl: string
  rankingSource: string
  rank: string
  heatScore: string
  expectedFileName: string
  returnFilePath: string
  dropFilePath: string
}

type ExpectedReturnMatch = {
  item: ExpectedReturn
  method: MarketDemandCollectorDispatchReturnUploadMatchMethod
}

type ExpectedReturnIndex = {
  byFileName: Map<string, ExpectedReturn>
  bySeedId: Map<string, ExpectedReturn>
  uniqueTaskNames: Map<string, ExpectedReturn>
  normalizedSeedUrls: Map<string, ExpectedReturn>
  seedUrlSignatures: Map<string, ExpectedReturn[]>
}

const ARCHIVE_EXTENSIONS = new Set(['.zip'])
const RETURN_FILE_EXTENSIONS = new Set(['.csv', '.tsv', '.xlsx', '.xls', '.json', '.jsonl', '.ndjson'])

export async function stageMarketDemandCollectorDispatchReturns(options: {
  overwrite?: boolean
  dryRun?: boolean
} = {}): Promise<MarketDemandCollectorDispatchReturnStageResult> {
  const dispatchPack = await getLatestMarketDemandCollectorDispatchPack()
  if (!dispatchPack) {
    return {
      generatedAt: new Date().toISOString(),
      overwrite: Boolean(options.overwrite),
      dryRun: Boolean(options.dryRun),
      dispatchPack,
      summary: {
        platforms: 0,
        expected: 0,
        found: 0,
        ready: 0,
        staged: 0,
        alreadyPresent: 0,
        missing: 0,
        skippedEmpty: 0,
        needsReview: 0,
      },
      items: [],
    }
  }

  const expected = (await Promise.all(dispatchPack.platforms.map((platform) => expectedReturns(platform)))).flat()
  const items = await Promise.all(
    expected.map((item) => stageReturn(item, Boolean(options.overwrite), Boolean(options.dryRun))),
  )
  return {
    generatedAt: new Date().toISOString(),
    overwrite: Boolean(options.overwrite),
    dryRun: Boolean(options.dryRun),
    dispatchPack,
    summary: {
      platforms: dispatchPack.platforms.length,
      expected: items.length,
      found: items.filter((item) => item.status !== 'missing').length,
      ready: items.filter((item) => item.status === 'ready').length,
      staged: items.filter((item) => item.status === 'staged').length,
      alreadyPresent: items.filter((item) => item.status === 'already-present').length,
      missing: items.filter((item) => item.status === 'missing').length,
      skippedEmpty: items.filter((item) => item.status === 'skipped-empty').length,
      needsReview: items.filter((item) => item.status === 'needs-review').length,
    },
    items,
  }
}

export async function uploadMarketDemandCollectorDispatchReturnFiles(
  files: MarketDemandCollectorDispatchReturnUploadFile[],
  options: { overwrite?: boolean; dryRun?: boolean } = {},
): Promise<MarketDemandCollectorDispatchReturnUploadResult> {
  const dispatchPack = await getLatestMarketDemandCollectorDispatchPack()
  const expanded = await expandReturnUploadFiles(files)
  const skippedFiles: MarketDemandCollectorDispatchReturnUploadResult['skippedFiles'] = [...expanded.skippedFiles]
  const writtenFiles: MarketDemandCollectorDispatchReturnUploadResult['writtenFiles'] = []
  const overwrite = Boolean(options.overwrite)
  const dryRun = Boolean(options.dryRun)

  if (!dispatchPack) {
    return {
      generatedAt: new Date().toISOString(),
      overwrite,
      dryRun,
      dispatchPack,
      rawFiles: files.length,
      expandedFileCount: expanded.files.length,
      archiveCount: expanded.archiveCount,
      acceptedCount: 0,
      skippedCount: skippedFiles.length + expanded.files.length,
      overwrittenCount: 0,
      writtenFiles,
      skippedFiles: [
        ...skippedFiles,
        ...expanded.files.map((file) => ({
        originalFileName: file.originalname,
        sourceArchive: file.sourceArchive,
        reason: '尚未生成采集派发包，无法匹配 returns 目录。',
        })),
      ],
      returns: await stageMarketDemandCollectorDispatchReturns({ dryRun: true }),
    }
  }

  const expected = (await Promise.all(dispatchPack.platforms.map((platform) => expectedReturns(platform)))).flat()
  const index = buildExpectedReturnIndex(expected)

  for (const file of expanded.files) {
    const match = await matchExpectedReturn(file, index)
    if (!match) {
      skippedFiles.push({
        originalFileName: file.originalname,
        sourceArchive: file.sourceArchive,
        reason: '文件名和内容均未唯一匹配派发包种子。',
      })
      continue
    }
    const expectedReturn = match.item
    let returnBuffer: Buffer
    try {
      returnBuffer = await normalizeReturnUploadBuffer(expectedReturn, file)
    } catch (error) {
      skippedFiles.push({
        originalFileName: file.originalname,
        sourceArchive: file.sourceArchive,
        reason: `已匹配 ${expectedReturn.seedId || expectedReturn.expectedFileName}，但文件解析/规范化失败：${errorMessage(error)}`,
      })
      continue
    }
    const existing = await fs.stat(expectedReturn.returnFilePath).catch(() => null)
    if (existing?.isFile() && !overwrite) {
      skippedFiles.push({
        originalFileName: file.originalname,
        sourceArchive: file.sourceArchive,
        reason: 'returns 目录已存在同名文件；未开启覆盖。',
      })
      continue
    }
    if (!dryRun) {
      await fs.mkdir(path.dirname(expectedReturn.returnFilePath), { recursive: true })
      await fs.writeFile(expectedReturn.returnFilePath, returnBuffer)
    }
    writtenFiles.push({
      originalFileName: file.originalname,
      sourceArchive: file.sourceArchive,
      expectedFileName: expectedReturn.expectedFileName,
      platform: expectedReturn.platform,
      platformLabel: expectedReturn.platformLabel,
      seedId: expectedReturn.seedId,
      returnFilePath: expectedReturn.returnFilePath,
      bytes: returnBuffer.byteLength,
      overwritten: Boolean(existing?.isFile()),
      matchMethod: match.method,
    })
  }

  return {
    generatedAt: new Date().toISOString(),
    overwrite,
    dryRun,
    dispatchPack,
    rawFiles: files.length,
    expandedFileCount: expanded.files.length,
    archiveCount: expanded.archiveCount,
    acceptedCount: writtenFiles.length,
    skippedCount: skippedFiles.length,
    overwrittenCount: writtenFiles.filter((file) => file.overwritten).length,
    writtenFiles,
    skippedFiles,
    returns: await stageMarketDemandCollectorDispatchReturns({ dryRun: true }),
  }
}

async function expandReturnUploadFiles(files: MarketDemandCollectorDispatchReturnUploadFile[]): Promise<{
  files: MarketDemandCollectorDispatchReturnUploadFile[]
  skippedFiles: MarketDemandCollectorDispatchReturnUploadResult['skippedFiles']
  archiveCount: number
}> {
  const expandedFiles: MarketDemandCollectorDispatchReturnUploadFile[] = []
  const skippedFiles: MarketDemandCollectorDispatchReturnUploadResult['skippedFiles'] = []
  let archiveCount = 0

  for (const file of files) {
    const ext = path.extname(file.originalname).toLowerCase()
    if (!ARCHIVE_EXTENSIONS.has(ext)) {
      expandedFiles.push(file)
      continue
    }

    archiveCount += 1
    let acceptedEntries = 0
    try {
      const directory = await unzipper.Open.buffer(file.buffer)
      for (const entry of directory.files) {
        const entryPath = normalizeArchivePath(entry.path)
        const entryExt = path.extname(entryPath).toLowerCase()
        if (!entryPath || shouldSkipArchiveEntry(entryPath, entryExt)) continue
        if (!RETURN_FILE_EXTENSIONS.has(entryExt)) {
          skippedFiles.push({
            originalFileName: entryPath,
            sourceArchive: file.originalname,
            reason: '压缩包内文件类型不是支持的回传表格/JSON，已跳过。',
          })
          continue
        }
        try {
          const buffer = await entry.buffer()
          expandedFiles.push({
            originalname: `${file.originalname}/${entryPath}`,
            buffer,
            size: buffer.byteLength,
            sourceArchive: file.originalname,
          })
          acceptedEntries += 1
        } catch (error) {
          skippedFiles.push({
            originalFileName: entryPath,
            sourceArchive: file.originalname,
            reason: `压缩包内文件读取失败：${errorMessage(error)}`,
          })
        }
      }
    } catch (error) {
      skippedFiles.push({
        originalFileName: file.originalname,
        reason: `压缩包解析失败：${errorMessage(error)}`,
      })
      continue
    }

    if (acceptedEntries === 0) {
      skippedFiles.push({
        originalFileName: file.originalname,
        reason: '压缩包中没有可处理的 CSV/TSV/XLSX/JSON 回传文件。',
      })
    }
  }

  return { files: expandedFiles, skippedFiles, archiveCount }
}

async function expectedReturns(
  platform: MarketDemandCollectorDispatchPack['platforms'][number],
): Promise<ExpectedReturn[]> {
  const seedsFile = path.join(platform.directory, 'seeds.csv')
  const returnsDir = path.join(platform.directory, 'returns')
  await fs.mkdir(returnsDir, { recursive: true })
  const rows = parseCollectorExportRows('seeds.csv', await fs.readFile(seedsFile))
  return rows
    .map((row) => {
      const expectedFileName = value(row, [
        'recommendedOutputFileName',
        'recommendedFileName',
        '推荐输出文件',
        '推荐文件名',
      ])
      const dropFilePath = value(row, ['dropFilePath', '投递路径'])
      if (!expectedFileName || !dropFilePath) return null
      return {
        platform: platform.platform,
        platformLabel: platform.label,
        seedId: value(row, ['seedId', 'seed_id', '种子ID']),
        taskName: value(row, ['taskName', '任务', '标题']),
        seedUrl: value(row, ['seedUrl', 'seed_url', 'url', 'link', '采集链接']),
        rankingSource: value(row, ['rankingSource', '榜单来源']),
        rank: value(row, ['rank', '排名']),
        heatScore: value(row, ['heatScore', '热度']),
        expectedFileName,
        returnFilePath: path.join(returnsDir, path.basename(expectedFileName)),
        dropFilePath: path.resolve(dropFilePath),
      }
    })
    .filter((item): item is ExpectedReturn => Boolean(item))
}

async function normalizeReturnUploadBuffer(
  expected: ExpectedReturn,
  file: MarketDemandCollectorDispatchReturnUploadFile,
): Promise<Buffer> {
  const normalized = await normalizeCollectorExport(file.originalname, file.buffer, {
    platform: expected.platform,
    sourceName: expected.taskName,
    sourceUrl: expected.seedUrl,
    rankingSource: expected.rankingSource,
    rank: expected.rank,
    heatScore: expected.heatScore,
  })
  const warnings = collectorContentWarnings(normalized.rows)
  const articleUrlRows = normalized.rows.filter((row) => row.articleUrl).length
  if (normalized.normalizedRows <= 0) {
    throw new Error('回传文件没有可用评论/回复正文，未写入 returns。')
  }
  if (articleUrlRows <= 0) {
    throw new Error('回传文件缺少可追溯原文链接，未写入 returns。')
  }
  if (hasBlockingCollectorContentWarning(warnings)) {
    throw new Error('回传文件疑似模板、登录/验证码/错误页或采集失败内容，未写入 returns。')
  }
  return Buffer.from(renderNormalizedCollectorCsv(normalized.rows), 'utf8')
}

async function stageReturn(
  expected: ExpectedReturn,
  overwrite: boolean,
  dryRun: boolean,
): Promise<MarketDemandCollectorDispatchReturnItem> {
  const sourceStats = await fs.stat(expected.returnFilePath).catch(() => null)
  if (!sourceStats || !sourceStats.isFile()) {
    return {
      ...expected,
      status: 'missing',
      bytes: 0,
      rawRows: 0,
      normalizedRows: 0,
      skippedRows: 0,
      articleUrlRows: 0,
      authorRows: 0,
      publishedAtRows: 0,
      replyRows: 0,
      warnings: [],
      message: 'returns 目录未发现推荐文件名对应的回传文件。',
    }
  }
  if (sourceStats.size <= 0) {
    return {
      ...expected,
      status: 'skipped-empty',
      bytes: 0,
      rawRows: 0,
      normalizedRows: 0,
      skippedRows: 0,
      articleUrlRows: 0,
      authorRows: 0,
      publishedAtRows: 0,
      replyRows: 0,
      warnings: ['blocking: empty return file'],
      message: '回传文件为空，未投递。',
    }
  }
  const quality = await precheckReturnFile(expected, sourceStats.size)
  if (quality.status === 'needs-review') return quality
  const targetStats = await fs.stat(expected.dropFilePath).catch(() => null)
  if (targetStats?.isFile() && !overwrite) {
    return {
      ...expected,
      status: 'already-present',
      bytes: sourceStats.size,
      rawRows: quality.rawRows,
      normalizedRows: quality.normalizedRows,
      skippedRows: quality.skippedRows,
      articleUrlRows: quality.articleUrlRows,
      authorRows: quality.authorRows,
      publishedAtRows: quality.publishedAtRows,
      replyRows: quality.replyRows,
      warnings: quality.warnings,
      message: '正式投递路径已存在文件；未开启覆盖，已跳过。',
    }
  }
  if (dryRun) {
    return {
      ...expected,
      status: 'ready',
      bytes: sourceStats.size,
      rawRows: quality.rawRows,
      normalizedRows: quality.normalizedRows,
      skippedRows: quality.skippedRows,
      articleUrlRows: quality.articleUrlRows,
      authorRows: quality.authorRows,
      publishedAtRows: quality.publishedAtRows,
      replyRows: quality.replyRows,
      warnings: quality.warnings,
      message: '回传文件通过质量预检；正式扫描可投递。',
    }
  }
  await fs.mkdir(path.dirname(expected.dropFilePath), { recursive: true })
  await fs.copyFile(expected.returnFilePath, expected.dropFilePath)
  return {
    ...expected,
    status: 'staged',
    bytes: sourceStats.size,
    rawRows: quality.rawRows,
    normalizedRows: quality.normalizedRows,
    skippedRows: quality.skippedRows,
    articleUrlRows: quality.articleUrlRows,
    authorRows: quality.authorRows,
    publishedAtRows: quality.publishedAtRows,
    replyRows: quality.replyRows,
    warnings: quality.warnings,
    message: '已复制到正式投递路径，等待投递箱预检。',
  }
}

async function precheckReturnFile(
  expected: ExpectedReturn,
  bytes: number,
): Promise<
  | (Pick<
      MarketDemandCollectorDispatchReturnItem,
      | 'bytes'
      | 'rawRows'
      | 'normalizedRows'
      | 'skippedRows'
      | 'articleUrlRows'
      | 'authorRows'
      | 'publishedAtRows'
      | 'replyRows'
      | 'warnings'
    > & { status: 'ready' })
  | MarketDemandCollectorDispatchReturnItem
> {
  try {
    const buffer = await fs.readFile(expected.returnFilePath)
    const normalized = await normalizeCollectorExport(expected.expectedFileName, buffer, {
      platform: expected.platform,
      sourceName: expected.taskName,
      sourceUrl: expected.seedUrl,
      rankingSource: expected.rankingSource,
      rank: expected.rank,
      heatScore: expected.heatScore,
    })
    const warnings = collectorContentWarnings(normalized.rows)
    const articleUrlRows = normalized.rows.filter((row) => row.articleUrl).length
    const authorRows = normalized.rows.filter((row) => row.author).length
    const publishedAtRows = normalized.rows.filter((row) => row.publishedAt).length
    const replyRows = normalized.rows.filter((row) => row.replyTo).length
    const quality = {
      bytes,
      rawRows: normalized.rawRows,
      normalizedRows: normalized.normalizedRows,
      skippedRows: normalized.skippedRows,
      articleUrlRows,
      authorRows,
      publishedAtRows,
      replyRows,
      warnings,
    }
    if (normalized.normalizedRows <= 0) {
      return reviewItem(expected, quality, '回传文件没有可用评论/回复正文，未投递。')
    }
    if (articleUrlRows <= 0) {
      return reviewItem(expected, quality, '回传文件缺少可追溯原文链接，未投递。')
    }
    if (hasBlockingCollectorContentWarning(warnings)) {
      return reviewItem(expected, quality, '回传文件疑似模板、登录/验证码/错误页或采集失败内容，未投递。')
    }
    return { status: 'ready', ...quality }
  } catch (error) {
    return {
      ...expected,
      status: 'needs-review',
      bytes,
      rawRows: 0,
      normalizedRows: 0,
      skippedRows: 0,
      articleUrlRows: 0,
      authorRows: 0,
      publishedAtRows: 0,
      replyRows: 0,
      warnings: [`blocking: ${error instanceof Error ? error.message : String(error)}`],
      message: '回传文件解析失败，未投递。',
    }
  }
}

function reviewItem(
  expected: ExpectedReturn,
  quality: Pick<
    MarketDemandCollectorDispatchReturnItem,
    | 'bytes'
    | 'rawRows'
    | 'normalizedRows'
    | 'skippedRows'
    | 'articleUrlRows'
    | 'authorRows'
    | 'publishedAtRows'
    | 'replyRows'
    | 'warnings'
  >,
  message: string,
): MarketDemandCollectorDispatchReturnItem {
  return {
    ...expected,
    ...quality,
    status: 'needs-review',
    message,
  }
}

function value(row: Record<string, string>, aliases: string[]): string {
  const entries = Object.entries(row).map(([key, item]) => ({
    key: normalizeFieldKey(key),
    value: typeof item === 'string' ? item.trim() : '',
  }))
  const normalized = new Map(entries.map((entry) => [entry.key, entry.value]))
  for (const alias of aliases) {
    const item = normalized.get(normalizeFieldKey(alias))
    if (item) return item
  }
  return ''
}

function normalizeFieldKey(value: string): string {
  return value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')
}

function normalizeFileName(value: string): string {
  return path.basename(value).trim().toLowerCase()
}

function normalizeArchivePath(value: string): string {
  return value.replace(/\\/g, '/').replace(/^\/+/, '').trim()
}

function shouldSkipArchiveEntry(entryPath: string, entryExt: string): boolean {
  if (!entryExt) return true
  const parts = entryPath.split('/').filter(Boolean)
  const name = parts.at(-1) ?? ''
  if (!name) return true
  if (parts.some((part) => part === '__MACOSX')) return true
  if (name.startsWith('.') || name.startsWith('~$')) return true
  return false
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function buildExpectedReturnIndex(expected: ExpectedReturn[]): ExpectedReturnIndex {
  const byFileName = new Map(expected.map((item) => [normalizeFileName(item.expectedFileName), item]))
  const bySeedId = new Map<string, ExpectedReturn>()
  const taskNameBuckets = new Map<string, ExpectedReturn[]>()
  const normalizedSeedUrls = new Map<string, ExpectedReturn>()
  const seedUrlSignatures = new Map<string, ExpectedReturn[]>()

  for (const item of expected) {
    const seedId = normalizeToken(item.seedId)
    if (seedId) bySeedId.set(seedId, item)

    const taskName = normalizeToken(item.taskName)
    if (taskName) {
      const bucket = taskNameBuckets.get(taskName) ?? []
      bucket.push(item)
      taskNameBuckets.set(taskName, bucket)
    }

    const normalizedSeedUrl = normalizeUrlForMatch(item.seedUrl)
    if (normalizedSeedUrl) normalizedSeedUrls.set(normalizedSeedUrl, item)
    for (const signature of urlSignatures(item.seedUrl)) {
      const bucket = seedUrlSignatures.get(signature) ?? []
      bucket.push(item)
      seedUrlSignatures.set(signature, bucket)
    }
  }

  const uniqueTaskNames = new Map<string, ExpectedReturn>()
  for (const [key, bucket] of taskNameBuckets.entries()) {
    if (bucket.length === 1) uniqueTaskNames.set(key, bucket[0])
  }

  return {
    byFileName,
    bySeedId,
    uniqueTaskNames,
    normalizedSeedUrls,
    seedUrlSignatures,
  }
}

async function matchExpectedReturn(
  file: MarketDemandCollectorDispatchReturnUploadFile,
  index: ExpectedReturnIndex,
): Promise<ExpectedReturnMatch | null> {
  const fileName = normalizeFileName(file.originalname)
  const byFileName = index.byFileName.get(fileName)
  if (byFileName) return { item: byFileName, method: 'file-name' }

  const fileNameToken = normalizeToken(file.originalname)
  for (const [seedId, item] of index.bySeedId.entries()) {
    if (seedId && fileNameToken.includes(seedId)) return { item, method: 'seed-id' }
  }

  let rows: Record<string, string>[] = []
  try {
    rows = await parseCollectorExportRowsAsync(file.originalname, file.buffer)
  } catch {
    return null
  }

  const scores = new Map<ExpectedReturn, { score: number; method: MarketDemandCollectorDispatchReturnUploadMatchMethod }>()
  const addScore = (
    item: ExpectedReturn,
    score: number,
    method: MarketDemandCollectorDispatchReturnUploadMatchMethod,
  ) => {
    const current = scores.get(item)
    if (!current || score > current.score) scores.set(item, { score, method })
  }

  for (const row of rows.slice(0, 50)) {
    const rowSeedId = normalizeToken(value(row, ['seedId', 'seed_id', 'sourceId', 'source_id', '种子ID', '任务ID']))
    const seedIdMatch = rowSeedId ? index.bySeedId.get(rowSeedId) : undefined
    if (seedIdMatch) addScore(seedIdMatch, 100, 'content-seed-id')

    const rowUrl = value(row, [
      'seedUrl',
      'sourceUrl',
      'articleUrl',
      'article_url',
      'url',
      'link',
      '采集链接',
      '原文链接',
      '文章链接',
      '笔记链接',
      '视频链接',
      '微博链接',
    ])
    const normalizedRowUrl = normalizeUrlForMatch(rowUrl)
    const urlMatch = normalizedRowUrl ? index.normalizedSeedUrls.get(normalizedRowUrl) : undefined
    if (urlMatch) addScore(urlMatch, 80, 'content-url')
    for (const signature of urlSignatures(rowUrl)) {
      const bucket = index.seedUrlSignatures.get(signature) ?? []
      if (bucket.length === 1) addScore(bucket[0], 60, 'content-url')
    }
    for (const signature of rowPlatformIdSignatures(row)) {
      const bucket = index.seedUrlSignatures.get(signature) ?? []
      if (bucket.length === 1) addScore(bucket[0], 60, 'content-url')
    }

    const rowTitle = normalizeToken(value(row, [
      'taskName',
      'sourceName',
      'articleTitle',
      'title',
      'keyword',
      'topic',
      '话题',
      '标题',
      '文章标题',
      '笔记标题',
      '视频标题',
    ]))
    const titleMatch = rowTitle ? index.uniqueTaskNames.get(rowTitle) : undefined
    if (titleMatch) addScore(titleMatch, 40, 'content-title')
    if (rowTitle) {
      for (const [taskName, item] of index.uniqueTaskNames.entries()) {
        if (taskName.length >= 4 && rowTitle.includes(taskName)) addScore(item, 20, 'content-title')
      }
    }
  }

  const ranked = [...scores.entries()].sort((a, b) => b[1].score - a[1].score)
  if (ranked.length === 0) return null
  if (ranked[1] && ranked[1][1].score === ranked[0][1].score) return null
  return { item: ranked[0][0], method: ranked[0][1].method }
}

function normalizeToken(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9\p{L}\p{N}]+/gu, '')
}

function normalizeUrlForMatch(value: string): string {
  const trimmed = value.trim()
  if (!trimmed) return ''
  try {
    const parsed = new URL(trimmed)
    parsed.hash = ''
    parsed.hostname = parsed.hostname.toLowerCase()
    parsed.searchParams.sort()
    return parsed.toString().replace(/\/$/, '')
  } catch {
    return trimmed.replace(/\s+/g, '').replace(/\/$/, '')
  }
}

function urlSignatures(value: string): string[] {
  const trimmed = value.trim()
  if (!trimmed) return []
  try {
    const parsed = new URL(trimmed)
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '')
    const signatures = new Set<string>()
    const pathParts = parsed.pathname.split('/').filter(Boolean)
    const lastPathPart = pathParts.at(-1)
    if (host.includes('xiaohongshu.com')) {
      const exploreIndex = pathParts.findIndex((part) => part === 'explore')
      const noteId = exploreIndex >= 0 ? pathParts[exploreIndex + 1] : lastPathPart
      if (noteId) signatures.add(`xiaohongshu:${noteId.toLowerCase()}`)
    }
    if (host.includes('weibo.com') && lastPathPart) signatures.add(`weibo:${lastPathPart.toLowerCase()}`)
    if (host.includes('s.weibo.com')) {
      const query = parsed.searchParams.get('q')
      if (query) signatures.add(`weibo-search:${normalizeToken(query)}`)
    }
    if (host.includes('douyin.com') && lastPathPart) signatures.add(`douyin:${lastPathPart.toLowerCase()}`)
    if (host.includes('kuaishou.com') && lastPathPart) signatures.add(`kuaishou:${lastPathPart.toLowerCase()}`)
    return [...signatures]
  } catch {
    return []
  }
}

function rowPlatformIdSignatures(row: Record<string, string>): string[] {
  const platform = normalizeToken(value(row, ['platform', '平台']))
  const signatures = new Set<string>()
  const add = (signaturePlatform: string, id: string) => {
    const token = id.trim().toLowerCase()
    if (!token) return
    if (!platform || platform.includes(signaturePlatform)) signatures.add(`${signaturePlatform}:${token}`)
  }
  const noteId = value(row, ['noteId', 'note_id'])
  add('xiaohongshu', noteId)
  add('weibo', value(row, ['mid', 'mblogid', 'mblogId', 'weiboId', 'weibo_id']) || noteId)
  add('douyin', value(row, ['awemeId', 'aweme_id', 'awemeIdStr', 'aweme_id_str']))
  const videoId = value(row, ['videoId', 'video_id'])
  add('douyin', videoId)
  add('kuaishou', value(row, ['photoId', 'photo_id']) || videoId)
  return [...signatures]
}
