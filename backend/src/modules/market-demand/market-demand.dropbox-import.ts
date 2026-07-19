import fs from 'node:fs/promises'
import path from 'node:path'
import { HttpError } from '../../http-error.js'
import { getMarketDemandDropboxStatus, type MarketDemandDropboxTask } from './market-demand.dropbox.js'
import { getMarketDemandCollectionWorkorder } from './market-demand.workorder.js'
import {
  normalizeCollectorExport,
  renderNormalizedCollectorCsv,
  type NormalizedCollectorRow,
} from './market-demand.normalize.js'
import { recordMarketDemandDropboxImport } from './market-demand.dropbox-ledger.js'
import {
  generateMarketDemandReport,
  importMarketDemandObservations,
} from './market-demand.service.js'
import type {
  MarketDemandImportBatch,
  MarketDemandReportResult,
} from './market-demand.types.js'

export type MarketDemandDropboxImportResult = {
  task: MarketDemandDropboxTask
  normalization: {
    rawRows: number
    normalizedRows: number
    skippedRows: number
    articleUrlRows: number
    authorRows: number
    publishedAtRows: number
    replyRows: number
    warnings: string[]
  }
  batch: MarketDemandImportBatch
  report?: MarketDemandReportResult
  dropbox: Awaited<ReturnType<typeof getMarketDemandDropboxStatus>>
  workorder: Awaited<ReturnType<typeof getMarketDemandCollectionWorkorder>>
}

export type MarketDemandDropboxImportReadyResult = {
  readyCount: number
  importedCount: number
  failedCount: number
  results: Array<{
    task: MarketDemandDropboxTask
    batch: MarketDemandImportBatch
    normalization: MarketDemandDropboxImportResult['normalization']
  }>
  failures: Array<{
    dropFilePath: string
    taskName: string
    platform: string
    error: string
  }>
  report?: MarketDemandReportResult
  dropbox: Awaited<ReturnType<typeof getMarketDemandDropboxStatus>>
  workorder: Awaited<ReturnType<typeof getMarketDemandCollectionWorkorder>>
}

export async function importMarketDemandDropboxTask(options: {
  dropFilePath: string
  generateReport?: boolean
}): Promise<MarketDemandDropboxImportResult> {
  const dropbox = await getMarketDemandDropboxStatus()
  const task = dropbox.tasks.find((item) => sameLocalPath(item.dropFilePath, options.dropFilePath))
  if (!task) throw new HttpError(404, '未找到对应投递箱任务')
  if (!task.exists) throw new HttpError(400, '投递文件不存在，请先上传授权导出文件')
  if (task.status !== 'ready') {
    throw new HttpError(409, `当前预检状态为 ${task.status}，只有 ready 文件可以入库`)
  }
  if (!task.fileSignature) {
    throw new HttpError(409, '投递文件缺少签名预检结果，请刷新投递箱后重试')
  }

  const normalized = await normalizeCollectorExport(
    path.basename(task.dropFilePath),
    await fs.readFile(task.dropFilePath),
    {
      platform: task.platform,
      sourceName: task.name,
      sourceUrl: task.url,
      rankingSource: task.rankingSource,
      rank: task.rank,
      heatScore: task.heatScore,
    },
  )
  const quality = collectorQuality(normalized.rows)
  if (normalized.normalizedRows <= 0) throw new HttpError(409, '标准化后没有可入库评论正文')
  if (quality.articleUrlRows <= 0) throw new HttpError(409, '标准化后缺少可追踪链接，暂不入库')

  const normalizedCsv = renderNormalizedCollectorCsv(normalized.rows)
  const batch = await importMarketDemandObservations({
    platform: task.platform,
    sourceId: task.sourceId,
    sourceName: task.name,
    fileName: path.basename(
      task.normalizedOutputPath ||
        `normalized-${path.basename(task.dropFilePath).replace(/\.[^.]+$/, '')}.csv`,
    ),
    buffer: Buffer.from(normalizedCsv, 'utf-8'),
  })
  await recordMarketDemandDropboxImport({
    dropFilePath: task.dropFilePath,
    fileSignature: task.fileSignature,
    fileSize: task.fileSize ?? 0,
    importedAt: batch.importedAt,
    batchId: batch.id,
    platform: task.platform,
    sourceName: task.name,
    acceptedCount: batch.acceptedCount,
    skippedCount: batch.skippedCount,
    normalizedRows: normalized.normalizedRows,
  })
  const report = options.generateReport ? await generateMarketDemandReport() : undefined
  const [nextDropbox, nextWorkorder] = await Promise.all([
    getMarketDemandDropboxStatus(),
    getMarketDemandCollectionWorkorder(30),
  ])
  return {
    task,
    normalization: {
      rawRows: normalized.rawRows,
      normalizedRows: normalized.normalizedRows,
      skippedRows: normalized.skippedRows,
      ...quality,
    },
    batch,
    report,
    dropbox: nextDropbox,
    workorder: nextWorkorder,
  }
}

export async function importReadyMarketDemandDropboxTasks(options: {
  generateReport?: boolean
} = {}): Promise<MarketDemandDropboxImportReadyResult> {
  const dropbox = await getMarketDemandDropboxStatus()
  const readyTasks = dropbox.tasks.filter((task) => task.status === 'ready')
  if (!readyTasks.length) throw new HttpError(409, '当前没有 ready 投递文件可批量入库')

  const results: MarketDemandDropboxImportReadyResult['results'] = []
  const failures: MarketDemandDropboxImportReadyResult['failures'] = []
  for (const task of readyTasks) {
    try {
      const result = await importMarketDemandDropboxTask({
        dropFilePath: task.dropFilePath,
        generateReport: false,
      })
      results.push({
        task: result.task,
        batch: result.batch,
        normalization: result.normalization,
      })
    } catch (error) {
      failures.push({
        dropFilePath: task.dropFilePath,
        taskName: task.name,
        platform: task.platform,
        error: error instanceof Error ? error.message : String(error),
      })
    }
  }

  const report = options.generateReport && results.length ? await generateMarketDemandReport() : undefined
  const [nextDropbox, nextWorkorder] = await Promise.all([
    getMarketDemandDropboxStatus(),
    getMarketDemandCollectionWorkorder(30),
  ])
  return {
    readyCount: readyTasks.length,
    importedCount: results.length,
    failedCount: failures.length,
    results,
    failures,
    report,
    dropbox: nextDropbox,
    workorder: nextWorkorder,
  }
}

function collectorQuality(rows: NormalizedCollectorRow[]): {
  articleUrlRows: number
  authorRows: number
  publishedAtRows: number
  replyRows: number
  warnings: string[]
} {
  const result = {
    articleUrlRows: rows.filter((row) => row.articleUrl).length,
    authorRows: rows.filter((row) => row.author).length,
    publishedAtRows: rows.filter((row) => row.publishedAt).length,
    replyRows: rows.filter((row) => row.replyTo).length,
    warnings: [] as string[],
  }
  if (rows.length > 0 && result.authorRows === 0) result.warnings.push('missing author')
  if (rows.length > 0 && result.publishedAtRows === 0) result.warnings.push('missing comment time')
  if (rows.length >= 10 && result.replyRows === 0) result.warnings.push('no reply relationship detected')
  return result
}

function sameLocalPath(left: string, right: string): boolean {
  return path.resolve(left).toLowerCase() === path.resolve(right).toLowerCase()
}
