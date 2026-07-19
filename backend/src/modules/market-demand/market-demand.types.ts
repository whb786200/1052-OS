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

export type MarketDemandState = {
  sources: MarketDemandSource[]
  sessions: MarketDemandDownloadSession[]
  observations: MarketDemandObservation[]
  imports: MarketDemandImportBatch[]
  candidates: MarketDemandRadarCandidate[]
  radarRuns: MarketDemandRadarRun[]
  reports: MarketDemandReport[]
  updatedAt: string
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

export type MarketDemandSourceInput = {
  platform?: MarketPlatform
  name?: string
  url?: string
  keyword?: string
  priority?: number
  status?: MarketDemandSourceStatus
  tags?: string[]
  notes?: string
}

export type MarketDemandRadarSearchInput = {
  query?: string
  platform?: MarketPlatform
  limit?: number
}

export type MarketDemandCandidateInput = {
  platform?: MarketPlatform
  title?: string
  url?: string
  snippet?: string
  keyword?: string
  engine?: string
  score?: number
  rankingSource?: string
  rank?: string
  heatScore?: string
  publishedAt?: string
}

export type MarketDemandBulkPromoteInput = {
  ids?: string[]
  platform?: MarketPlatform
  limit?: number
}

export type MarketDemandBulkPromoteResult = {
  sources: MarketDemandSource[]
  promotedCount: number
  skippedCount: number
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

export type MarketDemandImportOptions = {
  platform: MarketPlatform
  sourceId?: string
  sourceName?: string
  fileName: string
  buffer: Buffer
}
