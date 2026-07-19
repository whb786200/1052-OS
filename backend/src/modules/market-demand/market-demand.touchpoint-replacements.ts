import fs from 'node:fs/promises'
import path from 'node:path'
import { config } from '../../config.js'
import { parseCollectorExportRows } from './market-demand.normalize.js'
import type { MarketDemandDropboxTask } from './market-demand.dropbox.js'
import type { MarketDemandTrafficRadarTouchpoint } from './market-demand.traffic-radar-matrix.js'
import type { MarketPlatform } from './market-demand.types.js'

export type MarketDemandTouchpointReplacement = {
  id: string
  source: string
  platform: MarketPlatform
  platformLabel: string
  taskName: string
  radarSourceName: string
  rankingSource: string
  rank: string
  heatScore: string
  currentTitle: string
  currentUrl: string
  recommendedFileName: string
  dropFilePath: string
  reason: string
  suggestedAction: string
  replacementTitle: string
  replacementUrl: string
  replacementRank: string
  replacementHeatScore: string
  importedAt: string
  importedFrom: string
}

export type MarketDemandTouchpointReplacementStore = {
  generatedAt: string
  updatedAt: string
  replacements: MarketDemandTouchpointReplacement[]
}

export type MarketDemandTouchpointReplacementImportResult = {
  generatedAt: string
  fileName: string
  storeFile: string
  rawRows: number
  acceptedCount: number
  skippedCount: number
  updatedCount: number
  unchangedCount: number
  invalidRows: Array<{
    rowNumber: number
    reason: string
    taskName: string
    platform: string
  }>
  replacements: MarketDemandTouchpointReplacement[]
  store: MarketDemandTouchpointReplacementStore
}

const STORE_DIR = path.join(config.dataDir, 'market-demand', 'touchpoint-replacements')
const STORE_FILE = path.join(STORE_DIR, 'touchpoint-replacements.json')

const VALID_PLATFORMS = new Set<MarketPlatform>([
  'wechat',
  'xiaohongshu',
  'douyin',
  'kuaishou',
  'bilibili',
  'weibo',
  'zhihu',
  'v2ex',
  'stackexchange',
  'other',
])

export async function getMarketDemandTouchpointReplacementStore(): Promise<MarketDemandTouchpointReplacementStore> {
  try {
    const parsed = JSON.parse(await fs.readFile(STORE_FILE, 'utf-8')) as MarketDemandTouchpointReplacementStore
    return {
      generatedAt: parsed.generatedAt || new Date().toISOString(),
      updatedAt: parsed.updatedAt || parsed.generatedAt || new Date().toISOString(),
      replacements: Array.isArray(parsed.replacements) ? parsed.replacements : [],
    }
  } catch {
    const now = new Date().toISOString()
    return { generatedAt: now, updatedAt: now, replacements: [] }
  }
}

export async function importMarketDemandTouchpointReplacements(
  fileName: string,
  buffer: Buffer,
): Promise<MarketDemandTouchpointReplacementImportResult> {
  const rows = parseCollectorExportRows(fileName, buffer)
  const store = await getMarketDemandTouchpointReplacementStore()
  const before = new Map(store.replacements.map((item) => [replacementKey(item), item]))
  const invalidRows: MarketDemandTouchpointReplacementImportResult['invalidRows'] = []
  const accepted: MarketDemandTouchpointReplacement[] = []
  const importedAt = new Date().toISOString()

  rows.forEach((row, index) => {
    const replacement = replacementFromRow(row, fileName, importedAt)
    if ('error' in replacement) {
      invalidRows.push({
        rowNumber: index + 2,
        reason: replacement.error,
        taskName: value(row, ['taskName', 'task', 'currentTitle', '任务', '标题']),
        platform: value(row, ['platform', '平台']),
      })
      return
    }
    accepted.push(replacement)
  })

  const merged = new Map(before)
  let updatedCount = 0
  let unchangedCount = 0
  for (const replacement of accepted) {
    const key = replacementKey(replacement)
    const existing = merged.get(key)
    if (existing && sameReplacement(existing, replacement)) {
      unchangedCount += 1
      continue
    }
    merged.set(key, replacement)
    updatedCount += 1
  }

  const nextStore: MarketDemandTouchpointReplacementStore = {
    generatedAt: store.generatedAt,
    updatedAt: importedAt,
    replacements: [...merged.values()].sort((left, right) => replacementKey(left).localeCompare(replacementKey(right))),
  }
  await writeStore(nextStore)

  return {
    generatedAt: importedAt,
    fileName,
    storeFile: STORE_FILE,
    rawRows: rows.length,
    acceptedCount: accepted.length,
    skippedCount: invalidRows.length,
    updatedCount,
    unchangedCount,
    invalidRows,
    replacements: accepted,
    store: nextStore,
  }
}

