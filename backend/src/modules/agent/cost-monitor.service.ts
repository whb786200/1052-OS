import { readJson, writeJson } from '../../storage.js'
import { getChatHistory } from './agent.history.service.js'
import type { StoredChatMessage, TokenUsage } from './agent.types.js'
import {
  type CostBreakdown,
  type CostSnapshot,
  type CostAlertRecord,
  type CostControlSettings,
  type ModelPricing,
  type ModelPricingSummary,
} from './cost-monitor.types.js'

const PRICE_FILE = 'cost-snapshot.json'

export const TIME_ZONE = 'Asia/Hong_Kong'

// ── Pricing Table ──────────────────────────────────────────────────────
// Prices in CNY per 1K tokens. Update effectiveDate when changing rates.

export const BUILTIN_MODEL_PRICING: readonly ModelPricing[] = [
  // DeepSeek
  {
    modelId: 'deepseek-chat',
    displayName: 'DeepSeek V3',
    inputPricePer1K: 0.002,
    outputPricePer1K: 0.008,
    cacheReadPricePer1K: 0.0001,
    cacheWritePricePer1K: 0.002,
    provider: 'deepseek',
    effectiveDate: 1735689600,
  },
  {
    modelId: 'deepseek-reasoner',
    displayName: 'DeepSeek R1',
    inputPricePer1K: 0.004,
    outputPricePer1K: 0.016,
    cacheReadPricePer1K: 0.0005,
    cacheWritePricePer1K: 0.004,
    provider: 'deepseek',
    effectiveDate: 1735689600,
  },
  // OpenAI
  {
    modelId: 'gpt-4o',
    displayName: 'GPT-4o',
    inputPricePer1K: 0.0175,
    outputPricePer1K: 0.07,
    provider: 'openai',
    effectiveDate: 1735689600,
  },
  {
    modelId: 'gpt-4o-mini',
    displayName: 'GPT-4o Mini',
    inputPricePer1K: 0.0011,
    outputPricePer1K: 0.0044,
    provider: 'openai',
    effectiveDate: 1735689600,
  },
  {
    modelId: 'gpt-4.1-mini',
    displayName: 'GPT-4.1 Mini',
    inputPricePer1K: 0.0028,
    outputPricePer1K: 0.0112,
    provider: 'openai',
    effectiveDate: 1735689600,
  },
  {
    modelId: 'gpt-4.1',
    displayName: 'GPT-4.1',
    inputPricePer1K: 0.014,
    outputPricePer1K: 0.056,
    provider: 'openai',
    effectiveDate: 1735689600,
  },
  {
    modelId: 'gpt-5',
    displayName: 'GPT-5',
    inputPricePer1K: 0.0195,
    outputPricePer1K: 0.0975,
    provider: 'openai',
    effectiveDate: 1746144000,
  },
  {
    modelId: 'o3',
    displayName: 'o3',
    inputPricePer1K: 0.077,
    outputPricePer1K: 0.307,
    provider: 'openai',
    effectiveDate: 1735689600,
  },
  // Anthropic
  {
    modelId: 'claude-sonnet-4',
    displayName: 'Claude Sonnet 4',
    inputPricePer1K: 0.021,
    outputPricePer1K: 0.105,
    provider: 'anthropic',
    effectiveDate: 1746403200,
  },
  {
    modelId: 'claude-haiku-3.5',
    displayName: 'Claude Haiku 3.5',
    inputPricePer1K: 0.0056,
    outputPricePer1K: 0.028,
    provider: 'anthropic',
    effectiveDate: 1735689600,
  },
  // MiniMax
  {
    modelId: 'MiniMax-M2.7',
    displayName: 'MiniMax M2.7',
    inputPricePer1K: 0.003,
    outputPricePer1K: 0.012,
    provider: 'minimax',
    effectiveDate: 1735689600,
  },
  {
    modelId: 'MiniMax-M1',
    displayName: 'MiniMax M1',
    inputPricePer1K: 0.003,
    outputPricePer1K: 0.012,
    provider: 'minimax',
    effectiveDate: 1735689600,
  },
  // Gemini
  {
    modelId: 'gemini-2.5-flash',
    displayName: 'Gemini 2.5 Flash',
    inputPricePer1K: 0.0026,
    outputPricePer1K: 0.0106,
    provider: 'google',
    effectiveDate: 1735689600,
  },
]

const CACHE_READ_COST_RATIO = 0.1
const CACHE_WRITE_COST_RATIO = 1.0

function emptySnapshot(): CostSnapshot {
  return {
    sessionCost: 0,
    todayCost: 0,
    thisMonthCost: 0,
    totalCost: 0,
    byModel: {},
  }
}

let snapshot: CostSnapshot = emptySnapshot()
let snapshotDate = ''
let snapshotMonth = ''
let recentAlerts: CostAlertRecord[] = []
const MAX_ALERTS = 50
let persistTimer: ReturnType<typeof setTimeout> | null = null
const PERSIST_DEBOUNCE_MS = 30_000

// ── Pricing Resolution ─────────────────────────────────────────────────

