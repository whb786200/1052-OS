import { api } from './client'

export type MarketPlatform =
  | 'wechat'
  | 'xiaohongshu'
  | 'douyin'
  | 'kuaishou'
  | 'bilibili'
  | 'weibo'
  | 'zhihu'
  | 'v2ex'
  | 'stackexchange'
  | 'other'

export type MarketDemandSourceStatus = 'tracking' | 'paused' | 'completed'

export type MarketDemandSource = {
  id: string
  platform: MarketPlatform
  name: string
  url: string
  keyword: string
  priority: number
  status: MarketDemandSourceStatus
  tags: string[]
  notes: string
  createdAt: string
  updatedAt: string
  lastRunAt?: string
  lastCheckpointPage?: number
  rankingSource: string
  rank: string
  heatScore: string
  rankingPublishedAt: string
  totalImported: number
}

export type MarketDemandSessionStatus =
  | 'queued'
  | 'waiting-wechat-click'
  | 'downloading'
  | 'stalled'
  | 'completed'
  | 'failed'

export type MarketDemandKeyStatus = 'not-started' | 'waiting' | 'success' | 'failed'

export type MarketDemandDownloadSession = {
  id: string
  sourceId: string
  sourceName: string
  platform: MarketPlatform
  url: string
  downloader: string
  startPage: number
  currentPage: number
  status: MarketDemandSessionStatus
  keyStatus: MarketDemandKeyStatus
  onlyCommentsAndReplies: boolean
  operatorHint: string
  notes: string
  createdAt: string
  updatedAt: string
}

export type DemandCategory =
  | 'feature'
  | 'price'
  | 'workflow'
  | 'quality'
  | 'service'
  | 'trust'
  | 'purchase'
  | 'unknown'

export type DemandStage = 'awareness' | 'evaluation' | 'purchase' | 'retention' | 'unknown'

export type MarketDemandObservation = {
  id: string
  sourceId?: string
  sourceName: string
  platform: MarketPlatform
  articleTitle: string
  articleUrl: string
  author: string
  content: string
  replyTo: string
  publishedAt: string
  rankingSource: string
  rank: string
  score: string
  importedAt: string
  demandCategory: DemandCategory
  demandStage: DemandStage
  isDemandSignal: boolean
  demandSignalScore: number
  demandSignalReason: string
  sentimentScore: number
  keywords: string[]
  personaSignals: string[]
}

export type MarketDemandImportBatch = {
  id: string
  fileName: string
  platform: MarketPlatform
  sourceId?: string
  sourceName: string
  importedAt: string
  rowCount: number
  acceptedCount: number
  skippedCount: number
}

export type MarketDemandCollectorNormalization = {
  rawRows: number
  normalizedRows: number
  skippedRows: number
  quality?: {
    articleUrlRows: number
    authorRows: number
    publishedAtRows: number
    replyRows: number
    sourceNameRows: number
    platformRows: Array<{ platform: MarketPlatform; value: number }>
    warnings: string[]
  }
  sample: Array<{
    platform: MarketPlatform
    sourceName: string
    rankingSource: string
    rank: string
    heatScore: string
    publishedAt: string
    articleTitle: string
    articleUrl: string
    author: string
    content: string
    replyTo: string
  }>
}

export type MarketDemandRadarCandidateStatus = 'new' | 'accepted' | 'ignored'

export type MarketDemandRadarCandidate = {
  id: string
  platform: MarketPlatform
  title: string
  url: string
  snippet: string
  keyword: string
  engine: string
  score: number
  rankingSource: string
  rank: string
  heatScore: string
  publishedAt: string
  status: MarketDemandRadarCandidateStatus
  createdAt: string
  updatedAt: string
  acceptedSourceId?: string
}

export type MarketDemandBulkPromoteResult = {
  sources: MarketDemandSource[]
  promotedCount: number
  skippedCount: number
}

export type MarketDemandRadarRun = {
  id: string
  query: string
  platform: MarketPlatform
  limit: number
  acceptedCount: number
  skippedCount: number
  failedEngines: string[]
  createdAt: string
}

export type MarketDemandReport = {
  id: string
  title: string
  generatedAt: string
  fileName: string
  url: string
  summary: string
  sourceCount: number
  observationCount: number
  opportunityCount: number
}

export type MarketDemandReportResult = {
  report: MarketDemandReport
  markdown: string
}

export type MarketDemandAuditEntry = {
  id: string
  ts: string
  action: string
  actor: string
  payload: unknown
}

export type MarketDemandAuditTrail = {
  generatedAt: string
  file: string
  total: number
  entries: MarketDemandAuditEntry[]
  actions: Array<{
    action: string
    count: number
  }>
}

export type MarketDemandAdapter = {
  id: string
  name: string
  platforms: MarketPlatform[]
  mode: 'local-tool' | 'open-source' | 'manual-import' | 'mcp'
  status: 'ready-local' | 'candidate' | 'requires-review'
  url: string
  notes: string
  environment: string
}

export type MarketDemandMetric = {
  key: string
  label: string
  value: number
}

export type MarketDemandReadinessStatus = 'empty' | 'collecting' | 'usable' | 'strong'

export type MarketDemandReadiness = {
  status: MarketDemandReadinessStatus
  score: number
  summary: string
  minObservationTarget: number
  recommendedObservationTarget: number
  observationGap: number
  recommendedObservationGap: number
  classifiedObservationCount: number
  classifiedObservationGap: number
  rankedObservationCount: number
  rankedObservationGap: number
  platformCount: number
  platformGap: number
  signalPlatformCount: number
  signalPlatformGap: number
  dominantSignalPlatform: string
  dominantSignalPlatformShare: number
  openCandidateCount: number
  candidateGap: number
  checklist: string[]
}

export type MarketDemandOpportunity = {
  id: string
  title: string
  category: DemandCategory
  evidenceCount: number
  topKeywords: string[]
  sample: string
}

export type MarketDemandCollectionLineStatus =
  | 'needs-touchpoints'
  | 'ready-to-collect'
  | 'collecting'
  | 'evidence-ready'

export type MarketDemandCollectionLineInsight = {
  id: string
  lineName: string
  platform: MarketPlatform
  lineStatus: MarketDemandCollectionLineStatus
  lineStatusLabel: string
  touchpointCount: number
  sourceCount: number
  candidateCount: number
  dropboxTaskCount: number
  dropboxReadyCount: number
  dropboxImportedCount: number
  dropboxMissingCount: number
  dropboxNeedsReviewCount: number
  targetCommentRows: number
  targetReplyRows: number
  pendingTouchpointCount: number
  coverageLabel: string
  collectionPlanLabel: string
  sampleCount: number
  demandSignalCount: number
  signalRate: number
  topDemandCategory: DemandCategory
  topDemandLabel: string
  topPersonaSignals: string[]
  urgencyScore: number
  urgencyLabel: string
  budgetScore: number
  budgetLabel: string
  demandVolumeLabel: string
  evidenceSummary: string
  productHint: string
  nextAction: string
}

export type MarketDemandOctopusSynthesis = {
  touchpointCount: number
  lineCount: number
  strongestLineName: string
  targetCustomer: string
  priorityDemand: string
  demandVolumeLabel: string
  urgencyLabel: string
  budgetEvidenceLabel: string
  productDirection: string
  caveats: string[]
}

export type MarketDemandDashboard = {
  generatedAt: string
  sourceLimit: number
  metrics: MarketDemandMetric[]
  sources: MarketDemandSource[]
  recentSessions: MarketDemandDownloadSession[]
  recentImports: MarketDemandImportBatch[]
  candidates: MarketDemandRadarCandidate[]
  recentRadarRuns: MarketDemandRadarRun[]
  recentReports: MarketDemandReport[]
  adapterCatalog: MarketDemandAdapter[]
  readiness: MarketDemandReadiness
  categoryDistribution: MarketDemandMetric[]
  stageDistribution: MarketDemandMetric[]
  platformDistribution: MarketDemandMetric[]
  signalPlatformDistribution: MarketDemandMetric[]
  topKeywords: MarketDemandMetric[]
  personaSignals: MarketDemandMetric[]
  opportunities: MarketDemandOpportunity[]
  collectionLineInsights: MarketDemandCollectionLineInsight[]
  octopusSynthesis: MarketDemandOctopusSynthesis
  latestObservations: MarketDemandObservation[]
}