export function findMarketDemandTouchpointReplacementForTask(
  store: MarketDemandTouchpointReplacementStore,
  task: Pick<MarketDemandDropboxTask, 'platform' | 'name' | 'recommendedFileName' | 'dropFilePath'>,
): MarketDemandTouchpointReplacement | undefined {
  const dropFilePath = normalizePath(task.dropFilePath)
  const recommendedFileName = clean(task.recommendedFileName).toLowerCase()
  const taskName = clean(task.name).toLowerCase()
  const directMatches = store.replacements.filter((replacement) => {
    if (replacement.platform !== task.platform) return false
    if (dropFilePath && normalizePath(replacement.dropFilePath) === dropFilePath) return true
    if (recommendedFileName && clean(replacement.recommendedFileName).toLowerCase() === recommendedFileName) return true
    if (taskName && clean(replacement.currentTitle).toLowerCase() === taskName) return true
    return taskName && clean(replacement.taskName).toLowerCase() === taskName
  })
  const relatedIds = new Set(directMatches.map((replacement) => replacement.id).filter(Boolean))
  const relatedMatrixIds = new Set(
    directMatches
      .map((replacement) => replacementSlotIndex(replacement.id))
      .filter(Boolean)
      .map((slotIndex) => primaryMatrixReplacementId(task.platform, slotIndex)),
  )
  const relatedMatches = store.replacements.filter(
    (replacement) =>
      replacement.platform === task.platform &&
      (relatedIds.has(replacement.id) || relatedMatrixIds.has(replacement.id)),
  )
  return latestReplacement([...directMatches, ...relatedMatches])
}

export function findMarketDemandTouchpointReplacementForMatrixRow(
  store: MarketDemandTouchpointReplacementStore,
  row: Pick<
    MarketDemandTrafficRadarTouchpoint,
    | 'slotId'
    | 'platform'
    | 'suggestedDropboxTaskName'
    | 'suggestedRecommendedFileName'
    | 'suggestedDropFilePath'
    | 'radarSourceName'
  >,
): MarketDemandTouchpointReplacement | undefined {
  const ids = new Set([`matrix-placeholder:${row.slotId}`, `matrix-open:${row.slotId}`])
  const dropFilePath = normalizePath(row.suggestedDropFilePath)
  const recommendedFileName = clean(row.suggestedRecommendedFileName).toLowerCase()
  const taskName = clean(row.suggestedDropboxTaskName).toLowerCase()
  const radarSourceName = clean(row.radarSourceName).toLowerCase()
  return latestReplacement(store.replacements.filter((replacement) => {
    if (replacement.platform !== row.platform) return false
    if (ids.has(replacement.id)) return true
    if (dropFilePath && normalizePath(replacement.dropFilePath) === dropFilePath) return true
    if (recommendedFileName && clean(replacement.recommendedFileName).toLowerCase() === recommendedFileName) return true
    if (taskName && clean(replacement.taskName).toLowerCase() === taskName) return true
    return radarSourceName && clean(replacement.radarSourceName).toLowerCase() === radarSourceName
  }))
}

function replacementFromRow(
  row: Record<string, string>,
  fileName: string,
  importedAt: string,
): MarketDemandTouchpointReplacement | { error: string } {
  const replacementTitle = value(row, ['replacementTitle', '替换标题', '回填标题', '真实标题'])
  const replacementUrl = value(row, ['replacementUrl', '替换链接', '回填链接', '真实链接', 'url', 'link'])
  const platform = parsePlatform(value(row, ['platform', '平台']))
  if (!platform) return { error: '缺少或无法识别 platform' }
  if (!replacementTitle) return { error: '缺少 replacementTitle / 回填标题' }
  if (!replacementUrl) return { error: '缺少 replacementUrl / 回填链接' }
  if (!traceableUrl(replacementUrl)) return { error: 'replacementUrl 不是可追溯链接' }

  const id =
    value(row, ['id', 'issueId', 'slotId']) ||
    [
      platform,
      value(row, ['dropFilePath', '投递路径']),
      value(row, ['recommendedFileName', '推荐文件名']),
      replacementUrl,
    ]
      .filter(Boolean)
      .join(':')

  return {
    id,
    source: value(row, ['source', '来源']),
    platform,
    platformLabel: value(row, ['platformLabel', '平台名称']) || platform,
    taskName: value(row, ['taskName', '任务', 'currentTitle', '当前标题']) || replacementTitle,
    radarSourceName: value(row, ['radarSourceName', '雷达源']),
    rankingSource: value(row, ['rankingSource', '榜单来源']),
    rank: value(row, ['rank', '排名']),
    heatScore: value(row, ['heatScore', '热度']),
    currentTitle: value(row, ['currentTitle', '当前标题']),
    currentUrl: value(row, ['currentUrl', '当前链接']),
    recommendedFileName: value(row, ['recommendedFileName', '推荐文件名']),
    dropFilePath: value(row, ['dropFilePath', '投递路径']),
    reason: value(row, ['reason', '原因']),
    suggestedAction: value(row, ['suggestedAction', '建议动作']),
    replacementTitle,
    replacementUrl,
    replacementRank: value(row, ['replacementRank', '替换排名', '回填排名']),
    replacementHeatScore: value(row, ['replacementHeatScore', '替换热度', '回填热度']),
    importedAt,
    importedFrom: fileName,
  }
}

