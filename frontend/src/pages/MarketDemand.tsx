import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react'
import {
  addMarketDemandCandidates,
  createMarketDemandSession,
  createMarketDemandSource,
  exportMarketDemandCollectorDispatchPack,
  fetchMarketDemandReport,
  generateMarketDemandReport,
  getMarketDemandAudit,
  getMarketDemandCloseout,
  getMarketDemandCollectionExecutionPack,
  getMarketDemandCollectionBlockers,
  getMarketDemandCollectionWorkorder,
  getMarketDemandCompletionAudit,
  getMarketDemandCollectorDispatchReturns,
  getMarketDemandCollectorExecutionCockpit,
  getMarketDemandFirstSampleWorkbench,
  getMarketDemandMediaCrawlerCommandPackVerification,
  getMarketDemandCollectorRunLedger,
  getMarketDemandCollectorReturnGapChecklist,
  getMarketDemandDashboard,
  getMarketDemandDropboxStatus,
  getMarketDemandEvidenceSnapshot,
  getMarketDemandGapPlaybook,
  getMarketDemandIntakeChecklist,
  getMarketDemandTouchpointAudit,
  getMarketDemandTrafficRadar,
  getMarketDemandTrafficRadarMatrix,
  getLatestMarketDemandCollectorDispatchPack,
  ignoreMarketDemandCandidate,
  importMarketDemandCollectorFile,
  importMarketDemandCollectorRunLedgerFile,
  importMarketDemandDropboxTask,
  importMarketDemandFile,
  importMarketDemandTouchpointReplacementsFile,
  importReadyMarketDemandDropboxTasks,
  marketDemandAuthorizedExportPackDownloadUrl,
  marketDemandCollectorDispatchPackZipDownloadUrl,
  marketDemandCollectorExecutionCockpitDownloadUrl,
  marketDemandCollectionBlockersDownloadUrl,
  marketDemandCollectionBlockersCommandDownloadUrl,
  marketDemandFirstSampleLauncherDownloadUrl,
  marketDemandFirstSampleWorkbenchDownloadUrl,
  marketDemandPostCollectionCloseoutDownloadUrl,
  marketDemandCollectorFieldMappingDownloadUrl,
  marketDemandCollectorReturnGapChecklistDownloadUrl,
  marketDemandCollectorRunLedgerDownloadUrl,
  marketDemandCollectorSeedPackDownloadUrl,
  marketDemandCollectorTaskCardsDownloadUrl,
  marketDemandCommentAccessAuditDownloadUrl,
  marketDemandCollectionExecutionPackDownloadUrl,
  marketDemandCollectionHandoffDownloadUrl,
  marketDemandCollectionReadinessDownloadUrl,
  marketDemandCollectionWorkorderDownloadUrl,
  marketDemandCloseoutDownloadUrl,
  marketDemandCompletionAuditDownloadUrl,
  marketDemandEvidenceSnapshotDownloadUrl,
  marketDemandDropboxTemplateDownloadUrl,
  marketDemandDropboxTemplatesDownloadUrl,
  marketDemandGapPlaybookDownloadUrl,
  marketDemandIntakeChecklistDownloadUrl,
  marketDemandMediaCrawlerRunbookDownloadUrl,
  marketDemandMediaCrawlerCommandPackVerifyDownloadUrl,
  marketDemandMediaCrawlerRunDiagnosisDownloadUrl,
  marketDemandOperatorConsoleDownloadUrl,
  marketDemandOctopusAnalysisDownloadUrl,
  marketDemandTouchpointAuditDownloadUrl,
  marketDemandTrafficRadarCollectionTemplateUrl,
  marketDemandTrafficRadarDownloadUrl,
  marketDemandTrafficRadarMatrixDownloadUrl,
  PLATFORM_LABELS,
  promoteMarketDemandCandidate,
  promoteMarketDemandCandidates,
  runMarketDemandCloseout,
  runMarketDemandLocalExportDiscovery,
  searchMarketDemandCandidates,
  stageMarketDemandCollectorDispatchReturns,
  stageMarketDemandLocalReadyExports,
  STATUS_LABELS,
  updateMarketDemandSession,
  uploadMarketDemandCollectorDispatchReturnFiles,
  uploadMarketDemandDropboxBulkTemplateFile,
  uploadMarketDemandDropboxFile,
  uploadMarketDemandMediaCrawlerArchive,
  type MarketDemandDashboard,
  type MarketDemandAuditTrail,
  type MarketDemandRadarCandidate,
  type MarketDemandDownloadSession,
  type MarketDemandReport,
  type MarketDemandSource,
  type MarketPlatform,
  type MarketDemandCollectorNormalization,
  type MarketDemandCollectionExecutionPack,
  type MarketDemandCollectionBlockers,
  type MarketDemandCollectionLineInsight,
  type MarketDemandCollectionWorkorder,
  type MarketDemandCloseoutSummary,
  type MarketDemandCompletionAudit,
  type MarketDemandEvidenceSnapshot,
  type MarketDemandCompletionGateStatus,
  type MarketDemandCollectorDispatchPack,
  type MarketDemandCollectorExecutionCockpit,
  type MarketDemandFirstSampleWorkbench,
  type MarketDemandMediaCrawlerCommandPackVerification,
  type MarketDemandCollectorDispatchReturnStageResult,
  type MarketDemandCollectorDispatchReturnUploadResult,
  type MarketDemandCollectorRunLedger,
  type MarketDemandCollectorReturnGapChecklist,
  type MarketDemandDropboxBulkTemplateUploadResult,
  type MarketDemandDropboxStatus,
  type MarketDemandDropboxTaskStatus,
  type MarketDemandGapPlaybook,
  type MarketDemandIntakeChecklist,
  type MarketDemandMediaCrawlerInstallResult,
  type MarketDemandTouchpointAudit,
  type MarketDemandTouchpointReplacementImportResult,
  type MarketDemandBulkTemplateAuditStatus,
  type MarketDemandLocalExportDiscovery,
  type MarketDemandTrafficRadar,
  type MarketDemandTrafficRadarMatrix,
  type MarketDemandTrafficRadarTouchpointStatus,
} from '../api/market-demand'
import {
  IconDatabase,
  IconPlus,
  IconRefresh,
  IconSearchGrid,
  IconSparkle,
  IconToolbox,
  IconUpload,
} from '../components/Icons'
import './MarketDemand.css'

const PLATFORM_ORDER: MarketPlatform[] = [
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
]

const CATEGORY_LABELS: Record<string, string> = {
  feature: '功能需求',
  price: '价格敏感',
  workflow: '流程效率',
  quality: '质量稳定',
  service: '服务交付',
  trust: '安全信任',
  purchase: '采购意向',
  unknown: '未归类',
}

function formatNumber(value: number) {
  return new Intl.NumberFormat('zh-CN').format(value)
}

function coverageLabel(value: number, total: number) {
  const percent = total > 0 ? Math.round((value / total) * 100) : 0
  return `${formatNumber(value)}/${formatNumber(total)} · ${percent}%`
}

