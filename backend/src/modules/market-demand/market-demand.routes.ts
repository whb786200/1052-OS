import fs from 'node:fs/promises'
import path from 'node:path'
import { Router, type NextFunction, type Request, type Response } from 'express'
import multer from 'multer'
import { config } from '../../config.js'
import { HttpError } from '../../http-error.js'
import {
  addMarketDemandCandidates,
  createMarketDemandSession,
  createMarketDemandSource,
  getMarketDemandAdapters,
  getMarketDemandDashboard,
  generateMarketDemandReport,
  ignoreMarketDemandCandidate,
  importMarketDemandObservations,
  listMarketDemandAudit,
  listMarketDemandSources,
  promoteMarketDemandCandidates,
  promoteMarketDemandCandidate,
  readMarketDemandReport,
  searchMarketDemandCandidates,
  updateMarketDemandSession,
  updateMarketDemandSource,
  writeMarketDemandAudit,
} from './market-demand.service.js'
import {
  getMarketDemandCompletionAudit,
  renderMarketDemandCompletionAuditMarkdown,
} from './market-demand.completion.js'
import {
  renderMarketDemandCloseoutMarkdown,
  runMarketDemandCloseout,
} from './market-demand.closeout.js'
import {
  getMarketDemandCollectionReadiness,
  renderMarketDemandCollectionReadinessMarkdown,
} from './market-demand.collection-readiness.js'
import {
  getMarketDemandEvidenceSnapshot,
  renderMarketDemandEvidenceSnapshotMarkdown,
} from './market-demand.evidence-snapshot.js'
import {
  getMarketDemandCollectionBlockers,
  renderMarketDemandCollectionBlockersCsv,
  renderMarketDemandCollectionBlockersMarkdown,
} from './market-demand.collection-blockers.js'
import {
  discoverMarketDemandLocalSocialExports,
  stageMarketDemandLocalReadyExports,
} from './market-demand.local-export-discovery.js'
import {
  getMarketDemandDropboxStatus,
  renderMarketDemandDropboxBulkTemplateCsv,
  renderMarketDemandDropboxTaskTemplateCsv,
} from './market-demand.dropbox.js'
import {
  importMarketDemandDropboxTask,
  importReadyMarketDemandDropboxTasks,
} from './market-demand.dropbox-import.js'
import {
  getMarketDemandCollectionWorkorder,
  renderMarketDemandCollectionWorkorderCsv,
  renderMarketDemandCollectionWorkorderMarkdown,
} from './market-demand.workorder.js'
import {
  getMarketDemandIntakeChecklist,
  renderMarketDemandIntakeChecklistCsv,
  renderMarketDemandIntakeChecklistMarkdown,
} from './market-demand.intake-checklist.js'
import {
  getMarketDemandCollectionExecutionPack,
  renderMarketDemandCollectionExecutionPackCsv,
  renderMarketDemandCollectionExecutionPackMarkdown,
} from './market-demand.collection-execution-pack.js'
import {
  getMarketDemandTouchpointAudit,
  renderMarketDemandTouchpointAuditCsv,
  renderMarketDemandTouchpointAuditMarkdown,
} from './market-demand.touchpoint-audit.js'
import {
  getMarketDemandCommentAccessAudit,
  renderMarketDemandCommentAccessAuditCsv,
  renderMarketDemandCommentAccessAuditMarkdown,
} from './market-demand.comment-access-audit.js'
import {
  getMarketDemandAuthorizedExportPack,
  renderMarketDemandAuthorizedExportPackCsv,
  renderMarketDemandAuthorizedExportPackMarkdown,
} from './market-demand.authorized-export-pack.js'
import {
  getMarketDemandCollectorSeedPack,
  renderMarketDemandCollectorSeedPackCsv,
  renderMarketDemandCollectorSeedPackMarkdown,
} from './market-demand.collector-seed-pack.js'
import {
  getMarketDemandCollectorRunLedger,
  importMarketDemandCollectorRunLedger,
  renderMarketDemandCollectorRunLedgerCsv,
  renderMarketDemandCollectorRunLedgerMarkdown,
} from './market-demand.collector-run-ledger.js'
import {
  buildMarketDemandCollectorDispatchPackZip,
  exportMarketDemandCollectorDispatchPack,
  getLatestMarketDemandCollectorDispatchPack,
} from './market-demand.collector-dispatch-pack.js'
import {
  stageMarketDemandCollectorDispatchReturns,
  uploadMarketDemandCollectorDispatchReturnFiles,
} from './market-demand.collector-dispatch-returns.js'
import {
  getMarketDemandCollectorReturnGapChecklist,
  renderMarketDemandCollectorReturnGapChecklistCsv,
  renderMarketDemandCollectorReturnGapChecklistMarkdown,
} from './market-demand.collector-return-gap-checklist.js'
import {
  getMarketDemandCollectorTaskCards,
  renderMarketDemandCollectorTaskCardsCsv,
  renderMarketDemandCollectorTaskCardsMarkdown,
} from './market-demand.collector-task-cards.js'
import {
  getMarketDemandMediaCrawlerRunbook,
  renderMarketDemandMediaCrawlerRunbookMarkdown,
} from './market-demand.mediacrawler-runbook.js'
import {
  getMarketDemandMediaCrawlerInstallStatus,
  installMarketDemandMediaCrawlerArchive,
} from './market-demand.mediacrawler-install.js'
import {
  getMarketDemandCollectorFieldMapping,
  renderMarketDemandCollectorFieldMappingMarkdown,
} from './market-demand.collector-field-mapping.js'
import { importMarketDemandTouchpointReplacements } from './market-demand.touchpoint-replacements.js'
import {
  getMarketDemandCollectionHandoff,
  renderMarketDemandCollectionHandoffMarkdown,
} from './market-demand.collection-handoff.js'
import {
  getMarketDemandOctopusAnalysis,
  renderMarketDemandOctopusAnalysisCsv,
  renderMarketDemandOctopusAnalysisMarkdown,
} from './market-demand.octopus-analysis.js'
import {
  getCustomerDemandGapPlaybook,
  renderCustomerDemandGapPlaybookMarkdown,
} from './market-demand.gap-playbook.js'
import {
  getMarketDemandTrafficRadar,
  renderMarketDemandTrafficRadarMarkdown,
} from './market-demand.traffic-radar.js'
import {
  getMarketDemandTrafficRadarMatrix,
  getMarketDemandTrafficRadarMatrixFull,
  renderMarketDemandTrafficRadarCollectionTemplateCsv,
  renderMarketDemandTrafficRadarMatrixCsv,
  renderMarketDemandTrafficRadarMatrixMarkdown,
} from './market-demand.traffic-radar-matrix.js'
import {
  getMarketDemandPublicHotspotSnapshot,
  renderMarketDemandPublicHotspotCandidatesCsv,
  renderMarketDemandPublicHotspotReplacementCsv,
  renderMarketDemandPublicHotspotSnapshotMarkdown,
} from './market-demand.public-hotspot-snapshot.js'
import { auditMarketDemandBulkTemplateRows } from './market-demand.bulk-template-audit.js'
import {
  collectorContentWarnings,
  hasBlockingCollectorContentWarning,
  normalizeCollectorExport,
  parseCollectorExportRowsAsync,
  renderNormalizedCollectorCsv,
} from './market-demand.normalize.js'
import type { NormalizedCollectorRow } from './market-demand.normalize.js'
import type { MarketDemandCandidateInput, MarketPlatform } from './market-demand.types.js'

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 30 * 1024 * 1024 },
})

const toolArchiveUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 200 * 1024 * 1024 },
})

export const marketDemandRouter: Router = Router()