export function resolvePricing(modelId: string): ModelPricing | undefined {
  const candidates = BUILTIN_MODEL_PRICING.filter(
    (p) => p.modelId === modelId,
  )
  if (candidates.length > 0) return candidates[0]
  return undefined
}

// ── Cost Computation ───────────────────────────────────────────────────

export function computeCost(usage: TokenUsage | undefined, modelId: string): CostBreakdown {
  const inputTokens = usage?.inputTokens ?? 0
  const outputTokens = usage?.outputTokens ?? 0
  const cacheReadTokens = usage?.cacheReadTokens ?? 0
  const cacheWriteTokens = usage?.cacheWriteTokens ?? 0
  const estimated = usage?.estimated === true || (!usage?.inputTokens && !usage?.outputTokens)

  const pricing = resolvePricing(modelId)

  if (!pricing) {
    return {
      modelId,
      inputTokens,
      outputTokens,
      cacheReadTokens,
      cacheWriteTokens,
      inputCost: 0,
      outputCost: 0,
      cacheReadCost: 0,
      cacheWriteCost: 0,
      totalCost: 0,
      estimated: true,
    }
  }

  const cacheReadPrice =
    pricing.cacheReadPricePer1K ?? pricing.inputPricePer1K * CACHE_READ_COST_RATIO
  const cacheWritePrice =
    pricing.cacheWritePricePer1K ?? pricing.inputPricePer1K * CACHE_WRITE_COST_RATIO

  const inputCost = (inputTokens / 1000) * pricing.inputPricePer1K
  const outputCost = (outputTokens / 1000) * pricing.outputPricePer1K
  const cacheReadCost = (cacheReadTokens / 1000) * cacheReadPrice
  const cacheWriteCost = (cacheWriteTokens / 1000) * cacheWritePrice

  return {
    modelId,
    inputTokens,
    outputTokens,
    cacheReadTokens,
    cacheWriteTokens,
    inputCost,
    outputCost,
    cacheReadCost,
    cacheWriteCost,
    totalCost: inputCost + outputCost + cacheReadCost + cacheWriteCost,
    estimated,
  }
}

// ── Date helpers ───────────────────────────────────────────────────────

function todayKey() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())
  const y = parts.find((p) => p.type === 'year')?.value ?? '0000'
  const m = parts.find((p) => p.type === 'month')?.value ?? '00'
  const d = parts.find((p) => p.type === 'day')?.value ?? '00'
  return `${y}-${m}-${d}`
}

function monthKey() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(new Date())
  const y = parts.find((p) => p.type === 'year')?.value ?? '0000'
  const m = parts.find((p) => p.type === 'month')?.value ?? '00'
  return `${y}-${m}`
}

function rotateIfNeeded() {
  const today = todayKey()
  const month = monthKey()
  if (snapshotDate !== today) {
    snapshotDate = today
    snapshot.todayCost = 0
  }
  if (snapshotMonth !== month) {
    snapshotMonth = month
    snapshot.thisMonthCost = 0
  }
}

// ── Session Cost Tracking ──────────────────────────────────────────────

export function addToSessionCost(breakdown: CostBreakdown) {
  rotateIfNeeded()

  snapshot.sessionCost += breakdown.totalCost
  snapshot.todayCost += breakdown.totalCost
  snapshot.thisMonthCost += breakdown.totalCost
  snapshot.totalCost += breakdown.totalCost

  const modelEntry = snapshot.byModel[breakdown.modelId] ?? {
    inputTokens: 0,
    outputTokens: 0,
    cost: 0,
  }
  modelEntry.inputTokens += breakdown.inputTokens
  modelEntry.outputTokens += breakdown.outputTokens
  modelEntry.cost += breakdown.totalCost
  snapshot.byModel[breakdown.modelId] = modelEntry

  schedulePersist()
}

export function getCostSnapshot(): CostSnapshot {
  rotateIfNeeded()
  return { ...snapshot, byModel: { ...snapshot.byModel } }
}

export function resetSessionCost() {
  snapshot.sessionCost = 0
}

// ── Alert Records ──────────────────────────────────────────────────────

export function addAlertRecord(record: CostAlertRecord) {
  recentAlerts.unshift(record)
  if (recentAlerts.length > MAX_ALERTS) {
    recentAlerts = recentAlerts.slice(0, MAX_ALERTS)
  }
}

export function getRecentAlerts(): CostAlertRecord[] {
  return recentAlerts
}

// ── Persistence ────────────────────────────────────────────────────────

function schedulePersist() {
  if (persistTimer) return
  persistTimer = setTimeout(() => {
    persistTimer = null
    persistCostSnapshot().catch(() => {})
  }, PERSIST_DEBOUNCE_MS)
}

async function persistCostSnapshot() {
  await writeJson(PRICE_FILE, {
    snapshot,
    snapshotDate,
    snapshotMonth,
    recentAlerts,
  })
}

export async function flushCostSnapshot() {
  if (persistTimer) {
    clearTimeout(persistTimer)
    persistTimer = null
  }
  await persistCostSnapshot()
}

