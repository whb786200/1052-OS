import { api } from './client'

export type ChatRole = 'system' | 'user' | 'assistant'
export type TokenUsage = {
  userTokens?: number
  inputTokens?: number
  outputTokens?: number
  totalTokens?: number
  cacheReadTokens?: number
  cacheWriteTokens?: number
  upgradeOverheadInputTokens?: number
  upgradeOverheadOutputTokens?: number
  upgradeOverheadTotalTokens?: number
  estimated?: boolean
}
export type ChatMessage = { role: ChatRole; content: string; usage?: TokenUsage }
export type StoredChatMessage = ChatMessage & {
  id: number
  ts: number
  error?: boolean
  streaming?: boolean
  compactSummary?: string
  compactBackupPath?: string
  compactOriginalCount?: number
  meta?: {
    source?: 'web' | 'wechat' | 'wechat_desktop' | 'feishu' | 'scheduled-task'
    channel?: 'web' | 'wechat' | 'wechat_desktop' | 'feishu'
    accountId?: string
    peerId?: string
    externalMessageId?: string
    delivery?: {
      status?: 'pending' | 'sent' | 'failed'
      targetChannel?: 'wechat' | 'wechat_desktop' | 'feishu'
      targetPeerId?: string
      error?: string
    }
    taskId?: string
    taskTitle?: string
  }
}
export type ChatHistory = { messages: StoredChatMessage[] }
export type CompactHistoryResponse = ChatHistory & {
  backupPath: string
  originalCount: number
}
export type AgentUploadItem = {
  id: string
  kind: 'image' | 'file'
  fileName: string
  originalFileName: string
  mimeType: string
  sizeBytes: number
  relativePath: string
  absolutePath: string
  url: string
  markdown: string
}
export type AgentUploadResponse = {
  items: AgentUploadItem[]
}

export type AgentMigrationEntry = {
  key: string
  kind: 'file' | 'directory'
  sourceRelativePath: string
  targetRelativePath: string
  exists: boolean
  sizeBytes: number
  fileCount?: number
  status: 'planned' | 'copied' | 'staged' | 'skipped'
  reason?: string
}

export type AgentMigrationPreview = {
  sourcePath: string
  sourceDataDir: string
  targetDataDir: string
  entries: AgentMigrationEntry[]
  totalFiles: number
  totalBytes: number
}

export type AgentMigrationResult = AgentMigrationPreview & {
  migrationId: string
  dryRun: boolean
  manifestPath: string
  createdAt: string
}

export type TokenUsageAggregate = {
  messageCount: number
  assistantMessages: number
  messagesWithUsage: number
  estimatedMessages: number
  userTokens: number
  inputTokens: number
  outputTokens: number
  totalTokens: number
  contextTokens: number
  cacheReadTokens: number
  cacheWriteTokens: number
  upgradeOverheadInputTokens: number
  upgradeOverheadOutputTokens: number
  upgradeOverheadTotalTokens: number
}

export type TokenUsageBucket = TokenUsageAggregate & {
  date: string
  label: string
}

export type TokenUsageStats = {
  generatedAt: number
  backupFiles: number
  daysActive: number
  firstMessageAt?: number
  lastMessageAt?: number
  totals: TokenUsageAggregate
  current: TokenUsageAggregate
  archived: TokenUsageAggregate
  recent7Days: TokenUsageAggregate
  recent30Days: TokenUsageAggregate
  byDay: TokenUsageBucket[]
  peakDay?: TokenUsageBucket
}

export type CostBreakdown = {
  modelId: string
  inputTokens: number
  outputTokens: number
  cacheReadTokens: number
  cacheWriteTokens: number
  inputCost: number
  outputCost: number
  cacheReadCost: number
  cacheWriteCost: number
  totalCost: number
  estimated: boolean
}

export type CostSnapshot = {
  sessionCost: number
  todayCost: number
  thisMonthCost: number
  totalCost: number
  byModel: Record<string, { inputTokens: number; outputTokens: number; cost: number }>
}

export type CostAlertRecord = {
  id: string
  level: 'warn' | 'critical' | 'exceeded'
  message: string
  currentCost: number
  limit: number
  modelId: string
  timestamp: number
  sentToFeishu: boolean
  sentAsNotification: boolean
}

export type CostControlSettings = {
  enabled: boolean
  dailyBudgetYuan: number
  perRequestBudgetYuan: number
  maxToolRounds: number
  warnThresholdPercent: number
  criticalThresholdPercent: number
  feishuAlertEnabled: boolean
  feishuTargetId: string
  autoStopOnDailyLimit: boolean
  alertCooldownMinutes: number
}

export type CostStatusResponse = {
  snapshot: CostSnapshot
  settings: CostControlSettings
  recentAlerts: CostAlertRecord[]
  configuredPricing: { modelId: string; displayName: string; inputPricePer1K: number; outputPricePer1K: number }[]
}