marketDemandRouter.get('/dashboard', async (_req, res, next) => {
  try {
    res.json(await getMarketDemandDashboard())
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.get('/completion-audit', async (_req, res, next) => {
  try {
    res.json(await getMarketDemandCompletionAudit())
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.get('/completion-audit/download.md', async (_req, res, next) => {
  try {
    const audit = await getMarketDemandCompletionAudit()
    const stamp = dateStamp()
    res.type('text/markdown; charset=utf-8')
    res.attachment(`customer-demand-completion-audit-${stamp}.md`)
    res.send(renderMarketDemandCompletionAuditMarkdown(audit, stamp))
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.get('/evidence-snapshot', async (req, res, next) => {
  try {
    const date = typeof req.query.date === 'string' ? req.query.date : undefined
    res.json(await getMarketDemandEvidenceSnapshot({ date }))
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.get('/evidence-snapshot/download.md', async (req, res, next) => {
  try {
    const date = typeof req.query.date === 'string' ? req.query.date : undefined
    const snapshot = await getMarketDemandEvidenceSnapshot({ date })
    res.type('text/markdown; charset=utf-8')
    res.attachment(`market-demand-evidence-snapshot-${date || dateStamp()}.md`)
    res.send(renderMarketDemandEvidenceSnapshotMarkdown(snapshot))
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.get('/collection-readiness', async (_req, res, next) => {
  try {
    res.json(await getMarketDemandCollectionReadiness())
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.get('/collection-readiness/download.md', async (_req, res, next) => {
  try {
    const readiness = await getMarketDemandCollectionReadiness()
    res.type('text/markdown; charset=utf-8')
    res.attachment(`market-demand-collection-readiness-${dateStamp()}.md`)
    res.send(renderMarketDemandCollectionReadinessMarkdown(readiness))
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.get('/mediacrawler/install-status', async (_req, res, next) => {
  try {
    res.json(await getMarketDemandMediaCrawlerInstallStatus())
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.post(
  '/mediacrawler/install-archive',
  requireMarketDemandWrite,
  toolArchiveUpload.single('file'),
  async (req, res, next) => {
    try {
      if (!req.file) throw new HttpError(400, 'Please upload a MediaCrawler ZIP archive')
      const result = await installMarketDemandMediaCrawlerArchive({
        archiveFileName: req.file.originalname,
        buffer: req.file.buffer,
        overwrite: booleanBody(req.body?.overwrite),
      })
      await audit(req, result.status === 'failed' ? 'mediacrawler.install-archive.failed' : 'mediacrawler.install-archive', {
        originalFileName: req.file.originalname,
        bytes: req.file.size,
        status: result.status,
        target: result.target,
        overwritten: result.overwritten,
        requiredFiles: result.requiredFiles,
        message: result.message,
      })
      if (result.status === 'failed') {
        res.status(422).json(result)
        return
      }
      res.status(result.status === 'installed' ? 201 : 200).json(result)
    } catch (error) {
      await audit(req, 'mediacrawler.install-archive.failed', {
        originalFileName: req.file?.originalname,
        bytes: req.file?.size,
        error: errorMessage(error),
      })
      next(error)
    }
  },
)

marketDemandRouter.get('/closeout', async (_req, res, next) => {
  try {
    res.json(await runMarketDemandCloseout({ writeOutputs: false }))
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.get('/closeout/download.md', async (_req, res, next) => {
  try {
    const closeout = await runMarketDemandCloseout({ writeOutputs: false })
    res.type('text/markdown; charset=utf-8')
    res.attachment(`market-demand-closeout-${dateStamp()}.md`)
    res.send(renderMarketDemandCloseoutMarkdown(closeout))
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.post('/closeout/run', requireMarketDemandWrite, async (req, res, next) => {
  try {
    const closeout = await runMarketDemandCloseout({
      stageLocalReady: booleanBody(req.body?.stageLocalReady),
      importReady: booleanBody(req.body?.importReady),
      generateReport: booleanBody(req.body?.generateReport),
      forceReport: booleanBody(req.body?.forceReport),
      writeOutputs: true,
      date: dateStamp(),
    })
    await audit(req, 'closeout.run', {
      stageLocalReady: closeout.mode.stageLocalReady,
      importReady: closeout.mode.importReady,
      generateReport: closeout.mode.generateReport,
      forceReport: closeout.mode.forceReport,
      localStagedCount: closeout.localStage?.stagedCount ?? 0,
      importedCount: closeout.import.importedCount,
      failedCount: closeout.import.failedCount,
      status: closeout.completion.status,
      failedGates: closeout.completion.failedGates,
      report: closeout.report?.fileName,
    })
    res.json(closeout)
  } catch (error) {
    await audit(req, 'closeout.run.failed', {
      stageLocalReady: booleanBody(req.body?.stageLocalReady),
      importReady: booleanBody(req.body?.importReady),
      generateReport: booleanBody(req.body?.generateReport),
      error: errorMessage(error),
    })
    next(error)
  }
})

marketDemandRouter.post('/local-export-discovery/run', requireMarketDemandWrite, async (req, res, next) => {
  try {
    const discovery = await discoverMarketDemandLocalSocialExports()
    await audit(req, 'local-export-discovery.run', {
      scannedFiles: discovery.scannedFiles,
      candidates: discovery.candidates,
      ready: discovery.ready,
      needsTraceUrl: discovery.needsTraceUrl,
      needsReview: discovery.needsReview,
      platforms: discovery.platforms,
    })
    res.json(discovery)
  } catch (error) {
    await audit(req, 'local-export-discovery.run.failed', { error: errorMessage(error) })
    next(error)
  }
})

marketDemandRouter.post('/local-export-discovery/stage-ready', requireMarketDemandWrite, async (req, res, next) => {
  try {
    const result = await stageMarketDemandLocalReadyExports({
      overwrite: booleanBody(req.body?.overwrite),
    })
    await audit(req, 'local-export-discovery.stage-ready', {
      stagedCount: result.stagedCount,
      skippedCount: result.skippedCount,
      ready: result.discovery.ready,
      platforms: result.discovery.platforms,
    })
    res.json(result)
  } catch (error) {
    await audit(req, 'local-export-discovery.stage-ready.failed', { error: errorMessage(error) })
    next(error)
  }
})

marketDemandRouter.get('/audit', requireMarketDemandWrite, async (req, res, next) => {
  try {
    res.json(await listMarketDemandAudit(numberParam(req.query.limit, 50)))
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.get('/collection-dropbox', async (_req, res, next) => {
  try {
    res.json(await getMarketDemandDropboxStatus())
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.get('/collection-dropbox/template.csv', async (req, res, next) => {
  try {
    const dropFilePath = stringBody(req.query.dropFilePath)
    if (!dropFilePath) throw new HttpError(400, '缂哄皯 dropFilePath')
    const dropbox = await getMarketDemandDropboxStatus()
    const task = dropbox.tasks.find((item) => sameLocalPath(item.dropFilePath, dropFilePath))
    if (!task) throw new HttpError(404, '鏈壘鍒板搴旀姇閫掔浠诲姟')
    res.type('text/csv; charset=utf-8')
    res.attachment(templateFileName(task.recommendedFileName))
    res.send(renderMarketDemandDropboxTaskTemplateCsv(task))
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.get('/collection-dropbox/templates.csv', async (_req, res, next) => {
  try {
    const dropbox = await getMarketDemandDropboxStatus()
    res.type('text/csv; charset=utf-8')
    res.attachment(`market-demand-collection-templates-${dateStamp()}.csv`)
    res.send(renderMarketDemandDropboxBulkTemplateCsv(dropbox.tasks))
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.post(
  '/collection-dropbox/upload',
  requireMarketDemandWrite,
  upload.single('file'),
  async (req, res, next) => {
    try {
      if (!req.file) throw new HttpError(400, '璇蜂笂浼犳巿鏉冨鍑虹殑璇勮/鍥炲鏂囦欢')
      const requestedPath = stringBody(req.body?.dropFilePath)
      if (!requestedPath) throw new HttpError(400, '缂哄皯 dropFilePath')
      const dropbox = await getMarketDemandDropboxStatus()
      const task = dropbox.tasks.find((item) => sameLocalPath(item.dropFilePath, requestedPath))
      if (!task) throw new HttpError(404, '鏈壘鍒板搴旀姇閫掔浠诲姟')
      if (task.exists && !booleanBody(req.body?.overwrite)) {
        throw new HttpError(409, '鐩爣鏂囦欢宸插瓨鍦紱濡傞渶鏇挎崲锛岃纭瑕嗙洊涓婁紶')
      }

      const targetPath = path.resolve(task.dropFilePath)
      await fs.mkdir(path.dirname(targetPath), { recursive: true })
      await fs.writeFile(targetPath, req.file.buffer)
      const nextDropbox = await getMarketDemandDropboxStatus()
      const nextWorkorder = await getMarketDemandCollectionWorkorder(30)
      const nextTask = nextDropbox.tasks.find((item) => sameLocalPath(item.dropFilePath, targetPath))
      await audit(req, 'collection-dropbox.upload', {
        platform: task.platform,
        sourceName: task.name,
        originalFileName: req.file.originalname,
        savedFileName: path.basename(targetPath),
        dropFilePath: targetPath,
        bytes: req.file.size,
        status: nextTask?.status,
        rawRows: nextTask?.rawRows,
        normalizedRows: nextTask?.normalizedRows,
      })
      res.status(201).json({
        savedPath: targetPath,
        task: nextTask,
        dropbox: nextDropbox,
        workorder: nextWorkorder,
      })
    } catch (error) {
      await audit(req, 'collection-dropbox.upload.failed', {
        originalFileName: req.file?.originalname,
        dropFilePath: stringBody(req.body?.dropFilePath),
        error: errorMessage(error),
      })
      next(error)
    }
  },
)

marketDemandRouter.post(
  '/collection-dropbox/upload-bulk-template',
  requireMarketDemandWrite,
  upload.single('file'),
  async (req, res, next) => {
    try {
      if (!req.file) throw new HttpError(400, '璇蜂笂浼犲凡鍥炲～鐨勬€绘ā鏉?CSV/TSV/XLSX/JSON/JSONL')
      const dropbox = await getMarketDemandDropboxStatus()
      const tasksByPath = new Map(dropbox.tasks.map((task) => [normalizeLocalPath(task.dropFilePath), task]))
      const rows = await parseCollectorExportRowsAsync(req.file.originalname, req.file.buffer)
      const dryRun = booleanBody(req.body?.dryRun)
      const templateAudit = await auditMarketDemandBulkTemplateRows(req.file.originalname, rows, dropbox)
      const grouped = new Map<string, Record<string, string>[]>()
      let skippedBlankRows = 0
      const unregisteredPaths = new Set<string>()

      for (const row of rows) {
        if (!rowContent(row)) {
          skippedBlankRows += 1
          continue
        }
        const dropFilePath = fieldValue(row, ['dropFilePath', 'drop_file_path'])
        if (!dropFilePath) {
          if (!dryRun) unregisteredPaths.add('(missing dropFilePath)')
          continue
        }
        const task = tasksByPath.get(normalizeLocalPath(dropFilePath))
        if (!task) {
          unregisteredPaths.add(dropFilePath)
          continue
        }
        const rowsForTask = grouped.get(task.dropFilePath) ?? []
        rowsForTask.push(row)
        grouped.set(task.dropFilePath, rowsForTask)
      }

      if (!dryRun && !grouped.size && !unregisteredPaths.size) {
        throw new HttpError(400, '鎬绘ā鏉块噷娌℃湁甯﹁瘎璁烘鏂囩殑鍙姇閫掕')
      }
      if (!dryRun && unregisteredPaths.size) {
        throw new HttpError(400, `Bulk template contains unregistered drop file paths: ${[...unregisteredPaths].slice(0, 5).join('; ')}`)
      }

      const overwrite = booleanBody(req.body?.overwrite)
      const conflicts = [...grouped.keys()].filter((dropFilePath) => {
        const task = tasksByPath.get(normalizeLocalPath(dropFilePath))
        return task?.exists && !overwrite
      })
      if (conflicts.length && !dryRun) {
        throw new HttpError(409, `Target files already exist. Confirm overwrite before upload: ${conflicts.slice(0, 5).join('; ')}`)
      }

      const routedRows = [...grouped.values()].reduce((sum, taskRows) => sum + taskRows.length, 0)
      const routedFiles = [...grouped.entries()].map(([dropFilePath, taskRows]) => ({
        dropFilePath: path.resolve(dropFilePath),
        rows: taskRows.length,
      }))
      const previewFiles = templateAudit.files
      const previewSummary = {
        auditStatus: templateAudit.status,
        ready: previewFiles.filter((item) => item.projectedStatus === 'ready').length,
        needsReview: previewFiles.filter((item) => item.projectedStatus === 'needs-review').length,
        conflicts: conflicts.length,
        missingDropFilePathRows: templateAudit.missingDropFilePathRows,
        unregisteredPaths: templateAudit.unregisteredPaths.length,
      }

      if (dryRun) {
        await audit(req, 'collection-dropbox.upload-bulk-template.preview', {
          originalFileName: req.file.originalname,
          rawRows: rows.length,
          routedRows,
          skippedBlankRows,
          routedFiles: routedFiles.length,
          auditStatus: templateAudit.status,
          missingDropFilePathRows: templateAudit.missingDropFilePathRows,
          unregisteredPaths: templateAudit.unregisteredPaths.length,
          conflicts: conflicts.length,
          ready: previewSummary.ready,
          needsReview: previewSummary.needsReview,
        })
        res.json({
          dryRun: true,
          rawRows: rows.length,
          routedRows,
          skippedBlankRows,
          writtenFiles: [],
          routedFiles,
          conflicts: conflicts.map((item) => path.resolve(item)),
          previewSummary,
          previewFiles,
          templateAudit,
          dropbox,
          workorder: await getMarketDemandCollectionWorkorder(30),
        })
        return
      }

      const writtenFiles = []
      for (const [dropFilePath, taskRows] of grouped.entries()) {
        const targetPath = path.resolve(dropFilePath)
        await fs.mkdir(path.dirname(targetPath), { recursive: true })
        await fs.writeFile(targetPath, renderRawRowsCsv(taskRows), 'utf-8')
        writtenFiles.push({
          dropFilePath: targetPath,
          rows: taskRows.length,
        })
      }

      const [nextDropbox, nextWorkorder] = await Promise.all([
        getMarketDemandDropboxStatus(),
        getMarketDemandCollectionWorkorder(30),
      ])
      await audit(req, 'collection-dropbox.upload-bulk-template', {
        originalFileName: req.file.originalname,
        rawRows: rows.length,
        routedRows,
        skippedBlankRows,
        writtenFiles: writtenFiles.length,
        ready: previewSummary.ready,
        needsReview: previewSummary.needsReview,
      })
      res.status(201).json({
        dryRun: false,
        rawRows: rows.length,
        routedRows,
        skippedBlankRows,
        writtenFiles,
        previewSummary,
        previewFiles,
        templateAudit,
        dropbox: nextDropbox,
        workorder: nextWorkorder,
      })
    } catch (error) {
      await audit(req, 'collection-dropbox.upload-bulk-template.failed', {
        originalFileName: req.file?.originalname,
        error: errorMessage(error),
      })
      next(error)
    }
  },
)

marketDemandRouter.post('/collection-dropbox/import', requireMarketDemandWrite, async (req, res, next) => {
  try {
    const dropFilePath = stringBody(req.body?.dropFilePath)
    if (!dropFilePath) throw new HttpError(400, '缂哄皯 dropFilePath')
    const result = await importMarketDemandDropboxTask({
      dropFilePath,
      generateReport: booleanBody(req.body?.generateReport),
    })
    await audit(req, 'collection-dropbox.import', {
      platform: result.task.platform,
      sourceName: result.task.name,
      dropFilePath,
      batchId: result.batch.id,
      acceptedCount: result.batch.acceptedCount,
      skippedCount: result.batch.skippedCount,
      report: result.report?.report.fileName,
      normalization: result.normalization,
    })
    res.status(201).json(result)
  } catch (error) {
    await audit(req, 'collection-dropbox.import.failed', {
      dropFilePath: stringBody(req.body?.dropFilePath),
      error: errorMessage(error),
    })
    next(error)
  }
})

marketDemandRouter.post('/collection-dropbox/import-ready', requireMarketDemandWrite, async (req, res, next) => {
  try {
    const result = await importReadyMarketDemandDropboxTasks({
      generateReport: booleanBody(req.body?.generateReport),
    })
    await audit(req, 'collection-dropbox.import-ready', {
      readyCount: result.readyCount,
      importedCount: result.importedCount,
      failedCount: result.failedCount,
      acceptedCount: result.results.reduce((sum, item) => sum + item.batch.acceptedCount, 0),
      skippedCount: result.results.reduce((sum, item) => sum + item.batch.skippedCount, 0),
      report: result.report?.report.fileName,
      failures: result.failures,
    })
    res.status(201).json(result)
  } catch (error) {
    await audit(req, 'collection-dropbox.import-ready.failed', {
      generateReport: booleanBody(req.body?.generateReport),
      error: errorMessage(error),
    })
    next(error)
  }
})

marketDemandRouter.get('/collection-workorder', async (req, res, next) => {
  try {
    res.json(await getMarketDemandCollectionWorkorder(numberParam(req.query.limit, 30)))
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.get('/collection-workorder/download.csv', async (req, res, next) => {
  try {
    const workorder = await getMarketDemandCollectionWorkorder(numberParam(req.query.limit, 30))
    res.type('text/csv; charset=utf-8')
    res.attachment(`market-demand-collection-workorder-${dateStamp()}.csv`)
    res.send(renderMarketDemandCollectionWorkorderCsv(workorder.items))
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.get('/collection-workorder/download.md', async (req, res, next) => {
  try {
    const workorder = await getMarketDemandCollectionWorkorder(numberParam(req.query.limit, 30))
    res.type('text/markdown; charset=utf-8')
    res.attachment(`market-demand-collection-workorder-${dateStamp()}.md`)
    res.send(renderMarketDemandCollectionWorkorderMarkdown(workorder))
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.get('/intake-checklist', async (req, res, next) => {
  try {
    res.json(await getMarketDemandIntakeChecklist(numberParam(req.query.perPlatform, 6)))
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.get('/intake-checklist/download.md', async (req, res, next) => {
  try {
    const checklist = await getMarketDemandIntakeChecklist(numberParam(req.query.perPlatform, 6))
    res.type('text/markdown; charset=utf-8')
    res.attachment(`market-demand-intake-checklist-${dateStamp()}.md`)
    res.send(renderMarketDemandIntakeChecklistMarkdown(checklist))
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.get('/intake-checklist/download.csv', async (req, res, next) => {
  try {
    const checklist = await getMarketDemandIntakeChecklist(numberParam(req.query.perPlatform, 6))
    res.type('text/csv; charset=utf-8')
    res.attachment(`market-demand-intake-checklist-${dateStamp()}.csv`)
    res.send(renderMarketDemandIntakeChecklistCsv(checklist))
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.get('/collection-execution-pack', async (req, res, next) => {
  try {
    res.json(await getMarketDemandCollectionExecutionPack(numberParam(req.query.perPlatform, 6)))
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.get('/collection-execution-pack/download.md', async (req, res, next) => {
  try {
    const pack = await getMarketDemandCollectionExecutionPack(numberParam(req.query.perPlatform, 6))
    res.type('text/markdown; charset=utf-8')
    res.attachment(`market-demand-collection-execution-pack-${dateStamp()}.md`)
    res.send(renderMarketDemandCollectionExecutionPackMarkdown(pack))
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.get('/collection-execution-pack/download.csv', async (req, res, next) => {
  try {
    const pack = await getMarketDemandCollectionExecutionPack(numberParam(req.query.perPlatform, 6))
    res.type('text/csv; charset=utf-8')
    res.attachment(`market-demand-collection-execution-pack-${dateStamp()}.csv`)
    res.send(renderMarketDemandCollectionExecutionPackCsv(pack))
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.get('/touchpoint-audit', async (req, res, next) => {
  try {
    res.json(await getMarketDemandTouchpointAudit(numberParam(req.query.perPlatform, 6)))
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.get('/touchpoint-audit/download.md', async (req, res, next) => {
  try {
    const audit = await getMarketDemandTouchpointAudit(numberParam(req.query.perPlatform, 6))
    res.type('text/markdown; charset=utf-8')
    res.attachment(`market-demand-touchpoint-audit-${dateStamp()}.md`)
    res.send(renderMarketDemandTouchpointAuditMarkdown(audit))
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.get('/touchpoint-audit/download.csv', async (req, res, next) => {
  try {
    const audit = await getMarketDemandTouchpointAudit(numberParam(req.query.perPlatform, 6))
    res.type('text/csv; charset=utf-8')
    res.attachment(`market-demand-touchpoint-audit-${dateStamp()}.csv`)
    res.send(renderMarketDemandTouchpointAuditCsv(audit))
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.post(
  '/touchpoint-replacements/import',
  requireMarketDemandWrite,
  upload.single('file'),
  async (req, res, next) => {
    try {
      if (!req.file) throw new HttpError(400, '璇蜂笂浼犲凡鍥炲～鐨勮Е鐐规浛鎹?CSV/TSV/JSON/JSONL')
      const result = await importMarketDemandTouchpointReplacements(req.file.originalname, req.file.buffer)
      const [touchpointAudit, dropbox, workorder, executionPack] = await Promise.all([
        getMarketDemandTouchpointAudit(numberParam(req.body?.perPlatform, 6)),
        getMarketDemandDropboxStatus(),
        getMarketDemandCollectionWorkorder(30),
        getMarketDemandCollectionExecutionPack(numberParam(req.body?.perPlatform, 6)),
      ])
      await audit(req, 'touchpoint-replacements.import', {
        originalFileName: req.file.originalname,
        rawRows: result.rawRows,
        acceptedCount: result.acceptedCount,
        skippedCount: result.skippedCount,
        updatedCount: result.updatedCount,
        unchangedCount: result.unchangedCount,
        blockers: touchpointAudit.summary.blockers,
        warnings: touchpointAudit.summary.warnings,
      })
      res.status(201).json({
        ...result,
        touchpointAudit,
        dropbox,
        workorder,
        executionPack,
      })
    } catch (error) {
      await audit(req, 'touchpoint-replacements.import.failed', {
        originalFileName: req.file?.originalname,
        error: errorMessage(error),
      })
      next(error)
    }
  },
)

marketDemandRouter.get('/comment-access-audit', async (req, res, next) => {
  try {
    res.json(await getMarketDemandCommentAccessAudit(numberParam(req.query.perPlatform, 6)))
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.get('/comment-access-audit/download.md', async (req, res, next) => {
  try {
    const audit = await getMarketDemandCommentAccessAudit(numberParam(req.query.perPlatform, 6))
    res.type('text/markdown; charset=utf-8')
    res.attachment(`market-demand-comment-access-audit-${dateStamp()}.md`)
    res.send(renderMarketDemandCommentAccessAuditMarkdown(audit))
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.get('/comment-access-audit/download.csv', async (req, res, next) => {
  try {
    const audit = await getMarketDemandCommentAccessAudit(numberParam(req.query.perPlatform, 6))
    res.type('text/csv; charset=utf-8')
    res.attachment(`market-demand-comment-access-audit-${dateStamp()}.csv`)
    res.send(renderMarketDemandCommentAccessAuditCsv(audit))
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.get('/authorized-export-pack', async (req, res, next) => {
  try {
    res.json(await getMarketDemandAuthorizedExportPack(numberParam(req.query.perPlatform, 6)))
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.get('/authorized-export-pack/download.md', async (req, res, next) => {
  try {
    const pack = await getMarketDemandAuthorizedExportPack(numberParam(req.query.perPlatform, 6))
    res.type('text/markdown; charset=utf-8')
    res.attachment(`market-demand-authorized-export-pack-${dateStamp()}.md`)
    res.send(renderMarketDemandAuthorizedExportPackMarkdown(pack))
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.get('/authorized-export-pack/download.csv', async (req, res, next) => {
  try {
    const pack = await getMarketDemandAuthorizedExportPack(numberParam(req.query.perPlatform, 6))
    res.type('text/csv; charset=utf-8')
    res.attachment(`market-demand-authorized-export-pack-${dateStamp()}.csv`)
    res.send(renderMarketDemandAuthorizedExportPackCsv(pack))
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.get('/collector-seed-pack', async (req, res, next) => {
  try {
    res.json(await getMarketDemandCollectorSeedPack(numberParam(req.query.perPlatform, 6)))
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.get('/collector-seed-pack/download.md', async (req, res, next) => {
  try {
    const pack = await getMarketDemandCollectorSeedPack(numberParam(req.query.perPlatform, 6))
    res.type('text/markdown; charset=utf-8')
    res.attachment(`market-demand-collector-seed-pack-${dateStamp()}.md`)
    res.send(renderMarketDemandCollectorSeedPackMarkdown(pack))
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.get('/collector-seed-pack/download.csv', async (req, res, next) => {
  try {
    const pack = await getMarketDemandCollectorSeedPack(numberParam(req.query.perPlatform, 6))
    res.type('text/csv; charset=utf-8')
    res.attachment(`market-demand-collector-seed-pack-${dateStamp()}.csv`)
    res.send(renderMarketDemandCollectorSeedPackCsv(pack))
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.get('/collector-run-ledger', async (req, res, next) => {
  try {
    res.json(await getMarketDemandCollectorRunLedger(numberParam(req.query.perPlatform, 6)))
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.get('/collector-run-ledger/download.md', async (req, res, next) => {
  try {
    const ledger = await getMarketDemandCollectorRunLedger(numberParam(req.query.perPlatform, 6))
    res.type('text/markdown; charset=utf-8')
    res.attachment(`market-demand-collector-run-ledger-${dateStamp()}.md`)
    res.send(renderMarketDemandCollectorRunLedgerMarkdown(ledger))
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.get('/collector-run-ledger/download.csv', async (req, res, next) => {
  try {
    const ledger = await getMarketDemandCollectorRunLedger(numberParam(req.query.perPlatform, 6))
    res.type('text/csv; charset=utf-8')
    res.attachment(`market-demand-collector-run-ledger-${dateStamp()}.csv`)
    res.send(renderMarketDemandCollectorRunLedgerCsv(ledger))
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.post(
  '/collector-run-ledger/import',
  requireMarketDemandWrite,
  upload.single('file'),
  async (req, res, next) => {
    try {
      if (!req.file) throw new HttpError(400, '璇蜂笂浼犻噰闆嗚繘搴?鏂偣鍙拌处 CSV/TSV/JSON/JSONL')
      const result = await importMarketDemandCollectorRunLedger(
        req.file.originalname,
        req.file.buffer,
        numberParam(req.body?.perPlatform, 6),
      )
      await audit(req, 'collector-run-ledger.import', {
        originalFileName: req.file.originalname,
        rawRows: result.rawRows,
        acceptedCount: result.acceptedCount,
        skippedCount: result.skippedCount,
        updatedCount: result.updatedCount,
        unchangedCount: result.unchangedCount,
        stalled: result.ledger.summary.stalled,
        partial: result.ledger.summary.partial,
        completed: result.ledger.summary.completed,
        needsResume: result.ledger.summary.needsResume,
      })
      res.status(201).json(result)
    } catch (error) {
      await audit(req, 'collector-run-ledger.import.failed', {
        originalFileName: req.file?.originalname,
        error: errorMessage(error),
      })
      next(error)
    }
  },
)

marketDemandRouter.get('/collector-execution-cockpit', async (_req, res, next) => {
  try {
    const filePath = await latestMarketDemandReportFile(/^market-demand-collector-execution-cockpit-\d+\.json$/)
    if (!filePath) throw new HttpError(404, '灏氭湭鐢熸垚閲囬泦鎵ц鐪嬫澘')
    res.json(JSON.parse(await fs.readFile(filePath, 'utf-8')) as unknown)
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.get('/collector-execution-cockpit/download.md', async (_req, res, next) => {
  try {
    const filePath = await latestMarketDemandReportFile(/^market-demand-collector-execution-cockpit-\d+\.md$/)
    if (!filePath) throw new HttpError(404, '灏氭湭鐢熸垚閲囬泦鎵ц鐪嬫澘 Markdown')
    res.type('text/markdown; charset=utf-8')
    res.attachment(`market-demand-collector-execution-cockpit-${dateStamp()}.md`)
    res.send(await fs.readFile(filePath, 'utf-8'))
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.get('/collector-execution-cockpit/download.csv', async (_req, res, next) => {
  try {
    const filePath = await latestMarketDemandReportFile(/^market-demand-collector-execution-cockpit-\d+\.csv$/)
    if (!filePath) throw new HttpError(404, '灏氭湭鐢熸垚閲囬泦鎵ц鐪嬫澘 CSV')
    res.type('text/csv; charset=utf-8')
    res.attachment(`market-demand-collector-execution-cockpit-${dateStamp()}.csv`)
    res.send(await fs.readFile(filePath, 'utf-8'))
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.get('/first-sample-workbench', async (_req, res, next) => {
  try {
    const filePath = await latestMarketDemandReportFile(/^market-demand-first-sample-workbench-\d+\.json$/)
    if (!filePath) throw new HttpError(404, 'First sample workbench has not been generated')
    res.json(JSON.parse(await fs.readFile(filePath, 'utf-8')) as unknown)
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.get('/first-sample-workbench/download.md', async (_req, res, next) => {
  try {
    const filePath = await latestMarketDemandReportFile(/^market-demand-first-sample-workbench-\d+\.md$/)
    if (!filePath) throw new HttpError(404, '灏氭湭鐢熸垚棣栬疆鏍锋湰宸ヤ綔鍙?Markdown')
    res.type('text/markdown; charset=utf-8')
    res.attachment(`market-demand-first-sample-workbench-${dateStamp()}.md`)
    res.send(await fs.readFile(filePath, 'utf-8'))
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.get('/first-sample-workbench/download.csv', async (_req, res, next) => {
  try {
    const filePath = await latestMarketDemandReportFile(/^market-demand-first-sample-workbench-\d+\.csv$/)
    if (!filePath) throw new HttpError(404, '灏氭湭鐢熸垚棣栬疆鏍锋湰宸ヤ綔鍙?CSV')
    res.type('text/csv; charset=utf-8')
    res.attachment(`market-demand-first-sample-workbench-${dateStamp()}.csv`)
    res.send(await fs.readFile(filePath, 'utf-8'))
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.get('/collection-blockers', async (_req, res, next) => {
  try {
    res.json(await getMarketDemandCollectionBlockers())
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.get('/collection-blockers/download.md', async (_req, res, next) => {
  try {
    const blockers = await getMarketDemandCollectionBlockers()
    res.type('text/markdown; charset=utf-8')
    res.attachment(`market-demand-collection-blockers-${dateStamp()}.md`)
    res.send(renderMarketDemandCollectionBlockersMarkdown(blockers))
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.get('/collection-blockers/download.csv', async (_req, res, next) => {
  try {
    const blockers = await getMarketDemandCollectionBlockers()
    res.type('text/csv; charset=utf-8')
    res.attachment(`market-demand-collection-blockers-${dateStamp()}.csv`)
    res.send(renderMarketDemandCollectionBlockersCsv(blockers.rows))
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.get('/collection-blockers/download.cmd', async (_req, res, next) => {
  try {
    const filePath = path.join(path.resolve(config.dataDir, '..'), 'tools', 'market-demand-collection-blockers.cmd')
    const stats = await fs.stat(filePath).catch(() => null)
    if (!stats?.isFile()) throw new HttpError(404, '灏氭湭鐢熸垚閲囬泦闃诲鎴樻儏鍗曞埛鏂板櫒')
    res.type('application/octet-stream')
    res.attachment('market-demand-collection-blockers.cmd')
    res.send(await fs.readFile(filePath, 'utf-8'))
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.get('/first-sample-launcher/download.cmd', async (_req, res, next) => {
  try {
    const filePath = path.join(path.resolve(config.dataDir, '..'), 'tools', 'market-demand-run-first-sample.cmd')
    const stats = await fs.stat(filePath).catch(() => null)
    if (!stats?.isFile()) throw new HttpError(404, 'First sample launcher has not been generated')
    res.type('application/octet-stream')
    res.attachment('market-demand-run-first-sample.cmd')
    res.send(await fs.readFile(filePath, 'utf-8'))
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.get('/operator-console/download.cmd', async (_req, res, next) => {
  try {
    const filePath = path.join(path.resolve(config.dataDir, '..'), 'tools', 'market-demand-operator-console.cmd')
    const stats = await fs.stat(filePath).catch(() => null)
    if (!stats?.isFile()) throw new HttpError(404, 'Operator console has not been generated')
    res.type('application/octet-stream')
    res.attachment('market-demand-operator-console.cmd')
    res.send(await fs.readFile(filePath, 'utf-8'))
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.get('/post-collection-closeout/download.cmd', async (_req, res, next) => {
  try {
    const filePath = path.join(path.resolve(config.dataDir, '..'), 'tools', 'market-demand-closeout-after-collection.cmd')
    const stats = await fs.stat(filePath).catch(() => null)
    if (!stats?.isFile()) throw new HttpError(404, '灏氭湭鐢熸垚閲囬泦鍚庢敹鍙ｅ櫒')
    res.type('application/octet-stream')
    res.attachment('market-demand-closeout-after-collection.cmd')
    res.send(await fs.readFile(filePath, 'utf-8'))
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.get('/mediacrawler-command-pack-verify', async (_req, res, next) => {
  try {
    const filePath = await latestMarketDemandReportFile(/^market-demand-mediacrawler-command-pack-verify-\d+\.json$/)
    if (!filePath) throw new HttpError(404, 'MediaCrawler command pack verification report has not been generated')
    res.json(JSON.parse(await fs.readFile(filePath, 'utf-8')) as unknown)
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.get('/mediacrawler-command-pack-verify/download.md', async (_req, res, next) => {
  try {
    const filePath = await latestMarketDemandReportFile(/^market-demand-mediacrawler-command-pack-verify-\d+\.md$/)
    if (!filePath) throw new HttpError(404, '灏氭湭鐢熸垚 MediaCrawler 鍛戒护鍖呮牎楠?Markdown')
    res.type('text/markdown; charset=utf-8')
    res.attachment(`market-demand-mediacrawler-command-pack-verify-${dateStamp()}.md`)
    res.send(await fs.readFile(filePath, 'utf-8'))
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.get('/mediacrawler-run-diagnosis', async (_req, res, next) => {
  try {
    const filePath = await latestMarketDemandReportFile(/^market-demand-mediacrawler-run-diagnosis-\d+\.json$/)
    if (!filePath) throw new HttpError(404, 'MediaCrawler run diagnosis report has not been generated')
    res.json(JSON.parse(await fs.readFile(filePath, 'utf-8')) as unknown)
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.get('/mediacrawler-run-diagnosis/download.md', async (_req, res, next) => {
  try {
    const filePath = await latestMarketDemandReportFile(/^market-demand-mediacrawler-run-diagnosis-\d+\.md$/)
    if (!filePath) throw new HttpError(404, 'MediaCrawler run diagnosis Markdown has not been generated')
    res.type('text/markdown; charset=utf-8')
    res.attachment(`market-demand-mediacrawler-run-diagnosis-${dateStamp()}.md`)
    res.send(await fs.readFile(filePath, 'utf-8'))
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.get('/collector-dispatch-pack/latest', async (_req, res, next) => {
  try {
    res.json(await getLatestMarketDemandCollectorDispatchPack())
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.get('/collector-dispatch-pack/latest/download.zip', async (_req, res, next) => {
  try {
    const pack = await getLatestMarketDemandCollectorDispatchPack()
    if (!pack) throw new HttpError(404, 'Collector dispatch pack has not been generated')
    const zip = await buildMarketDemandCollectorDispatchPackZip(pack)
    res.type('application/zip')
    res.attachment(zip.fileName)
    res.send(zip.buffer)
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.get('/collector-dispatch-pack/returns', async (_req, res, next) => {
  try {
    const result = await stageMarketDemandCollectorDispatchReturns({ dryRun: true })
    const [dropbox, workorder] = await Promise.all([
      getMarketDemandDropboxStatus(),
      getMarketDemandCollectionWorkorder(30),
    ])
    res.json({ ...result, dropbox, workorder })
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.get('/collector-dispatch-pack/return-gap-checklist', async (_req, res, next) => {
  try {
    res.json(await getMarketDemandCollectorReturnGapChecklist())
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.get('/collector-dispatch-pack/return-gap-checklist/download.md', async (_req, res, next) => {
  try {
    const checklist = await getMarketDemandCollectorReturnGapChecklist()
    res.type('text/markdown; charset=utf-8')
    res.attachment(`market-demand-collector-return-gap-checklist-${dateStamp()}.md`)
    res.send(renderMarketDemandCollectorReturnGapChecklistMarkdown(checklist))
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.get('/collector-dispatch-pack/return-gap-checklist/download.csv', async (_req, res, next) => {
  try {
    const checklist = await getMarketDemandCollectorReturnGapChecklist()
    res.type('text/csv; charset=utf-8')
    res.attachment(`market-demand-collector-return-gap-checklist-${dateStamp()}.csv`)
    res.send(renderMarketDemandCollectorReturnGapChecklistCsv(checklist.items))
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.get('/collector-dispatch-pack/task-cards', async (req, res, next) => {
  try {
    res.json(await getMarketDemandCollectorTaskCards({ includeReady: req.query.includeReady === 'true' }))
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.get('/collector-dispatch-pack/task-cards/download.md', async (req, res, next) => {
  try {
    const cards = await getMarketDemandCollectorTaskCards({ includeReady: req.query.includeReady === 'true' })
    res.type('text/markdown; charset=utf-8')
    res.attachment(`market-demand-collector-task-cards-${dateStamp()}.md`)
    res.send(renderMarketDemandCollectorTaskCardsMarkdown(cards))
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.get('/collector-dispatch-pack/task-cards/download.csv', async (req, res, next) => {
  try {
    const cards = await getMarketDemandCollectorTaskCards({ includeReady: req.query.includeReady === 'true' })
    res.type('text/csv; charset=utf-8')
    res.attachment(`market-demand-collector-task-cards-${dateStamp()}.csv`)
    res.send(renderMarketDemandCollectorTaskCardsCsv(cards.items))
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.get('/collector-dispatch-pack/mediacrawler-runbook', async (_req, res, next) => {
  try {
    res.json(await getMarketDemandMediaCrawlerRunbook())
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.get('/collector-dispatch-pack/mediacrawler-runbook/download.md', async (_req, res, next) => {
  try {
    const runbook = await getMarketDemandMediaCrawlerRunbook()
    res.type('text/markdown; charset=utf-8')
    res.attachment(`market-demand-mediacrawler-runbook-${dateStamp()}.md`)
    res.send(renderMarketDemandMediaCrawlerRunbookMarkdown(runbook))
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.get('/collector-dispatch-pack/field-mapping', (_req, res) => {
  res.json(getMarketDemandCollectorFieldMapping())
})

marketDemandRouter.get('/collector-dispatch-pack/field-mapping/download.md', (_req, res) => {
  const mapping = getMarketDemandCollectorFieldMapping()
  res.type('text/markdown; charset=utf-8')
  res.attachment(`market-demand-collector-field-mapping-${dateStamp()}.md`)
  res.send(renderMarketDemandCollectorFieldMappingMarkdown(mapping))
})

marketDemandRouter.post('/collector-dispatch-pack/export', requireMarketDemandWrite, async (req, res, next) => {
  try {
    const pack = await exportMarketDemandCollectorDispatchPack({
      date: dateStamp(),
      perPlatform: numberParam(req.body?.perPlatform, 6),
    })
    await audit(req, 'collector-dispatch-pack.export', {
      outputDir: pack.outputDir,
      platforms: pack.summary.platforms,
      seeds: pack.summary.seeds,
      queued: pack.summary.queued,
      stalled: pack.summary.stalled,
      partial: pack.summary.partial,
      completed: pack.summary.completed,
      targetCommentRows: pack.summary.targetCommentRows,
      targetReplyRows: pack.summary.targetReplyRows,
      files: pack.files.length,
    })
    res.status(201).json(pack)
  } catch (error) {
    await audit(req, 'collector-dispatch-pack.export.failed', { error: errorMessage(error) })
    next(error)
  }
})

marketDemandRouter.post('/collector-dispatch-pack/stage-returns', requireMarketDemandWrite, async (req, res, next) => {
  try {
    const result = await stageMarketDemandCollectorDispatchReturns({
      overwrite: booleanBody(req.body?.overwrite),
      dryRun: booleanBody(req.body?.dryRun),
    })
    const [dropbox, workorder] = await Promise.all([
      getMarketDemandDropboxStatus(),
      getMarketDemandCollectionWorkorder(30),
    ])
    await audit(req, 'collector-dispatch-pack.stage-returns', {
      outputDir: result.dispatchPack?.outputDir,
      overwrite: result.overwrite,
      dryRun: result.dryRun,
      expected: result.summary.expected,
      found: result.summary.found,
      ready: result.summary.ready,
      staged: result.summary.staged,
      alreadyPresent: result.summary.alreadyPresent,
      missing: result.summary.missing,
      skippedEmpty: result.summary.skippedEmpty,
      needsReview: result.summary.needsReview,
    })
    res.status(201).json({ ...result, dropbox, workorder })
  } catch (error) {
    await audit(req, 'collector-dispatch-pack.stage-returns.failed', {
      overwrite: booleanBody(req.body?.overwrite),
      dryRun: booleanBody(req.body?.dryRun),
      error: errorMessage(error),
    })
    next(error)
  }
})

marketDemandRouter.post(
  '/collector-dispatch-pack/upload-returns',
  requireMarketDemandWrite,
  upload.array('files', 100),
  async (req, res, next) => {
    const files = Array.isArray(req.files) ? req.files : []
    try {
      if (files.length === 0) throw new HttpError(400, '璇蜂笂浼犻噰闆嗗憳鍥炰紶鏂囦欢')
      const result = await uploadMarketDemandCollectorDispatchReturnFiles(files, {
        overwrite: booleanBody(req.body?.overwrite),
      })
      const stageAfterUpload = booleanBody(req.body?.stageAfterUpload)
      const importAfterUpload = booleanBody(req.body?.importAfterUpload)
      const stagedReturns = stageAfterUpload
        ? await stageMarketDemandCollectorDispatchReturns({
            overwrite: booleanBody(req.body?.overwrite),
            dryRun: false,
          })
        : result.returns
      const importResult =
        importAfterUpload && stagedReturns.summary.staged > 0
          ? await importReadyMarketDemandDropboxTasks({ generateReport: true })
          : undefined
      const [dropbox, workorder] = await Promise.all([
        getMarketDemandDropboxStatus(),
        getMarketDemandCollectionWorkorder(30),
      ])
      const returns = { ...stagedReturns, dropbox, workorder }
      await audit(req, 'collector-dispatch-pack.upload-returns', {
        outputDir: result.dispatchPack?.outputDir,
        overwrite: result.overwrite,
        stageAfterUpload,
        importAfterUpload,
        rawFiles: result.rawFiles,
        archiveCount: result.archiveCount,
        expandedFileCount: result.expandedFileCount,
        acceptedCount: result.acceptedCount,
        skippedCount: result.skippedCount,
        overwrittenCount: result.overwrittenCount,
        matchMethods: result.writtenFiles.reduce<Record<string, number>>((counts, file) => {
          counts[file.matchMethod] = (counts[file.matchMethod] ?? 0) + 1
          return counts
        }, {}),
        ready: returns.summary.ready,
        staged: returns.summary.staged,
        missing: returns.summary.missing,
        needsReview: returns.summary.needsReview,
        found: returns.summary.found,
        importedCount: importResult?.importedCount ?? 0,
        importFailedCount: importResult?.failedCount ?? 0,
        report: importResult?.report?.report.fileName,
      })
      res.status(201).json({ ...result, returns, importResult, dropbox, workorder })
    } catch (error) {
      await audit(req, 'collector-dispatch-pack.upload-returns.failed', {
        overwrite: booleanBody(req.body?.overwrite),
        stageAfterUpload: booleanBody(req.body?.stageAfterUpload),
        importAfterUpload: booleanBody(req.body?.importAfterUpload),
        rawFiles: files.length,
        originalFileNames: files.map((file) => file.originalname).slice(0, 20),
        error: errorMessage(error),
      })
      next(error)
    }
  },
)

marketDemandRouter.get('/collection-handoff', async (_req, res, next) => {
  try {
    res.json(await getMarketDemandCollectionHandoff())
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.get('/collection-handoff/download.md', async (_req, res, next) => {
  try {
    const handoff = await getMarketDemandCollectionHandoff()
    res.type('text/markdown; charset=utf-8')
    res.attachment(`market-demand-collection-handoff-${dateStamp()}.md`)
    res.send(renderMarketDemandCollectionHandoffMarkdown(handoff))
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.get('/octopus-analysis', async (_req, res, next) => {
  try {
    res.json(await getMarketDemandOctopusAnalysis())
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.get('/octopus-analysis/download.md', async (_req, res, next) => {
  try {
    const analysis = await getMarketDemandOctopusAnalysis()
    res.type('text/markdown; charset=utf-8')
    res.attachment(`market-demand-octopus-analysis-${dateStamp()}.md`)
    res.send(renderMarketDemandOctopusAnalysisMarkdown(analysis))
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.get('/octopus-analysis/download.csv', async (_req, res, next) => {
  try {
    const analysis = await getMarketDemandOctopusAnalysis()
    res.type('text/csv; charset=utf-8')
    res.attachment(`market-demand-octopus-analysis-${dateStamp()}.csv`)
    res.send(renderMarketDemandOctopusAnalysisCsv(analysis))
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.get('/gap-playbook', async (req, res, next) => {
  try {
    res.json(await getCustomerDemandGapPlaybook(numberParam(req.query.limit, 8)))
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.get('/gap-playbook/download.md', async (req, res, next) => {
  try {
    const playbook = await getCustomerDemandGapPlaybook(numberParam(req.query.limit, 8))
    res.type('text/markdown; charset=utf-8')
    res.attachment(`customer-demand-gap-playbook-${dateStamp()}.md`)
    res.send(renderCustomerDemandGapPlaybookMarkdown(playbook))
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.get('/traffic-radar', async (_req, res, next) => {
  try {
    res.json(getMarketDemandTrafficRadar())
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.get('/traffic-radar/download.md', async (_req, res, next) => {
  try {
    const radar = getMarketDemandTrafficRadar()
    res.type('text/markdown; charset=utf-8')
    res.attachment(`market-demand-traffic-radar-${dateStamp()}.md`)
    res.send(renderMarketDemandTrafficRadarMarkdown(radar))
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.get('/traffic-radar/matrix', async (req, res, next) => {
  try {
    res.json(await getMarketDemandTrafficRadarMatrix(numberParam(req.query.limit, 20)))
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.get('/traffic-radar/matrix/download.csv', async (_req, res, next) => {
  try {
    const matrix = await getMarketDemandTrafficRadarMatrixFull()
    res.type('text/csv; charset=utf-8')
    res.attachment(`market-demand-traffic-radar-matrix-${dateStamp()}.csv`)
    res.send(renderMarketDemandTrafficRadarMatrixCsv(matrix.rows))
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.get('/traffic-radar/matrix/template.csv', async (req, res, next) => {
  try {
    const matrix = await getMarketDemandTrafficRadarMatrixFull()
    const platform = optionalPlatformParam(req.query.platform)
    const rows = platform ? matrix.rows.filter((row) => row.platform === platform) : matrix.rows
    res.type('text/csv; charset=utf-8')
    res.attachment(
      platform
        ? `market-demand-traffic-radar-collection-template-${platform}-${dateStamp()}.csv`
        : `market-demand-traffic-radar-collection-template-${dateStamp()}.csv`,
    )
    res.send(renderMarketDemandTrafficRadarCollectionTemplateCsv(rows))
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.get('/traffic-radar/matrix/download.md', async (_req, res, next) => {
  try {
    const matrix = await getMarketDemandTrafficRadarMatrixFull()
    res.type('text/markdown; charset=utf-8')
    res.attachment(`market-demand-traffic-radar-matrix-${dateStamp()}.md`)
    res.send(renderMarketDemandTrafficRadarMatrixMarkdown(matrix))
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.get('/traffic-radar/public-hotspots', async (req, res, next) => {
  try {
    res.json(
      await getMarketDemandPublicHotspotSnapshot({
        limitPerPlatform: numberParam(req.query.limitPerPlatform, 10),
      }),
    )
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.get('/traffic-radar/public-hotspots/download.md', async (req, res, next) => {
  try {
    const snapshot = await getMarketDemandPublicHotspotSnapshot({
      limitPerPlatform: numberParam(req.query.limitPerPlatform, 10),
    })
    res.type('text/markdown; charset=utf-8')
    res.attachment(`market-demand-public-hotspot-snapshot-${dateStamp()}.md`)
    res.send(renderMarketDemandPublicHotspotSnapshotMarkdown(snapshot))
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.get('/traffic-radar/public-hotspots/download.csv', async (req, res, next) => {
  try {
    const snapshot = await getMarketDemandPublicHotspotSnapshot({
      limitPerPlatform: numberParam(req.query.limitPerPlatform, 10),
    })
    res.type('text/csv; charset=utf-8')
    res.attachment(`market-demand-public-hotspot-candidates-${dateStamp()}.csv`)
    res.send(renderMarketDemandPublicHotspotCandidatesCsv(snapshot.candidates))
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.get('/traffic-radar/public-hotspots/replacements.csv', async (req, res, next) => {
  try {
    const [snapshot, matrix] = await Promise.all([
      getMarketDemandPublicHotspotSnapshot({
        limitPerPlatform: numberParam(req.query.limitPerPlatform, 10),
      }),
      getMarketDemandTrafficRadarMatrixFull(),
    ])
    res.type('text/csv; charset=utf-8')
    res.attachment(`market-demand-public-hotspot-touchpoint-replacements-${dateStamp()}.csv`)
    res.send(renderMarketDemandPublicHotspotReplacementCsv(snapshot.candidates, matrix.rows))
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.get('/sources', async (_req, res, next) => {
  try {
    res.json(await listMarketDemandSources())
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.post('/reports', requireMarketDemandWrite, async (req, res, next) => {
  try {
    const result = await generateMarketDemandReport()
    await audit(req, 'report.generate', {
      id: result.report.id,
      fileName: result.report.fileName,
      observationCount: result.report.observationCount,
    })
    res.status(201).json(result)
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.get('/reports/:id/download', requireMarketDemandWrite, async (req, res, next) => {
  try {
    const result = await readMarketDemandReport(String(req.params.id))
    await audit(req, 'report.download', { id: result.report.id, fileName: result.report.fileName })
    res.type('text/markdown; charset=utf-8')
    res.attachment(result.report.fileName)
    res.send(result.markdown)
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.post('/radar/search', requireMarketDemandWrite, async (req, res, next) => {
  try {
    const result = await searchMarketDemandCandidates(req.body ?? {})
    await audit(req, 'radar.search', {
      query: result.run.query,
      platform: result.run.platform,
      acceptedCount: result.run.acceptedCount,
      skippedCount: result.run.skippedCount,
    })
    res.status(201).json(result)
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.post('/radar/candidates', requireMarketDemandWrite, async (req, res, next) => {
  try {
    const candidates = await addMarketDemandCandidates(parseCandidateInputs(req.body ?? {}))
    await audit(req, 'radar.candidates.add', { count: candidates.length })
    res.status(201).json({ candidates })
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.post('/radar/candidates/:id/promote', requireMarketDemandWrite, async (req, res, next) => {
  try {
    const source = await promoteMarketDemandCandidate(String(req.params.id))
    await audit(req, 'radar.candidate.promote', { candidateId: req.params.id, sourceId: source.id })
    res.status(201).json(source)
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.post('/radar/candidates/promote-bulk', requireMarketDemandWrite, async (req, res, next) => {
  try {
    const result = await promoteMarketDemandCandidates(req.body ?? {})
    await audit(req, 'radar.candidate.promote-bulk', {
      promotedCount: result.promotedCount,
      skippedCount: result.skippedCount,
      sourceIds: result.sources.map((source) => source.id),
    })
    res.status(201).json(result)
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.post('/radar/candidates/:id/ignore', requireMarketDemandWrite, async (req, res, next) => {
  try {
    const candidate = await ignoreMarketDemandCandidate(String(req.params.id))
    await audit(req, 'radar.candidate.ignore', { candidateId: candidate.id })
    res.json(candidate)
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.post('/sources', requireMarketDemandWrite, async (req, res, next) => {
  try {
    const source = await createMarketDemandSource(req.body ?? {})
    await audit(req, 'source.create', { id: source.id, name: source.name, platform: source.platform })
    res.status(201).json(source)
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.patch('/sources/:id', requireMarketDemandWrite, async (req, res, next) => {
  try {
    const source = await updateMarketDemandSource(String(req.params.id), req.body ?? {})
    await audit(req, 'source.update', { id: source.id, name: source.name, status: source.status })
    res.json(source)
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.post('/sessions', requireMarketDemandWrite, async (req, res, next) => {
  try {
    const session = await createMarketDemandSession(req.body ?? {})
    await audit(req, 'session.create', {
      id: session.id,
      sourceId: session.sourceId,
      startPage: session.startPage,
      status: session.status,
    })
    res.status(201).json(session)
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.patch('/sessions/:id', requireMarketDemandWrite, async (req, res, next) => {
  try {
    const session = await updateMarketDemandSession(String(req.params.id), req.body ?? {})
    await audit(req, 'session.update', {
      id: session.id,
      currentPage: session.currentPage,
      status: session.status,
      keyStatus: session.keyStatus,
    })
    res.json(session)
  } catch (error) {
    next(error)
  }
})

marketDemandRouter.post(
  '/imports',
  requireMarketDemandWrite,
  upload.single('file'),
  async (req, res, next) => {
    try {
      if (!req.file) throw new HttpError(400, '璇蜂笂浼?CSV銆乀SV銆丣SON銆乀XT 鎴?MD 鏂囦欢')
      const batch = await importMarketDemandObservations({
        platform: parsePlatform(req.body?.platform),
        sourceId: typeof req.body?.sourceId === 'string' ? req.body.sourceId : undefined,
        sourceName: typeof req.body?.sourceName === 'string' ? req.body.sourceName : undefined,
        fileName: req.file.originalname,
        buffer: req.file.buffer,
      })
      await audit(req, 'observations.import', {
        id: batch.id,
        fileName: batch.fileName,
        acceptedCount: batch.acceptedCount,
        skippedCount: batch.skippedCount,
      })
      res.status(201).json(batch)
    } catch (error) {
      await audit(req, 'observations.import.failed', {
        fileName: req.file?.originalname,
        platform: req.body?.platform,
        sourceId: req.body?.sourceId,
        error: errorMessage(error),
      })
      next(error)
    }
  },
)

marketDemandRouter.post(
  '/imports/collector',
  requireMarketDemandWrite,
  upload.single('file'),
  async (req, res, next) => {
    try {
      if (!req.file) throw new HttpError(400, '璇蜂笂浼犻噰闆嗗櫒瀵煎嚭鏂囦欢')
      const sourceId = typeof req.body?.sourceId === 'string' ? req.body.sourceId : ''
      const source = sourceId ? (await listMarketDemandSources()).find((item) => item.id === sourceId) : undefined
      if (sourceId && !source) throw new HttpError(404, 'Bound source was not found')

      const platform = source?.platform ?? parsePlatform(req.body?.platform)
      const normalized = await normalizeCollectorExport(req.file.originalname, req.file.buffer, {
        platform,
        sourceName: source?.name ?? stringBody(req.body?.sourceName),
        sourceUrl: source?.url ?? stringBody(req.body?.sourceUrl),
        rankingSource: source?.rankingSource ?? stringBody(req.body?.rankingSource),
        rank: source?.rank ?? stringBody(req.body?.rank),
        heatScore: source?.heatScore ?? stringBody(req.body?.heatScore),
      })

      const normalization = {
        rawRows: normalized.rawRows,
        normalizedRows: normalized.normalizedRows,
        skippedRows: normalized.skippedRows,
        quality: buildCollectorQuality(normalized.rows),
        sample: normalized.sample,
      }

      if (booleanBody(req.body?.dryRun)) {
        await audit(req, 'observations.collector-normalize.preview', {
          fileName: req.file.originalname,
          platform,
          sourceId: source?.id,
          ...normalization,
        })
        res.json({ normalization })
        return
      }

      if (hasBlockingCollectorContentWarning(normalization.quality.warnings)) {
        await audit(req, 'observations.collector-import.failed', {
          fileName: req.file.originalname,
          platform,
          sourceId: source?.id,
          reason: 'blocking collector content warning',
          warnings: normalization.quality.warnings,
          normalizedRows: normalization.normalizedRows,
        })
        throw new HttpError(422, `閲囬泦鍣ㄥ鍑哄寘鍚崰浣嶃€佹ā鏉挎彁绀烘垨鐧诲綍/楠岃瘉鐮侀敊璇〉锛?{normalization.quality.warnings.join('锛?)}`)
      }

      const normalizedFileName = `normalized-${req.file.originalname.replace(/\.[^.]+$/, '')}.csv`
      const batch = await importMarketDemandObservations({
        platform,
        sourceId: source?.id ?? (sourceId || undefined),
        sourceName: source?.name ?? (stringBody(req.body?.sourceName) || undefined),
        fileName: normalizedFileName,
        buffer: Buffer.from(renderNormalizedCollectorCsv(normalized.rows), 'utf-8'),
      })
      await audit(req, 'observations.collector-import', {
        id: batch.id,
        fileName: req.file.originalname,
        normalizedFileName,
        acceptedCount: batch.acceptedCount,
        skippedCount: batch.skippedCount,
        normalization,
      })
      res.status(201).json({ batch, normalization })
    } catch (error) {
      next(error)
    }
  },
)

marketDemandRouter.get('/adapters', (_req, res) => {
  res.json(getMarketDemandAdapters())
})

function requireMarketDemandWrite(req: Request, _res: Response, next: NextFunction) {
  const token = process.env.MARKET_DEMAND_API_TOKEN?.trim()
  if (!token) {
    next()
    return
  }
  const supplied = req.header('x-market-demand-token') || bearerToken(req.header('authorization'))
  if (supplied !== token) {
    next(new HttpError(401, 'Market demand write API is not authorized'))
    return
  }
  next()
}

function bearerToken(value: string | undefined): string {
  if (!value) return ''
  const match = value.match(/^Bearer\s+(.+)$/i)
  return match?.[1]?.trim() ?? ''
}

function parsePlatform(value: unknown): MarketPlatform {
  const platform = typeof value === 'string' ? value : ''
  if (
    platform === 'wechat' ||
    platform === 'xiaohongshu' ||
    platform === 'douyin' ||
    platform === 'kuaishou' ||
    platform === 'bilibili' ||
    platform === 'weibo' ||
    platform === 'zhihu' ||
    platform === 'v2ex' ||
    platform === 'stackexchange' ||
    platform === 'other'
  ) {
    return platform
  }
  return 'wechat'
}

function optionalPlatformParam(value: unknown): MarketPlatform | undefined {
  if (value == null || value === '') return undefined
  const platform = Array.isArray(value) ? value[0] : value
  if (typeof platform !== 'string' || !platform.trim()) return undefined
  const normalized = platform.trim()
  const parsed = parsePlatform(normalized)
  if (parsed !== normalized) throw new HttpError(400, `涓嶆敮鎸佺殑骞冲彴锛?{platform}`)
  return parsed
}

function parseCandidateInputs(body: Record<string, unknown>): MarketDemandCandidateInput[] {
  if (Array.isArray(body.candidates)) {
    return body.candidates
      .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object')
      .map((item) => ({
        platform: parsePlatform(item.platform),
        title: typeof item.title === 'string' ? item.title : undefined,
        url: typeof item.url === 'string' ? item.url : undefined,
        snippet: typeof item.snippet === 'string' ? item.snippet : undefined,
        keyword: typeof item.keyword === 'string' ? item.keyword : undefined,
        engine: typeof item.engine === 'string' ? item.engine : undefined,
        score: numberField(item.score),
        rankingSource: stringField(item.rankingSource),
        rank: stringField(item.rank),
        heatScore: stringField(item.heatScore),
        publishedAt: stringField(item.publishedAt),
      }))
  }

  const text = typeof body.text === 'string' ? body.text : ''
  const platform = parsePlatform(body.platform)
  const keyword = typeof body.keyword === 'string' ? body.keyword : ''
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const parsed = parseCandidateLine(line)
      return {
        platform,
        title: parsed.title || parsed.url,
        url: parsed.url,
        snippet: parsed.snippet,
        keyword,
        engine: 'manual',
        rankingSource: parsed.rankingSource,
        rank: parsed.rank,
        heatScore: parsed.heatScore,
        publishedAt: parsed.publishedAt,
      }
    })
    .filter((item) => item.url)
}

function parseCandidateLine(line: string): {
  title: string
  url: string
  snippet: string
  rankingSource: string
  rank: string
  heatScore: string
  publishedAt: string
} {
  const urlMatch = line.match(/https?:\/\/\S+/i)
  const url = urlMatch?.[0] ?? ''
  const prefix = url ? line.replace(url, '').trim() : line.trim()
  const parts = prefix
    .split(/\t|\s*\|\s*/g)
    .map((item) => item.trim())
    .filter(Boolean)

  if (parts.length >= 5) {
    return {
      rankingSource: parts[0],
      rank: parts[1],
      heatScore: parts[2],
      publishedAt: parts[3],
      title: parts.slice(4).join(' | '),
      url,
      snippet: '',
    }
  }
  if (parts.length >= 4) {
    return {
      rankingSource: parts[0],
      rank: parts[1],
      heatScore: parts[2],
      publishedAt: '',
      title: parts.slice(3).join(' | '),
      url,
      snippet: '',
    }
  }
  return {
    title: prefix,
    url,
    snippet: '',
    rankingSource: '',
    rank: '',
    heatScore: '',
    publishedAt: '',
  }
}

function stringField(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined
}

function numberField(value: unknown): number | undefined {
  const parsed = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN
  return Number.isFinite(parsed) ? parsed : undefined
}

function numberParam(value: unknown, fallback: number): number {
  const parsed = Array.isArray(value)
    ? Number(value[0])
    : typeof value === 'string'
      ? Number(value)
      : typeof value === 'number'
        ? value
        : NaN
  return Number.isFinite(parsed) ? parsed : fallback
}

async function latestMarketDemandReportFile(pattern: RegExp): Promise<string | undefined> {
  const reportDir = path.join(config.dataDir, 'market-demand', 'reports')
  const entries = await fs.readdir(reportDir, { withFileTypes: true }).catch(() => [])
  const candidates = await Promise.all(
    entries
      .filter((entry) => entry.isFile() && pattern.test(entry.name))
      .map(async (entry) => {
        const filePath = path.join(reportDir, entry.name)
        const stats = await fs.stat(filePath).catch(() => null)
        return stats?.isFile() ? { filePath, mtimeMs: stats.mtimeMs } : null
      }),
  )
  return candidates
    .filter((item): item is { filePath: string; mtimeMs: number } => Boolean(item))
    .sort((left, right) => right.mtimeMs - left.mtimeMs)[0]?.filePath
}

function dateStamp(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]))
  return `${values.year}${values.month}${values.day}`
}

function templateFileName(fileName: string): string {
  const safeName = path.basename(fileName || 'collector-export.csv').replace(/\.[^.]+$/, '')
  return `${safeName}-template.csv`
}

function sameLocalPath(left: string, right: string): boolean {
  return normalizeLocalPath(left) === normalizeLocalPath(right)
}

function normalizeLocalPath(value: string): string {
  return path.resolve(value).toLowerCase()
}

function stringBody(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

function booleanBody(value: unknown): boolean {
  return value === true || value === 'true' || value === '1'
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function rowContent(row: Record<string, string>): string {
  return fieldValue(row, [
    'content',
    'contentText',
    'content_text',
    'commentContent',
    'comment_content',
    'commentText',
    'comment_text',
    'replyContent',
    'reply_content',
    'replyText',
    'reply_text',
    'text',
    'textRaw',
    'text_raw',
    'message',
    'body',
    '璇勮鍐呭',
    '鍥炲鍐呭',
    '鍐呭',
    '姝ｆ枃',
  ])
}

function fieldValue(row: Record<string, string>, aliases: string[]): string {
  const entries = Object.entries(row).map(([key, value]) => ({
    key: normalizeFieldKey(key),
    value: typeof value === 'string' ? value.trim() : '',
  }))
  const normalized = new Map(entries.map((entry) => [entry.key, entry.value]))
  for (const alias of aliases) {
    const value = normalized.get(normalizeFieldKey(alias))
    if (value) return value
  }
  return ''
}

function normalizeFieldKey(value: string): string {
  return value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')
}

function renderRawRowsCsv(rows: Record<string, string>[]): string {
  const preferredHeaders = [
    'platform',
    'sourceName',
    'rankingSource',
    'rank',
    'heatScore',
    'publishedAt',
    'articleTitle',
    'articleUrl',
    'author',
    'content',
    'replyTo',
  ]
  const headers = [
    ...preferredHeaders,
    ...[...new Set(rows.flatMap((row) => Object.keys(row)))].filter((header) => !preferredHeaders.includes(header)),
  ]
  return `\uFEFF${[
    headers.join(','),
    ...rows.map((row) => headers.map((header) => csvCell(row[header])).join(',')),
  ].join('\n')}\n`
}

function csvCell(value: unknown): string {
  const text = String(value ?? '')
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

function buildCollectorQuality(rows: NormalizedCollectorRow[]): {
  articleUrlRows: number
  authorRows: number
  publishedAtRows: number
  replyRows: number
  sourceNameRows: number
  platformRows: Array<{ platform: MarketPlatform; value: number }>
  warnings: string[]
} {
  const quality = {
    articleUrlRows: rows.filter((row) => row.articleUrl).length,
    authorRows: rows.filter((row) => row.author).length,
    publishedAtRows: rows.filter((row) => row.publishedAt).length,
    replyRows: rows.filter((row) => row.replyTo).length,
    sourceNameRows: rows.filter((row) => row.sourceName).length,
    platformRows: countCollectorPlatforms(rows),
    warnings: [] as string[],
  }
  if (rows.length > 0 && quality.articleUrlRows === 0) quality.warnings.push('缂哄皯鍙拷婧枃绔?甯栧瓙/瑙嗛閾炬帴')
  if (rows.length > 0 && quality.authorRows === 0) quality.warnings.push('缂哄皯璇勮浜?鏄电О瀛楁')
  if (rows.length > 0 && quality.publishedAtRows === 0) quality.warnings.push('缂哄皯璇勮鏃堕棿瀛楁')
  if (rows.length >= 10 && quality.replyRows === 0) quality.warnings.push('鏈瘑鍒埌浜岀骇鍥炲鍏崇郴')
  quality.warnings.push(...collectorContentWarnings(rows))
  if (quality.platformRows.length > 1) {
    quality.warnings.push(`Single file contains multiple platforms: ${quality.platformRows.map((item) => `${item.platform}=${item.value}`).join('; ')}`)
  }
  return quality
}

function countCollectorPlatforms(rows: NormalizedCollectorRow[]): Array<{ platform: MarketPlatform; value: number }> {
  const counts = new Map<MarketPlatform, number>()
  for (const row of rows) counts.set(row.platform, (counts.get(row.platform) ?? 0) + 1)
  return [...counts.entries()]
    .map(([platform, value]) => ({ platform, value }))
    .sort((a, b) => b.value - a.value || a.platform.localeCompare(b.platform))
}

function audit(req: Request, action: string, payload: unknown): Promise<void> {
  const actor = req.header('x-operator') || req.ip || 'local'
  return writeMarketDemandAudit(action, actor, payload).catch(() => {})
}