export type MarketDemandCompletionGateStatus = 'pass' | 'warn' | 'fail'

export type MarketDemandCompletionGate = {
  id: string
  requirement: string
  status: MarketDemandCompletionGateStatus
  evidence: string
  nextAction?: string
}

export type MarketDemandCompletionPlatformEvidence = {
  platform: MarketPlatform
  label: string
  rawSamples: number
  demandSignals: number
  replies: number
  requiredForCompletion: boolean
  status: MarketDemandCompletionGateStatus
}

export type MarketDemandCompletionAudit = {
  generatedAt: string
  objective: string
  complete: boolean
  status: 'complete' | 'incomplete'
  failedGates: number
  missingRequiredPlatforms: MarketPlatform[]
  observations: number
  demandSignals: number
  sources: number
  latestReport?: {
    fileName: string
    generatedAt: string
    observationCount: number
    opportunityCount: number
  }
  latestImportAt?: string
  readiness: MarketDemandReadiness
  totals: {
    observations: number
    demandSignals: number
    sources: number
  }
  pipeline?: {
    file?: string
    generatedAt?: string
    scanned: number
    filesPresent: number
    ready: number
    imported: number
    normalizedRows: number
    acceptedRows: number
    dryRun?: boolean
  }
  collectionDropbox?: {
    file: string
    tasks: number
  }
  platforms: MarketDemandCompletionPlatformEvidence[]
  gates: MarketDemandCompletionGate[]
  blockingGaps: Array<{
    id: string
    requirement: string
    evidence: string
    nextAction?: string
  }>
}

export type MarketDemandEvidenceSnapshot = {
  generatedAt: string
  status: {
    completion: string
    complete: boolean
    failedGates: number
    latestReport: string
  }
  totals: {
    observations: number
    demandSignals: number
    sources: number
  }
  pipeline: {
    scanned: number
    filesPresent: number
    ready: number
    imported: number
    normalizedRows: number
    acceptedRows: number
    dryRun: boolean
  }
  mediaCrawler: {
    seeds: number
    ready: number
    needsReview: number
    missing: number
    supportedFiles: number
    normalizedRows: number
    replyRows: number
  }
  mediaCrawlerDiagnosis: {
    total: number
    ready: number
    needsReview: number
    noRunLog: number
    failedCdp: number
    failedLogin: number
    failedRiskVerification: number
    failedQrcode: number
    ranNoOutput: number
    failed: number
    missing: number
    cdp: {
      port: number
      accessible: boolean
      browser: string
      error: string
    }
  }
  platformAuth: {
    cookieHintPresent: number
    noCookieHint: number
    cdpUnavailable: boolean
    loginConfirmed: number
    loginConfirmedAfterFailure: number
  }
  requiredPlatforms: Array<{
    platform: MarketPlatform
    label: string
    rawSamples: number
    demandSignals: number
    replies: number
    status: string
    missing: string[]
    nextSeed: string
    target: string
    command: string
    saveDataPath: string
    diagnosisStatus: string
    diagnosisNextAction: string
    diagnosisLogFile: string
    authStatus: string
    authCookieHints: string[]
    authNextAction: string
    loginConfirmed: boolean
    loginConfirmedAt: string
    loginConfirmedAfterFailure: boolean
    loginConfirmationNextAction: string
  }>
  gates: {
    canGenerateFinalReport: boolean
    blocker: string
  }
  nextCommands: string[]
  inputs: Record<string, string>
}
export type MarketDemandMediaCrawlerInstallResult = {
  generatedAt: string
  target: string
  status: 'ready' | 'installed' | 'failed'
  archiveFileName?: string
  bytes?: number
  overwritten: boolean
  requiredFiles: Array<{ file: string; present: boolean }>
  message: string
}

export type MarketDemandCloseoutSummary = {
  generatedAt: string
  objective: string
  mode: {
    stageLocalReady: boolean
    importReady: boolean
    generateReport: boolean
    forceReport: boolean
    writeOutputs: boolean
  }
  localStage?: {
    attempted: boolean
    stagedCount: number
    skippedCount: number
    ready: number
    stageable: number
    staged: Array<{
      sourceFilePath: string
      dropFilePath: string
      platform: string
      taskName: string
      matchMethod: string
    }>
    skipped: Array<{
      filePath: string
      platform: string
      status: string
      reason: string
    }>
  }
  import: {
    attempted: boolean
    readyCount: number
    importedCount: number
    failedCount: number
    failures: Array<{
      dropFilePath: string
      taskName: string
      platform: string
      error: string
    }>
    skippedReason?: string
  }
  report?: {
    id: string
    fileName: string
    generatedAt: string
  }
  outputs: {
    completionAuditMarkdown: string
    completionAuditJson: string
    octopusMarkdown: string
    octopusJson: string
    octopusCsv: string
    handoffMarkdown: string
    handoffJson: string
    closeoutMarkdown: string
    closeoutJson: string
  }
  completion: {
    status: string
    failedGates: number
    observations: number
    demandSignals: number
    missingRequiredPlatforms: string[]
    latestReport?: string
  }
  nextActions: string[]
}

export type MarketDemandLocalExportDiscoveryStatus =
  | 'ready'
  | 'needs-trace-url'
  | 'needs-review'
  | 'empty'
  | 'unusable'
  | 'ignored-artifact'
  | 'not-comment-export'
  | 'failed'

export type MarketDemandLocalExportDiscovery = {
  generatedAt: string
  roots: Array<{
    root: string
    exists: boolean
    scannedFiles: number
    candidateFiles: number
    error?: string
  }>
  maxDepth: number
  maxFiles: number
  maxBytes: number
  scannedFiles: number
  candidates: number
  ready: number
  needsTraceUrl: number
  needsReview: number
  ignoredArtifacts: number
  platforms: Array<{
    platform: MarketPlatform
    files: number
    ready: number
    normalizedRows: number
    replyRows: number
  }>
  files: Array<{
    filePath: string
    fileName: string
    platform: MarketPlatform
    bytes: number
    modifiedAt: string
    status: MarketDemandLocalExportDiscoveryStatus
    reasons: string[]
    rawRows: number
    normalizedRows: number
    skippedRows: number
    articleUrlRows: number
    authorRows: number
    publishedAtRows: number
    replyRows: number
    warnings: string[]
    sampleContent: string[]
    sampleArticleUrls: string[]
    matchedDropFilePath?: string
    matchedTaskName?: string
    matchedRecommendedFileName?: string
    matchMethod?: string
    matchConfidence: 'high' | 'medium' | 'none'
    canStage: boolean
    stagingReason: string
    error?: string
  }>
}

export type MarketDemandLocalExportStageResult = {
  generatedAt: string
  discovery: MarketDemandLocalExportDiscovery
  stagedCount: number
  skippedCount: number
  staged: Array<{
    sourceFilePath: string
    dropFilePath: string
    platform: MarketPlatform
    taskName: string
    matchMethod: string
  }>
  skipped: Array<{
    filePath: string
    platform: MarketPlatform
    status: MarketDemandLocalExportDiscoveryStatus
    reason: string
  }>
}

export type MarketDemandDropboxTaskStatus = 'missing' | 'present' | 'ready' | 'needs-review' | 'imported'