function formatDate(value?: string) {
  if (!value) return '暂无'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

function gateStatusLabel(status: MarketDemandCompletionGateStatus) {
  if (status === 'pass') return '通过'
  if (status === 'warn') return '提示'
  return '未通过'
}

function mediaCrawlerDiagnosisStatusLabel(status: string) {
  const labels: Record<string, string> = {
    ready: '已就绪',
    'needs-review': '需复核',
    'no-run-log': '未运行',
    'failed-cdp': '浏览器连接失败',
    'failed-login': '登录未完成',
    'failed-risk-verification': '需人工验证',
    'failed-qrcode': '二维码失败',
    'ran-no-output': '无输出',
    failed: '运行失败',
    missing: '缺失',
  }
  return labels[status] ?? (status || '暂无诊断')
}

function platformAuthStatusLabel(status: string) {
  const labels: Record<string, string> = {
    'cookie-hint-present': '有登录提示',
    'no-cookie-hint': '未登录',
    'cdp-unavailable': '浏览器未连接',
  }
  return labels[status] ?? (status || '暂无授权状态')
}

function platformLoginConfirmationLabel(platform: MarketDemandEvidenceSnapshot['requiredPlatforms'][number]) {
  if (!platform.loginConfirmed) return 'login unconfirmed'
  if (!platform.loginConfirmedAfterFailure) return 'login confirmation stale'
  return 'login confirmed'
}

function EvidenceSnapshotDiagnosis({ evidenceSnapshot }: { evidenceSnapshot: MarketDemandEvidenceSnapshot }) {
  return (
    <div className="completion-diagnosis">
      <div className="completion-diagnosis-head">
        <strong>MediaCrawler 诊断</strong>
        <span>
          失败登录 {formatNumber(evidenceSnapshot.mediaCrawlerDiagnosis.failedLogin)} · 未运行{' '}
          {formatNumber(evidenceSnapshot.mediaCrawlerDiagnosis.noRunLog)} · ready{' '}
          {formatNumber(evidenceSnapshot.mediaCrawlerDiagnosis.ready)}
        </span>
        <span>
          授权提示 {formatNumber(evidenceSnapshot.platformAuth.cookieHintPresent)} / 未登录{' '}
          {formatNumber(evidenceSnapshot.platformAuth.noCookieHint)}
        </span>
        <span>
          login confirmed {formatNumber(evidenceSnapshot.platformAuth.loginConfirmedAfterFailure)} /{' '}
          {formatNumber(evidenceSnapshot.requiredPlatforms.length)}
        </span>
        <span
          className={
            evidenceSnapshot.mediaCrawlerDiagnosis.cdp.accessible
              ? 'completion-cdp-status online'
              : 'completion-cdp-status offline'
          }
        >
          CDP {evidenceSnapshot.mediaCrawlerDiagnosis.cdp.accessible ? '已连接' : '未连接'} ·{' '}
          {formatNumber(evidenceSnapshot.mediaCrawlerDiagnosis.cdp.port || 9222)}
        </span>
        <a href={marketDemandEvidenceSnapshotDownloadUrl()}>证据快照</a>
        <a href={marketDemandMediaCrawlerRunDiagnosisDownloadUrl()}>诊断 Markdown</a>
      </div>
      <div className="completion-diagnosis-grid">
        {evidenceSnapshot.requiredPlatforms.map((platform) => (
          <article className={`completion-diagnosis-card ${platform.diagnosisStatus || 'missing'}`} key={platform.platform}>
            <div>
              <strong>{platform.label}</strong>
              <span>
                {mediaCrawlerDiagnosisStatusLabel(platform.diagnosisStatus)} / {platformAuthStatusLabel(platform.authStatus)} /{' '}
                {platformLoginConfirmationLabel(platform)}
              </span>
            </div>
            <p>
              {platform.loginConfirmationNextAction || platform.authNextAction || platform.diagnosisNextAction || 'Waiting for collection diagnosis.'}
            </p>
            <small>
              {platform.nextSeed || platform.saveDataPath}
              {platform.loginConfirmedAt ? ` / ${formatDate(platform.loginConfirmedAt)}` : ''}
              {platform.authCookieHints.length ? ` · ${platform.authCookieHints.join(', ')}` : ''}
            </small>
          </article>
        ))}
      </div>
    </div>
  )
}

function dropboxStatusLabel(status: MarketDemandDropboxTaskStatus) {
  if (status === 'imported') return '已入库'
  if (status === 'ready') return '可导入'
  if (status === 'present') return '已投递'
  if (status === 'needs-review') return '需复核'
  return '缺文件'
}

function bulkTemplateAuditStatusLabel(status: MarketDemandBulkTemplateAuditStatus) {
  if (status === 'ready') return '可回传'
  if (status === 'needs-review') return '需复核'
  if (status === 'unroutable') return '路由异常'
  return '空模板'
}

function dispatchReturnMatchLabel(method: string) {
  if (method === 'file-name') return '推荐文件名'
  if (method === 'seed-id') return '文件名种子'
  if (method === 'content-seed-id') return '内容种子'
  if (method === 'content-url') return '内容链接'
  if (method === 'content-title') return '内容标题'
  return method
}

function trafficTouchpointStatusLabel(status: MarketDemandTrafficRadarTouchpointStatus) {
  if (status === 'required-gap') return '缺口优先'
  if (status === 'dropbox-ready') return '投递箱 ready'
  if (status === 'imported') return '已入库'
  return '待选触点'
}

function closeoutOutputLabel(key: string) {
  const labels: Record<string, string> = {
    completionAuditMarkdown: '验收审计 MD',
    completionAuditJson: '验收审计 JSON',
    octopusMarkdown: '线路分析 MD',
    octopusJson: '线路分析 JSON',
    octopusCsv: '线路分析 CSV',
    handoffMarkdown: '采集交付包 MD',
    handoffJson: '采集交付包 JSON',
    closeoutMarkdown: '收口摘要 MD',
    closeoutJson: '收口摘要 JSON',
  }
  return labels[key] ?? key
}

function auditActionLabel(action: string) {
  const labels: Record<string, string> = {
    'collection-dropbox.upload': '投递上传',
    'collection-dropbox.upload.failed': '投递失败',
    'collection-dropbox.import': '投递入库',
    'collection-dropbox.import.failed': '入库失败',
    'collection-dropbox.import-ready': 'ready 批量入库',
    'collection-dropbox.import-ready.failed': '批量入库失败',
    'observations.collector-normalize.preview': '采集器预检',
    'observations.collector-import': '采集器导入',
    'observations.collector-import.failed': '采集器导入失败',
    'observations.import': '评论导入',
    'observations.import.failed': '评论导入失败',
    'report.generate': '报告生成',
    'closeout.run': '收口流水线',
    'closeout.run.failed': '收口失败',
    'local-export-discovery.run': '本机导出发现',
    'local-export-discovery.run.failed': '导出发现失败',
    'local-export-discovery.stage-ready': '发现文件投递',
    'local-export-discovery.stage-ready.failed': '发现文件投递失败',
    'collector-run-ledger.import': '采集进度导入',
    'collector-run-ledger.import.failed': '采集进度导入失败',
    'collector-dispatch-pack.export': '派发包生成',
    'collector-dispatch-pack.export.failed': '派发包生成失败',
    'collector-dispatch-pack.stage-returns': '派发回传投递',
    'collector-dispatch-pack.stage-returns.failed': '派发回传失败',
    'collector-dispatch-pack.upload-returns': '派发回传上传',
    'collector-dispatch-pack.upload-returns.failed': '回传上传失败',
  }
  return labels[action] ?? action
}

function auditTone(action: string) {
  if (action.includes('failed')) return 'fail'
  if (action.includes('import')) return 'ready'
  if (action.includes('upload') || action.includes('preview')) return 'present'
  return 'neutral'
}

function auditPayloadSummary(payload: unknown) {
  if (!payload || typeof payload !== 'object') return ''
  const data = payload as Record<string, unknown>
  const parts = [
    textPart(data.platform),
    textPart(data.sourceName),
    textPart(data.originalFileName),
    textPart(data.savedFileName),
    textPart(data.status),
    countPart('接收', data.acceptedCount),
    countPart('跳过', data.skippedCount),
    countPart('标准化', data.normalizedRows),
    countPart('ready', data.readyCount),
    countPart('失败', data.failedCount),
    countPart('需恢复', data.needsResume),
    countPart('种子', data.seeds),
    countPart('投递', data.staged),
    countPart('缺失', data.missing),
    countPart('需复核', data.needsReview),
    textPart(data.outputDir),
    textPart(data.error),
  ].filter(Boolean)
  return parts.join(' · ')
}

function textPart(value: unknown) {
  return typeof value === 'string' && value.trim() ? value.trim() : ''
}

function countPart(label: string, value: unknown) {
  return typeof value === 'number' ? `${label} ${formatNumber(value)}` : ''
}

function sourceName(source: MarketDemandSource) {
  return `${source.name} · ${PLATFORM_LABELS[source.platform]}`
}

type WhbOctopusMode = 'idle' | 'searching' | 'processing' | 'complete'
type WhbOctopusNodeTone = 'offline' | 'queued' | 'active' | 'complete' | 'warning'

type WhbOctopusSignal = {
  platform: MarketPlatform
  label: string
  tone: WhbOctopusNodeTone
  value: number
}

type WhbOctopusPlatformCue = {
  platform: MarketPlatform
  label?: string
  tone: WhbOctopusNodeTone
  value: number
}

const OCTOPUS_PLATFORM_SLOTS: Array<{
  platform: MarketPlatform
  label: string
  x: number
  y: number
  labelX: number
  labelY: number
  path: string
}> = [
  { platform: 'wechat', label: '\u516c\u4f17\u53f7', x: 86, y: 93, labelX: 42, labelY: 72, path: 'M210 150 C172 114 135 96 86 93' },
  { platform: 'weibo', label: '\u5fae\u535a', x: 135, y: 42, labelX: 104, labelY: 23, path: 'M225 118 C199 72 177 48 135 42' },
  { platform: 'xiaohongshu', label: '\u5c0f\u7ea2\u4e66', x: 222, y: 34, labelX: 174, labelY: 17, path: 'M250 106 C244 72 236 46 222 34' },
  { platform: 'douyin', label: '\u6296\u97f3', x: 308, y: 34, labelX: 286, labelY: 17, path: 'M274 106 C282 70 293 45 308 34' },
  { platform: 'kuaishou', label: '\u5feb\u624b', x: 396, y: 86, labelX: 386, labelY: 65, path: 'M302 122 C336 83 363 84 396 86' },
  { platform: 'bilibili', label: 'B\u7ad9', x: 430, y: 164, labelX: 436, labelY: 168, path: 'M318 162 C358 155 392 160 430 164' },
  { platform: 'zhihu', label: '\u77e5\u4e4e', x: 356, y: 274, labelX: 352, labelY: 302, path: 'M302 210 C336 230 350 252 356 274' },
  { platform: 'other', label: '\u5176\u4ed6', x: 164, y: 274, labelX: 118, labelY: 302, path: 'M220 210 C185 230 169 252 164 274' },
]

function buildWhbOctopusSignals(
  lines: MarketDemandCollectionLineInsight[],
  ledger?: MarketDemandCollectorRunLedger | null,
  platformCues: WhbOctopusPlatformCue[] = [],
): WhbOctopusSignal[] {
  const byPlatform = new Map<MarketPlatform, MarketDemandCollectionLineInsight>()
  for (const line of lines) {
    const existing = byPlatform.get(line.platform)
    if (!existing || octopusLineScore(line) > octopusLineScore(existing)) {
      byPlatform.set(line.platform, line)
    }
  }

  const ledgerByPlatform = new Map(ledger?.platforms.map((platform) => [platform.platform, platform]) ?? [])
  const cueByPlatform = new Map(platformCues.map((cue) => [cue.platform, cue]))

  return OCTOPUS_PLATFORM_SLOTS.map((slot) => {
    const line = byPlatform.get(slot.platform)
    const ledgerPlatform = ledgerByPlatform.get(slot.platform)
    const cue = cueByPlatform.get(slot.platform)
    const lineTone = line ? octopusToneForLine(line) : 'offline'
    const ledgerTone = ledgerPlatform ? octopusToneForLedgerPlatform(ledgerPlatform) : 'offline'
    const cueTone = cue?.tone ?? 'offline'
    if (!line && !ledgerPlatform && !cue) return { platform: slot.platform, label: slot.label, tone: 'offline', value: 0 }
    return {
      platform: slot.platform,
      label: ledgerPlatform?.label ?? cue?.label ?? (line ? PLATFORM_LABELS[line.platform] : undefined) ?? slot.label,
      tone: strongestOctopusTone([lineTone, ledgerTone, cueTone]),
      value:
        (line ? line.sampleCount + line.demandSignalCount + line.dropboxReadyCount + line.dropboxImportedCount : 0) +
        (ledgerPlatform
          ? ledgerPlatform.currentCommentRows +
            ledgerPlatform.currentReplyRows +
            ledgerPlatform.running +
            ledgerPlatform.partial +
            ledgerPlatform.completed
          : 0) +
        (cue?.value ?? 0),
    }
  })
}

function octopusLineScore(line: MarketDemandCollectionLineInsight) {
  return (
    line.dropboxImportedCount * 1000 +
    line.dropboxReadyCount * 500 +
    line.demandSignalCount * 5 +
    line.sampleCount +
    line.touchpointCount
  )
}

function octopusToneForLine(line: MarketDemandCollectionLineInsight): WhbOctopusNodeTone {
  if (line.dropboxNeedsReviewCount > 0) return 'warning'
  if (line.lineStatus === 'evidence-ready' || line.dropboxImportedCount > 0) return 'complete'
  if (line.lineStatus === 'collecting' || line.dropboxReadyCount > 0 || line.dropboxTaskCount > 0) return 'active'
  if (line.lineStatus === 'ready-to-collect' || line.touchpointCount > 0) return 'queued'
  return 'offline'
}

function octopusToneForLedgerPlatform(platform: MarketDemandCollectorRunLedger['platforms'][number]): WhbOctopusNodeTone {
  if (platform.failed > 0 || platform.stalled > 0 || platform.partial > 0) return 'warning'
  if (platform.running > 0) return 'active'
  if (platform.completed > 0 && platform.completed >= platform.taskCount) return 'complete'
  if (platform.completed > 0 || platform.currentCommentRows > 0 || platform.currentReplyRows > 0) return 'active'
  if (platform.queued > 0 || platform.taskCount > 0) return 'queued'
  return 'offline'
}

function strongerOctopusTone(left: WhbOctopusNodeTone, right: WhbOctopusNodeTone): WhbOctopusNodeTone {
  const priority: Record<WhbOctopusNodeTone, number> = {
    offline: 0,
    queued: 1,
    complete: 2,
    active: 3,
    warning: 4,
  }
  return priority[right] > priority[left] ? right : left
}

function strongestOctopusTone(tones: WhbOctopusNodeTone[]): WhbOctopusNodeTone {
  return tones.reduce((strongest, tone) => strongerOctopusTone(strongest, tone), 'offline')
}

function buildWhbOctopusPlatformCues({
  collectionExecutionPack,
  collectionWorkorder,
  collectorDispatchPack,
  collectorExecutionCockpit,
  collectorDispatchReturnStage,
  collectorReturnGapChecklist,
  dropboxStatus,
  trafficRadar,
  trafficRadarMatrix,
}: {
  collectionExecutionPack?: MarketDemandCollectionExecutionPack | null
  collectionWorkorder?: MarketDemandCollectionWorkorder | null
  collectorDispatchPack?: MarketDemandCollectorDispatchPack | null
  collectorExecutionCockpit?: MarketDemandCollectorExecutionCockpit | null
  collectorDispatchReturnStage?: MarketDemandCollectorDispatchReturnStageResult | null
  collectorReturnGapChecklist?: MarketDemandCollectorReturnGapChecklist | null
  dropboxStatus?: MarketDemandDropboxStatus | null
  trafficRadar?: MarketDemandTrafficRadar | null
  trafficRadarMatrix?: MarketDemandTrafficRadarMatrix | null
}): WhbOctopusPlatformCue[] {
  const cues = new Map<MarketPlatform, WhbOctopusPlatformCue>()
  const addCue = (cue: WhbOctopusPlatformCue) => {
    if (cue.value <= 0 && cue.tone === 'offline') return
    const existing = cues.get(cue.platform)
    if (!existing) {
      cues.set(cue.platform, cue)
      return
    }
    cues.set(cue.platform, {
      platform: cue.platform,
      label: existing.label ?? cue.label,
      tone: strongerOctopusTone(existing.tone, cue.tone),
      value: existing.value + cue.value,
    })
  }

  for (const plan of trafficRadar?.platformPlans ?? []) {
    addCue({
      platform: plan.platform,
      label: plan.label,
      tone: plan.targetTouchpoints > 0 ? 'queued' : 'offline',
      value: plan.targetTouchpoints,
    })
  }

  for (const row of trafficRadarMatrix?.rows ?? []) {
    addCue({
      platform: row.platform,
      label: row.platformLabel,
      tone: octopusToneForTrafficTouchpoint(row.status),
      value: 1 + row.targetCommentRows + row.targetReplyRows,
    })
  }

  for (const platform of collectionExecutionPack?.platforms ?? []) {
    addCue({
      platform: platform.platform,
      label: platform.label,
      tone: octopusToneForExecutionPlatform(platform),
      value:
        platform.taskCount +
        platform.readyCount +
        platform.localReady +
        platform.localStageable +
        platform.targetCommentRows +
        platform.targetReplyRows,
    })
  }

  for (const item of collectionWorkorder?.items ?? []) {
    addCue({
      platform: item.platform,
      label: item.platformLabel,
      tone: octopusToneForWorkorderStatus(item.status),
      value: 1 + item.rawRows + item.normalizedRows + item.replyRows + item.targetCommentRows + item.targetReplyRows,
    })
  }

  for (const platform of collectorDispatchPack?.platforms ?? []) {
    addCue({
      platform: platform.platform,
      label: platform.label,
      tone: platform.seedCount > 0 ? 'queued' : 'offline',
      value: platform.seedCount + platform.targetCommentRows + platform.targetReplyRows,
    })
  }

  for (const platform of collectorExecutionCockpit?.platforms ?? []) {
    addCue({
      platform: platform.platform,
      label: platform.label,
      tone: octopusToneForExecutionCockpitPlatform(platform),
      value: platform.seeds + platform.ready + platform.normalizedRows + platform.replyRows,
    })
  }

  for (const item of collectorDispatchReturnStage?.items ?? []) {
    addCue({
      platform: item.platform,
      label: item.platformLabel,
      tone: octopusToneForDispatchReturnStatus(item.status),
      value: 1 + item.normalizedRows + item.replyRows,
    })
  }

  for (const item of collectorReturnGapChecklist?.items ?? []) {
    addCue({
      platform: item.platform,
      label: item.platformLabel,
      tone: octopusToneForDispatchReturnStatus(item.status),
      value: 1 + item.normalizedRows + item.replyRows + item.targetCommentRows + item.targetReplyRows,
    })
  }

  for (const platform of dropboxStatus?.platforms ?? []) {
    addCue({
      platform: platform.platform,
      label: platform.label,
      tone: octopusToneForDropboxPlatform(platform),
      value: platform.tasks + platform.filesPresent + platform.ready + platform.targetCommentRows + platform.targetReplyRows,
    })
  }

  for (const task of dropboxStatus?.tasks ?? []) {
    addCue({
      platform: task.platform,
      label: task.label,
      tone: octopusToneForDropboxTaskStatus(task.status),
      value: 1 + task.rawRows + task.normalizedRows + task.replyRows + task.targetCommentRows + task.targetReplyRows,
    })
  }

  return Array.from(cues.values())
}

function octopusToneForTrafficTouchpoint(status: MarketDemandTrafficRadarTouchpointStatus): WhbOctopusNodeTone {
  if (status === 'imported') return 'complete'
  if (status === 'dropbox-ready') return 'active'
  return 'queued'
}

function octopusToneForExecutionPlatform(
  platform: MarketDemandCollectionExecutionPack['platforms'][number],
): WhbOctopusNodeTone {
  if (platform.auditStatus === 'needs-review') return 'warning'
  if (platform.readyCount > 0 || platform.localReady > 0 || platform.localStageable > 0) return 'active'
  if (platform.taskCount > 0) return 'queued'
  return 'offline'
}

function octopusToneForExecutionCockpitPlatform(
  platform: MarketDemandCollectorExecutionCockpit['platforms'][number],
): WhbOctopusNodeTone {
  if (platform.needsReview > 0) return 'warning'
  if (platform.ready > 0 || platform.normalizedRows > 0 || platform.replyRows > 0) return 'active'
  if (platform.seeds > 0 || platform.missing > 0) return 'queued'
  return 'offline'
}

function octopusToneForWorkorderStatus(status: string): WhbOctopusNodeTone {
  if (status === 'needs-review') return 'warning'
  if (status === 'imported') return 'complete'
  if (status === 'ready' || status === 'present' || status === 'already-present' || status === 'staged') return 'active'
  if (status === 'missing' || status === 'queued') return 'queued'
  return status.includes('review') ? 'warning' : 'queued'
}

function octopusToneForDispatchReturnStatus(status: MarketDemandCollectorDispatchReturnStageResult['items'][number]['status']): WhbOctopusNodeTone {
  if (status === 'needs-review' || status === 'skipped-empty') return 'warning'
  if (status === 'ready' || status === 'staged' || status === 'already-present') return 'active'
  return 'queued'
}

function octopusToneForDropboxPlatform(platform: MarketDemandDropboxStatus['platforms'][number]): WhbOctopusNodeTone {
  if (platform.ready > 0 || platform.filesPresent > 0) return 'active'
  if (platform.tasks > 0 || platform.missing > 0) return 'queued'
  return 'offline'
}

function octopusToneForDropboxTaskStatus(status: MarketDemandDropboxTaskStatus): WhbOctopusNodeTone {
  if (status === 'needs-review') return 'warning'
  if (status === 'imported') return 'complete'
  if (status === 'ready' || status === 'present') return 'active'
  return 'queued'
}

function WhbOctopusRadar({
  mode,
  signals,
  compact = false,
  className = '',
}: {
  mode: WhbOctopusMode
  signals: WhbOctopusSignal[]
  compact?: boolean
  className?: string
}) {
  const signalByPlatform = new Map(signals.map((signal) => [signal.platform, signal]))
  const modeLabel =
    mode === 'complete'
      ? '\u5904\u7406\u5b8c\u6210'
      : mode === 'processing'
        ? '\u5904\u7406\u8bc4\u8bba\u4e2d'
        : mode === 'searching'
          ? '\u641c\u7d22\u8bc4\u8bba\u4e2d'
          : '\u5f85\u91c7\u96c6'

  return (
    <div className={`whb-octopus-radar ${mode} ${compact ? 'compact' : ''} ${className}`.trim()}>
      <svg viewBox={compact ? '150 28 240 260' : '0 0 520 326'} role="img" aria-label={`WHB 八爪鱼需求雷达，${modeLabel}`}>
        <g className="whb-octopus-grid" aria-hidden="true">
          <circle cx="260" cy="160" r="116" />
          <circle cx="260" cy="160" r="74" />
          <path d="M48 160 H472" />
          <path d="M260 18 V304" />
        </g>
        <g className="whb-octopus-arms">
          {OCTOPUS_PLATFORM_SLOTS.map((slot) => {
            const signal = signalByPlatform.get(slot.platform)
            const tone = signal?.tone ?? 'offline'
            return (
              <g
                className={`whb-octopus-arm ${tone}`}
                key={slot.platform}
                aria-label={`${signal?.label ?? slot.label} ${tone}`}
              >
                <path d={slot.path} />
                <circle cx={slot.x} cy={slot.y} r="8" />
                {!compact ? (
                  <text x={slot.labelX} y={slot.labelY}>
                    {signal?.label ?? slot.label}
                  </text>
                ) : null}
              </g>
            )
          })}
        </g>
        <g className="whb-octopus-body">
          <path d="M194 155 C194 94 224 68 260 68 C296 68 326 94 326 155 C326 217 300 246 260 246 C220 246 194 217 194 155 Z" />
          <g className="whb-octopus-eyes">
            <g className="whb-octopus-eye-set left">
              <circle className="whb-octopus-eye" cx="238" cy="134" r="16" />
              <circle className="whb-octopus-pupil" cx="238" cy="134" r="6" />
            </g>
            <g className="whb-octopus-eye-set right">
              <circle className="whb-octopus-eye" cx="282" cy="134" r="16" />
              <circle className="whb-octopus-pupil" cx="282" cy="134" r="6" />
            </g>
          </g>
          <text className="whb-octopus-core" x="260" y="190" textAnchor="middle">
            WHB
          </text>
        </g>
        {!compact ? (
          <g className="whb-octopus-status">
            <rect x="190" y="268" width="140" height="28" rx="4" />
            <text x="260" y="287" textAnchor="middle">
              {modeLabel}
            </text>
          </g>
        ) : null}
      </svg>
    </div>
  )
}

function CollectorExecutionCockpitSummary({
  cockpit,
}: {
  cockpit: MarketDemandCollectorExecutionCockpit
}) {
  const seedPreview = cockpit.seeds.filter((seed) => seed.auditStatus !== 'ready').slice(0, 6)

  return (
    <div className="collector-cockpit-summary">
      <div className="collector-cockpit-head">
        <span>执行看板 {formatDate(cockpit.generatedAt)}</span>
        <strong>
          ready {formatNumber(cockpit.summary.outputReady)} / missing {formatNumber(cockpit.summary.outputMissing)}
        </strong>
        <span>需复核 {formatNumber(cockpit.summary.outputNeedsReview)}</span>
        <span>
          评论/回复 {formatNumber(cockpit.summary.outputRows)}/{formatNumber(cockpit.summary.outputReplies)}
        </span>
        <span>台账计划 {formatNumber(cockpit.summary.ledgerPlannedRows)}</span>
      </div>
      <div className="collector-cockpit-platforms">
        {cockpit.platforms.map((platform) => (
          <article className="collector-cockpit-platform" key={platform.platform}>
            <div>
              <strong>{platform.label}</strong>
              <span>
                {formatNumber(platform.ready)}/{formatNumber(platform.seeds)}
              </span>
            </div>
            <div className="dropbox-task-meta">
              <span>缺失 {formatNumber(platform.missing)}</span>
              <span>复核 {formatNumber(platform.needsReview)}</span>
              <span>评论 {formatNumber(platform.normalizedRows)}</span>
              <span>回复 {formatNumber(platform.replyRows)}</span>
            </div>
            <small>{platform.runAllCommand}</small>
          </article>
        ))}
      </div>
      {seedPreview.length ? (
        <div className="collector-cockpit-seeds">
          {seedPreview.map((seed) => (
            <article className={`collector-cockpit-seed ${seed.auditStatus}`} key={seed.seedId}>
              <div>
                <strong>{seed.platformLabel}</strong>
                <span>{seed.seedId}</span>
                <em>{seed.auditStatus}</em>
              </div>
              <p>{seed.nextAction}</p>
              <small>{seed.commandPath}</small>
            </article>
          ))}
        </div>
      ) : (
        <div className="empty-state compact">执行看板暂无待处理触点</div>
      )}
    </div>
  )
}

function FirstSampleWorkbenchSummary({
  workbench,
}: {
  workbench: MarketDemandFirstSampleWorkbench
}) {
  const firstCommand = workbench.workflow.find((item) => item.step === 2)?.command ?? workbench.workflow[0]?.command

  return (
    <div className="collector-cockpit-summary first-sample-summary">
      <div className="collector-cockpit-head">
        <span>首轮样本 {formatDate(workbench.generatedAt)}</span>
        <strong>
          平台 {formatNumber(workbench.summary.firstSamplePlatforms)} / ready{' '}
          {formatNumber(workbench.summary.currentOutputReady)}
        </strong>
        <span>missing {formatNumber(workbench.summary.currentOutputMissing)}</span>
        <span>
          目标评论/回复 {formatNumber(workbench.summary.targetCommentRows)}/
          {formatNumber(workbench.summary.targetReplyRows)}
        </span>
      </div>
      <div className="collector-cockpit-seeds first-sample-rows">
        {workbench.rows.map((row) => (
          <article className={`collector-cockpit-seed ${row.auditStatus}`} key={row.seedId}>
            <div>
              <strong>{row.platformLabel}</strong>
              <span>{row.mode === 'search' ? '搜索' : '详情'}</span>
              <em>{row.auditStatus}</em>
            </div>
            <p>{row.taskName}</p>
            <small>
              目标 {formatNumber(row.targetCommentRows)}/{formatNumber(row.targetReplyRows)} · 当前{' '}
              {formatNumber(row.normalizedRows)}/{formatNumber(row.replyRows)}
            </small>
            <small>{row.commandPath}</small>
          </article>
        ))}
      </div>
      {firstCommand ? <div className="collector-cockpit-command">{firstCommand}</div> : null}
    </div>
  )
}

function CollectionBlockersSummary({
  blockers,
  uploadingDropFilePath,
  onUpload,
}: {
  blockers: MarketDemandCollectionBlockers
  uploadingDropFilePath: string
  onUpload: (event: ChangeEvent<HTMLInputElement>, dropFilePath: string) => void
}) {
  const rows = blockers.rows.slice(0, 4)

  return (
    <div className={`collector-cockpit-summary collection-blockers-summary ${blockers.status}`}>
      <div className="collector-cockpit-head">
        <span>采集阻塞 {formatDate(blockers.generatedAt)}</span>
        <strong>{blockers.status}</strong>
        <span>缺口 {blockers.summary.missingRequiredPlatforms.map((platform) => PLATFORM_LABELS[platform]).join(' / ') || '暂无'}</span>
        <span>
          首采目标 {formatNumber(blockers.summary.targetCommentRows)}/
          {formatNumber(blockers.summary.targetReplyRows)}
        </span>
        <a href={marketDemandCollectionBlockersDownloadUrl('md')}>战情单</a>
        <a href={marketDemandCollectionBlockersDownloadUrl('csv')}>CSV</a>
        <a href={marketDemandCollectionBlockersCommandDownloadUrl()}>刷新器</a>
      </div>
      <div className="collector-cockpit-seeds collection-blocker-rows">
        {rows.map((row) => (
          <article className={`collector-cockpit-seed ${row.auditStatus}`} key={`${row.platform}-${row.seedId}`}>
            <div>
              <strong>{row.platformLabel}</strong>
              <span>{row.seedId || row.mode || '未派单'}</span>
              <em>{row.auditStatus}</em>
            </div>
            <p>{row.taskName || row.action}</p>
            <small>
              目标 {formatNumber(row.targetCommentRows)}/{formatNumber(row.targetReplyRows)} · 当前{' '}
              {formatNumber(row.normalizedRows)}/{formatNumber(row.replyRows)}
            </small>
            <small>{row.commandPath || row.action}</small>
            <small>{row.saveDataPath}</small>
            {row.dropFilePath ? (
              <div className="collection-blocker-actions">
                <a className="workorder-template" href={marketDemandDropboxTemplateDownloadUrl(row.dropFilePath)}>
                  模板
                </a>
                <label className={`workorder-upload ${uploadingDropFilePath === row.dropFilePath ? 'uploading' : ''}`}>
                  <IconUpload size={13} />
                  <span>{uploadingDropFilePath === row.dropFilePath ? '上传中' : '上传导出'}</span>
                  <input
                    type="file"
                    disabled={Boolean(uploadingDropFilePath)}
                    onChange={(event) => onUpload(event, row.dropFilePath)}
                  />
                </label>
              </div>
            ) : null}
          </article>
        ))}
      </div>
      {blockers.nextActions[0] ? <div className="collector-cockpit-command">{blockers.nextActions[0]}</div> : null}
    </div>
  )
}

function MediaCrawlerCommandPackVerificationSummary({
  verification,
}: {
  verification: MarketDemandMediaCrawlerCommandPackVerification
}) {
  const failedChecks = verification.checks.filter((check) => check.status === 'fail').slice(0, 4)

  return (
    <div className={`collector-cockpit-summary command-verify-summary ${verification.status}`}>
      <div className="collector-cockpit-head">
        <span>命令校验 {formatDate(verification.generatedAt)}</span>
        <strong>
          {verification.status} {formatNumber(verification.summary.passed)}/
          {formatNumber(verification.summary.commands)}
        </strong>
        <span>失败 {formatNumber(verification.summary.failed)}</span>
        <span>{verification.runnerDir}</span>
      </div>
      {failedChecks.length ? (
        <div className="collector-cockpit-seeds command-verify-failures">
          {failedChecks.map((check) => (
            <article className="collector-cockpit-seed missing" key={check.seedId}>
              <div>
                <strong>{String(check.platform)}</strong>
                <span>{check.seedId}</span>
                <em>{check.mode}</em>
              </div>
              <p>{check.failures.join('; ')}</p>
              <small>{check.commandPath}</small>
            </article>
          ))}
        </div>
      ) : (
        <div className="collector-cockpit-command">
          {formatNumber(verification.summary.commands)} 条采集命令的关键词、详情 URL、输出文件名和保存目录已通过本地校验。
        </div>
      )}
    </div>
  )
}

export default function MarketDemand() {
  const [dashboard, setDashboard] = useState<MarketDemandDashboard | null>(null)
  const [completionAudit, setCompletionAudit] = useState<MarketDemandCompletionAudit | null>(null)
  const [evidenceSnapshot, setEvidenceSnapshot] = useState<MarketDemandEvidenceSnapshot | null>(null)
  const [dropboxStatus, setDropboxStatus] = useState<MarketDemandDropboxStatus | null>(null)
  const [collectionWorkorder, setCollectionWorkorder] = useState<MarketDemandCollectionWorkorder | null>(null)
  const [intakeChecklist, setIntakeChecklist] = useState<MarketDemandIntakeChecklist | null>(null)
  const [collectionExecutionPack, setCollectionExecutionPack] =
    useState<MarketDemandCollectionExecutionPack | null>(null)
  const [collectorRunLedger, setCollectorRunLedger] = useState<MarketDemandCollectorRunLedger | null>(null)
  const [touchpointAudit, setTouchpointAudit] = useState<MarketDemandTouchpointAudit | null>(null)
  const [closeout, setCloseout] = useState<MarketDemandCloseoutSummary | null>(null)
  const [localExportDiscovery, setLocalExportDiscovery] =
    useState<MarketDemandLocalExportDiscovery | null>(null)
  const [gapPlaybook, setGapPlaybook] = useState<MarketDemandGapPlaybook | null>(null)
  const [trafficRadar, setTrafficRadar] = useState<MarketDemandTrafficRadar | null>(null)
  const [trafficRadarMatrix, setTrafficRadarMatrix] = useState<MarketDemandTrafficRadarMatrix | null>(null)
  const [auditTrail, setAuditTrail] = useState<MarketDemandAuditTrail | null>(null)
  const [loading, setLoading] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [sourceForm, setSourceForm] = useState({
    platform: 'wechat' as MarketPlatform,
    name: '',
    url: '',
    keyword: '',
    priority: 3,
    tags: '',
  })
  const [radarForm, setRadarForm] = useState({
    query: '',
    platform: 'wechat' as MarketPlatform,
    limit: 20,
  })
  const [candidateText, setCandidateText] = useState('')
  const [selectedSourceId, setSelectedSourceId] = useState('')
  const [startPage, setStartPage] = useState(1)
  const [checkpointDrafts, setCheckpointDrafts] = useState<Record<string, number>>({})
  const [importFile, setImportFile] = useState<File | null>(null)
  const [importSourceId, setImportSourceId] = useState('')
  const [importPlatform, setImportPlatform] = useState<MarketPlatform>('wechat')
  const [importMode, setImportMode] = useState<'standard' | 'collector'>('standard')
  const [collectorPreview, setCollectorPreview] = useState<MarketDemandCollectorNormalization | null>(null)
  const [uploadingDropFilePath, setUploadingDropFilePath] = useState('')
  const [uploadingBulkTemplate, setUploadingBulkTemplate] = useState(false)
  const [previewingBulkTemplate, setPreviewingBulkTemplate] = useState(false)
  const [bulkTemplatePreview, setBulkTemplatePreview] =
    useState<MarketDemandDropboxBulkTemplateUploadResult | null>(null)
  const [touchpointReplacementImport, setTouchpointReplacementImport] =
    useState<MarketDemandTouchpointReplacementImportResult | null>(null)
  const [collectorDispatchPack, setCollectorDispatchPack] = useState<MarketDemandCollectorDispatchPack | null>(null)
  const [collectorExecutionCockpit, setCollectorExecutionCockpit] =
    useState<MarketDemandCollectorExecutionCockpit | null>(null)
  const [firstSampleWorkbench, setFirstSampleWorkbench] =
    useState<MarketDemandFirstSampleWorkbench | null>(null)
  const [collectionBlockers, setCollectionBlockers] =
    useState<MarketDemandCollectionBlockers | null>(null)
  const [mediaCrawlerCommandVerification, setMediaCrawlerCommandVerification] =
    useState<MarketDemandMediaCrawlerCommandPackVerification | null>(null)
  const [collectorDispatchReturnStage, setCollectorDispatchReturnStage] =
    useState<MarketDemandCollectorDispatchReturnStageResult | null>(null)
  const [collectorDispatchReturnUpload, setCollectorDispatchReturnUpload] =
    useState<MarketDemandCollectorDispatchReturnUploadResult | null>(null)
  const [collectorReturnGapChecklist, setCollectorReturnGapChecklist] =
    useState<MarketDemandCollectorReturnGapChecklist | null>(null)
  const [importingDropFilePath, setImportingDropFilePath] = useState('')
  const [importingReadyDropbox, setImportingReadyDropbox] = useState(false)
  const [importingTouchpointReplacements, setImportingTouchpointReplacements] = useState(false)
  const [importingCollectorRunLedger, setImportingCollectorRunLedger] = useState(false)
  const [exportingCollectorDispatchPack, setExportingCollectorDispatchPack] = useState(false)
  const [previewingCollectorDispatchReturns, setPreviewingCollectorDispatchReturns] = useState(false)
  const [stagingCollectorDispatchReturns, setStagingCollectorDispatchReturns] = useState(false)
  const [uploadingCollectorDispatchReturns, setUploadingCollectorDispatchReturns] = useState(false)
  const [uploadingMediaCrawlerArchive, setUploadingMediaCrawlerArchive] = useState(false)
  const [mediaCrawlerInstall, setMediaCrawlerInstall] = useState<MarketDemandMediaCrawlerInstallResult | null>(null)
  const [runningCloseout, setRunningCloseout] = useState(false)
  const [scanningLocalExports, setScanningLocalExports] = useState(false)
  const [stagingLocalExports, setStagingLocalExports] = useState(false)
  const [processingComments, setProcessingComments] = useState(false)
  const [octopusCompletePulseKey, setOctopusCompletePulseKey] = useState(0)

  const sources = dashboard?.sources ?? []
  const importSource = sources.find((source) => source.id === importSourceId)
  const sourceCapacity = dashboard ? `${dashboard.sources.length}/${dashboard.sourceLimit}` : '0/100'
  const openCandidates = dashboard?.candidates.filter((candidate) => candidate.status === 'new') ?? []
  const failedGateCount = completionAudit?.gates.filter((gate) => gate.status === 'fail').length ?? 0
  const passedGateCount = completionAudit?.gates.filter((gate) => gate.status === 'pass').length ?? 0
  const requiredPlatformEvidence =
    completionAudit?.platforms.filter((platform) => platform.requiredForCompletion) ?? []
  const dropboxPreviewTasks = dropboxStatus?.tasks.slice(0, 8) ?? []
  const workorderPreviewItems = collectionWorkorder?.items.slice(0, 8) ?? []
  const readyWorkorderCount = collectionWorkorder?.items.filter((item) => item.status === 'ready').length ?? 0
  const intakeMissingPlatforms =
    intakeChecklist?.missingRequiredPlatforms.map((platform) => PLATFORM_LABELS[platform] ?? platform) ?? []
  const intakePlatformPreview = intakeChecklist?.platforms ?? []
  const executionPlatformPreview = collectionExecutionPack?.platforms ?? []
  const collectorRunResumePreview =
    collectorRunLedger?.platforms
      .flatMap((platform) => platform.tasks)
      .filter((task) => task.needsResume || task.status === 'stalled' || task.status === 'partial')
      .slice(0, 4) ?? []
  const collectorRunPlatformPreview = collectorRunLedger?.platforms ?? []
  const touchpointIssuePreview = touchpointAudit?.issues.slice(0, 4) ?? []
  const closeoutMissingPlatforms =
    closeout?.completion.missingRequiredPlatforms.map((platform) => PLATFORM_LABELS[platform as MarketPlatform] ?? platform) ?? []
  const closeoutNextActions = closeout?.nextActions.slice(0, 4) ?? []
  const localExportPreviewFiles =
    localExportDiscovery?.files
      .filter((file) => !['ignored-artifact', 'not-comment-export'].includes(file.status))
      .slice(0, 6) ?? []
  const localExportStageableCount =
    localExportDiscovery?.files.filter((file) => file.canStage).length ?? 0
  const bulkTemplatePreviewFiles = bulkTemplatePreview?.previewFiles?.slice(0, 8) ?? []
  const bulkTemplatePreviewConflictCount =
    bulkTemplatePreview?.previewSummary?.conflicts ?? bulkTemplatePreview?.conflicts?.length ?? 0
  const bulkTemplateAuditStatus =
    bulkTemplatePreview?.templateAudit?.status ?? bulkTemplatePreview?.previewSummary?.auditStatus
  const collectorReturnGapItems =
    collectorReturnGapChecklist?.items
      .filter((item) => item.status === 'missing' || item.status === 'needs-review')
      .slice(0, 6) ?? []
  const collectionAuditEntries =
    auditTrail?.entries.filter((entry) => entry.action.startsWith('collection-dropbox')) ?? []
  const octopusSignals = useMemo(
    () =>
      buildWhbOctopusSignals(
        dashboard?.collectionLineInsights ?? [],
        collectorRunLedger,
        buildWhbOctopusPlatformCues({
          collectionExecutionPack,
          collectionWorkorder,
          collectorDispatchPack,
          collectorExecutionCockpit,
          collectorDispatchReturnStage,
          collectorReturnGapChecklist,
          dropboxStatus,
          trafficRadar,
          trafficRadarMatrix,
        }),
      ),
    [
      dashboard?.collectionLineInsights,
      collectionExecutionPack,
      collectionWorkorder,
      collectorDispatchPack,
      collectorDispatchReturnStage,
      collectorExecutionCockpit,
      collectorReturnGapChecklist,
      collectorRunLedger,
      dropboxStatus,
      trafficRadar,
      trafficRadarMatrix,
    ],
  )
  const collectorRunInProgress = Boolean(collectorRunLedger?.summary.running)
  const octopusSearching =
    loading ||
    scanningLocalExports ||
    previewingCollectorDispatchReturns ||
    exportingCollectorDispatchPack ||
    collectorRunInProgress
  const octopusProcessing =
    uploadingBulkTemplate ||
    previewingBulkTemplate ||
    Boolean(uploadingDropFilePath) ||
    Boolean(importingDropFilePath) ||
    importingReadyDropbox ||
    importingTouchpointReplacements ||
    importingCollectorRunLedger ||
    processingComments ||
    stagingCollectorDispatchReturns ||
    uploadingCollectorDispatchReturns ||
    uploadingMediaCrawlerArchive ||
    runningCloseout ||
    stagingLocalExports
  const octopusCompletePulse = octopusCompletePulseKey > 0
  const octopusMode: WhbOctopusMode = octopusProcessing
    ? 'processing'
    : octopusCompletePulse || completionAudit?.complete
      ? 'complete'
      : octopusSearching
        ? 'searching'
        : 'idle'

  const maxCategory = useMemo(
    () => Math.max(1, ...(dashboard?.categoryDistribution.map((item) => item.value) ?? [0])),
    [dashboard],
  )
  const maxStage = useMemo(
    () => Math.max(1, ...(dashboard?.stageDistribution.map((item) => item.value) ?? [0])),
    [dashboard],
  )

  const load = async () => {
    setLoading(true)
    setNotice(null)
    try {
      const secondaryRefresh = Promise.allSettled([
        getMarketDemandIntakeChecklist(6).then(setIntakeChecklist),
        getMarketDemandCollectionExecutionPack(6).then(setCollectionExecutionPack),
        getMarketDemandCollectorRunLedger(6).then(setCollectorRunLedger),
        getMarketDemandCollectorExecutionCockpit().then(setCollectorExecutionCockpit),
        getMarketDemandFirstSampleWorkbench().then(setFirstSampleWorkbench),
        getMarketDemandCollectionBlockers().then(setCollectionBlockers),
        getMarketDemandMediaCrawlerCommandPackVerification().then(setMediaCrawlerCommandVerification),
        getMarketDemandEvidenceSnapshot().then(setEvidenceSnapshot),
        getMarketDemandTouchpointAudit(6).then(setTouchpointAudit),
        getMarketDemandGapPlaybook(6).then(setGapPlaybook),
        getMarketDemandTrafficRadarMatrix(12).then(setTrafficRadarMatrix),
        getMarketDemandAudit(24).then(setAuditTrail),
      ])
      const [
        next,
        nextAudit,
        nextCloseout,
        nextDropbox,
        nextWorkorder,
        nextCollectorDispatchPack,
        nextCollectorDispatchReturns,
        nextCollectorReturnGapChecklist,
        nextTrafficRadar,
      ] = await Promise.all([
        getMarketDemandDashboard(),
        getMarketDemandCompletionAudit(),
        getMarketDemandCloseout(),
        getMarketDemandDropboxStatus(),
        getMarketDemandCollectionWorkorder(16),
        getLatestMarketDemandCollectorDispatchPack(),
        getMarketDemandCollectorDispatchReturns(),
        getMarketDemandCollectorReturnGapChecklist(),
        getMarketDemandTrafficRadar(),
      ])
      setDashboard(next)
      setCompletionAudit(nextAudit)
      setCloseout(nextCloseout)
      setDropboxStatus(nextDropbox)
      setCollectionWorkorder(nextWorkorder)
      setCollectorDispatchPack(nextCollectorDispatchPack)
      setCollectorDispatchReturnStage(nextCollectorDispatchReturns)
      setCollectorReturnGapChecklist(nextCollectorReturnGapChecklist)
      setTrafficRadar(nextTrafficRadar)
      void secondaryRefresh
      if (!selectedSourceId && next.sources[0]) {
        setSelectedSourceId(next.sources[0].id)
        setImportSourceId(next.sources[0].id)
        setImportPlatform(next.sources[0].platform)
        setStartPage(next.sources[0].lastCheckpointPage ?? 1)
      }
    } catch (error) {
      setNotice(error instanceof Error ? error.message : '加载失败')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  useEffect(() => {
    if (!octopusCompletePulseKey) return
    const timer = window.setTimeout(() => {
      setOctopusCompletePulseKey((current) => (current === octopusCompletePulseKey ? 0 : current))
    }, 2200)
    return () => window.clearTimeout(timer)
  }, [octopusCompletePulseKey])

  const markOctopusComplete = () => {
    setOctopusCompletePulseKey(Date.now())
  }

  const refreshAuditTrail = async () => {
    try {
      setAuditTrail(await getMarketDemandAudit(24))
    } catch {
      // The audit panel is operational telemetry; the main workflow should stay usable if it is unavailable.
    }
  }

  const refreshIntakeChecklist = async () => {
    try {
      setIntakeChecklist(await getMarketDemandIntakeChecklist(6))
    } catch {
      // The checklist is advisory; uploads and imports should not fail if this secondary refresh is unavailable.
    }
  }

  const refreshCollectionExecutionPack = async () => {
    try {
      setCollectionExecutionPack(await getMarketDemandCollectionExecutionPack(6))
    } catch {
      // The execution pack is advisory; primary collection actions stay usable if this refresh fails.
    }
  }

  const refreshCollectorRunLedger = async () => {
    try {
      setCollectorRunLedger(await getMarketDemandCollectorRunLedger(6))
    } catch {
      // The run ledger is operational telemetry; collection imports should stay usable if it is unavailable.
    }
  }

  const refreshCollectorDashboards = async () => {
    try {
      const [nextCockpit, nextFirstSample, nextBlockers, nextCommandVerification] = await Promise.allSettled([
        getMarketDemandCollectorExecutionCockpit(),
        getMarketDemandFirstSampleWorkbench(),
        getMarketDemandCollectionBlockers(),
        getMarketDemandMediaCrawlerCommandPackVerification(),
      ])
      if (nextCockpit.status === 'fulfilled') setCollectorExecutionCockpit(nextCockpit.value)
      if (nextFirstSample.status === 'fulfilled') setFirstSampleWorkbench(nextFirstSample.value)
      if (nextBlockers.status === 'fulfilled') setCollectionBlockers(nextBlockers.value)
      if (nextCommandVerification.status === 'fulfilled') {
        setMediaCrawlerCommandVerification(nextCommandVerification.value)
      }
    } catch {
      // Generated telemetry should not block primary collection actions.
    }
  }

  const refreshCollectionBlockers = async () => {
    try {
      setCollectionBlockers(await getMarketDemandCollectionBlockers())
    } catch {
      // The blocker board is operational telemetry; upload flow should stay usable if it is unavailable.
    }
  }

  const refreshTouchpointAudit = async () => {
    try {
      setTouchpointAudit(await getMarketDemandTouchpointAudit(6))
    } catch {
      // The touchpoint audit is advisory; primary collection actions stay usable if this refresh fails.
    }
  }

  const uploadDropboxFile = async (
    event: ChangeEvent<HTMLInputElement>,
    dropFilePath: string,
  ) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setUploadingDropFilePath(dropFilePath)
    setNotice(null)
    try {
      const result = await uploadMarketDemandDropboxFile({
        file,
        dropFilePath,
        overwrite: true,
      })
      setDropboxStatus(result.dropbox)
      setCollectionWorkorder(result.workorder)
      await refreshIntakeChecklist()
      await refreshCollectionExecutionPack()
      await refreshCollectionBlockers()
      await refreshTouchpointAudit()
      await refreshAuditTrail()
      const [nextAudit, nextCloseout, nextGapChecklist] = await Promise.allSettled([
        getMarketDemandCompletionAudit(),
        getMarketDemandCloseout(),
        getMarketDemandCollectorReturnGapChecklist(),
      ])
      if (nextAudit.status === 'fulfilled') setCompletionAudit(nextAudit.value)
      if (nextCloseout.status === 'fulfilled') setCloseout(nextCloseout.value)
      if (nextGapChecklist.status === 'fulfilled') setCollectorReturnGapChecklist(nextGapChecklist.value)
      setNotice(`已投递 ${file.name}，预检状态：${dropboxStatusLabel(result.task?.status ?? 'present')}`)
    } catch (error) {
      await refreshAuditTrail()
      setNotice(error instanceof Error ? error.message : '投递上传失败')
    } finally {
      setUploadingDropFilePath('')
    }
  }

  const uploadBulkTemplateFile = async (event: ChangeEvent<HTMLInputElement>, dryRun = false) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (dryRun) {
      setPreviewingBulkTemplate(true)
    } else {
      setUploadingBulkTemplate(true)
    }
    setNotice(null)
    setBulkTemplatePreview(null)
    try {
      const result = await uploadMarketDemandDropboxBulkTemplateFile({
        file,
        overwrite: true,
        dryRun,
      })
      setBulkTemplatePreview(result)
      if (!dryRun) {
        setDropboxStatus(result.dropbox)
        setCollectionWorkorder(result.workorder)
        await refreshIntakeChecklist()
        await refreshCollectionExecutionPack()
        await refreshTouchpointAudit()
      }
      await refreshAuditTrail()
      if (dryRun) {
        setNotice(
          `总模板预检：${result.templateAudit ? bulkTemplateAuditStatusLabel(result.templateAudit.status) : '已完成'}，可路由 ${formatNumber(result.routedRows)} 行 / ${formatNumber(result.routedFiles?.length ?? 0)} 个文件，预计 ready ${formatNumber(result.previewSummary?.ready ?? 0)}，需复核 ${formatNumber(result.previewSummary?.needsReview ?? 0)}，冲突 ${formatNumber(result.previewSummary?.conflicts ?? result.conflicts?.length ?? 0)}`,
        )
      } else {
        setNotice(
          `总模板已拆分投递 ${formatNumber(result.writtenFiles.length)} 个文件，路由 ${formatNumber(result.routedRows)} 行，预计 ready ${formatNumber(result.previewSummary?.ready ?? 0)}，需复核 ${formatNumber(result.previewSummary?.needsReview ?? 0)}`,
        )
      }
    } catch (error) {
      setBulkTemplatePreview(null)
      await refreshAuditTrail()
      setNotice(error instanceof Error ? error.message : dryRun ? '总模板预检失败' : '总模板回传失败')
    } finally {
      if (dryRun) {
        setPreviewingBulkTemplate(false)
      } else {
        setUploadingBulkTemplate(false)
      }
    }
  }

  const importTouchpointReplacements = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setImportingTouchpointReplacements(true)
    setNotice(null)
    try {
      const result = await importMarketDemandTouchpointReplacementsFile({ file, perPlatform: 6 })
      setTouchpointReplacementImport(result)
      setTouchpointAudit(result.touchpointAudit)
      setDropboxStatus(result.dropbox)
      setCollectionWorkorder(result.workorder)
      setCollectionExecutionPack(result.executionPack)
      await refreshIntakeChecklist()
      await refreshAuditTrail()
      setNotice(
        `触点替换导入完成：接收 ${formatNumber(result.acceptedCount)} 行，更新 ${formatNumber(result.updatedCount)}，跳过 ${formatNumber(result.skippedCount)}，blocker ${formatNumber(result.touchpointAudit.summary.blockers)}`,
      )
    } catch (error) {
      await refreshAuditTrail()
      setNotice(error instanceof Error ? error.message : '触点替换导入失败')
    } finally {
      setImportingTouchpointReplacements(false)
    }
  }

  const importCollectorRunLedger = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setImportingCollectorRunLedger(true)
    setNotice(null)
    try {
      const result = await importMarketDemandCollectorRunLedgerFile({ file, perPlatform: 6 })
      await refreshAuditTrail()
      await refreshCollectorRunLedger()
      await refreshCollectorDashboards()
      setNotice(
        `采集进度台账已导入：接收 ${formatNumber(result.acceptedCount)} 行，更新 ${formatNumber(result.updatedCount)}，跳过 ${formatNumber(result.skippedCount)}，需恢复 ${formatNumber(result.ledger.summary.needsResume)}，完成 ${formatNumber(result.ledger.summary.completed)}`,
      )
    } catch (error) {
      await refreshAuditTrail()
      setNotice(error instanceof Error ? error.message : '采集进度台账导入失败')
    } finally {
      setImportingCollectorRunLedger(false)
    }
  }

  const exportCollectorDispatchPack = async () => {
    setExportingCollectorDispatchPack(true)
    setNotice(null)
    try {
      const result = await exportMarketDemandCollectorDispatchPack({ perPlatform: 6 })
      setCollectorDispatchPack(result)
      setCollectorReturnGapChecklist(await getMarketDemandCollectorReturnGapChecklist())
      await refreshCollectorDashboards()
      await refreshAuditTrail()
      setNotice(
        `采集派发包已生成：${result.outputDir}，平台 ${formatNumber(result.summary.platforms)}，种子 ${formatNumber(result.summary.seeds)}，文件 ${formatNumber(result.files.length)}`,
      )
    } catch (error) {
      await refreshAuditTrail()
      setNotice(error instanceof Error ? error.message : '采集派发包生成失败')
    } finally {
      setExportingCollectorDispatchPack(false)
    }
  }

  const uploadCollectorDispatchReturns = async (
    event: ChangeEvent<HTMLInputElement>,
    stageAfterUpload = false,
    importAfterUpload = false,
  ) => {
    const files = Array.from(event.target.files ?? [])
    event.target.value = ''
    if (files.length === 0) return
    setUploadingCollectorDispatchReturns(true)
    setCollectorDispatchReturnUpload(null)
    setNotice(null)
    try {
      const result = await uploadMarketDemandCollectorDispatchReturnFiles({
        files,
        stageAfterUpload: stageAfterUpload || importAfterUpload,
        importAfterUpload,
      })
      setCollectorDispatchReturnUpload(result)
      setCollectorDispatchReturnStage(result.returns)
      setCollectorReturnGapChecklist(await getMarketDemandCollectorReturnGapChecklist())
      await refreshCollectorDashboards()
      setDropboxStatus(result.dropbox)
      setCollectionWorkorder(result.workorder)
      if (stageAfterUpload || importAfterUpload) {
        await refreshIntakeChecklist()
        await refreshCollectionExecutionPack()
        await refreshTouchpointAudit()
      }
      if (importAfterUpload) await load()
      await refreshAuditTrail()
      const importSuffix = result.importResult
        ? `，入库 ${formatNumber(result.importResult.importedCount)} 个文件，报告 ${result.importResult.report?.report.fileName ?? '未生成'}`
        : ''
      setNotice(
        `${importAfterUpload ? '派发回传入库报告完成' : stageAfterUpload ? '派发回传上传并扫描完成' : '派发回传上传完成'}：上传 ${formatNumber(result.rawFiles)} 个，展开 ${formatNumber(result.expandedFileCount)} 个，接收 ${formatNumber(result.acceptedCount)} 个，跳过 ${formatNumber(result.skippedCount)} 个，可投递 ${formatNumber(result.returns.summary.ready)} 个，投递 ${formatNumber(result.returns.summary.staged)} 个，需复核 ${formatNumber(result.returns.summary.needsReview)} 个，缺失 ${formatNumber(result.returns.summary.missing)} 个${importSuffix}`,
      )
    } catch (error) {
      setCollectorDispatchReturnUpload(null)
      await refreshAuditTrail()
      setNotice(error instanceof Error ? error.message : '派发回传上传失败')
    } finally {
      setUploadingCollectorDispatchReturns(false)
    }
  }

  const uploadMediaCrawlerArchive = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setUploadingMediaCrawlerArchive(true)
    setMediaCrawlerInstall(null)
    setNotice(null)
    try {
      const result = await uploadMarketDemandMediaCrawlerArchive({ file, overwrite: true })
      setMediaCrawlerInstall(result)
      await load()
      await refreshAuditTrail()
      setNotice(`${result.message} 目标目录：${result.target}`)
    } catch (error) {
      await refreshAuditTrail()
      setNotice(error instanceof Error ? error.message : 'MediaCrawler ZIP 安装失败')
    } finally {
      setUploadingMediaCrawlerArchive(false)
    }
  }

  const stageCollectorDispatchReturns = async (dryRun = false) => {
    if (dryRun) {
      setPreviewingCollectorDispatchReturns(true)
    } else {
      setStagingCollectorDispatchReturns(true)
    }
    setNotice(null)
    try {
      const result = await stageMarketDemandCollectorDispatchReturns({ dryRun })
      setCollectorDispatchReturnStage(result)
      setCollectorReturnGapChecklist(await getMarketDemandCollectorReturnGapChecklist())
      await refreshCollectorDashboards()
      if (!dryRun) {
        setDropboxStatus(result.dropbox)
        setCollectionWorkorder(result.workorder)
        await refreshIntakeChecklist()
        await refreshCollectionExecutionPack()
        await refreshTouchpointAudit()
      }
      await refreshAuditTrail()
      setNotice(
        `${dryRun ? '派发回传预检完成' : '派发回传扫描完成'}：发现 ${formatNumber(result.summary.found)} 个，可投递 ${formatNumber(result.summary.ready)} 个，投递 ${formatNumber(result.summary.staged)} 个，需复核 ${formatNumber(result.summary.needsReview)} 个，已存在 ${formatNumber(result.summary.alreadyPresent)} 个，缺失 ${formatNumber(result.summary.missing)} 个`,
      )
    } catch (error) {
      await refreshAuditTrail()
      setNotice(error instanceof Error ? error.message : dryRun ? '派发回传预检失败' : '派发回传扫描失败')
    } finally {
      if (dryRun) {
        setPreviewingCollectorDispatchReturns(false)
      } else {
        setStagingCollectorDispatchReturns(false)
      }
    }
  }

  const importDropboxTask = async (dropFilePath: string) => {
    setImportingDropFilePath(dropFilePath)
    setNotice(null)
    try {
      const result = await importMarketDemandDropboxTask({ dropFilePath })
      setDropboxStatus(result.dropbox)
      setCollectionWorkorder(result.workorder)
      await load()
      setNotice(
        `已入库 ${formatNumber(result.batch.acceptedCount)} 条，跳过 ${formatNumber(result.batch.skippedCount)} 条`,
      )
    } catch (error) {
      await refreshAuditTrail()
      setNotice(error instanceof Error ? error.message : '投递文件入库失败')
    } finally {
      setImportingDropFilePath('')
    }
  }

  const importReadyDropboxTasks = async (generateReport = false) => {
    setImportingReadyDropbox(true)
    setNotice(null)
    try {
      const result = await importReadyMarketDemandDropboxTasks({ generateReport })
      setDropboxStatus(result.dropbox)
      setCollectionWorkorder(result.workorder)
      await load()
      const accepted = result.results.reduce((sum, item) => sum + item.batch.acceptedCount, 0)
      const skipped = result.results.reduce((sum, item) => sum + item.batch.skippedCount, 0)
      const reportSuffix = result.report?.report.fileName ? `，报告 ${result.report.report.fileName}` : ''
      setNotice(
        `已批量入库 ${formatNumber(result.importedCount)} 个文件，接收 ${formatNumber(accepted)} 条，跳过 ${formatNumber(skipped)} 条${reportSuffix}`,
      )
    } catch (error) {
      await refreshAuditTrail()
      setNotice(error instanceof Error ? error.message : '批量入库失败')
    } finally {
      setImportingReadyDropbox(false)
    }
  }

  const runCloseout = async (importReady = false, generateReport = false, stageLocalReady = false) => {
    setRunningCloseout(true)
    setNotice(null)
    try {
      const result = await runMarketDemandCloseout({ stageLocalReady, importReady, generateReport })
      await load()
      setCloseout(result)
      const reportSuffix = result.report?.fileName ? `，报告 ${result.report.fileName}` : ''
      const skipSuffix = result.import.attempted && result.import.skippedReason ? `，${result.import.skippedReason}` : ''
      setNotice(
        `收口完成：本机投递 ${formatNumber(result.localStage?.stagedCount ?? 0)} 个，入库 ${formatNumber(result.import.importedCount)} 个文件，失败 ${formatNumber(result.import.failedCount)}，状态 ${result.completion.status}${reportSuffix}${skipSuffix}`,
      )
    } catch (error) {
      await refreshAuditTrail()
      setNotice(error instanceof Error ? error.message : '收口流水线失败')
    } finally {
      setRunningCloseout(false)
    }
  }

  const scanLocalExports = async () => {
    setScanningLocalExports(true)
    setNotice(null)
    try {
      const result = await runMarketDemandLocalExportDiscovery()
      setLocalExportDiscovery(result)
      await refreshIntakeChecklist()
      await refreshCollectionExecutionPack()
      await refreshTouchpointAudit()
      await refreshAuditTrail()
      setNotice(
        `本机导出扫描完成：扫描 ${formatNumber(result.scannedFiles)} 个文件，候选 ${formatNumber(result.candidates)}，ready ${formatNumber(result.ready)}`,
      )
    } catch (error) {
      await refreshAuditTrail()
      setNotice(error instanceof Error ? error.message : '本机导出扫描失败')
    } finally {
      setScanningLocalExports(false)
    }
  }

  const stageLocalReadyExports = async () => {
    setStagingLocalExports(true)
    setNotice(null)
    try {
      const result = await stageMarketDemandLocalReadyExports()
      setLocalExportDiscovery(result.discovery)
      await load()
      setNotice(
        `本机 ready 文件投递完成：投递 ${formatNumber(result.stagedCount)} 个，跳过 ${formatNumber(result.skippedCount)} 个`,
      )
    } catch (error) {
      await refreshAuditTrail()
      setNotice(error instanceof Error ? error.message : '本机 ready 文件投递失败')
    } finally {
      setStagingLocalExports(false)
    }
  }

  const submitSource = async (event: FormEvent) => {
    event.preventDefault()
    setLoading(true)
    setNotice(null)
    try {
      const source = await createMarketDemandSource({
        ...sourceForm,
        tags: sourceForm.tags
          .split(/[,\s，、]+/)
          .map((item) => item.trim())
          .filter(Boolean),
      })
      setSelectedSourceId(source.id)
      setImportSourceId(source.id)
      setImportPlatform(source.platform)
      setSourceForm((value) => ({ ...value, name: '', url: '', keyword: '', tags: '' }))
      await load()
      setNotice('来源已加入追踪池')
    } catch (error) {
      setNotice(error instanceof Error ? error.message : '新增来源失败')
    } finally {
      setLoading(false)
    }
  }

  const generateReport = async () => {
    setLoading(true)
    setProcessingComments(true)
    setNotice(null)
    try {
      const result = await generateMarketDemandReport()
      downloadTextFile(result.report.fileName, result.markdown)
      await load()
      setNotice('客户需求报告已生成')
      markOctopusComplete()
    } catch (error) {
      setNotice(error instanceof Error ? error.message : '生成报告失败')
    } finally {
      setProcessingComments(false)
      setLoading(false)
    }
  }

  const downloadExistingReport = async (report: MarketDemandReport) => {
    setLoading(true)
    setNotice(null)
    try {
      const markdown = await fetchMarketDemandReport(report)
      downloadTextFile(report.fileName, markdown)
      setNotice('报告已下载')
    } catch (error) {
      setNotice(error instanceof Error ? error.message : '下载报告失败')
    } finally {
      setLoading(false)
    }
  }

  const runRadarSearch = async () => {
    if (!radarForm.query.trim()) {
      setNotice('请输入搜索关键词')
      return
    }
    setLoading(true)
    setNotice(null)
    try {
      const result = await searchMarketDemandCandidates({
        ...radarForm,
        limit: Math.min(30, Math.max(1, radarForm.limit)),
      })
      await load()
      setNotice(`搜索完成：新增 ${result.candidates.length} 条候选，跳过 ${result.run.skippedCount} 条`)
    } catch (error) {
      setNotice(error instanceof Error ? error.message : '搜索失败')
    } finally {
      setLoading(false)
    }
  }

  const addPastedCandidates = async () => {
    if (!candidateText.trim()) {
      setNotice('请先粘贴候选链接')
      return
    }
    setLoading(true)
    setNotice(null)
    try {
      const result = await addMarketDemandCandidates({
        platform: radarForm.platform,
        keyword: radarForm.query,
        text: candidateText,
      })
      setCandidateText('')
      await load()
      setNotice(`已加入候选池：${result.candidates.length} 条`)
    } catch (error) {
      setNotice(error instanceof Error ? error.message : '候选导入失败')
    } finally {
      setLoading(false)
    }
  }

  const promoteCandidate = async (candidate: MarketDemandRadarCandidate) => {
    setLoading(true)
    setNotice(null)
    try {
      const source = await promoteMarketDemandCandidate(candidate.id)
      await load()
      setSelectedSourceId(source.id)
      setImportSourceId(source.id)
      setImportPlatform(source.platform)
      setNotice('候选已加入来源池')
    } catch (error) {
      setNotice(error instanceof Error ? error.message : '加入来源池失败')
    } finally {
      setLoading(false)
    }
  }

  const promoteCandidateBatch = async (platform?: MarketPlatform) => {
    const candidates = platform
      ? openCandidates.filter((candidate) => candidate.platform === platform)
      : openCandidates
    if (!candidates.length) {
      setNotice(platform ? `暂无${PLATFORM_LABELS[platform]}候选可加入` : '暂无候选可加入')
      return
    }

    setLoading(true)
    setNotice(null)
    try {
      const result = await promoteMarketDemandCandidates({
        ids: candidates.map((candidate) => candidate.id),
        limit: candidates.length,
      })
      await load()
      const firstSource = result.sources[0]
      if (firstSource) {
        setSelectedSourceId(firstSource.id)
        setImportSourceId(firstSource.id)
        setImportPlatform(firstSource.platform)
      }
      setNotice(`已批量加入来源池：${result.promotedCount} 条`)
    } catch (error) {
      setNotice(error instanceof Error ? error.message : '批量加入来源池失败')
    } finally {
      setLoading(false)
    }
  }

  const ignoreCandidate = async (candidate: MarketDemandRadarCandidate) => {
    setLoading(true)
    setNotice(null)
    try {
      await ignoreMarketDemandCandidate(candidate.id)
      await load()
      setNotice('候选已忽略')
    } catch (error) {
      setNotice(error instanceof Error ? error.message : '忽略候选失败')
    } finally {
      setLoading(false)
    }
  }

  const createSession = async () => {
    if (!selectedSourceId) {
      setNotice('请先选择一个媒体来源')
      return
    }
    setLoading(true)
    setNotice(null)
    try {
      await createMarketDemandSession({ sourceId: selectedSourceId, startPage })
      await load()
      setNotice('下载任务已登记')
    } catch (error) {
      setNotice(error instanceof Error ? error.message : '创建任务失败')
    } finally {
      setLoading(false)
    }
  }

  const updateSession = async (
    session: MarketDemandDownloadSession,
    patch: Parameters<typeof updateMarketDemandSession>[1],
  ) => {
    setLoading(true)
    setNotice(null)
    try {
      await updateMarketDemandSession(session.id, patch)
      await load()
      setNotice('任务状态已更新')
    } catch (error) {
      setNotice(error instanceof Error ? error.message : '更新任务失败')
    } finally {
      setLoading(false)
    }
  }

  const submitImport = async () => {
    if (!importFile) {
      setNotice('请先选择评论文件')
      return
    }
    setLoading(true)
    setProcessingComments(true)
    setNotice(null)
    try {
      const platform = importSource?.platform ?? importPlatform
      const collectorResult =
        importMode === 'collector'
          ? await importMarketDemandCollectorFile({
              file: importFile,
              platform,
              sourceId: importSourceId || undefined,
              sourceName: importSource?.name,
            })
          : null
      const batch = collectorResult
        ? collectorResult.batch
        : await importMarketDemandFile({
            file: importFile,
            platform,
            sourceId: importSourceId || undefined,
            sourceName: importSource?.name,
      })
      await load()
      setImportFile(null)
      setCollectorPreview(null)
      setNotice(
        collectorResult && batch
          ? `采集器归一化 ${collectorResult.normalization.normalizedRows} 条，导入 ${batch.acceptedCount} 条，跳过 ${batch.skippedCount} 条`
          : batch
            ? `导入完成：${batch.acceptedCount} 条，跳过 ${batch.skippedCount} 条`
            : '采集器导入完成',
      )
      markOctopusComplete()
    } catch (error) {
      setNotice(error instanceof Error ? error.message : '导入失败')
    } finally {
      setProcessingComments(false)
      setLoading(false)
    }
  }

  const previewCollectorImport = async () => {
    if (!importFile) {
      setNotice('请先选择采集器导出文件')
      return
    }
    setLoading(true)
    setProcessingComments(true)
    setNotice(null)
    try {
      const result = await importMarketDemandCollectorFile({
        file: importFile,
        platform: importSource?.platform ?? importPlatform,
        sourceId: importSourceId || undefined,
        sourceName: importSource?.name,
        dryRun: true,
      })
      setCollectorPreview(result.normalization)
      setNotice(
        `归一化预检：原始 ${result.normalization.rawRows} 行，可导入 ${result.normalization.normalizedRows} 行，跳过 ${result.normalization.skippedRows} 行`,
      )
      markOctopusComplete()
    } catch (error) {
      setNotice(error instanceof Error ? error.message : '采集器预检失败')
    } finally {
      setProcessingComments(false)
      setLoading(false)
    }
  }

  const onImportFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    setImportFile(event.target.files?.[0] ?? null)
    setCollectorPreview(null)
  }

  return (
    <div className="page market-demand">
      <header className="page-header market-demand-header">
        <div className="market-brand">
          <WhbOctopusRadar className="market-brand-lockup" mode={octopusMode} signals={octopusSignals} />
          <div className="market-brand-meta">
            <h1>市场客户需求雷达</h1>
            <div className="muted">媒体来源 {sourceCapacity} · 评论样本 {formatNumber(dashboard?.metrics.find((item) => item.key === 'observations')?.value ?? 0)}</div>
          </div>
        </div>
        <div className="toolbar">
          <button className="chip" type="button" onClick={load} disabled={loading}>
            <IconRefresh size={14} />
            {loading ? '刷新中' : '刷新'}
          </button>
          <button className="chip" type="button" onClick={generateReport} disabled={loading}>
            <IconSparkle size={14} />
            生成客户需求报告
          </button>
          <button className="chip primary" type="button" onClick={createSession} disabled={loading || !selectedSourceId}>
            <IconToolbox size={14} />
            登记下载任务
          </button>
        </div>
      </header>

      {notice ? <div className="market-demand-notice">{notice}</div> : null}

      <section className="market-demand-metrics">
        {(dashboard?.metrics ?? []).map((metric) => (
          <div className="market-demand-metric" key={metric.key}>
            <span>{metric.label}</span>
            <strong>{formatNumber(metric.value)}</strong>
          </div>
        ))}
      </section>

      {dashboard?.readiness ? (
        <section className="market-panel readiness-panel">
          <div className="market-panel-title">
            <IconSparkle size={16} />
            <h2>数据成熟度</h2>
          </div>
          <div className="readiness-summary">
            <strong>{dashboard.readiness.score}/100</strong>
            <span>{dashboard.readiness.summary}</span>
          </div>
          <div className="opportunity-tags">
            <span>最小样本 {dashboard.readiness.minObservationTarget}</span>
            <span>还差 {dashboard.readiness.observationGap}</span>
            <span>需求证据 {dashboard.readiness.classifiedObservationCount}</span>
            <span>榜单证据 {dashboard.readiness.rankedObservationCount}</span>
            <span>平台 {dashboard.readiness.platformCount}</span>
            <span>有效平台 {dashboard.readiness.signalPlatformCount}</span>
            {dashboard.readiness.dominantSignalPlatform ? (
              <span>{dashboard.readiness.dominantSignalPlatform} {Math.round(dashboard.readiness.dominantSignalPlatformShare * 100)}%</span>
            ) : null}
          </div>
          <ul className="readiness-checklist">
            {dashboard.readiness.checklist.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>
      ) : evidenceSnapshot ? (
        <section className="market-panel completion-panel incomplete">
          <div className="market-panel-title completion-title">
            <div>
              <IconDatabase size={16} />
              <h2>客户需求报告验收</h2>
            </div>
            <div className="completion-title-actions">
              <span>{formatDate(evidenceSnapshot.generatedAt)}</span>
              <a href={marketDemandEvidenceSnapshotDownloadUrl()}>下载快照</a>
            </div>
          </div>
          <div className="completion-head">
            <div>
              <strong>{evidenceSnapshot.status.complete ? '已完成' : '未完成'}</strong>
              <span>
                未通过 {formatNumber(evidenceSnapshot.status.failedGates)} · 最新报告{' '}
                {evidenceSnapshot.status.latestReport || '暂无'}
              </span>
            </div>
            <div className="completion-stats">
              <span>样本 {formatNumber(evidenceSnapshot.totals.observations)}</span>
              <span>证据 {formatNumber(evidenceSnapshot.totals.demandSignals)}</span>
              <span>输出 ready {formatNumber(evidenceSnapshot.mediaCrawler.ready)}</span>
              <span>回复 {formatNumber(evidenceSnapshot.mediaCrawler.replyRows)}</span>
            </div>
          </div>
          <EvidenceSnapshotDiagnosis evidenceSnapshot={evidenceSnapshot} />
        </section>
      ) : null}

      {completionAudit ? (
        <section className={`market-panel completion-panel ${completionAudit.complete ? 'complete' : 'incomplete'}`}>
          <div className="market-panel-title completion-title">
            <div>
              <IconDatabase size={16} />
              <h2>客户需求报告验收</h2>
            </div>
            <div className="completion-title-actions">
              <span>{formatDate(completionAudit.generatedAt)}</span>
              <a href={marketDemandCompletionAuditDownloadUrl()}>下载审计</a>
            </div>
          </div>
          <div className="completion-head">
            <div>
              <strong>{completionAudit.complete ? '已完成' : '未完成'}</strong>
              <span>
                通过 {passedGateCount}/{completionAudit.gates.length} · 未通过 {failedGateCount}
              </span>
            </div>
            <div className="completion-stats">
              <span>样本 {formatNumber(completionAudit.totals.observations)}</span>
              <span>证据 {formatNumber(completionAudit.totals.demandSignals)}</span>
              <span>投递文件 {formatNumber(completionAudit.pipeline?.filesPresent ?? 0)}</span>
              <span>采集触点 {formatNumber(completionAudit.collectionDropbox?.tasks ?? 0)}</span>
            </div>
          </div>
          {evidenceSnapshot ? <EvidenceSnapshotDiagnosis evidenceSnapshot={evidenceSnapshot} /> : null}
          <div className="completion-platforms">
            {requiredPlatformEvidence.map((platform) => (
              <div className={`completion-platform ${platform.status}`} key={platform.platform}>
                <span>{platform.label}</span>
                <strong>
                  {formatNumber(platform.rawSamples)} / {formatNumber(platform.demandSignals)}
                </strong>
                <em>回复 {formatNumber(platform.replies)}</em>
              </div>
            ))}
          </div>
          <div className="completion-gates">
            {completionAudit.gates.map((gate) => (
              <article className={`completion-gate ${gate.status}`} key={gate.id}>
                <div>
                  <span>{gateStatusLabel(gate.status)}</span>
                  <strong>{gate.requirement}</strong>
                </div>
                <p>{gate.evidence}</p>
                {gate.nextAction ? <small>{gate.nextAction}</small> : null}
              </article>
            ))}
          </div>
        </section>
      ) : null}

      {closeout ? (
        <section className={`market-panel closeout-panel ${closeout.completion.status}`}>
          <div className="market-panel-title closeout-title">
            <div>
              <IconSparkle size={16} />
              <h2>采集收口流水线</h2>
            </div>
            <div className="closeout-actions">
              <a href={marketDemandCloseoutDownloadUrl()}>下载收口</a>
              <a href={marketDemandOperatorConsoleDownloadUrl()}>采集控制台</a>
              <button type="button" disabled={runningCloseout} onClick={() => void runCloseout(false, false)}>
                <IconRefresh size={13} />
                <span>{runningCloseout ? '收口中' : '导出收口'}</span>
              </button>
              <button
                type="button"
                disabled={runningCloseout}
                onClick={() => void runCloseout(true, true)}
              >
                <IconDatabase size={13} />
                <span>{runningCloseout ? '生成中' : '入库 ready + 报告'}</span>
              </button>
              <button
                type="button"
                disabled={runningCloseout}
                onClick={() => void runCloseout(true, true, true)}
              >
                <IconUpload size={13} />
                <span>{runningCloseout ? '收口中' : '扫描投递 + 报告'}</span>
              </button>
            </div>
          </div>
          <div className="closeout-summary">
            <span>状态 {closeout.completion.status}</span>
            <span>样本 {formatNumber(closeout.completion.observations)}</span>
            <span>信号 {formatNumber(closeout.completion.demandSignals)}</span>
            <span>未过门槛 {formatNumber(closeout.completion.failedGates)}</span>
            <span>本机投递 {formatNumber(closeout.localStage?.stagedCount ?? 0)}</span>
            <span>ready {formatNumber(closeout.import.readyCount)}</span>
            <span>入库 {formatNumber(closeout.import.importedCount)}</span>
            <span>失败 {formatNumber(closeout.import.failedCount)}</span>
          </div>
          <div className="closeout-grid">
            <article className="closeout-card">
              <span>缺口平台</span>
              <strong>{closeoutMissingPlatforms.join(' / ') || '暂无'}</strong>
              <small>{closeout.import.attempted ? closeout.import.skippedReason ?? '已执行 ready 入库' : '未执行 ready 入库'}</small>
            </article>
            <article className="closeout-card">
              <span>最新报告</span>
              <strong>{closeout.report?.fileName ?? closeout.completion.latestReport ?? '暂无'}</strong>
              <small>{formatDate(closeout.report?.generatedAt ?? closeout.generatedAt)}</small>
            </article>
            <article className="closeout-card">
              <span>执行模式</span>
              <strong>{closeout.mode.stageLocalReady ? '扫描投递' : '不扫描'} · {closeout.mode.importReady ? '导入 ready' : '只导出'} · {closeout.mode.generateReport ? '生成报告' : '不生成报告'}</strong>
              <small>{closeout.mode.writeOutputs ? '已写入产物' : '预览状态'}</small>
            </article>
          </div>
          <div className="closeout-outputs">
            {Object.entries(closeout.outputs).slice(0, 5).map(([key, value]) => (
              <span key={key}>
                <strong>{closeoutOutputLabel(key)}</strong>
                <code>{value}</code>
              </span>
            ))}
          </div>
          {closeoutNextActions.length ? (
            <div className="closeout-next">
              {closeoutNextActions.map((action) => (
                <span key={action}>{action}</span>
              ))}
            </div>
          ) : null}
        </section>
      ) : null}

      <section className="market-panel local-export-panel">
        <div className="market-panel-title local-export-title">
          <div>
            <IconSearchGrid size={16} />
            <h2>本机社媒导出发现</h2>
          </div>
          <div className="local-export-actions">
            <button type="button" disabled={scanningLocalExports} onClick={() => void scanLocalExports()}>
              <IconRefresh size={13} />
              <span>{scanningLocalExports ? '扫描中' : '扫描本机导出'}</span>
            </button>
            <button
              type="button"
              disabled={stagingLocalExports || localExportStageableCount === 0}
              onClick={() => void stageLocalReadyExports()}
            >
              <IconUpload size={13} />
              <span>{stagingLocalExports ? '投递中' : `投递 ready ${localExportStageableCount}`}</span>
            </button>
          </div>
        </div>
        {localExportDiscovery ? (
          <>
            <div className="local-export-summary">
              <span>扫描 {formatNumber(localExportDiscovery.scannedFiles)}</span>
              <span>候选 {formatNumber(localExportDiscovery.candidates)}</span>
              <span>ready {formatNumber(localExportDiscovery.ready)}</span>
              <span>可投递 {formatNumber(localExportStageableCount)}</span>
              <span>需补链接 {formatNumber(localExportDiscovery.needsTraceUrl)}</span>
              <span>需复核 {formatNumber(localExportDiscovery.needsReview)}</span>
            </div>
            <div className="local-export-platforms">
              {localExportDiscovery.platforms.map((platform) => (
                <article className={platform.ready > 0 ? 'ready' : 'missing'} key={platform.platform}>
                  <div>
                    <strong>{PLATFORM_LABELS[platform.platform]}</strong>
                    <span>{formatNumber(platform.ready)} ready</span>
                  </div>
                  <div className="dropbox-task-meta">
                    <span>文件 {formatNumber(platform.files)}</span>
                    <span>有效 {formatNumber(platform.normalizedRows)}</span>
                    <span>回复 {formatNumber(platform.replyRows)}</span>
                  </div>
                </article>
              ))}
            </div>
            <div className="local-export-roots">
              {localExportDiscovery.roots.map((root) => (
                <span className={root.exists ? 'present' : 'missing'} key={root.root}>
                  {root.exists ? '已扫' : '不存在'} · {formatNumber(root.scannedFiles)} · {root.root}
                </span>
              ))}
            </div>
            {localExportPreviewFiles.length ? (
              <div className="local-export-files">
                {localExportPreviewFiles.map((file) => (
                  <article className={file.status} key={file.filePath}>
                    <div>
                      <span>{file.status}</span>
                      <strong>{PLATFORM_LABELS[file.platform] ?? file.platform} · {file.fileName}</strong>
                    </div>
                    <div className="dropbox-task-meta">
                      <span>原始 {formatNumber(file.rawRows)}</span>
                      <span>有效 {formatNumber(file.normalizedRows)}</span>
                      <span>链接 {formatNumber(file.articleUrlRows)}</span>
                      <span>回复 {formatNumber(file.replyRows)}</span>
                      <span>{file.matchConfidence === 'none' ? file.stagingReason : `${file.matchConfidence} · ${file.matchMethod}`}</span>
                    </div>
                    <small>{file.filePath}</small>
                    {file.matchedDropFilePath ? <small>投递目标：{file.matchedDropFilePath}</small> : null}
                    {file.sampleContent[0] ? <p>{file.sampleContent[0]}</p> : null}
                  </article>
                ))}
              </div>
            ) : null}
          </>
        ) : (
          <div className="empty-state compact">尚未扫描本机社媒评论导出</div>
        )}
      </section>

      {trafficRadar ? (
        <section className="market-panel traffic-radar-panel">
          <div className="market-panel-title traffic-radar-title">
            <div>
              <IconSearchGrid size={16} />
              <h2>全网流量雷达源</h2>
            </div>
            <div className="traffic-radar-actions">
              <a href={marketDemandTrafficRadarDownloadUrl()}>下载清单</a>
              <a href={marketDemandTrafficRadarMatrixDownloadUrl('csv')}>触点 CSV</a>
              <a href={marketDemandTrafficRadarCollectionTemplateUrl()}>评论模板</a>
              <a href={marketDemandTrafficRadarMatrixDownloadUrl('md')}>触点 Markdown</a>
            </div>
          </div>
          <div className="traffic-radar-stance">{trafficRadar.stance}</div>
          <div className="traffic-radar-summary">
            <span>雷达源 {formatNumber(trafficRadar.summary.sourceCount)}</span>
            <span>平台 {formatNumber(trafficRadar.summary.platformCount)}</span>
            <span>触点 {formatNumber(trafficRadar.summary.targetTouchpoints)}</span>
            <span>评论/回复 {formatNumber(trafficRadar.summary.targetCommentRows)} / {formatNumber(trafficRadar.summary.targetReplyRows)}</span>
            <span>授权入口 {formatNumber(trafficRadar.summary.authorizedOrManualSources)}</span>
            <span>公开参考 {formatNumber(trafficRadar.summary.publicReferenceSources)}</span>
            {trafficRadarMatrix ? (
              <>
                <span>槽位 {formatNumber(trafficRadarMatrix.summary.totalSlots)}</span>
                <span>映射 {formatNumber(trafficRadarMatrix.summary.mappedDropboxSlots)}</span>
              </>
            ) : null}
          </div>
          <div className="traffic-platforms">
            {trafficRadar.platformPlans.map((plan) => (
              <article className="traffic-platform" key={plan.platform}>
                <div>
                  <strong>{plan.label}</strong>
                  <span>{formatNumber(plan.targetTouchpoints)} 触点</span>
                </div>
                <div className="dropbox-task-meta">
                  <span>雷达源 {formatNumber(plan.sourceCount)}</span>
                  <span>评论 {formatNumber(plan.targetCommentRows)}</span>
                  <span>回复 {formatNumber(plan.targetReplyRows)}</span>
                </div>
                <p>{plan.collectionInstruction}</p>
                <small>{plan.primarySources.join(' / ')}</small>
                {plan.platform !== 'wechat' ? (
                  <a href={marketDemandTrafficRadarCollectionTemplateUrl(plan.platform)}>
                    {plan.label}模板
                  </a>
                ) : null}
              </article>
            ))}
          </div>
          <div className="traffic-sources">
            {trafficRadar.sources.slice(0, 8).map((source) => (
              <article className="traffic-source" key={source.id}>
                <div>
                  <span>{source.label}</span>
                  <strong>{source.name}</strong>
                </div>
                <p>{source.selectionRule}</p>
                <small>{source.captureRoute}</small>
                <a href={source.url} target="_blank" rel="noreferrer">
                  打开雷达源
                </a>
              </article>
            ))}
          </div>
          {trafficRadarMatrix ? (
            <div className="traffic-touchpoints">
              {trafficRadarMatrix.rows.map((row) => (
                <article className={`traffic-touchpoint ${row.status}`} key={row.slotId}>
                  <div>
                    <span>{trafficTouchpointStatusLabel(row.status)}</span>
                    <strong>{row.platformLabel} · {row.radarSourceName}</strong>
                    <em>{row.slotIndex}/{row.slotCount}</em>
                  </div>
                  <div className="dropbox-task-meta">
                    <span>评论 {formatNumber(row.targetCommentRows)}</span>
                    <span>回复 {formatNumber(row.targetReplyRows)}</span>
                    <span>{row.currentEvidence}</span>
                  </div>
                  <p>{row.captureRoute}</p>
                  {row.suggestedRecommendedFileName ? <code>{row.suggestedRecommendedFileName}</code> : null}
                  {row.suggestedDropFilePath ? <small>{row.suggestedDropFilePath}</small> : null}
                </article>
              ))}
            </div>
          ) : null}
        </section>
      ) : null}

      {gapPlaybook ? (
        <section className={`market-panel gap-playbook-panel ${gapPlaybook.status}`}>
          <div className="market-panel-title gap-playbook-title">
            <div>
              <IconSearchGrid size={16} />
              <h2>补采作战单</h2>
            </div>
            <a href={marketDemandGapPlaybookDownloadUrl(8)}>下载 Markdown</a>
          </div>
          <div className="gap-playbook-summary">
            <span>状态 {gapPlaybook.status}</span>
            <span>缺口 {gapPlaybook.missingRequiredPlatforms.map((platform) => PLATFORM_LABELS[platform]).join(' / ') || '暂无'}</span>
            <span>任务 {formatNumber(gapPlaybook.aggregate.taskCount)}</span>
            <span>已投递 {formatNumber(gapPlaybook.aggregate.filesPresent)}</span>
            <span>ready {formatNumber(gapPlaybook.aggregate.ready)}</span>
            <span>目标评论/回复 {formatNumber(gapPlaybook.aggregate.targetCommentRows)} / {formatNumber(gapPlaybook.aggregate.targetReplyRows)}</span>
          </div>
          <div className="gap-platforms">
            {gapPlaybook.platformGaps.map((gap) => (
              <article className={`gap-platform ${gap.auditStatus}`} key={gap.platform}>
                <div>
                  <strong>{gap.label}</strong>
                  <span>{gap.auditStatus}</span>
                </div>
                <div className="dropbox-task-meta">
                  <span>样本 {formatNumber(gap.rawSamples)}</span>
                  <span>信号 {formatNumber(gap.demandSignals)}</span>
                  <span>回复 {formatNumber(gap.replies)}</span>
                  <span>任务 {formatNumber(gap.taskCount)}</span>
                  <span>缺文件 {formatNumber(gap.missing)}</span>
                  <span>目标 {formatNumber(gap.targetCommentRows)} / {formatNumber(gap.targetReplyRows)}</span>
                </div>
                {gap.rankingSources[0] ? (
                  <a href={gap.rankingSources[0].url} target="_blank" rel="noreferrer">
                    {gap.rankingSources[0].name}
                  </a>
                ) : null}
                {gap.topTasks[0] ? (
                  <small>
                    优先触点：{gap.topTasks[0].name} · {gap.topTasks[0].recommendedFileName}
                  </small>
                ) : null}
              </article>
            ))}
          </div>
        </section>
      ) : null}

      {dropboxStatus ? (
        <section className="market-panel dropbox-panel">
          <div className="market-panel-title dropbox-title">
            <div>
              <IconUpload size={16} />
              <h2>采集投递箱</h2>
            </div>
            <span>{formatDate(dropboxStatus.generatedAt)}</span>
          </div>
          <div className="dropbox-summary">
            <span>任务 {formatNumber(dropboxStatus.summary.tasks)}</span>
            <span>已投递 {formatNumber(dropboxStatus.summary.filesPresent)}</span>
            <span>可导入 {formatNumber(dropboxStatus.summary.ready)}</span>
            <span>已入库 {formatNumber(dropboxStatus.summary.imported)}</span>
            <span>需复核 {formatNumber(dropboxStatus.summary.needsReview)}</span>
            <span>缺文件 {formatNumber(dropboxStatus.summary.missing)}</span>
            <span>目标评论/回复 {formatNumber(dropboxStatus.summary.targetCommentRows)} / {formatNumber(dropboxStatus.summary.targetReplyRows)}</span>
          </div>
          <div className="dropbox-platforms">
            {dropboxStatus.platforms.map((platform) => (
              <div className="dropbox-platform" key={platform.platform}>
                <strong>{platform.label}</strong>
                <span>{formatNumber(platform.filesPresent)}/{formatNumber(platform.tasks)} 已投递</span>
                <em>目标 {formatNumber(platform.targetCommentRows)} / {formatNumber(platform.targetReplyRows)}</em>
              </div>
            ))}
          </div>
          <div className="dropbox-tasks">
            {dropboxPreviewTasks.length ? (
              dropboxPreviewTasks.map((task) => (
                <article className={`dropbox-task ${task.status}`} key={`${task.platform}-${task.dropFilePath}`}>
                  <div>
                    <span>{dropboxStatusLabel(task.status)}</span>
                    <strong>{task.name || task.recommendedFileName}</strong>
                  </div>
                  <div className="dropbox-task-meta">
                    <span>{task.label}</span>
                    {task.rankingSource ? <span>{task.rankingSource}</span> : null}
                    {task.rank ? <span>排名 {task.rank}</span> : null}
                    {task.heatScore ? <span>热度 {task.heatScore}</span> : null}
                    <span>目标 {formatNumber(task.targetCommentRows)} / {formatNumber(task.targetReplyRows)}</span>
                  </div>
                  <code>{task.recommendedFileName}</code>
                  <small>{task.dropFolder}</small>
                  {task.exists ? (
                    <p>
                      当前预检：行 {formatNumber(task.normalizedRows)}/{formatNumber(task.rawRows)} · 跳过 {formatNumber(task.skippedRows)} · 链接 {formatNumber(task.articleUrlRows)} · 作者 {formatNumber(task.authorRows)} · 时间 {formatNumber(task.publishedAtRows)} · 回复 {formatNumber(task.replyRows)}
                    </p>
                  ) : null}
                  {task.latestPipelineStatus ? <small>上次流水线：{task.latestPipelineStatus}</small> : null}
                  {task.importedAt ? (
                    <small>
                      已入库：{formatDate(task.importedAt)} · 接收 {formatNumber(task.importedAcceptedCount ?? 0)} · 跳过 {formatNumber(task.importedSkippedCount ?? 0)}
                    </small>
                  ) : null}
                  {task.precheckError ? <p>预检异常：{task.precheckError}</p> : null}
                  {task.warnings.length ? (
                    <div className="dropbox-warnings">
                      {task.warnings.map((warning) => (
                        <span key={warning}>{warning}</span>
                      ))}
                    </div>
                  ) : null}
                  {task.url ? (
                    <a href={task.url} target="_blank" rel="noreferrer">
                      打开触点
                    </a>
                  ) : null}
                </article>
              ))
            ) : (
              <div className="empty-state compact">暂无投递任务</div>
            )}
          </div>
        </section>
      ) : null}

      {collectorExecutionCockpit ? <CollectorExecutionCockpitSummary cockpit={collectorExecutionCockpit} /> : null}
      {mediaCrawlerCommandVerification ? (
        <MediaCrawlerCommandPackVerificationSummary verification={mediaCrawlerCommandVerification} />
      ) : null}
      {collectionBlockers ? (
        <CollectionBlockersSummary
          blockers={collectionBlockers}
          uploadingDropFilePath={uploadingDropFilePath}
          onUpload={uploadDropboxFile}
        />
      ) : null}
      {firstSampleWorkbench ? <FirstSampleWorkbenchSummary workbench={firstSampleWorkbench} /> : null}

      {collectionWorkorder ? (
        <section className="market-panel workorder-panel">
          <div className="market-panel-title workorder-title">
            <div>
              <IconToolbox size={16} />
              <h2>优先采集作业</h2>
            </div>
            <div className="workorder-actions">
              <button
                type="button"
                disabled={readyWorkorderCount === 0 || importingReadyDropbox}
                onClick={() => void importReadyDropboxTasks()}
              >
                <IconDatabase size={13} />
                <span>{importingReadyDropbox ? '批量入库中' : `入库 ready ${readyWorkorderCount}`}</span>
              </button>
              <button
                type="button"
                disabled={readyWorkorderCount === 0 || importingReadyDropbox}
                onClick={() => void importReadyDropboxTasks(true)}
              >
                <IconSparkle size={13} />
                <span>{importingReadyDropbox ? '生成中' : '入库并生成报告'}</span>
              </button>
              <a href={marketDemandDropboxTemplatesDownloadUrl()}>总模板</a>
              <label className={`workorder-upload bulk ${previewingBulkTemplate ? 'uploading' : ''}`}>
                <IconSearchGrid size={13} />
                <span>{previewingBulkTemplate ? '预检中' : '预检总模板'}</span>
                <input
                  type="file"
                  accept=".csv,.tsv,.xlsx,.json,.jsonl,.ndjson"
                  disabled={previewingBulkTemplate || uploadingBulkTemplate}
                  onChange={(event) => void uploadBulkTemplateFile(event, true)}
                />
              </label>
              <label className={`workorder-upload bulk ${uploadingBulkTemplate ? 'uploading' : ''}`}>
                <IconUpload size={13} />
                <span>{uploadingBulkTemplate ? '回传中' : '回传总模板'}</span>
                <input
                  type="file"
                  accept=".csv,.tsv,.xlsx,.json,.jsonl,.ndjson"
                  disabled={uploadingBulkTemplate || previewingBulkTemplate}
                  onChange={(event) => void uploadBulkTemplateFile(event, false)}
                />
              </label>
              <a href={marketDemandCollectionHandoffDownloadUrl()}>交付包</a>
              <a href={marketDemandIntakeChecklistDownloadUrl('md', 6)}>投递清单</a>
              <a href={marketDemandIntakeChecklistDownloadUrl('csv', 6)}>清单 CSV</a>
              <a href={marketDemandCollectionExecutionPackDownloadUrl('md', 6)}>执行包</a>
              <a href={marketDemandCollectionExecutionPackDownloadUrl('csv', 6)}>执行 CSV</a>
              <a href={marketDemandTouchpointAuditDownloadUrl('md', 6)}>触点审计</a>
              <a href={marketDemandTouchpointAuditDownloadUrl('csv', 6)}>替换 CSV</a>
              <a href={marketDemandCommentAccessAuditDownloadUrl('md', 6)}>评论预检</a>
              <a href={marketDemandCommentAccessAuditDownloadUrl('csv', 6)}>预检 CSV</a>
              <a href={marketDemandAuthorizedExportPackDownloadUrl('md', 6)}>授权包</a>
              <a href={marketDemandAuthorizedExportPackDownloadUrl('csv', 6)}>授权 CSV</a>
              <a href={marketDemandCollectorSeedPackDownloadUrl('md', 6)}>种子包</a>
              <a href={marketDemandCollectorSeedPackDownloadUrl('csv', 6)}>种子 CSV</a>
              <a href={marketDemandCollectorRunLedgerDownloadUrl('md', 6)}>进度台账</a>
              <a href={marketDemandCollectorRunLedgerDownloadUrl('csv', 6)}>进度 CSV</a>
              <a href={marketDemandCollectorDispatchPackZipDownloadUrl()}>派发 ZIP</a>
              <a href={marketDemandCollectorReturnGapChecklistDownloadUrl('md')}>缺口清单</a>
              <a href={marketDemandCollectorReturnGapChecklistDownloadUrl('csv')}>缺口 CSV</a>
              <a href={marketDemandCollectionReadinessDownloadUrl()}>采集预检</a>
              <a href={marketDemandCollectorTaskCardsDownloadUrl('md')}>任务卡</a>
              <a href={marketDemandCollectorTaskCardsDownloadUrl('csv')}>任务 CSV</a>
              <a href={marketDemandCollectorExecutionCockpitDownloadUrl('md')}>执行看板</a>
              <a href={marketDemandCollectorExecutionCockpitDownloadUrl('csv')}>看板 CSV</a>
              <a href={marketDemandFirstSampleLauncherDownloadUrl()}>首轮启动器</a>
              <a href={marketDemandPostCollectionCloseoutDownloadUrl()}>采集收口器</a>
              <a href={marketDemandFirstSampleWorkbenchDownloadUrl('md')}>首轮样本</a>
              <a href={marketDemandFirstSampleWorkbenchDownloadUrl('csv')}>样本 CSV</a>
              <a href={marketDemandCollectionBlockersDownloadUrl('md')}>阻塞战情</a>
              <a href={marketDemandCollectionBlockersDownloadUrl('csv')}>战情 CSV</a>
              <a href={marketDemandCollectionBlockersCommandDownloadUrl()}>战情刷新器</a>
              <a href={marketDemandMediaCrawlerCommandPackVerifyDownloadUrl()}>命令校验</a>
              <a href={marketDemandMediaCrawlerRunbookDownloadUrl()}>MediaCrawler 手册</a>
              <a href={marketDemandCollectorFieldMappingDownloadUrl()}>字段映射</a>
              <label className={`workorder-upload bulk ${uploadingMediaCrawlerArchive ? 'uploading' : ''}`}>
                <IconUpload size={13} />
                <span>{uploadingMediaCrawlerArchive ? '安装中' : '安装 ZIP'}</span>
                <input
                  type="file"
                  accept=".zip"
                  disabled={uploadingMediaCrawlerArchive || loading}
                  onChange={(event) => void uploadMediaCrawlerArchive(event)}
                />
              </label>
              <button
                type="button"
                disabled={exportingCollectorDispatchPack}
                onClick={() => void exportCollectorDispatchPack()}
              >
                <IconToolbox size={13} />
                <span>{exportingCollectorDispatchPack ? '生成中' : '生成派发包'}</span>
              </button>
              <label className={`workorder-upload bulk ${uploadingCollectorDispatchReturns ? 'uploading' : ''}`}>
                <IconUpload size={13} />
                <span>{uploadingCollectorDispatchReturns ? '上传中' : '上传回传'}</span>
                <input
                  type="file"
                  accept=".csv,.tsv,.xlsx,.json,.jsonl,.ndjson,.zip"
                  multiple
                  disabled={
                    uploadingCollectorDispatchReturns ||
                    previewingCollectorDispatchReturns ||
                    stagingCollectorDispatchReturns ||
                    importingReadyDropbox
                  }
                  onChange={(event) => void uploadCollectorDispatchReturns(event)}
                />
              </label>
              <label className={`workorder-upload bulk ${uploadingCollectorDispatchReturns ? 'uploading' : ''}`}>
                <IconDatabase size={13} />
                <span>{uploadingCollectorDispatchReturns ? '处理中' : '上传并扫描'}</span>
                <input
                  type="file"
                  accept=".csv,.tsv,.xlsx,.json,.jsonl,.ndjson,.zip"
                  multiple
                  disabled={
                    uploadingCollectorDispatchReturns ||
                    previewingCollectorDispatchReturns ||
                    stagingCollectorDispatchReturns ||
                    importingReadyDropbox
                  }
                  onChange={(event) => void uploadCollectorDispatchReturns(event, true)}
                />
              </label>
              <label className={`workorder-upload bulk ${uploadingCollectorDispatchReturns ? 'uploading' : ''}`}>
                <IconSparkle size={13} />
                <span>{uploadingCollectorDispatchReturns ? '处理中' : '上传入库报告'}</span>
                <input
                  type="file"
                  accept=".csv,.tsv,.xlsx,.json,.jsonl,.ndjson,.zip"
                  multiple
                  disabled={
                    uploadingCollectorDispatchReturns ||
                    previewingCollectorDispatchReturns ||
                    stagingCollectorDispatchReturns ||
                    importingReadyDropbox
                  }
                  onChange={(event) => void uploadCollectorDispatchReturns(event, true, true)}
                />
              </label>
              <button
                type="button"
                disabled={
                  uploadingCollectorDispatchReturns ||
                  previewingCollectorDispatchReturns ||
                  stagingCollectorDispatchReturns
                }
                onClick={() => void stageCollectorDispatchReturns(true)}
              >
                <IconSearchGrid size={13} />
                <span>{previewingCollectorDispatchReturns ? '预检中' : '预检回传'}</span>
              </button>
              <button
                type="button"
                disabled={
                  uploadingCollectorDispatchReturns ||
                  previewingCollectorDispatchReturns ||
                  stagingCollectorDispatchReturns
                }
                onClick={() => void stageCollectorDispatchReturns(false)}
              >
                <IconDatabase size={13} />
                <span>{stagingCollectorDispatchReturns ? '扫描中' : '扫描回传'}</span>
              </button>
              <label className={`workorder-upload bulk ${importingCollectorRunLedger ? 'uploading' : ''}`}>
                <IconUpload size={13} />
                <span>{importingCollectorRunLedger ? '导入中' : '导入进度'}</span>
                <input
                  type="file"
                  accept=".csv,.tsv,.json,.jsonl,.ndjson"
                  disabled={importingCollectorRunLedger}
                  onChange={(event) => void importCollectorRunLedger(event)}
                />
              </label>
              <label className={`workorder-upload bulk ${importingTouchpointReplacements ? 'uploading' : ''}`}>
                <IconUpload size={13} />
                <span>{importingTouchpointReplacements ? '导入中' : '导入替换'}</span>
                <input
                  type="file"
                  accept=".csv,.tsv,.json,.jsonl,.ndjson"
                  disabled={importingTouchpointReplacements}
                  onChange={(event) => void importTouchpointReplacements(event)}
                />
              </label>
              <a href={marketDemandCollectionWorkorderDownloadUrl('csv', 30)}>CSV</a>
              <a href={marketDemandCollectionWorkorderDownloadUrl('md', 30)}>Markdown</a>
              <span>{formatDate(collectionWorkorder.generatedAt)}</span>
            </div>
          </div>
          <div className="dropbox-summary">
            <span>作业 {formatNumber(collectionWorkorder.workorderCount)}</span>
            <span>缺口 {collectionWorkorder.missingRequiredPlatforms.map((platform) => PLATFORM_LABELS[platform]).join(' / ') || '暂无'}</span>
            <span>成熟度 {collectionWorkorder.dashboardReadiness.score}/100</span>
            <span>投递 {formatNumber(collectionWorkorder.dropboxSummary.filesPresent)}/{formatNumber(collectionWorkorder.dropboxSummary.tasks)}</span>
            <span>已入库 {formatNumber(collectionWorkorder.dropboxSummary.imported)}</span>
          </div>
          {mediaCrawlerInstall ? (
            <div className="collector-dispatch-result">
              <div>
                <strong>MediaCrawler {mediaCrawlerInstall.status}</strong>
                <span>{mediaCrawlerInstall.target}</span>
              </div>
              <div className="dropbox-task-meta">
                {mediaCrawlerInstall.requiredFiles.map((item) => (
                  <span key={item.file}>
                    {item.file} {item.present ? 'OK' : '缺失'}
                  </span>
                ))}
              </div>
            </div>
          ) : null}
          {collectorDispatchPack ? (
            <div className="collector-dispatch-result">
              <div>
                <strong>派发包 {formatDate(collectorDispatchPack.generatedAt)}</strong>
                <span>{collectorDispatchPack.outputDir}</span>
              </div>
              <div className="dropbox-task-meta">
                <span>平台 {formatNumber(collectorDispatchPack.summary.platforms)}</span>
                <span>种子 {formatNumber(collectorDispatchPack.summary.seeds)}</span>
                <span>文件 {formatNumber(collectorDispatchPack.files.length)}</span>
                <span>目标 {formatNumber(collectorDispatchPack.summary.targetCommentRows)}/{formatNumber(collectorDispatchPack.summary.targetReplyRows)}</span>
              </div>
              <div className="collector-dispatch-platforms">
                {collectorDispatchPack.platforms.map((platform) => (
                  <span key={platform.platform}>
                    {platform.label} {formatNumber(platform.seedCount)} 个种子
                  </span>
                ))}
              </div>
              {collectorDispatchReturnStage ? (
                <div className="collector-dispatch-stage">
                  <span>{collectorDispatchReturnStage.dryRun ? '回传预检' : '回传扫描'} {formatDate(collectorDispatchReturnStage.generatedAt)}</span>
                  <span>应回 {formatNumber(collectorDispatchReturnStage.summary.expected)}</span>
                  <span>发现 {formatNumber(collectorDispatchReturnStage.summary.found)}</span>
                  <span>可投递 {formatNumber(collectorDispatchReturnStage.summary.ready)}</span>
                  <span>投递 {formatNumber(collectorDispatchReturnStage.summary.staged)}</span>
                  <span>需复核 {formatNumber(collectorDispatchReturnStage.summary.needsReview)}</span>
                  <span>已存在 {formatNumber(collectorDispatchReturnStage.summary.alreadyPresent)}</span>
                  <span>缺失 {formatNumber(collectorDispatchReturnStage.summary.missing)}</span>
                  <span>空文件 {formatNumber(collectorDispatchReturnStage.summary.skippedEmpty)}</span>
                </div>
              ) : null}
              {collectorReturnGapChecklist ? (
                <div className="collector-return-gap">
                  <div>
                    <strong>缺口清单 {formatDate(collectorReturnGapChecklist.generatedAt)}</strong>
                    <span>
                      缺回传 {formatNumber(collectorReturnGapChecklist.summary.missing)} /{' '}
                      {formatNumber(collectorReturnGapChecklist.summary.total)}
                    </span>
                    <span>
                      目标 {formatNumber(collectorReturnGapChecklist.summary.targetCommentRows)}/
                      {formatNumber(collectorReturnGapChecklist.summary.targetReplyRows)}
                    </span>
                  </div>
                  <div className="collector-return-gap-platforms">
                    {collectorReturnGapChecklist.summary.platforms.map((platform) => (
                      <span key={platform.platform} className={platform.missing ? 'missing' : 'ready'}>
                        {platform.label} {formatNumber(platform.missing)}/{formatNumber(platform.total)}
                      </span>
                    ))}
                  </div>
                  {collectorReturnGapItems.length ? (
                    <div className="collector-return-gap-items">
                      {collectorReturnGapItems.map((item) => (
                        <article key={`${item.platform}-${item.seedId}-${item.expectedFileName}`}>
                          <div>
                            <strong>{item.platformLabel}</strong>
                            <span>{item.rankingSource || '未注明榜单'}</span>
                            <span>{item.rank ? `#${item.rank}` : '未排名'}</span>
                            {item.heatScore ? <span>{item.heatScore}</span> : null}
                          </div>
                          <p>{item.taskName}</p>
                          <small>{item.expectedFileName}</small>
                        </article>
                      ))}
                    </div>
                  ) : null}
                </div>
              ) : null}
              {collectorDispatchReturnUpload ? (
                <div className="collector-dispatch-stage">
                  <span>上传 {formatDate(collectorDispatchReturnUpload.generatedAt)}</span>
                  <span>文件 {formatNumber(collectorDispatchReturnUpload.rawFiles)}</span>
                  <span>压缩包 {formatNumber(collectorDispatchReturnUpload.archiveCount)}</span>
                  <span>展开 {formatNumber(collectorDispatchReturnUpload.expandedFileCount)}</span>
                  <span>接收 {formatNumber(collectorDispatchReturnUpload.acceptedCount)}</span>
                  <span>跳过 {formatNumber(collectorDispatchReturnUpload.skippedCount)}</span>
                  <span>覆盖 {formatNumber(collectorDispatchReturnUpload.overwrittenCount)}</span>
                  <span>预检可投递 {formatNumber(collectorDispatchReturnUpload.returns.summary.ready)}</span>
                  <span>需复核 {formatNumber(collectorDispatchReturnUpload.returns.summary.needsReview)}</span>
                </div>
              ) : null}
              {collectorDispatchReturnUpload ? (
                <div className="collector-dispatch-upload-detail">
                  <article>
                    <strong>接收明细</strong>
                    {collectorDispatchReturnUpload.writtenFiles.length ? (
                      collectorDispatchReturnUpload.writtenFiles.slice(0, 4).map((file) => (
                        <p key={`${file.returnFilePath}-${file.originalFileName}`}>
                          <span>{file.platformLabel}</span>
                          <span>{file.seedId}</span>
                          <span>{dispatchReturnMatchLabel(file.matchMethod)}</span>
                          <small>{file.originalFileName}</small>
                          {file.sourceArchive ? <small>{file.sourceArchive}</small> : null}
                        </p>
                      ))
                    ) : (
                      <em>暂无接收文件</em>
                    )}
                  </article>
                  <article className={collectorDispatchReturnUpload.skippedFiles.length ? 'warn' : ''}>
                    <strong>跳过原因</strong>
                    {collectorDispatchReturnUpload.skippedFiles.length ? (
                      collectorDispatchReturnUpload.skippedFiles.slice(0, 4).map((file) => (
                        <p key={`${file.originalFileName}-${file.reason}`}>
                          <span>{file.originalFileName}</span>
                          {file.sourceArchive ? <span>{file.sourceArchive}</span> : null}
                          <small>{file.reason}</small>
                        </p>
                      ))
                    ) : (
                      <em>暂无跳过文件</em>
                    )}
                  </article>
                </div>
              ) : null}
            </div>
          ) : null}
          {intakeChecklist ? (
            <div className="intake-checklist-summary">
              <div className="intake-checklist-head">
                <span>投递清单 {formatDate(intakeChecklist.generatedAt)}</span>
                <strong>{intakeMissingPlatforms.join(' / ') || '暂无缺口'}</strong>
                <span>
                  本机 ready {formatNumber(intakeChecklist.localDiscovery.ready)} / 可投递{' '}
                  {formatNumber(intakeChecklist.localDiscovery.stageable)}
                </span>
              </div>
              <div className="intake-platforms">
                {intakePlatformPreview.map((platform) => (
                  <article className="intake-platform" key={platform.platform}>
                    <div>
                      <strong>{platform.label}</strong>
                      <span>{platform.auditStatus}</span>
                    </div>
                    <div className="dropbox-task-meta">
                      <span>任务 {formatNumber(platform.taskCount)}</span>
                      <span>缺文件 {formatNumber(platform.missingCount)}</span>
                      <span>ready {formatNumber(platform.readyCount)}</span>
                      <span>本机 {formatNumber(platform.localReady)}/{formatNumber(platform.localStageable)}</span>
                      <span>目标 {formatNumber(platform.targetCommentRows)}/{formatNumber(platform.targetReplyRows)}</span>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          ) : null}
          {collectorRunLedger ? (
            <div className="collector-run-summary">
              <div className="collector-run-head">
                <span>采集进度 {formatDate(collectorRunLedger.generatedAt)}</span>
                <strong>完成 {formatNumber(collectorRunLedger.summary.completed)}/{formatNumber(collectorRunLedger.summary.seeds)}</strong>
                <span>进行中 {formatNumber(collectorRunLedger.summary.running)}</span>
                <span>卡住 {formatNumber(collectorRunLedger.summary.stalled)}</span>
                <span>部分 {formatNumber(collectorRunLedger.summary.partial)}</span>
                <span>需恢复 {formatNumber(collectorRunLedger.summary.needsResume)}</span>
                <span>
                  当前 {formatNumber(collectorRunLedger.summary.currentCommentRows)}/
                  {formatNumber(collectorRunLedger.summary.currentReplyRows)}
                </span>
              </div>
              <div className="collector-run-platforms">
                {collectorRunPlatformPreview.map((platform) => (
                  <article className="collector-run-platform" key={platform.platform}>
                    <div>
                      <strong>{platform.label}</strong>
                      <span>{formatNumber(platform.completed)}/{formatNumber(platform.taskCount)}</span>
                    </div>
                    <div className="dropbox-task-meta">
                      <span>排队 {formatNumber(platform.queued)}</span>
                      <span>进行 {formatNumber(platform.running)}</span>
                      <span>卡住 {formatNumber(platform.stalled)}</span>
                      <span>部分 {formatNumber(platform.partial)}</span>
                      <span>当前 {formatNumber(platform.currentCommentRows)}/{formatNumber(platform.currentReplyRows)}</span>
                    </div>
                  </article>
                ))}
              </div>
              {collectorRunResumePreview.length ? (
                <div className="collector-run-resume">
                  {collectorRunResumePreview.map((task) => (
                    <article className={`collector-run-task ${task.status}`} key={task.seedId}>
                      <div>
                        <strong>{task.platformLabel}</strong>
                        <span>{task.status}</span>
                      </div>
                      <p>{task.taskName}</p>
                      <small>{task.nextAction}</small>
                      <div className="dropbox-task-meta">
                        <span>页 {formatNumber(task.currentPage || 0)} → {formatNumber(task.resumeFromPage || 0)}</span>
                        <span>评论 {formatNumber(task.currentCommentRows)}/{formatNumber(task.targetCommentRows)}</span>
                        <span>回复 {formatNumber(task.currentReplyRows)}/{formatNumber(task.targetReplyRows)}</span>
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <div className="empty-state compact">暂无卡住或需恢复的采集任务</div>
              )}
            </div>
          ) : null}
          {collectionExecutionPack ? (
            <div className="execution-pack-summary">
              <div className="execution-pack-head">
                <span>执行包 {formatDate(collectionExecutionPack.generatedAt)}</span>
                <strong>任务卡 {formatNumber(collectionExecutionPack.totals.taskCards)}</strong>
                <span>缺文件 {formatNumber(collectionExecutionPack.totals.missingTasks)}</span>
                <span>样例触点 {formatNumber(collectionExecutionPack.totals.placeholderTasks)}</span>
                <span>目标 {formatNumber(collectionExecutionPack.totals.targetCommentRows)}/{formatNumber(collectionExecutionPack.totals.targetReplyRows)}</span>
              </div>
              <div className="execution-platforms">
                {executionPlatformPreview.map((platform) => (
                  <article className="execution-platform" key={platform.platform}>
                    <div>
                      <strong>{platform.label}</strong>
                      <span>
                        {formatNumber(platform.tasks.length)} 张卡 / 样例{' '}
                        {formatNumber(platform.tasks.filter((task) => task.radarStatus === 'placeholder').length)}
                      </span>
                    </div>
                    <p>{platform.nextAction}</p>
                  </article>
                ))}
              </div>
            </div>
          ) : null}
          {touchpointAudit ? (
            <div className="touchpoint-audit-summary">
              <div className="touchpoint-audit-head">
                <span>触点审计 {formatDate(touchpointAudit.generatedAt)}</span>
                <strong>blocker {formatNumber(touchpointAudit.summary.blockers)}</strong>
                <span>warning {formatNumber(touchpointAudit.summary.warnings)}</span>
                <span>样例/模板 {formatNumber(touchpointAudit.summary.placeholderIssues)}</span>
                <span>矩阵待选 {formatNumber(touchpointAudit.summary.matrixOpenSlots)}</span>
              </div>
              {touchpointReplacementImport ? (
                <div className="touchpoint-import-result">
                  <span>最近导入 {formatDate(touchpointReplacementImport.generatedAt)}</span>
                  <span>接收 {formatNumber(touchpointReplacementImport.acceptedCount)}</span>
                  <span>更新 {formatNumber(touchpointReplacementImport.updatedCount)}</span>
                  <span>跳过 {formatNumber(touchpointReplacementImport.skippedCount)}</span>
                  <span>无变化 {formatNumber(touchpointReplacementImport.unchangedCount)}</span>
                </div>
              ) : null}
              {touchpointIssuePreview.length ? (
                <div className="touchpoint-issues">
                  {touchpointIssuePreview.map((issue) => (
                    <article className={`touchpoint-issue ${issue.severity}`} key={issue.id}>
                      <div>
                        <strong>{issue.platformLabel}</strong>
                        <span>{issue.severity}</span>
                      </div>
                      <p>{issue.taskName}</p>
                      <small>{issue.reason}</small>
                    </article>
                  ))}
                </div>
              ) : (
                <div className="empty-state compact">触点审计暂无问题</div>
              )}
            </div>
          ) : null}
          {bulkTemplatePreview ? (
            <div className="bulk-preview">
              <div className="bulk-preview-head">
                <div>
                  <strong>{bulkTemplatePreview.dryRun ? '总模板预检结果' : '总模板回传结果'}</strong>
                  <span>
                    原始 {formatNumber(bulkTemplatePreview.rawRows)} 行 / 可路由 {formatNumber(bulkTemplatePreview.routedRows)} 行
                  </span>
                </div>
                <div className="bulk-preview-summary">
                  {bulkTemplateAuditStatus ? (
                    <span>{bulkTemplateAuditStatusLabel(bulkTemplateAuditStatus)}</span>
                  ) : null}
                  <span>文件 {formatNumber(bulkTemplatePreview.previewFiles?.length ?? bulkTemplatePreview.routedFiles?.length ?? bulkTemplatePreview.writtenFiles.length)}</span>
                  <span>ready {formatNumber(bulkTemplatePreview.previewSummary?.ready ?? 0)}</span>
                  <span>复核 {formatNumber(bulkTemplatePreview.previewSummary?.needsReview ?? 0)}</span>
                  <span>冲突 {formatNumber(bulkTemplatePreviewConflictCount)}</span>
                  <span>空行 {formatNumber(bulkTemplatePreview.skippedBlankRows)}</span>
                  <span>缺路径 {formatNumber(bulkTemplatePreview.templateAudit?.missingDropFilePathRows ?? bulkTemplatePreview.previewSummary?.missingDropFilePathRows ?? 0)}</span>
                  <span>未登记 {formatNumber(bulkTemplatePreview.templateAudit?.unregisteredPaths.length ?? bulkTemplatePreview.previewSummary?.unregisteredPaths ?? 0)}</span>
                </div>
              </div>
              {bulkTemplatePreview.templateAudit?.nextActions.length ? (
                <div className="bulk-preview-actions">
                  {bulkTemplatePreview.templateAudit.nextActions.map((action) => (
                    <span key={action}>{action}</span>
                  ))}
                </div>
              ) : null}
              {bulkTemplatePreviewFiles.length ? (
                <div className="bulk-preview-list">
                  {bulkTemplatePreviewFiles.map((file) => (
                    <article className={`bulk-preview-file ${file.projectedStatus}`} key={file.dropFilePath}>
                      <div>
                        <span>{dropboxStatusLabel(file.projectedStatus)}</span>
                        <strong>{file.sourceName || file.recommendedFileName}</strong>
                        <em>{PLATFORM_LABELS[file.platform]}</em>
                      </div>
                      <div className="dropbox-task-meta">
                        <span>原始 {formatNumber(file.rawRows)}</span>
                        <span>有效 {formatNumber(file.normalizedRows)}</span>
                        <span>跳过 {formatNumber(file.skippedRows)}</span>
                        <span>链接 {formatNumber(file.articleUrlRows)}</span>
                        <span>作者 {formatNumber(file.authorRows)}</span>
                        <span>时间 {formatNumber(file.publishedAtRows)}</span>
                        <span>回复 {formatNumber(file.replyRows)}</span>
                      </div>
                      {file.slotIds.length || file.radarSources.length ? (
                        <div className="dropbox-task-meta">
                          {file.slotIds.slice(0, 3).map((slotId) => (
                            <span key={slotId}>{slotId}</span>
                          ))}
                          {file.radarSources.slice(0, 2).map((source) => (
                            <span key={source}>{source}</span>
                          ))}
                        </div>
                      ) : null}
                      <code>{file.recommendedFileName}</code>
                      <small>{file.dropFilePath}</small>
                      {file.articleUrls[0] ? <small>{file.articleUrls[0]}</small> : null}
                      {file.warnings.length ? (
                        <div className="dropbox-warnings">
                          {file.warnings.map((warning) => (
                            <span key={warning}>{warning}</span>
                          ))}
                        </div>
                      ) : null}
                    </article>
                  ))}
                </div>
              ) : null}
              {bulkTemplatePreview.previewFiles && bulkTemplatePreview.previewFiles.length > bulkTemplatePreviewFiles.length ? (
                <small className="bulk-preview-more">
                  另有 {formatNumber(bulkTemplatePreview.previewFiles.length - bulkTemplatePreviewFiles.length)} 个目标文件未展开
                </small>
              ) : null}
              {bulkTemplatePreview.conflicts?.length ? (
                <div className="bulk-preview-conflicts">
                  {bulkTemplatePreview.conflicts.slice(0, 6).map((conflict) => (
                    <span key={conflict}>{conflict}</span>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}
          <div className="workorder-list">
            {workorderPreviewItems.length ? (
              workorderPreviewItems.map((item) => (
                <article className={`workorder-item ${item.status}`} key={`${item.order}-${item.dropFilePath}`}>
                  <div>
                    <span>{item.order}</span>
                    <strong>{item.taskName}</strong>
                    <em>{item.platformLabel}</em>
                  </div>
                  <div className="dropbox-task-meta">
                    <span>{item.lineName}</span>
                    {item.rankingSource ? <span>{item.rankingSource}</span> : null}
                    {item.rank ? <span>排名 {item.rank}</span> : null}
                    {item.heatScore ? <span>热度 {item.heatScore}</span> : null}
                    <span>{item.lineCoverage}</span>
                    <span>{item.lineDemandVolume}</span>
                    <span>{item.lineUrgency}</span>
                    <span>{item.lineBudget}</span>
                    <span>目标 {formatNumber(item.targetCommentRows)} / {formatNumber(item.targetReplyRows)}</span>
                  </div>
                  <small>{item.lineEvidenceSummary}</small>
                  <p>{item.action}</p>
                  <code>{item.recommendedFileName}</code>
                  <small>{item.dropFilePath}</small>
                  <a className="workorder-template" href={marketDemandDropboxTemplateDownloadUrl(item.dropFilePath)}>
                    下载模板
                  </a>
                  <label className={`workorder-upload ${uploadingDropFilePath === item.dropFilePath ? 'uploading' : ''}`}>
                    <IconUpload size={14} />
                    <span>{uploadingDropFilePath === item.dropFilePath ? '上传中' : '上传导出'}</span>
                    <input
                      type="file"
                      accept=".csv,.tsv,.json,.jsonl,.ndjson,.txt,.md"
                      disabled={Boolean(uploadingDropFilePath)}
                      onChange={(event) => void uploadDropboxFile(event, item.dropFilePath)}
                    />
                  </label>
                  {item.status === 'ready' ? (
                    <button
                      className="workorder-import"
                      type="button"
                      disabled={Boolean(importingDropFilePath)}
                      onClick={() => void importDropboxTask(item.dropFilePath)}
                    >
                      <IconDatabase size={14} />
                      <span>{importingDropFilePath === item.dropFilePath ? '入库中' : '入库'}</span>
                    </button>
                  ) : null}
                  <div className="dropbox-warnings">
                    <span>{item.priorityReason}</span>
                    <span>预检 {formatNumber(item.normalizedRows)}/{formatNumber(item.rawRows)} 行 · 链接 {formatNumber(item.articleUrlRows)} · 回复 {formatNumber(item.replyRows)}</span>
                  </div>
                  {item.touchpointUrl ? (
                    <a href={item.touchpointUrl} target="_blank" rel="noreferrer">
                      打开触点
                    </a>
                  ) : null}
                </article>
              ))
            ) : (
              <div className="empty-state compact">暂无优先作业</div>
            )}
          </div>
        </section>
      ) : null}

      {auditTrail ? (
        <section className="market-panel audit-panel">
          <div className="market-panel-title audit-title">
            <div>
              <IconDatabase size={16} />
              <h2>采集审计</h2>
            </div>
            <span>总记录 {formatNumber(auditTrail.total)} · {formatDate(auditTrail.generatedAt)}</span>
          </div>
          <div className="audit-actions">
            {auditTrail.actions.slice(0, 6).map((item) => (
              <span key={item.action}>
                {auditActionLabel(item.action)} {formatNumber(item.count)}
              </span>
            ))}
          </div>
          <div className="audit-list">
            {collectionAuditEntries.length ? (
              collectionAuditEntries.slice(0, 10).map((entry) => (
                <article className={`audit-entry ${auditTone(entry.action)}`} key={entry.id}>
                  <div>
                    <strong>{auditActionLabel(entry.action)}</strong>
                    <span>{formatDate(entry.ts)} · {entry.actor}</span>
                  </div>
                  <p>{auditPayloadSummary(entry.payload) || '已记录操作上下文'}</p>
                </article>
              ))
            ) : (
              <div className="empty-state compact">暂无采集投递审计记录</div>
            )}
          </div>
        </section>
      ) : null}

      {dashboard?.octopusSynthesis ? (
        <section className="market-panel octopus-panel">
            <div className="market-panel-title octopus-title">
              <div>
                <WhbOctopusRadar className="octopus-title-mark" mode={octopusMode} signals={octopusSignals} compact />
                <h2>八爪鱼线路驾驶舱</h2>
              </div>
              <div className="octopus-title-actions">
                <a href={marketDemandOctopusAnalysisDownloadUrl('md')}>Markdown</a>
                <a href={marketDemandOctopusAnalysisDownloadUrl('csv')}>CSV</a>
                <span>{dashboard.octopusSynthesis.lineCount} 条线路 · {dashboard.octopusSynthesis.touchpointCount} 个触点</span>
              </div>
            </div>

          <div className="octopus-summary">
            <div>
              <span>最强线路</span>
              <strong>{dashboard.octopusSynthesis.strongestLineName || '暂无'}</strong>
            </div>
            <div>
              <span>精准画像</span>
              <strong>{dashboard.octopusSynthesis.targetCustomer}</strong>
            </div>
            <div>
              <span>优先需求</span>
              <strong>{dashboard.octopusSynthesis.priorityDemand}</strong>
            </div>
            <div>
              <span>需求量</span>
              <strong>{dashboard.octopusSynthesis.demandVolumeLabel}</strong>
            </div>
            <div>
              <span>急迫度</span>
              <strong>{dashboard.octopusSynthesis.urgencyLabel}</strong>
            </div>
            <div>
              <span>预算依据</span>
              <strong>{dashboard.octopusSynthesis.budgetEvidenceLabel}</strong>
            </div>
          </div>

          <div className="octopus-lines">
            {(dashboard.collectionLineInsights ?? []).length ? (
              dashboard.collectionLineInsights.slice(0, 6).map((line) => (
                <article className="octopus-line" key={line.id}>
                  <div>
                    <strong>{line.lineName}</strong>
                    <span>{PLATFORM_LABELS[line.platform]} · {line.lineStatusLabel} · 信号率 {Math.round(line.signalRate * 100)}%</span>
                  </div>
                          <div className="octopus-line-stats">
                            <span>触点 {formatNumber(line.touchpointCount)}</span>
                            <span>{line.coverageLabel}</span>
                            <span>投递 {formatNumber(line.dropboxTaskCount)}</span>
                            <span>ready {formatNumber(line.dropboxReadyCount)}</span>
                            <span>已入库 {formatNumber(line.dropboxImportedCount)}</span>
                            <span>来源 {formatNumber(line.sourceCount)}</span>
                            <span>候选 {formatNumber(line.candidateCount)}</span>
                            <span>样本 {formatNumber(line.sampleCount)}</span>
                            <span>证据 {formatNumber(line.demandSignalCount)}</span>
                          </div>
                  <div className="opportunity-tags">
                    <span>{line.topDemandLabel}</span>
                    <span>需求量 {line.demandVolumeLabel}</span>
                    <span>{line.urgencyLabel}</span>
                    <span>{line.budgetLabel}</span>
                          </div>
                          <p>{line.evidenceSummary}</p>
                          <small>{line.collectionPlanLabel}</small>
                          <small>{line.productHint}</small>
                          <small>{line.nextAction}</small>
                </article>
              ))
            ) : (
              <div className="empty-state compact">暂无线路分析</div>
            )}
          </div>

          {dashboard.octopusSynthesis.caveats.length ? (
            <div className="octopus-caveats">
              {dashboard.octopusSynthesis.caveats.map((item) => (
                <span key={item}>{item}</span>
              ))}
            </div>
          ) : null}
        </section>
      ) : null}

      <section className="market-demand-grid">
        <div className="market-panel radar-panel">
          <div className="market-panel-title">
            <IconSearchGrid size={16} />
            <h2>榜单 / 媒体雷达</h2>
          </div>
          <div className="market-radar-controls">
            <div className="market-form-row">
              <select
                value={radarForm.platform}
                onChange={(event) =>
                  setRadarForm((value) => ({ ...value, platform: event.target.value as MarketPlatform }))
                }
              >
                {PLATFORM_ORDER.map((platform) => (
                  <option key={platform} value={platform}>
                    {PLATFORM_LABELS[platform]}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={1}
                max={30}
                value={radarForm.limit}
                onChange={(event) =>
                  setRadarForm((value) => ({ ...value, limit: Number(event.target.value) }))
                }
                aria-label="搜索条数"
              />
            </div>
            <input
              value={radarForm.query}
              onChange={(event) => setRadarForm((value) => ({ ...value, query: event.target.value }))}
              placeholder="榜单或爆文线索，例如 公众号热文榜 / 高流量账号"
            />
            <button className="chip primary" type="button" onClick={runRadarSearch} disabled={loading}>
              <IconSearchGrid size={14} />
              搜索候选
            </button>
            <textarea
              value={candidateText}
              onChange={(event) => setCandidateText(event.target.value)}
              placeholder="每行一个：榜单来源 | 排名 | 热度 | 标题 + 网址"
              rows={5}
            />
            <button className="chip" type="button" onClick={addPastedCandidates} disabled={loading}>
              <IconPlus size={14} />
              粘贴入候选池
            </button>
          </div>
          <div className="market-radar-runs">
            {(dashboard?.recentRadarRuns ?? []).length ? (
              dashboard?.recentRadarRuns.map((run) => (
                <div className="market-radar-run" key={run.id}>
                  <strong>{run.query}</strong>
                  <span>
                    {PLATFORM_LABELS[run.platform]} · 新增 {run.acceptedCount} · 跳过 {run.skippedCount}
                  </span>
                </div>
              ))
            ) : (
              <div className="empty-state compact">暂无搜索记录</div>
            )}
          </div>
        </div>

        <div className="market-panel source-panel">
          <div className="market-panel-title">
            <IconPlus size={16} />
            <h2>来源池</h2>
          </div>
          <form className="market-source-form" onSubmit={submitSource}>
            <div className="market-form-row">
              <select
                value={sourceForm.platform}
                onChange={(event) =>
                  setSourceForm((value) => ({ ...value, platform: event.target.value as MarketPlatform }))
                }
              >
                {PLATFORM_ORDER.map((platform) => (
                  <option key={platform} value={platform}>
                    {PLATFORM_LABELS[platform]}
                  </option>
                ))}
              </select>
              <input
                value={sourceForm.priority}
                type="number"
                min={1}
                max={5}
                onChange={(event) =>
                  setSourceForm((value) => ({ ...value, priority: Number(event.target.value) }))
                }
                aria-label="优先级"
              />
            </div>
            <input
              value={sourceForm.name}
              onChange={(event) => setSourceForm((value) => ({ ...value, name: event.target.value }))}
              placeholder="公众号或媒体名称"
            />
            <input
              value={sourceForm.url}
              onChange={(event) => setSourceForm((value) => ({ ...value, url: event.target.value }))}
              placeholder="文章、主页或搜索入口网址"
            />
            <input
              value={sourceForm.keyword}
              onChange={(event) => setSourceForm((value) => ({ ...value, keyword: event.target.value }))}
              placeholder="关键词"
            />
            <input
              value={sourceForm.tags}
              onChange={(event) => setSourceForm((value) => ({ ...value, tags: event.target.value }))}
              placeholder="标签，用逗号分隔"
            />
            <button className="chip primary" type="submit" disabled={loading}>
              <IconPlus size={14} />
              加入来源池
            </button>
          </form>

          <div className="market-source-list">
            {sources.length ? (
              sources.map((source) => (
                <button
                  className={'market-source' + (source.id === selectedSourceId ? ' active' : '')}
                  type="button"
                  key={source.id}
                  onClick={() => {
                    setSelectedSourceId(source.id)
                    setImportSourceId(source.id)
                    setImportPlatform(source.platform)
                    setStartPage(source.lastCheckpointPage ?? 1)
                  }}
                >
                  <span>
                    <strong>{source.name}</strong>
                    <em>{PLATFORM_LABELS[source.platform]}</em>
                  </span>
                  <small>
                    第 {source.lastCheckpointPage ?? 1} 页 · {formatNumber(source.totalImported)} 条
                  </small>
                  {source.rankingSource || source.rank || source.heatScore || source.rankingPublishedAt ? (
                    <small>
                      {[source.rankingSource, source.rank ? `排名 ${source.rank}` : '', source.heatScore ? `热度 ${source.heatScore}` : '', source.rankingPublishedAt]
                        .filter(Boolean)
                        .join(' · ')}
                    </small>
                  ) : null}
                </button>
              ))
            ) : (
              <div className="empty-state compact">暂无来源</div>
            )}
          </div>
        </div>

        <div className="market-panel session-panel">
          <div className="market-panel-title">
            <IconToolbox size={16} />
            <h2>下载断点</h2>
          </div>
          <div className="market-session-create">
            <select
              value={selectedSourceId}
              onChange={(event) => {
                const source = sources.find((item) => item.id === event.target.value)
                setSelectedSourceId(event.target.value)
                setStartPage(source?.lastCheckpointPage ?? 1)
              }}
            >
              <option value="">选择来源</option>
              {sources.map((source) => (
                <option key={source.id} value={source.id}>
                  {sourceName(source)}
                </option>
              ))}
            </select>
            <input
              type="number"
              min={1}
              value={startPage}
              onChange={(event) => setStartPage(Math.max(1, Number(event.target.value)))}
              aria-label="开始页"
            />
          </div>
          <div className="market-session-list">
            {(dashboard?.recentSessions ?? []).length ? (
              dashboard?.recentSessions.map((session) => {
                const draft = checkpointDrafts[session.id] ?? session.currentPage
                return (
                  <div className="market-session" key={session.id}>
                    <div className="market-session-head">
                      <div>
                        <strong>{session.sourceName}</strong>
                        <span>{STATUS_LABELS[session.status]} · 密钥 {session.keyStatus}</span>
                      </div>
                      <em>第 {session.currentPage} 页</em>
                    </div>
                    <div className="market-session-checkpoint">
                      <input
                        type="number"
                        min={1}
                        value={draft}
                        onChange={(event) =>
                          setCheckpointDrafts((value) => ({
                            ...value,
                            [session.id]: Math.max(1, Number(event.target.value)),
                          }))
                        }
                        aria-label="当前断点页"
                      />
                      <button
                        className="chip"
                        type="button"
                        onClick={() => updateSession(session, { currentPage: draft, status: 'stalled' })}
                      >
                        记录断点
                      </button>
                    </div>
                    <div className="market-session-actions">
                      <button
                        className="chip"
                        type="button"
                        onClick={() => updateSession(session, { keyStatus: 'success', status: 'downloading' })}
                      >
                        密钥成功
                      </button>
                      <button
                        className="chip"
                        type="button"
                        onClick={() => updateSession(session, { status: 'stalled' })}
                      >
                        卡住
                      </button>
                      <button
                        className="chip"
                        type="button"
                        onClick={() => updateSession(session, { status: 'completed' })}
                      >
                        完成
                      </button>
                    </div>
                    <small>{session.operatorHint}</small>
                  </div>
                )
              })
            ) : (
              <div className="empty-state compact">暂无下载任务</div>
            )}
          </div>
        </div>

        <div className="market-panel import-panel">
          <div className="market-panel-title">
            <IconUpload size={16} />
            <h2>评论导入</h2>
          </div>
          <div className="market-import-mode" role="group" aria-label="导入模式">
            <button
              className={importMode === 'standard' ? 'active' : ''}
              type="button"
              onClick={() => {
                setImportMode('standard')
                setCollectorPreview(null)
              }}
            >
              标准表
            </button>
            <button
              className={importMode === 'collector' ? 'active' : ''}
              type="button"
              onClick={() => {
                setImportMode('collector')
                setCollectorPreview(null)
              }}
            >
              采集器导出
            </button>
          </div>
          <div className="market-import-controls">
            <select
              value={importSourceId}
              onChange={(event) => {
                const source = sources.find((item) => item.id === event.target.value)
                setImportSourceId(event.target.value)
                if (source) setImportPlatform(source.platform)
              }}
            >
              <option value="">不绑定来源</option>
              {sources.map((source) => (
                <option key={source.id} value={source.id}>
                  {sourceName(source)}
                </option>
              ))}
            </select>
            {!importSource ? (
              <select value={importPlatform} onChange={(event) => setImportPlatform(event.target.value as MarketPlatform)}>
                {PLATFORM_ORDER.map((platform) => (
                  <option key={platform} value={platform}>
                    {PLATFORM_LABELS[platform]}
                  </option>
                ))}
              </select>
            ) : null}
            <label className="market-file">
              <IconUpload size={16} />
              <span>{importFile ? importFile.name : importMode === 'collector' ? '选择 CSV / TSV / XLSX / JSON' : '选择 CSV / TSV / JSON / TXT / MD'}</span>
              <input
                type="file"
                accept={importMode === 'collector' ? '.csv,.tsv,.xlsx,.json,.jsonl,.ndjson' : '.csv,.tsv,.json,.txt,.md,.markdown'}
                onChange={onImportFileChange}
              />
            </label>
            {importMode === 'collector' ? (
              <button className="chip" type="button" onClick={previewCollectorImport} disabled={loading}>
                <IconSearchGrid size={14} />
                预检字段
              </button>
            ) : null}
            <button className="chip primary" type="button" onClick={submitImport} disabled={loading}>
              <IconDatabase size={14} />
              导入分析
            </button>
          </div>
          {importMode === 'collector' && collectorPreview ? (
            <div className="collector-preview">
              <div className="collector-preview-summary">
                <span>原始 {formatNumber(collectorPreview.rawRows)}</span>
                <span>可导入 {formatNumber(collectorPreview.normalizedRows)}</span>
                <span>跳过 {formatNumber(collectorPreview.skippedRows)}</span>
              </div>
              {collectorPreview.quality ? (
                <>
                  <div className="collector-quality-grid">
                    <span>链接 {coverageLabel(collectorPreview.quality.articleUrlRows, collectorPreview.normalizedRows)}</span>
                    <span>作者 {coverageLabel(collectorPreview.quality.authorRows, collectorPreview.normalizedRows)}</span>
                    <span>时间 {coverageLabel(collectorPreview.quality.publishedAtRows, collectorPreview.normalizedRows)}</span>
                    <span>回复 {coverageLabel(collectorPreview.quality.replyRows, collectorPreview.normalizedRows)}</span>
                  </div>
                  {collectorPreview.quality.platformRows.length ? (
                    <div className="collector-platforms">
                      {collectorPreview.quality.platformRows.map((item) => (
                        <span key={item.platform}>
                          {PLATFORM_LABELS[item.platform]} {formatNumber(item.value)}
                        </span>
                      ))}
                    </div>
                  ) : null}
                  {collectorPreview.quality.warnings.length ? (
                    <div className="collector-warnings">
                      {collectorPreview.quality.warnings.map((warning) => (
                        <span key={warning}>{warning}</span>
                      ))}
                    </div>
                  ) : null}
                </>
              ) : null}
            </div>
          ) : null}
          <div className="market-import-history">
            {(dashboard?.recentImports ?? []).length ? (
              dashboard?.recentImports.map((batch) => (
                <div className="market-import" key={batch.id}>
                  <strong>{batch.fileName}</strong>
                  <span>
                    {batch.sourceName} · {formatNumber(batch.acceptedCount)} 条 · 跳过 {formatNumber(batch.skippedCount)} 条
                  </span>
                </div>
              ))
            ) : (
              <div className="empty-state compact">暂无导入批次</div>
            )}
          </div>
        </div>
      </section>

      <section className="market-panel candidate-panel">
        <div className="market-panel-title">
          <div>
            <IconSearchGrid size={16} />
            <h2>候选池</h2>
          </div>
          <div className="candidate-bulk-actions">
            <button className="chip primary" type="button" onClick={() => promoteCandidateBatch()} disabled={loading || !openCandidates.length}>
              全部加入来源池
            </button>
            <button
              className="chip"
              type="button"
              onClick={() => promoteCandidateBatch('weibo')}
              disabled={loading || !openCandidates.some((candidate) => candidate.platform === 'weibo')}
            >
              微博候选入池
            </button>
          </div>
        </div>
        <div className="candidate-grid">
          {openCandidates.length ? (
            openCandidates.map((candidate) => (
              <article className="candidate-card" key={candidate.id}>
                <div>
                  <strong>{candidate.title}</strong>
                  <span>
                    {PLATFORM_LABELS[candidate.platform]} · {candidate.engine} · {candidate.keyword || '未设关键词'}
                  </span>
                </div>
                {candidate.rankingSource || candidate.rank || candidate.heatScore || candidate.publishedAt ? (
                  <div className="opportunity-tags">
                    {candidate.rankingSource ? <span>{candidate.rankingSource}</span> : null}
                    {candidate.rank ? <span>排名 {candidate.rank}</span> : null}
                    {candidate.heatScore ? <span>热度 {candidate.heatScore}</span> : null}
                    {candidate.publishedAt ? <span>{candidate.publishedAt}</span> : null}
                  </div>
                ) : null}
                <p>{candidate.snippet || candidate.url}</p>
                <a href={candidate.url} target="_blank" rel="noreferrer">
                  {candidate.url}
                </a>
                <div className="candidate-actions">
                  <button className="chip primary" type="button" onClick={() => promoteCandidate(candidate)} disabled={loading}>
                    加入来源池
                  </button>
                  <button className="chip" type="button" onClick={() => ignoreCandidate(candidate)} disabled={loading}>
                    忽略
                  </button>
                </div>
              </article>
            ))
          ) : (
            <div className="empty-state compact">暂无待确认候选</div>
          )}
        </div>
      </section>

      <section className="market-panel report-panel">
        <div className="market-panel-title">
          <IconSparkle size={16} />
          <h2>客户需求报告</h2>
        </div>
        <div className="report-list">
          {(dashboard?.recentReports ?? []).length ? (
            dashboard?.recentReports.map((report) => (
              <article className="report-card" key={report.id}>
                <div>
                  <strong>{report.title}</strong>
                  <span>{formatDate(report.generatedAt)} · 样本 {formatNumber(report.observationCount)} · 机会 {formatNumber(report.opportunityCount)}</span>
                </div>
                <p>{report.summary}</p>
                <button className="chip" type="button" onClick={() => downloadExistingReport(report)} disabled={loading}>
                  下载 Markdown
                </button>
              </article>
            ))
          ) : (
            <div className="empty-state compact">暂无报告</div>
          )}
        </div>
      </section>

      <section className="market-demand-grid analysis-grid">
        <div className="market-panel">
          <div className="market-panel-title">
            <IconSearchGrid size={16} />
            <h2>需求分布</h2>
          </div>
          <MetricBars metrics={dashboard?.categoryDistribution ?? []} max={maxCategory} />
        </div>

        <div className="market-panel">
          <div className="market-panel-title">
            <IconSparkle size={16} />
            <h2>客户阶段</h2>
          </div>
          <MetricBars metrics={dashboard?.stageDistribution ?? []} max={maxStage} />
        </div>

        <div className="market-panel">
          <div className="market-panel-title">
            <IconDatabase size={16} />
            <h2>关键词</h2>
          </div>
          <div className="keyword-cloud">
            {(dashboard?.topKeywords ?? []).length ? (
              dashboard?.topKeywords.map((keyword) => (
                <span key={keyword.key}>
                  {keyword.label}
                  <em>{keyword.value}</em>
                </span>
              ))
            ) : (
              <div className="empty-state compact">暂无关键词</div>
            )}
          </div>
        </div>

        <div className="market-panel">
          <div className="market-panel-title">
            <IconSearchGrid size={16} />
            <h2>客户画像</h2>
          </div>
          <div className="persona-list">
            {(dashboard?.personaSignals ?? []).length ? (
              dashboard?.personaSignals.map((signal) => (
                <div className="persona-row" key={signal.key}>
                  <strong>{signal.label}</strong>
                  <span>{formatNumber(signal.value)} 条证据</span>
                </div>
              ))
            ) : (
              <div className="empty-state compact">暂无画像信号</div>
            )}
          </div>
        </div>
      </section>

      <section className="market-demand-grid lower-grid">
        <div className="market-panel opportunity-panel">
          <div className="market-panel-title">
            <IconSparkle size={16} />
            <h2>研发机会</h2>
          </div>
          <div className="opportunity-list">
            {(dashboard?.opportunities ?? []).length ? (
              dashboard?.opportunities.map((item) => (
                <article className="opportunity" key={item.id}>
                  <div>
                    <strong>{item.title}</strong>
                    <span>{formatNumber(item.evidenceCount)} 条证据 · {CATEGORY_LABELS[item.category]}</span>
                  </div>
                  <p>{item.sample || '暂无样本摘录'}</p>
                  <div className="opportunity-tags">
                    {item.topKeywords.map((keyword) => (
                      <span key={keyword}>{keyword}</span>
                    ))}
                  </div>
                </article>
              ))
            ) : (
              <div className="empty-state compact">导入评论后生成研发机会</div>
            )}
          </div>
        </div>

        <div className="market-panel observation-panel">
          <div className="market-panel-title">
            <IconDatabase size={16} />
            <h2>最新样本</h2>
          </div>
          <div className="observation-list">
            {(dashboard?.latestObservations ?? []).length ? (
              dashboard?.latestObservations.map((item) => (
                <article className="observation" key={item.id}>
                  <div>
                    <strong>{item.sourceName}</strong>
                    <span>{PLATFORM_LABELS[item.platform]} · {CATEGORY_LABELS[item.demandCategory]} · {formatDate(item.importedAt)}</span>
                  </div>
                  {item.rankingSource || item.rank || item.score ? (
                    <div className="opportunity-tags">
                      <span>{item.rankingSource || '未注明榜单'}</span>
                      {item.rank ? <span>排名 {item.rank}</span> : null}
                      {item.score ? <span>热度 {item.score}</span> : null}
                    </div>
                  ) : null}
                  <p>{item.content}</p>
                  {item.keywords.length ? (
                    <div className="opportunity-tags">
                      {item.keywords.slice(0, 4).map((keyword) => (
                        <span key={keyword}>{keyword}</span>
                      ))}
                    </div>
                  ) : null}
                </article>
              ))
            ) : (
              <div className="empty-state compact">暂无评论样本</div>
            )}
          </div>
        </div>
      </section>

      <section className="market-panel adapter-panel">
        <div className="market-panel-title">
          <IconToolbox size={16} />
          <h2>采集器适配</h2>
        </div>
        <div className="adapter-grid">
          {(dashboard?.adapterCatalog ?? []).map((adapter) => (
            <a className="adapter-card" href={adapter.url} target="_blank" rel="noreferrer" key={adapter.id}>
              <strong>{adapter.name}</strong>
              <span>{adapter.platforms.map((platform) => PLATFORM_LABELS[platform]).join(' / ')}</span>
              <p>{adapter.notes}</p>
              <em>{adapter.status} · {adapter.environment}</em>
            </a>
          ))}
        </div>
      </section>
    </div>
  )
}

function downloadTextFile(fileName: string, text: string) {
  const blob = new Blob([text], { type: 'text/markdown;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

function MetricBars({ metrics, max }: { metrics: Array<{ key: string; label: string; value: number }>; max: number }) {
  if (!metrics.length) return <div className="empty-state compact">暂无数据</div>
  return (
    <div className="metric-bars">
      {metrics.map((metric) => (
        <div className="metric-bar" key={metric.key}>
          <div>
            <span>{metric.label}</span>
            <strong>{formatNumber(metric.value)}</strong>
          </div>
          <i style={{ width: metric.value > 0 ? `${Math.max(4, (metric.value / max) * 100)}%` : 0 }} />
        </div>
      ))}
    </div>
  )
}