async function writeStore(store: MarketDemandTouchpointReplacementStore) {
  await fs.mkdir(STORE_DIR, { recursive: true })
  await fs.writeFile(STORE_FILE, `${JSON.stringify(store, null, 2)}\n`, 'utf-8')
}

function replacementKey(replacement: MarketDemandTouchpointReplacement): string {
  return [
    replacement.id,
    replacement.platform,
    normalizePath(replacement.dropFilePath),
    clean(replacement.recommendedFileName).toLowerCase(),
    clean(replacement.taskName).toLowerCase(),
  ]
    .filter(Boolean)
    .join('|')
}

function sameReplacement(left: MarketDemandTouchpointReplacement, right: MarketDemandTouchpointReplacement): boolean {
  return (
    left.replacementTitle === right.replacementTitle &&
    left.replacementUrl === right.replacementUrl &&
    left.replacementRank === right.replacementRank &&
    left.replacementHeatScore === right.replacementHeatScore
  )
}

function latestReplacement(
  replacements: MarketDemandTouchpointReplacement[],
): MarketDemandTouchpointReplacement | undefined {
  return [...replacements].sort((left, right) => {
    const byImportedAt = Date.parse(right.importedAt || '') - Date.parse(left.importedAt || '')
    if (Number.isFinite(byImportedAt) && byImportedAt !== 0) return byImportedAt
    return replacementKey(right).localeCompare(replacementKey(left))
  })[0]
}

function replacementSlotIndex(id: string): string {
  const taskMatch = id.match(/^task:[^:]+:(\d+):/i)
  if (taskMatch) return String(Number(taskMatch[1]))
  const matrixMatch = id.match(/-(\d+)$/)
  if (matrixMatch) return String(Number(matrixMatch[1]))
  return ''
}

function primaryMatrixReplacementId(platform: MarketPlatform, slotIndex: string): string {
  const primarySourceByPlatform: Partial<Record<MarketPlatform, string>> = {
    wechat: 'wechat-newrank-top',
    weibo: 'weibo-hot-summary',
    xiaohongshu: 'xiaohongshu-hot-app',
    douyin: 'douyin-hot-official',
    kuaishou: 'kuaishou-brilliant',
  }
  const sourceId = primarySourceByPlatform[platform]
  return sourceId ? `matrix-open:${sourceId}-${String(Number(slotIndex)).padStart(2, '0')}` : ''
}

function value(row: Record<string, string>, aliases: string[]): string {
  const entries = Object.entries(row).map(([key, entryValue]) => [normalizeKey(key), clean(entryValue)] as const)
  for (const alias of aliases) {
    const normalized = normalizeKey(alias)
    const match = entries.find(([key, entryValue]) => key === normalized && entryValue)
    if (match) return match[1]
  }
  return ''
}

function parsePlatform(valueToParse: string): MarketPlatform | undefined {
  const normalized = clean(valueToParse).toLowerCase()
  if (VALID_PLATFORMS.has(normalized as MarketPlatform)) return normalized as MarketPlatform
  const labels: Record<string, MarketPlatform> = {
    公众号: 'wechat',
    微信: 'wechat',
    小红书: 'xiaohongshu',
    抖音: 'douyin',
    快手: 'kuaishou',
    微博: 'weibo',
    知乎: 'zhihu',
    其他: 'other',
  }
  return labels[clean(valueToParse)]
}

function traceableUrl(url: string): boolean {
  return /^(https?:\/\/|www\.|[a-z]+:\/\/)/i.test(url)
}

function normalizePath(valueToNormalize: string): string {
  const text = clean(valueToNormalize)
  return text ? path.resolve(text).toLowerCase() : ''
}

function normalizeKey(valueToNormalize: string): string {
  return valueToNormalize.replace(/[\s_\-./（）()：:]+/g, '').toLowerCase()
}

function clean(valueToClean: unknown): string {
  return typeof valueToClean === 'string' ? valueToClean.trim() : ''
}