export type MarketDemandGapPlaybook = {
  generatedAt: string
  objective: string
  status: 'complete' | 'incomplete' | string
  latestReport?: string
  latestImportAt?: string
  readiness: {
    status: string
    score: number
    summary: string
  }
  aggregate: {
    taskCount: number
    filesPresent: number
    ready: number
    imported: number
    needsReview: number
    missing: number
    targetCommentRows: number
    targetReplyRows: number
  }
  missingRequiredPlatforms: MarketPlatform[]
  platformGaps: Array<{
    platform: MarketPlatform
    label: string
    auditStatus: string
    rawSamples: number
    demandSignals: number
    replies: number
    taskCount: number
    filesPresent: number
    ready: number
    imported: number
    needsReview: number
    missing: number
    targetCommentRows: number
    targetReplyRows: number
    acceptance: string[]
    rankingSources: Array<{
      name: string
      url: string
      usage: string
    }>
    topTasks: Array<{
      status: string
      name: string
      rankingSource: string
      rank: string
      heatScore: string
      url: string
      recommendedFileName: string
      dropFilePath: string
      targetCommentRows: number
      targetReplyRows: number
      rawRows: number
      normalizedRows: number
      replyRows: number
      warnings: string[]
    }>
  }>
  failedGates: Array<{
    id: string
    requirement: string
    evidence: string
    nextAction?: string
  }>
  operatorChecklist: string[]
}

export type MarketDemandTrafficRadar = {
  generatedAt: string
  objective: string
  stance: string
  summary: {
    sourceCount: number
    platformCount: number
    requiredPlatformCount: number
    targetTouchpoints: number
    targetCommentRows: number
    targetReplyRows: number
    authorizedOrManualSources: number
    publicReferenceSources: number
  }
  platformPlans: Array<{
    platform: MarketPlatform
    label: string
    requiredForCompletion: boolean
    sourceCount: number
    targetTouchpoints: number
    targetCommentRows: number
    targetReplyRows: number
    primarySources: string[]
    collectionInstruction: string
  }>
  sources: Array<{
    id: string
    platform: MarketPlatform
    label: string
    name: string
    url: string
    accessMode: string
    priority: number
    updateCadence: string
    targetTouchpoints: number
    targetCommentRows: number
    targetReplyRows: number
    selectionRule: string
    captureRoute: string
    exportExpectation: string
    evidenceUse: string
    complianceNote: string
    caveats: string[]
  }>
  operatorChecklist: string[]
}

export type MarketDemandTrafficRadarTouchpointStatus =
  | 'required-gap'
  | 'needs-source-selection'
  | 'dropbox-ready'
  | 'imported'

export type MarketDemandTrafficRadarTouchpoint = {
  order: number
  slotId: string
  platform: MarketPlatform
  platformLabel: string
  radarSourceId: string
  radarSourceName: string
  radarSourceUrl: string
  accessMode: string
  sourcePriority: number
  slotIndex: number
  slotCount: number
  status: MarketDemandTrafficRadarTouchpointStatus
  currentEvidence: string
  targetCommentRows: number
  targetReplyRows: number
  selectedTitle: string
  selectedUrl: string
  selectedRank: string
  selectedHeatScore: string
  suggestedDropboxTaskName: string
  suggestedRecommendedFileName: string
  suggestedDropFilePath: string
  selectionRule: string
  captureRoute: string
  exportExpectation: string
  acceptanceGate: string
}

export type MarketDemandTrafficRadarMatrix = {
  generatedAt: string
  objective: string
  status: 'complete' | 'incomplete'
  totalSlots: number
  previewLimit: number
  summary: {
    totalSlots: number
    previewSlots: number
    requiredGapSlots: number
    mappedDropboxSlots: number
    targetCommentRows: number
    targetReplyRows: number
    missingRequiredPlatforms: MarketPlatform[]
  }
  rows: MarketDemandTrafficRadarTouchpoint[]
}

export type MarketDemandDropboxTask = {
  platform: MarketPlatform
  label: string
  sourceId?: string
  name: string
  url: string
  rankingSource: string
  rank: string
  heatScore: string
  recommendedFileName: string
  dropFolder: string
  dropFilePath: string
  normalizedOutputPath?: string
  targetCommentRows: number
  targetReplyRows: number
  exists: boolean
  status: MarketDemandDropboxTaskStatus
  latestPipelineStatus?: string
  fileSignature?: string
  fileSize?: number
  importedAt?: string
  importedBatchId?: string
  importedAcceptedCount?: number
  importedSkippedCount?: number
  rawRows: number
  normalizedRows: number
  skippedRows: number
  articleUrlRows: number
  authorRows: number
  publishedAtRows: number
  replyRows: number
  precheckError?: string
  warnings: string[]
  touchpointReplacement?: {
    replacementTitle: string
    replacementUrl: string
    replacementRank: string
    replacementHeatScore: string
    importedAt: string
  }
}

export type MarketDemandDropboxStatus = {
  generatedAt: string
  manifestFile?: string
  manifestGeneratedAt?: string
  pipelineFile?: string
  summary: {
    tasks: number
    filesPresent: number
    ready: number
    imported: number
    needsReview: number
    missing: number
    targetCommentRows: number
    targetReplyRows: number
  }
  platforms: Array<{
    platform: MarketPlatform
    label: string
    tasks: number
    filesPresent: number
    ready: number
    missing: number
    targetCommentRows: number
    targetReplyRows: number
  }>
  tasks: MarketDemandDropboxTask[]
}

export type MarketDemandBulkTemplateAuditStatus =
  | 'empty-template'
  | 'ready'
  | 'needs-review'
  | 'unroutable'

export type MarketDemandBulkTemplateAuditFile = {
  dropFilePath: string
  recommendedFileName: string
  platform: MarketPlatform
  sourceName: string
  rawRows: number
  normalizedRows: number
  skippedRows: number
  articleUrlRows: number
  authorRows: number
  publishedAtRows: number
  replyRows: number
  slotIds: string[]
  radarSources: string[]
  articleUrls: string[]
  projectedStatus: 'ready' | 'needs-review'
  warnings: string[]
}

export type MarketDemandBulkTemplateAudit = {
  generatedAt: string
  fileName: string
  status: MarketDemandBulkTemplateAuditStatus
  rawRows: number
  contentRows: number
  skippedBlankRows: number
  missingDropFilePathRows: number
  unregisteredPaths: string[]
  summary: {
    routedFiles: number
    readyFiles: number
    needsReviewFiles: number
    routedRows: number
    uniqueSlots: number
    platforms: Array<{ platform: MarketPlatform; rows: number }>
  }
  files: MarketDemandBulkTemplateAuditFile[]
  nextActions: string[]
}

export type MarketDemandCollectionWorkorderItem = {
  order: number
  platform: MarketPlatform
  platformLabel: string
  status: string
  taskName: string
  rankingSource: string
  rank: string
  heatScore: string
  score: number
  priorityReason: string
  lineName: string
  lineStatus: string
  lineCoverage: string
  lineDemandVolume: string
  lineUrgency: string
  lineBudget: string
  lineEvidenceSummary: string
  lineProductHint: string
  lineNextAction: string
  targetCommentRows: number
  targetReplyRows: number
  rawRows: number
  normalizedRows: number
  replyRows: number
  articleUrlRows: number
  recommendedFileName: string
  dropFilePath: string
  touchpointUrl: string
  action: string
  acceptanceGate: string
  preflightCommand: string
  importDryRunCommand: string
}

export type MarketDemandCollectionWorkorder = {
  generatedAt: string
  objective: string
  completionStatus: 'complete' | 'incomplete'
  latestReport?: string
  missingRequiredPlatforms: MarketPlatform[]
  dashboardReadiness: {
    status: string
    score: number
    summary: string
  }
  dropboxSummary: {
    tasks: number
    filesPresent: number
    ready: number
    imported: number
    needsReview: number
    missing: number
    targetCommentRows: number
    targetReplyRows: number
  }
  workorderCount: number
  items: MarketDemandCollectionWorkorderItem[]
}