export type ModelHealthRecord = {
  profileId: string
  baseUrl: string
  modelId: string
  name: string
  status: 'unknown' | 'healthy' | 'degraded' | 'unhealthy'
  lastChecked: number
  lastResponseMs: number
  lastError?: string
  consecutiveFails: number
}

export type ToolStartedInfo = {
  name: string
  callId?: string
  argsPreview?: string
  dangerous?: boolean
}

export type ToolFinishedInfo = {
  name: string
  ok: boolean
  error?: string
  callId?: string
  resultPreview?: string
  durationMs?: number
}

// UI-facing record of a tool invocation (running / settled). Lives here so
// hooks/data layers don't have to depend on UI components.
export interface ToolCallEntry {
  callId: string
  name: string
  argsPreview?: string
  dangerous?: boolean
  status: 'running' | 'ok' | 'error'
  resultPreview?: string
  error?: string
  durationMs?: number
}

export type StreamHandlers = {
  onDelta: (chunk: string) => void
  onUsage: (usage: TokenUsage) => void
  onToolStarted?: (info: ToolStartedInfo) => void
  onToolFinished?: (info: ToolFinishedInfo) => void
  onUpgradeRequested?: (packs: string[], reason: string) => void
  onUpgradeApplying?: (packs: string[]) => void
  onUpgradeApplied?: (packs: string[]) => void
  onUpgradeAborted?: (stage: string) => void
  onCostWarning?: (level: 'warn' | 'critical', currentCost: number, limit: number, message: string) => void
  onCostExceeded?: (reason: string, currentCost: number, limit: number) => void
  onDone: () => void
  onError: (message: string) => void
}

type StreamEvent = {
  type:
    | 'delta'
    | 'usage'
    | 'done'
    | 'error'
    | 'tool-started'
    | 'tool-finished'
    | 'context-upgrade-requested'
    | 'context-upgrade-applying'
    | 'context-upgrade-applied'
    | 'context-upgrade-aborted'
    | 'cost-warning'
    | 'cost-exceeded'
    | 'cost-usage'
  content?: string
  usage?: TokenUsage
  message?: string
  name?: string
  ok?: boolean
  packs?: string[]
  reason?: string
  stage?: string
  error?: string
  callId?: string
  argsPreview?: string
  dangerous?: boolean
  resultPreview?: string
  durationMs?: number
  level?: string
  currentCost?: number
  limit?: number
  breakdown?: CostBreakdown
  snapshot?: CostSnapshot
}

export type HistorySaveReason = 'sync' | 'clear' | 'replace' | 'compact' | 'repair' | 'command-new'