export async function restoreCostSnapshot() {
  try {
    const saved = await readJson<{
      snapshot?: CostSnapshot
      snapshotDate?: string
      snapshotMonth?: string
      recentAlerts?: CostAlertRecord[]
    }>(PRICE_FILE, {})
    if (saved.snapshot) {
      snapshot = saved.snapshot
      snapshotDate = saved.snapshotDate ?? ''
      snapshotMonth = saved.snapshotMonth ?? ''
      recentAlerts = saved.recentAlerts ?? []
      rotateIfNeeded()
    }
  } catch {
    // Start with fresh snapshot
  }
}

// ── Historical cost seeding ────────────────────────────────────────────

export async function seedTodayCostFromHistory() {
  const today = todayKey()
  const history = await getChatHistory()
  let todayCost = 0

  for (const msg of history.messages) {
    if (!msg.usage || msg.role !== 'assistant') continue
    const msgDate = formatDateKey(msg.ts)
    if (msgDate !== today) continue

    const modelId = resolveModelFromMessage(msg)
    if (!modelId) continue

    const breakdown = computeCostFromStored(msg.usage, modelId)
    todayCost += breakdown.totalCost
  }

  if (todayCost > snapshot.todayCost) {
    snapshot.todayCost = todayCost
  }
}

// ── Daily cost history aggregation ─────────────────────────────────────

export type DailyCostEntry = {
  date: string
  cost: number
  tokens: number
  estimated: boolean
}

export async function getDailyCostAggregation(days: number): Promise<DailyCostEntry[]> {
  const history = await getChatHistory()
  const dailyMap = new Map<string, { totalTokens: number; totalCost: number }>()

  // Get the cutoff timestamp for the requested range
  const now = Date.now()
  const cutoffMs = now - days * 24 * 60 * 60 * 1000

  for (const msg of history.messages) {
    if (!msg.usage || msg.role !== 'assistant') continue
    if (msg.ts < cutoffMs) continue

    const dateKey = formatDateKey(msg.ts)
    const current = dailyMap.get(dateKey) ?? { totalTokens: 0, totalCost: 0 }

    // Calculate total tokens for this message
    const totalTokens =
      (msg.usage.inputTokens ?? 0) +
      (msg.usage.outputTokens ?? 0) +
      (msg.usage.cacheReadTokens ?? 0) +
      (msg.usage.cacheWriteTokens ?? 0)

    // Try to get modelId; if not available, use estimated pricing
    const modelId = resolveModelFromMessage(msg)
    let cost: number

    if (modelId) {
      const breakdown = computeCostFromStored(msg.usage, modelId)
      cost = breakdown.totalCost
    } else {
      // Estimate using a mid-range model (DeepSeek V3 as reference)
      // Mark as estimated since we don't know the actual model used
      const estimatedModel = 'deepseek-chat'
      const breakdown = computeCostFromStored(msg.usage, estimatedModel)
      cost = breakdown.totalCost
    }

    dailyMap.set(dateKey, {
      totalTokens: current.totalTokens + totalTokens,
      totalCost: current.totalCost + cost,
    })
  }

  // Convert to array and sort by date
  const result: DailyCostEntry[] = Array.from(dailyMap.entries())
    .map(([date, data]) => ({
      date,
      cost: data.totalCost,
      tokens: data.totalTokens,
      estimated: true, // Always estimated since modelId is not stored in messages
    }))
    .sort((a, b) => a.date.localeCompare(b.date))

  return result
}

function formatDateKey(timestamp: number) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(timestamp))
  const y = parts.find((p) => p.type === 'year')?.value ?? '0000'
  const m = parts.find((p) => p.type === 'month')?.value ?? '00'
  const d = parts.find((p) => p.type === 'day')?.value ?? '00'
  return `${y}-${m}-${d}`
}

function resolveModelFromMessage(_msg: StoredChatMessage): string | undefined {
  // We don't store modelId on messages directly. The stats endpoint
  // aggregates by model based on the live pricing table which requires
  // a modelId from the live agent run. Historical seeding is best-effort.
  return undefined
}

function computeCostFromStored(usage: TokenUsage, modelId: string): CostBreakdown {
  return computeCost(usage, modelId)
}

// ── Settings ───────────────────────────────────────────────────────────

export function getDefaultCostControlSettings(): CostControlSettings {
  return {
    enabled: true,
    dailyBudgetYuan: 500,
    perRequestBudgetYuan: 0,
    maxToolRounds: 50,
    warnThresholdPercent: 50,
    criticalThresholdPercent: 90,
    feishuAlertEnabled: false,
    feishuTargetId: '',
    autoStopOnDailyLimit: true,
    alertCooldownMinutes: 5,
  }
}

export function getBuiltinPricingSummaries(): ModelPricingSummary[] {
  return BUILTIN_MODEL_PRICING.map((p) => ({
    modelId: p.modelId,
    displayName: p.displayName,
    inputPricePer1K: p.inputPricePer1K,
    outputPricePer1K: p.outputPricePer1K,
  }))
}