export type MarketDemandIntakeChecklistTask = {
  order: number
  status: string
  taskName: string
  rankingSource: string
  rank: string
  heatScore: string
  recommendedFileName: string
  dropFilePath: string
  touchpointUrl: string
  targetCommentRows: number
  targetReplyRows: number
  currentRows: number
  currentReplies: number
  action: string
  acceptanceGate: string
}

export type MarketDemandIntakeChecklistPlatform = {
  platform: MarketPlatform
  label: string
  auditStatus: string
  rawSamples: number
  demandSignals: number
  replies: number
  localReady: number
  localStageable: number
  taskCount: number
  missingCount: number
  readyCount: number
  targetCommentRows: number
  targetReplyRows: number
  tasks: MarketDemandIntakeChecklistTask[]
}

export type MarketDemandIntakeChecklist = {
  generatedAt: string
  objective: string
  completionStatus: string
  latestReport?: string
  readiness: {
    score: number
    status: string
    summary: string
  }
  missingRequiredPlatforms: MarketPlatform[]
  localDiscovery: {
    scannedFiles: number
    candidates: number
    ready: number
    stageable: number
  }
  platforms: MarketDemandIntakeChecklistPlatform[]
}

export type MarketDemandCollectionExecutionTask = {
  platform: MarketPlatform
  platformLabel: string
  order: number
  status: string
  taskName: string
  rankingSource: string
  rank: string
  heatScore: string
  recommendedFileName: string
  dropFilePath: string
  touchpointUrl: string
  targetCommentRows: number
  targetReplyRows: number
  currentRows: number
  currentReplies: number
  radarStatus: 'live' | 'placeholder'
  radarWarning: string
  replacementAction: string
  ownerRole: string
  allowedCollection: string[]
  blockedCollection: string[]
  captureSteps: string[]
  evidenceChecklist: string[]
  uploadSteps: string[]
  qualityGate: string
  doneDefinition: string
}

export type MarketDemandCollectionExecutionPlatform = {
  platform: MarketPlatform
  label: string
  auditStatus: string
  taskCount: number
  missingCount: number
  readyCount: number
  localReady: number
  localStageable: number
  targetCommentRows: number
  targetReplyRows: number
  nextAction: string
  tasks: MarketDemandCollectionExecutionTask[]
}

export type MarketDemandCollectionExecutionPack = {
  generatedAt: string
  objective: string
  completionStatus: string
  latestReport?: string
  missingRequiredPlatforms: MarketPlatform[]
  readiness: {
    score: number
    status: string
    summary: string
  }
  localDiscovery: {
    scannedFiles: number
    candidates: number
    ready: number
    stageable: number
  }
  totals: {
    taskCards: number
    missingTasks: number
    readyTasks: number
    placeholderTasks: number
    targetCommentRows: number
    targetReplyRows: number
  }
  operatorRules: string[]
  closeoutCommands: string[]
  platforms: MarketDemandCollectionExecutionPlatform[]
}

export type MarketDemandTouchpointAuditSeverity = 'blocker' | 'warning'
export type MarketDemandTouchpointAuditSource = 'execution-pack' | 'traffic-radar-matrix'

export type MarketDemandTouchpointAuditIssue = {
  id: string
  source: MarketDemandTouchpointAuditSource
  severity: MarketDemandTouchpointAuditSeverity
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
}

export type MarketDemandTouchpointAuditPlatform = {
  platform: MarketPlatform
  label: string
  issues: number
  blockers: number
  warnings: number
  placeholderIssues: number
  missingUrlIssues: number
  matrixOpenSlots: number
}

export type MarketDemandTouchpointAudit = {
  generatedAt: string
  objective: string
  completionStatus: string
  summary: {
    executionTasks: number
    matrixSlots: number
    issues: number
    blockers: number
    warnings: number
    placeholderIssues: number
    missingUrlIssues: number
    matrixOpenSlots: number
  }
  platforms: MarketDemandTouchpointAuditPlatform[]
  issues: MarketDemandTouchpointAuditIssue[]
  replacementTemplateHeaders: string[]
  nextActions: string[]
}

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
  touchpointAudit: MarketDemandTouchpointAudit
  dropbox: MarketDemandDropboxStatus
  workorder: MarketDemandCollectionWorkorder
  executionPack: MarketDemandCollectionExecutionPack
}

export type MarketDemandCollectorRunStatus =
  | 'queued'
  | 'running'
  | 'stalled'
  | 'partial'
  | 'completed'
  | 'failed'

export type MarketDemandCollectorRunLedgerTask = {
  seedId: string
  platform: MarketPlatform
  platformLabel: string
  order: number
  taskName: string
  seedUrl: string
  status: MarketDemandCollectorRunStatus
  currentPage: number
  resumeFromPage: number
  currentCommentRows: number
  currentReplyRows: number
  targetCommentRows: number
  targetReplyRows: number
  lastCursor: string
  lastCommentAt: string
  outputFilePath: string
  recommendedOutputFileName: string
  dropFilePath: string
  octopusProjectName: string
  operator: string
  notes: string
  updatedAt: string
  importedFrom: string
  completionRate: number
  needsResume: boolean
  nextAction: string
}

export type MarketDemandCollectorRunLedgerPlatform = {
  platform: MarketPlatform
  label: string
  taskCount: number
  queued: number
  running: number
  stalled: number
  partial: number
  completed: number
  failed: number
  targetCommentRows: number
  targetReplyRows: number
  currentCommentRows: number
  currentReplyRows: number
  tasks: MarketDemandCollectorRunLedgerTask[]
}

export type MarketDemandCollectorRunLedger = {
  generatedAt: string
  objective: string
  completionStatus: string
  storeFile: string
  sourceSeedSummary: {
    seeds: number
    targetCommentRows: number
    targetReplyRows: number
  }
  summary: {
    seeds: number
    queued: number
    running: number
  stalled: number
    partial: number
  completed: number
    failed: number
    needsResume: number
    targetCommentRows: number
    targetReplyRows: number
    currentCommentRows: number
    currentReplyRows: number
  }
  resumeRules: string[]
  editableFields: string[]
  platforms: MarketDemandCollectorRunLedgerPlatform[]
}

export type MarketDemandCollectorRunLedgerImportResult = {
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
    seedId: string
    platform: string
    taskName: string
  }>
  runs: Array<{
    seedId: string
    platform: MarketPlatform
    status: MarketDemandCollectorRunStatus
  }>
  ledger: MarketDemandCollectorRunLedger
}

export type MarketDemandCollectorExecutionCockpitSeed = {
  platform: MarketPlatform
  platformLabel: string
  seedId: string
  mode: 'search' | 'detail'
  commandFile: string
  commandPath: string
  saveDataPath: string
  expectedOutputFileName: string
  auditStatus: 'missing' | 'ready' | 'needs-review'
  supportedFiles: number
  normalizedRows: number
  articleUrlRows: number
  replyRows: number
  warnings: string[]
  ledgerStatus: string
  nextAction: string
}

export type MarketDemandCollectorExecutionCockpitPlatform = {
  platform: MarketPlatform
  label: string
  seeds: number
  ready: number
  needsReview: number
  missing: number
  supportedFiles: number
  normalizedRows: number
  replyRows: number
  firstCommand: string
  runAllCommand: string
}

export type MarketDemandCollectorExecutionCockpit = {
  generatedAt: string
  runnerDir: string
  dispatchDir: string
  status: {
    readiness: string
    completion: string
    failedGates: number
    observations: number
    demandSignals: number
    missingRequiredPlatforms: MarketPlatform[]
    inboxSupportedFiles: number
  }
  summary: {
    seeds: number
    platforms: number
    searchCommands: number
    detailCommands: number
    targetCommentRows: number
    targetReplyRows: number
    outputReady: number
    outputNeedsReview: number
    outputMissing: number
    outputRows: number
    outputReplies: number
    ledgerPlannedRows: number
  }
  commandSequence: Array<{
    step: number
    label: string
    command: string
    when: string
  }>
  platforms: MarketDemandCollectorExecutionCockpitPlatform[]
  seeds: MarketDemandCollectorExecutionCockpitSeed[]
  nextActions: string[]
}