export const AgentApi = {
  getHistory: () => api.get<ChatHistory>('/agent/history'),

  getUsageStats: () => api.get<TokenUsageStats>('/agent/stats/usage'),

  getCostStatus: () => api.get<CostStatusResponse>('/agent/cost/status'),

  getCostHistory: (range = '14d') => api.get<{ daily: unknown[]; range: string }>(`/agent/cost/history?range=${range}`),

  resetSessionCost: () => api.post<{ ok: boolean }>('/agent/cost/reset', {}),

  getModelsHealth: () => api.get<{ profiles: ModelHealthRecord[] }>('/agent/models/health'),

  probeModelsHealth: () => api.post<{ profiles: ModelHealthRecord[] }>('/agent/models/health/probe', {}),

  getFreeModels: () => api.get<{ freeModels: Array<{ baseUrl: string; modelId: string; displayName: string; provider: string; needsKey: boolean; rateLimit?: string; registered: boolean; enabled: boolean; profileId: string | null }> }>('/agent/models/free'),

  saveHistory: (messages: StoredChatMessage[], reason: HistorySaveReason = 'sync') =>
    api.put<ChatHistory>('/agent/history', { messages, reason }),

  compactHistory: (messages: StoredChatMessage[]) =>
    api.post<CompactHistoryResponse>('/agent/history/compact', { messages }),

  uploadFiles: async (files: File[]) => {
    const form = new FormData()
    for (const file of files) {
      form.append('files', file)
    }

    const response = await fetch('/api/agent/uploads', {
      method: 'POST',
      body: form,
    })
    const text = await response.text()
    let data: unknown = null
    if (text) {
      try {
        data = JSON.parse(text)
      } catch {
        data = text
      }
    }

    if (!response.ok) {
      throw {
        status: response.status,
        message:
          data && typeof data === 'object' && 'error' in data
            ? String((data as { error: unknown }).error)
            : response.statusText,
      }
    }
    return data as AgentUploadResponse
  },

  previewMigration: (sourcePath: string) =>
    api.post<AgentMigrationPreview>('/agent/migrations/preview', { sourcePath }),

  runMigration: (sourcePath: string, dryRun = false) =>
    api.post<AgentMigrationResult>('/agent/migrations/run', { sourcePath, dryRun }),

  chat: (messages: ChatMessage[]) =>
    api.post<{ message: ChatMessage }>('/agent/chat', { messages }),

  chatStream: async (
    messages: ChatMessage[],
    handlers: StreamHandlers,
    signal?: AbortSignal,
  ): Promise<void> => {
    let res: Response
    try {
      res = await fetch('/api/agent/chat/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages }),
        signal,
      })
    } catch (e) {
      handlers.onError((e as Error).message || '网络连接失败，请检查网络后重试')
      return
    }

    if (!res.ok || !res.body) {
      const text = await res.text().catch(() => '')
      const msg = tryExtract(text) ?? res.statusText
      handlers.onError(msg || `服务端返回错误 (HTTP ${res.status})，请稍后重试`)
      return
    }

    const reader = res.body.getReader()
    const decoder = new TextDecoder('utf-8')
    let buffer = ''
    let terminal = false
    let receivedActivity = false

    const handleEvent = (event: string) => {
      for (const line of event.split(/\r?\n/)) {
        if (!line.startsWith('data:')) continue
        const data = line.slice(5).trim()
        if (!data) continue

        try {
          const obj = JSON.parse(data) as StreamEvent
          if (obj.type === 'delta' && obj.content) {
            receivedActivity = true
            handlers.onDelta(obj.content)
          } else if (obj.type === 'usage' && obj.usage) {
            receivedActivity = true
            handlers.onUsage(obj.usage)
          } else if (obj.type === 'tool-started' && typeof obj.name === 'string') {
            receivedActivity = true
            handlers.onToolStarted?.({
              name: obj.name,
              callId: obj.callId,
              argsPreview: obj.argsPreview,
              dangerous: obj.dangerous,
            })
          } else if (obj.type === 'tool-finished' && typeof obj.name === 'string') {
            receivedActivity = true
            handlers.onToolFinished?.({
              name: obj.name,
              ok: obj.ok === true,
              error: obj.error,
              callId: obj.callId,
              resultPreview: obj.resultPreview,
              durationMs: obj.durationMs,
            })
          } else if (obj.type === 'context-upgrade-requested' && Array.isArray(obj.packs)) {
            receivedActivity = true
            handlers.onUpgradeRequested?.(obj.packs, obj.reason ?? '')
          } else if (obj.type === 'context-upgrade-applying' && Array.isArray(obj.packs)) {
            receivedActivity = true
            handlers.onUpgradeApplying?.(obj.packs)
          } else if (obj.type === 'context-upgrade-applied' && Array.isArray(obj.packs)) {
            receivedActivity = true
            handlers.onUpgradeApplied?.(obj.packs)
          } else if (obj.type === 'context-upgrade-aborted' && typeof obj.stage === 'string') {
            receivedActivity = true
            handlers.onUpgradeAborted?.(obj.stage)
          } else if (obj.type === 'cost-warning' && typeof obj.level === 'string') {
            receivedActivity = true
            handlers.onCostWarning?.(
              obj.level as 'warn' | 'critical',
              typeof obj.currentCost === 'number' ? obj.currentCost : 0,
              typeof obj.limit === 'number' ? obj.limit : 0,
              typeof obj.message === 'string' ? obj.message : '',
            )
          } else if (obj.type === 'cost-exceeded') {
            receivedActivity = true
            handlers.onCostExceeded?.(
              typeof obj.reason === 'string' ? obj.reason : 'daily',
              typeof obj.currentCost === 'number' ? obj.currentCost : 0,
              typeof obj.limit === 'number' ? obj.limit : 0,
            )
          } else if (obj.type === 'done') {
            terminal = true
            handlers.onDone()
          } else if (obj.type === 'error') {
            terminal = true
            handlers.onError(obj.message ?? '模型返回错误，请稍后重试')
          }
        } catch {
          // Ignore malformed SSE fragments from proxies or partial writes.
        }
      }
    }

    try {
      while (!terminal) {
        const { value, done } = await reader.read()
        if (done) break

        buffer += decoder.decode(value, { stream: true })
        const events = buffer.split(/\r?\n\r?\n/)
        buffer = events.pop() ?? ''

        for (const event of events) {
          handleEvent(event)
          if (terminal) break
        }
      }

      const rest = decoder.decode()
      if (rest) buffer += rest
      if (!terminal && buffer.trim()) handleEvent(buffer)

      if (!terminal) {
        if (receivedActivity) handlers.onDone()
        else handlers.onError('连接已断开但未收到模型回复，可能是模型端点不可用或配置有误')
      }
    } catch (e) {
      if ((e as Error).name !== 'AbortError') {
        handlers.onError((e as Error).message || '流式连接意外中断，请重试')
      }
    } finally {
      reader.releaseLock()
    }
  },
}

function tryExtract(text: string): string | null {
  try {
    const obj = JSON.parse(text)
    if (obj && typeof obj.error === 'string') return obj.error
  } catch {}
  return null
}