export type MarketDemandFirstSampleWorkbenchRow = {
  platform: MarketPlatform
  platformLabel: string
  seedId: string
  mode: 'search' | 'detail'
  taskName: string
  rankingSource: string
  rank: string
  heatScore: string
  keyword: string
  seedUrl: string
  commandPath: string
  saveDataPath: string
  expectedOutputFileName: string
  dropFilePath: string
  targetCommentRows: number
  targetReplyRows: number
  auditStatus: 'missing' | 'ready' | 'needs-review' | string
  normalizedRows: number
  replyRows: number
  warnings: string[]
}

export type MarketDemandFirstSampleWorkbench = {
  generatedAt: string
  objective: string
  runnerDir: string
  dispatchDir: string
  summary: {
    seeds: number
    platforms: number
    searchCommands: number
    detailCommands: number
    targetCommentRows: number
    targetReplyRows: number
    firstSamplePlatforms: number
    currentOutputReady: number
    currentOutputMissing: number
  }
  workflow: Array<{
    step: number
    label: string
    command: string
    note: string
  }>
  rows: MarketDemandFirstSampleWorkbenchRow[]
  acceptanceChecks: string[]
  nextActions: string[]
}

export type MarketDemandCollectionBlockerRow = {
  platform: MarketPlatform
  platformLabel: string
  platformStatus: 'pass' | 'warn' | 'fail' | 'unknown' | string
  seedId: string
  mode: 'search' | 'detail' | ''
  taskName: string
  rankingSource: string
  rank: string
  heatScore: string
  seedUrl: string
  commandPath: string
  saveDataPath: string
  expectedOutputFileName: string
  dropFilePath: string
  auditStatus: 'missing' | 'ready' | 'needs-review' | 'not-planned' | string
  ledgerStatus: string
  currentPage: string
  resumeFromPage: string
  normalizedRows: number
  replyRows: number
  targetCommentRows: number
  targetReplyRows: number
  warnings: string[]
  action: string
}

export type MarketDemandCollectionBlockers = {
  generatedAt: string
  objective: string
  status:
    | 'ready-for-closeout'
    | 'blocked-by-missing-returns'
    | 'blocked-by-review'
    | 'missing-workbench'
    | string
  paths: {
    completionAudit: string
    outputAudit: string
    firstSampleWorkbench: string
    ledgerCsv: string
  }
  summary: {
    completionStatus: string
    failedGates: number
    missingRequiredPlatforms: MarketPlatform[]
    readyOutputs: number
    needsReviewOutputs: number
    missingOutputs: number
    blockerRows: number
    targetCommentRows: number
    targetReplyRows: number
  }
  rows: MarketDemandCollectionBlockerRow[]
  acceptanceChecks: string[]
  nextActions: string[]
}

export type MarketDemandMediaCrawlerCommandPackVerification = {
  generatedAt: string
  runnerDir: string
  dispatchDir: string
  status: 'pass' | 'fail' | string
  summary: {
    commands: number
    passed: number
    failed: number
  }
  checks: Array<{
    seedId: string
    platform: MarketPlatform | string
    mode: 'search' | 'detail'
    commandPath: string
    status: 'pass' | 'fail'
    failures: string[]
  }>
}

export type MarketDemandMediaCrawlerRunDiagnosis = {
  generatedAt: string
  runnerDir: string
  auditFile: string
  summary: {
    total: number
    ready: number
    'needs-review': number
    'no-run-log': number
    'failed-cdp': number
    'failed-login': number
    'failed-risk-verification': number
    'failed-qrcode': number
    'ran-no-output': number
    failed: number
    missing: number
  }
  seeds: Array<{
    seedId: string
    platform: MarketPlatform
    mode: 'search' | 'detail'
    status: string
    commandFile: string
    saveDataPath: string
    logFile: string
    logModifiedAt: string
    exitCode: number | null
    auditStatus: string
    supportedFiles: number
    normalizedRows: number
    replyRows: number
    signals: string[]
    evidence: string[]
    nextAction: string
  }>
  nextActions: string[]
}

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
  objective: string
  completionStatus: string
  outputDir: string
  summary: {
    platforms: number
    seeds: number
    queued: number
  stalled: '\u5df2\u5361\u4f4f',
    partial: number
  completed: '\u5df2\u5b8c\u6210',
    targetCommentRows: number
    targetReplyRows: number
  }
  files: MarketDemandCollectorDispatchPackFile[]
  platforms: MarketDemandCollectorDispatchPlatform[]
}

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

export type MarketDemandCollectorDispatchReturnUploadMatchMethod =
  | 'file-name'
  | 'seed-id'
  | 'content-seed-id'
  | 'content-url'
  | 'content-title'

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
  dropbox: MarketDemandDropboxStatus
  workorder: MarketDemandCollectionWorkorder
}

export type MarketDemandCollectorReturnGapChecklistItem = {
  order: number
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
  targetCommentRows: number
  targetReplyRows: number
  status: MarketDemandCollectorDispatchReturnStatus
  normalizedRows: number
  replyRows: number
  warnings: string[]
  collectorRoute: string
  nextAction: string
  acceptanceGate: string
}

export type MarketDemandCollectorReturnGapChecklist = {
  generatedAt: string
  objective: string
  dispatchPack: MarketDemandCollectorDispatchPack | null
  returnStage: MarketDemandCollectorDispatchReturnStageResult
  summary: {
    total: number
    missing: number
    needsReview: number
    ready: number
    staged: number
    alreadyPresent: number
    skippedEmpty: number
    targetCommentRows: number
    targetReplyRows: number
    platforms: Array<{
      platform: MarketPlatform
      label: string
      total: number
      missing: number
      needsReview: number
      ready: number
      staged: number
      alreadyPresent: number
      skippedEmpty: number
      targetCommentRows: number
      targetReplyRows: number
    }>
  }
  items: MarketDemandCollectorReturnGapChecklistItem[]
}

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
  importResult?: MarketDemandDropboxImportReadyResult
  dropbox: MarketDemandDropboxStatus
  workorder: MarketDemandCollectionWorkorder
}

export type MarketDemandDropboxUploadResult = {
  savedPath: string
  task?: MarketDemandDropboxTask
  dropbox: MarketDemandDropboxStatus
  workorder: MarketDemandCollectionWorkorder
}

export type MarketDemandDropboxBulkTemplateUploadResult = {
  dryRun: boolean
  rawRows: number
  routedRows: number
  skippedBlankRows: number
  writtenFiles: Array<{
    dropFilePath: string
    rows: number
  }>
  routedFiles?: Array<{
    dropFilePath: string
    rows: number
  }>
  previewSummary?: {
    auditStatus?: MarketDemandBulkTemplateAuditStatus
    ready: number
    needsReview: number
    conflicts: number
    missingDropFilePathRows?: number
    unregisteredPaths?: number
  }
  previewFiles?: MarketDemandBulkTemplateAuditFile[]
  templateAudit?: MarketDemandBulkTemplateAudit
  conflicts?: string[]
  dropbox: MarketDemandDropboxStatus
  workorder: MarketDemandCollectionWorkorder
}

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
  dropbox: MarketDemandDropboxStatus
  workorder: MarketDemandCollectionWorkorder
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
  dropbox: MarketDemandDropboxStatus
  workorder: MarketDemandCollectionWorkorder
}

export type MarketDemandSourceInput = {
  platform: MarketPlatform
  name: string
  url: string
  keyword?: string
  priority?: number
  status?: MarketDemandSourceStatus
  tags?: string[]
  notes?: string
}

export type MarketDemandSessionInput = {
  sourceId?: string
  startPage?: number
  currentPage?: number
  downloader?: string
  status?: MarketDemandSessionStatus
  keyStatus?: MarketDemandKeyStatus
  notes?: string
}

export type MarketDemandRadarSearchInput = {
  query: string
  platform: MarketPlatform
  limit: number
}

export const PLATFORM_LABELS: Record<MarketPlatform, string> = {
  wechat: '\u516c\u4f17\u53f7',
  xiaohongshu: '\u5c0f\u7ea2\u4e66',
  douyin: '\u6296\u97f3',
  kuaishou: '\u5feb\u624b',
  bilibili: 'B\u7ad9',
  weibo: '\u5fae\u535a',
  zhihu: '\u77e5\u4e4e',
  v2ex: 'V2EX',
  stackexchange: 'Stack Exchange',
  other: '\u5176\u4ed6',
}

export const STATUS_LABELS: Record<MarketDemandSessionStatus, string> = {
  queued: '\u6392\u961f',
  'waiting-wechat-click': '\u7b49\u5f85\u5fae\u4fe1\u70b9\u51fb',
  downloading: '\u4e0b\u8f7d\u4e2d',
  stalled: '\u5df2\u5361\u4f4f',
  completed: '\u5df2\u5b8c\u6210',
  failed: '\u5931\u8d25',
}

export async function getMarketDemandDashboard() {
  return api.get<MarketDemandDashboard>('/market-demand/dashboard')
}

export async function getMarketDemandCompletionAudit() {
  return api.get<MarketDemandCompletionAudit>('/market-demand/completion-audit')
}

export async function getMarketDemandEvidenceSnapshot() {
  return api.get<MarketDemandEvidenceSnapshot>('/market-demand/evidence-snapshot')
}

export async function getMarketDemandMediaCrawlerInstallStatus() {
  return api.get<MarketDemandMediaCrawlerInstallResult>('/market-demand/mediacrawler/install-status')
}

export async function getMarketDemandCloseout() {
  return api.get<MarketDemandCloseoutSummary>('/market-demand/closeout')
}

export async function getMarketDemandDropboxStatus() {
  return api.get<MarketDemandDropboxStatus>('/market-demand/collection-dropbox')
}

export async function getMarketDemandAudit(limit = 20) {
  const res = await fetch(`/api/market-demand/audit?limit=${limit}`, {
    method: 'GET',
    headers: writeHeaders(),
  })
  const data = (await res.json().catch(() => null)) as MarketDemandAuditTrail | { error?: string } | null
  if (!res.ok) {
    throw new Error(errorMessage(data) || res.statusText || '\u8bfb\u53d6\u91c7\u96c6\u5ba1\u8ba1\u5931\u8d25')
  }
  return data as MarketDemandAuditTrail
}

export async function getMarketDemandCollectionWorkorder(limit = 12) {
  return api.get<MarketDemandCollectionWorkorder>(`/market-demand/collection-workorder?limit=${limit}`)
}

export async function getMarketDemandIntakeChecklist(perPlatform = 6) {
  return api.get<MarketDemandIntakeChecklist>(`/market-demand/intake-checklist?perPlatform=${perPlatform}`)
}

export async function getMarketDemandCollectionExecutionPack(perPlatform = 6) {
  return api.get<MarketDemandCollectionExecutionPack>(
    `/market-demand/collection-execution-pack?perPlatform=${perPlatform}`,
  )
}

export async function getMarketDemandTouchpointAudit(perPlatform = 6) {
  return api.get<MarketDemandTouchpointAudit>(`/market-demand/touchpoint-audit?perPlatform=${perPlatform}`)
}

export async function getMarketDemandCollectorRunLedger(perPlatform = 6) {
  return api.get<MarketDemandCollectorRunLedger>(`/market-demand/collector-run-ledger?perPlatform=${perPlatform}`)
}

export async function getMarketDemandCollectorExecutionCockpit() {
  return api.get<MarketDemandCollectorExecutionCockpit>('/market-demand/collector-execution-cockpit')
}

export async function getMarketDemandFirstSampleWorkbench() {
  return api.get<MarketDemandFirstSampleWorkbench>('/market-demand/first-sample-workbench')
}

export async function getMarketDemandCollectionBlockers() {
  return api.get<MarketDemandCollectionBlockers>('/market-demand/collection-blockers')
}

export async function getMarketDemandMediaCrawlerCommandPackVerification() {
  return api.get<MarketDemandMediaCrawlerCommandPackVerification>(
    '/market-demand/mediacrawler-command-pack-verify',
  )
}

export async function getMarketDemandMediaCrawlerRunDiagnosis() {
  return api.get<MarketDemandMediaCrawlerRunDiagnosis>('/market-demand/mediacrawler-run-diagnosis')
}

export async function getLatestMarketDemandCollectorDispatchPack() {
  return api.get<MarketDemandCollectorDispatchPack | null>('/market-demand/collector-dispatch-pack/latest')
}

export async function getMarketDemandCollectorDispatchReturns() {
  return api.get<MarketDemandCollectorDispatchReturnStageResult>('/market-demand/collector-dispatch-pack/returns')
}

export async function getMarketDemandCollectorReturnGapChecklist() {
  return api.get<MarketDemandCollectorReturnGapChecklist>(
    '/market-demand/collector-dispatch-pack/return-gap-checklist',
  )
}

export async function getMarketDemandGapPlaybook(limit = 8) {
  return api.get<MarketDemandGapPlaybook>(`/market-demand/gap-playbook?limit=${limit}`)
}

export async function getMarketDemandTrafficRadar() {
  return api.get<MarketDemandTrafficRadar>('/market-demand/traffic-radar')
}

export async function getMarketDemandTrafficRadarMatrix(limit = 12) {
  return api.get<MarketDemandTrafficRadarMatrix>(`/market-demand/traffic-radar/matrix?limit=${limit}`)
}

export function marketDemandCollectionWorkorderDownloadUrl(format: 'csv' | 'md', limit = 30) {
  return `/api/market-demand/collection-workorder/download.${format}?limit=${limit}`
}

export function marketDemandIntakeChecklistDownloadUrl(format: 'csv' | 'md', perPlatform = 6) {
  return `/api/market-demand/intake-checklist/download.${format}?perPlatform=${perPlatform}`
}

export function marketDemandCollectionExecutionPackDownloadUrl(format: 'csv' | 'md', perPlatform = 6) {
  return `/api/market-demand/collection-execution-pack/download.${format}?perPlatform=${perPlatform}`
}

export function marketDemandTouchpointAuditDownloadUrl(format: 'csv' | 'md', perPlatform = 6) {
  return `/api/market-demand/touchpoint-audit/download.${format}?perPlatform=${perPlatform}`
}

export function marketDemandCommentAccessAuditDownloadUrl(format: 'csv' | 'md', perPlatform = 6) {
  return `/api/market-demand/comment-access-audit/download.${format}?perPlatform=${perPlatform}`
}

export function marketDemandAuthorizedExportPackDownloadUrl(format: 'csv' | 'md', perPlatform = 6) {
  return `/api/market-demand/authorized-export-pack/download.${format}?perPlatform=${perPlatform}`
}

export function marketDemandCollectorSeedPackDownloadUrl(format: 'csv' | 'md', perPlatform = 6) {
  return `/api/market-demand/collector-seed-pack/download.${format}?perPlatform=${perPlatform}`
}

export function marketDemandCollectorRunLedgerDownloadUrl(format: 'csv' | 'md', perPlatform = 6) {
  return `/api/market-demand/collector-run-ledger/download.${format}?perPlatform=${perPlatform}`
}

export function marketDemandCollectorExecutionCockpitDownloadUrl(format: 'csv' | 'md') {
  return `/api/market-demand/collector-execution-cockpit/download.${format}`
}

export function marketDemandFirstSampleWorkbenchDownloadUrl(format: 'csv' | 'md') {
  return `/api/market-demand/first-sample-workbench/download.${format}`
}

export function marketDemandCollectionBlockersDownloadUrl(format: 'csv' | 'md') {
  return `/api/market-demand/collection-blockers/download.${format}`
}

export function marketDemandCollectionBlockersCommandDownloadUrl() {
  return '/api/market-demand/collection-blockers/download.cmd'
}

export function marketDemandFirstSampleLauncherDownloadUrl() {
  return '/api/market-demand/first-sample-launcher/download.cmd'
}

export function marketDemandOperatorConsoleDownloadUrl() {
  return '/api/market-demand/operator-console/download.cmd'
}

export function marketDemandPostCollectionCloseoutDownloadUrl() {
  return '/api/market-demand/post-collection-closeout/download.cmd'
}

export function marketDemandMediaCrawlerCommandPackVerifyDownloadUrl() {
  return '/api/market-demand/mediacrawler-command-pack-verify/download.md'
}

export function marketDemandMediaCrawlerRunDiagnosisDownloadUrl() {
  return '/api/market-demand/mediacrawler-run-diagnosis/download.md'
}

export function marketDemandCollectorDispatchPackZipDownloadUrl() {
  return '/api/market-demand/collector-dispatch-pack/latest/download.zip'
}

export function marketDemandCollectorReturnGapChecklistDownloadUrl(format: 'csv' | 'md') {
  return `/api/market-demand/collector-dispatch-pack/return-gap-checklist/download.${format}`
}

export function marketDemandCollectorTaskCardsDownloadUrl(format: 'csv' | 'md', includeReady = false) {
  const query = includeReady ? '?includeReady=true' : ''
  return `/api/market-demand/collector-dispatch-pack/task-cards/download.${format}${query}`
}

export function marketDemandMediaCrawlerRunbookDownloadUrl() {
  return '/api/market-demand/collector-dispatch-pack/mediacrawler-runbook/download.md'
}

export function marketDemandCollectorFieldMappingDownloadUrl() {
  return '/api/market-demand/collector-dispatch-pack/field-mapping/download.md'
}

export function marketDemandCollectionHandoffDownloadUrl() {
  return '/api/market-demand/collection-handoff/download.md'
}

export function marketDemandOctopusAnalysisDownloadUrl(format: 'md' | 'csv' = 'md') {
  return `/api/market-demand/octopus-analysis/download.${format}`
}

export function marketDemandTrafficRadarDownloadUrl() {
  return '/api/market-demand/traffic-radar/download.md'
}

export function marketDemandTrafficRadarMatrixDownloadUrl(format: 'csv' | 'md') {
  return `/api/market-demand/traffic-radar/matrix/download.${format}`
}

export function marketDemandTrafficRadarCollectionTemplateUrl(platform?: MarketPlatform) {
  const query = platform ? `?platform=${encodeURIComponent(platform)}` : ''
  return `/api/market-demand/traffic-radar/matrix/template.csv${query}`
}

export function marketDemandGapPlaybookDownloadUrl(limit = 8) {
  return `/api/market-demand/gap-playbook/download.md?limit=${limit}`
}

export function marketDemandCollectionReadinessDownloadUrl() {
  return '/api/market-demand/collection-readiness/download.md'
}

export function marketDemandCompletionAuditDownloadUrl() {
  return '/api/market-demand/completion-audit/download.md'
}

export function marketDemandEvidenceSnapshotDownloadUrl() {
  return '/api/market-demand/evidence-snapshot/download.md'
}

export function marketDemandCloseoutDownloadUrl() {
  return '/api/market-demand/closeout/download.md'
}

export function marketDemandDropboxTemplateDownloadUrl(dropFilePath: string) {
  return `/api/market-demand/collection-dropbox/template.csv?dropFilePath=${encodeURIComponent(dropFilePath)}`
}

export function marketDemandDropboxTemplatesDownloadUrl() {
  return '/api/market-demand/collection-dropbox/templates.csv'
}

export async function createMarketDemandSource(input: MarketDemandSourceInput) {
  return writeJson<MarketDemandSource>('/market-demand/sources', 'POST', input)
}

export async function generateMarketDemandReport() {
  return writeJson<MarketDemandReportResult>('/market-demand/reports', 'POST', {})
}

export async function runMarketDemandCloseout(params: {
  stageLocalReady?: boolean
  importReady?: boolean
  generateReport?: boolean
  forceReport?: boolean
} = {}) {
  return writeJson<MarketDemandCloseoutSummary>('/market-demand/closeout/run', 'POST', params)
}

export async function runMarketDemandLocalExportDiscovery() {
  return writeJson<MarketDemandLocalExportDiscovery>(
    '/market-demand/local-export-discovery/run',
    'POST',
    {},
  )
}

export async function stageMarketDemandLocalReadyExports(params: { overwrite?: boolean } = {}) {
  return writeJson<MarketDemandLocalExportStageResult>(
    '/market-demand/local-export-discovery/stage-ready',
    'POST',
    params,
  )
}

export async function exportMarketDemandCollectorDispatchPack(params: { perPlatform?: number } = {}) {
  return writeJson<MarketDemandCollectorDispatchPack>(
    '/market-demand/collector-dispatch-pack/export',
    'POST',
    params,
  )
}

export async function stageMarketDemandCollectorDispatchReturns(params: { overwrite?: boolean; dryRun?: boolean } = {}) {
  return writeJson<MarketDemandCollectorDispatchReturnStageResult>(
    '/market-demand/collector-dispatch-pack/stage-returns',
    'POST',
    params,
  )
}

export async function uploadMarketDemandCollectorDispatchReturnFiles(params: {
  files: File[]
  overwrite?: boolean
  stageAfterUpload?: boolean
  importAfterUpload?: boolean
}) {
  const form = new FormData()
  params.files.forEach((file) => form.append('files', file))
  if (params.overwrite) form.append('overwrite', 'true')
  if (params.stageAfterUpload) form.append('stageAfterUpload', 'true')
  if (params.importAfterUpload) form.append('importAfterUpload', 'true')

  const res = await fetch('/api/market-demand/collector-dispatch-pack/upload-returns', {
    method: 'POST',
    headers: writeHeaders(),
    body: form,
  })
  const data = (await res.json().catch(() => null)) as
    | MarketDemandCollectorDispatchReturnUploadResult
    | { error?: string }
    | null
  if (!res.ok) {
    throw new Error(errorMessage(data) || res.statusText || '娲惧彂鍥炰紶涓婁紶澶辫触')
  }
  return data as MarketDemandCollectorDispatchReturnUploadResult
}

export async function uploadMarketDemandMediaCrawlerArchive(params: { file: File; overwrite?: boolean }) {
  const form = new FormData()
  form.append('file', params.file)
  if (params.overwrite) form.append('overwrite', 'true')

  const res = await fetch('/api/market-demand/mediacrawler/install-archive', {
    method: 'POST',
    headers: writeHeaders(),
    body: form,
  })
  const data = (await res.json().catch(() => null)) as MarketDemandMediaCrawlerInstallResult | { error?: string } | null
  if (!res.ok) {
    throw new Error(errorMessage(data) || (data && 'message' in data ? data.message : '') || res.statusText || 'MediaCrawler 瀹夎澶辫触')
  }
  return data as MarketDemandMediaCrawlerInstallResult
}

export async function fetchMarketDemandReport(report: MarketDemandReport) {
  const res = await fetch(report.url, {
    method: 'GET',
    headers: writeHeaders(),
  })
  const text = await res.text()
  if (!res.ok) {
    let message = res.statusText || '涓嬭浇鎶ュ憡澶辫触'
    try {
      const parsed = JSON.parse(text) as { error?: string }
      if (parsed.error) message = parsed.error
    } catch {
      if (text) message = text
    }
    throw new Error(message)
  }
  return text
}

export async function searchMarketDemandCandidates(input: MarketDemandRadarSearchInput) {
  return writeJson<{
    run: MarketDemandRadarRun
    candidates: MarketDemandRadarCandidate[]
  }>('/market-demand/radar/search', 'POST', input)
}

export async function addMarketDemandCandidates(input: {
  platform: MarketPlatform
  keyword?: string
  text: string
}) {
  return writeJson<{ candidates: MarketDemandRadarCandidate[] }>(
    '/market-demand/radar/candidates',
    'POST',
    input,
  )
}

export async function promoteMarketDemandCandidate(id: string) {
  return writeJson<MarketDemandSource>(
    `/market-demand/radar/candidates/${encodeURIComponent(id)}/promote`,
    'POST',
    {},
  )
}

export async function promoteMarketDemandCandidates(input: {
  ids?: string[]
  platform?: MarketPlatform
  limit?: number
}) {
  return writeJson<MarketDemandBulkPromoteResult>(
    '/market-demand/radar/candidates/promote-bulk',
    'POST',
    input,
  )
}

export async function ignoreMarketDemandCandidate(id: string) {
  return writeJson<MarketDemandRadarCandidate>(
    `/market-demand/radar/candidates/${encodeURIComponent(id)}/ignore`,
    'POST',
    {},
  )
}

export async function updateMarketDemandSession(id: string, input: MarketDemandSessionInput) {
  return writeJson<MarketDemandDownloadSession>(`/market-demand/sessions/${id}`, 'PATCH', input)
}

export async function createMarketDemandSession(input: MarketDemandSessionInput) {
  return writeJson<MarketDemandDownloadSession>('/market-demand/sessions', 'POST', input)
}

export async function importMarketDemandFile(params: {
  file: File
  platform: MarketPlatform
  sourceId?: string
  sourceName?: string
}) {
  const form = new FormData()
  form.append('file', params.file)
  form.append('platform', params.platform)
  if (params.sourceId) form.append('sourceId', params.sourceId)
  if (params.sourceName) form.append('sourceName', params.sourceName)

  const res = await fetch('/api/market-demand/imports', {
    method: 'POST',
    headers: writeHeaders(),
    body: form,
  })
  const data = (await res.json().catch(() => null)) as MarketDemandImportBatch | { error?: string } | null
  if (!res.ok) {
    throw new Error(errorMessage(data) || res.statusText || '瀵煎叆澶辫触')
  }
  return data as MarketDemandImportBatch
}

export async function importMarketDemandCollectorFile(params: {
  file: File
  platform: MarketPlatform
  sourceId?: string
  sourceName?: string
  dryRun?: boolean
}) {
  const form = new FormData()
  form.append('file', params.file)
  form.append('platform', params.platform)
  if (params.sourceId) form.append('sourceId', params.sourceId)
  if (params.sourceName) form.append('sourceName', params.sourceName)
  if (params.dryRun) form.append('dryRun', 'true')

  const res = await fetch('/api/market-demand/imports/collector', {
    method: 'POST',
    headers: writeHeaders(),
    body: form,
  })
  const data = (await res.json().catch(() => null)) as
    | {
        batch?: MarketDemandImportBatch
        normalization: MarketDemandCollectorNormalization
        error?: string
      }
    | null
  if (!res.ok) {
    throw new Error(errorMessage(data) || res.statusText || 'Collector import failed')
  }
  return data as {
    batch?: MarketDemandImportBatch
    normalization: MarketDemandCollectorNormalization
  }
}

export async function uploadMarketDemandDropboxFile(params: {
  file: File
  dropFilePath: string
  overwrite?: boolean
}) {
  const form = new FormData()
  form.append('file', params.file)
  form.append('dropFilePath', params.dropFilePath)
  if (params.overwrite) form.append('overwrite', 'true')

  const res = await fetch('/api/market-demand/collection-dropbox/upload', {
    method: 'POST',
    headers: writeHeaders(),
    body: form,
  })
  const data = (await res.json().catch(() => null)) as MarketDemandDropboxUploadResult | { error?: string } | null
  if (!res.ok) {
    throw new Error(errorMessage(data) || res.statusText || 'Dropbox upload failed')
  }
  return data as MarketDemandDropboxUploadResult
}

export async function uploadMarketDemandDropboxBulkTemplateFile(params: {
  file: File
  overwrite?: boolean
  dryRun?: boolean
}) {
  const form = new FormData()
  form.append('file', params.file)
  if (params.overwrite) form.append('overwrite', 'true')
  if (params.dryRun) form.append('dryRun', 'true')

  const res = await fetch('/api/market-demand/collection-dropbox/upload-bulk-template', {
    method: 'POST',
    headers: writeHeaders(),
    body: form,
  })
  const data = (await res.json().catch(() => null)) as
    | MarketDemandDropboxBulkTemplateUploadResult
    | { error?: string }
    | null
  if (!res.ok) {
    throw new Error(errorMessage(data) || res.statusText || 'Bulk template upload failed')
  }
  return data as MarketDemandDropboxBulkTemplateUploadResult
}

export async function importMarketDemandTouchpointReplacementsFile(params: { file: File; perPlatform?: number }) {
  const form = new FormData()
  form.append('file', params.file)
  if (params.perPlatform) form.append('perPlatform', String(params.perPlatform))

  const res = await fetch('/api/market-demand/touchpoint-replacements/import', {
    method: 'POST',
    headers: writeHeaders(),
    body: form,
  })
  const data = (await res.json().catch(() => null)) as
    | MarketDemandTouchpointReplacementImportResult
    | { error?: string }
    | null
  if (!res.ok) {
    throw new Error(errorMessage(data) || res.statusText || '瑙︾偣鏇挎崲瀵煎叆澶辫触')
  }
  return data as MarketDemandTouchpointReplacementImportResult
}

export async function importMarketDemandCollectorRunLedgerFile(params: { file: File; perPlatform?: number }) {
  const form = new FormData()
  form.append('file', params.file)
  if (params.perPlatform) form.append('perPlatform', String(params.perPlatform))

  const res = await fetch('/api/market-demand/collector-run-ledger/import', {
    method: 'POST',
    headers: writeHeaders(),
    body: form,
  })
  const data = (await res.json().catch(() => null)) as
    | MarketDemandCollectorRunLedgerImportResult
    | { error?: string }
    | null
  if (!res.ok) {
    throw new Error(errorMessage(data) || res.statusText || '閲囬泦杩涘害鍙拌处瀵煎叆澶辫触')
  }
  return data as MarketDemandCollectorRunLedgerImportResult
}

export async function importMarketDemandDropboxTask(params: {
  dropFilePath: string
  generateReport?: boolean
}) {
  return writeJson<MarketDemandDropboxImportResult>('/market-demand/collection-dropbox/import', 'POST', params)
}

export async function importReadyMarketDemandDropboxTasks(params: { generateReport?: boolean } = {}) {
  return writeJson<MarketDemandDropboxImportReadyResult>(
    '/market-demand/collection-dropbox/import-ready',
    'POST',
    params,
  )
}

function writeHeaders(): HeadersInit {
  const token = localStorage.getItem('marketDemand.token')?.trim()
  return token ? { 'x-market-demand-token': token } : {}
}

async function writeJson<T>(path: string, method: 'POST' | 'PATCH', body: unknown): Promise<T> {
  const res = await fetch('/api' + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...writeHeaders(),
    },
    body: JSON.stringify(body),
  })
  const data = (await res.json().catch(() => null)) as T | { error?: string } | null
  if (!res.ok) {
    throw new Error(errorMessage(data) || res.statusText || '璇锋眰澶辫触')
  }
  return data as T
}

function errorMessage(data: unknown): string {
  if (!data || typeof data !== 'object' || !('error' in data)) return ''
  const value = (data as { error?: unknown }).error
  return typeof value === 'string' ? value : ''
}

