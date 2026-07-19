import { getCostSnapshot } from './cost-monitor.service.js'
import type {
  CostAlertLevel,
  CostBreakdown,
  CostControlSettings,
} from './cost-monitor.types.js'

export type BudgetCheckResult = {
  allowed: boolean
  reason?: string
  level?: CostAlertLevel
  currentCost: number
  limit: number
}

// ── Estimate input tokens for pre-call check ──────────────────────────

function estimateInputTokens(messages: unknown[]): number {
  let total = 0
  for (const msg of messages) {
    if (msg && typeof msg === 'object') {
      const content = (msg as Record<string, unknown>).content
      if (typeof content === 'string') total += estimateTokenCount(content)
      else if (typeof content === 'object' && content !== null) {
        total += estimateTokenCount(JSON.stringify(content))
      }
    }
  }
  return Math.max(total, 500)
}

function estimateTokenCount(text: string): number {
  let tokens = 0
  for (const char of text) {
    const code = char.charCodeAt(0)
    if (code <= 0x7f) {
      tokens += 0.25
    } else if (code >= 0x4e00 && code <= 0x9fff) {
      tokens += 0.5
    } else {
      tokens += 0.4
    }
  }
  return Math.max(Math.round(tokens), 1)
}

// ── Threshold helpers ──────────────────────────────────────────────────

function computeAlertLevel(
  currentCost: number,
  limit: number,
  settings: CostControlSettings,
): CostAlertLevel | undefined {
  if (!settings.enabled || limit <= 0) return undefined
  const pct = (currentCost / limit) * 100
  if (pct >= 100) return 'exceeded'
  if (pct >= settings.criticalThresholdPercent) return 'critical'
  if (pct >= settings.warnThresholdPercent) return 'warn'
  return undefined
}

// ── Budget Checks ──────────────────────────────────────────────────────

export function checkBudgetBeforeCall(
  _modelId: string,
  _estimatedInputTokens: number,
  settings: CostControlSettings,
): BudgetCheckResult {
  if (!settings.enabled) return { allowed: true, currentCost: 0, limit: 0 }

  const snapshot = getCostSnapshot()

  if (settings.dailyBudgetYuan > 0 && settings.autoStopOnDailyLimit) {
    const level = computeAlertLevel(snapshot.todayCost, settings.dailyBudgetYuan, settings)
    if (level === 'exceeded') {
      return {
        allowed: false,
        reason: `Daily budget exceeded: ¥${snapshot.todayCost.toFixed(4)} / ¥${settings.dailyBudgetYuan.toFixed(2)}`,
        level: 'exceeded',
        currentCost: snapshot.todayCost,
        limit: settings.dailyBudgetYuan,
      }
    }
  }

  if (settings.perRequestBudgetYuan > 0) {
    const level = computeAlertLevel(
      snapshot.sessionCost,
      settings.perRequestBudgetYuan,
      settings,
    )
    if (level === 'exceeded') {
      return {
        allowed: false,
        reason: `Per-request budget exceeded: ¥${snapshot.sessionCost.toFixed(4)} / ¥${settings.perRequestBudgetYuan.toFixed(2)}`,
        level: 'exceeded',
        currentCost: snapshot.sessionCost,
        limit: settings.perRequestBudgetYuan,
      }
    }
  }

  return { allowed: true, currentCost: snapshot.todayCost, limit: settings.dailyBudgetYuan }
}

export function checkBudgetAfterCall(
  _breakdown: CostBreakdown,
  settings: CostControlSettings,
): { withinBudget: boolean; alerts: CostAlertLevel[] } {
  if (!settings.enabled) return { withinBudget: true, alerts: [] }

  const snapshot = getCostSnapshot()
  const alerts: CostAlertLevel[] = []

  if (settings.dailyBudgetYuan > 0) {
    const level = computeAlertLevel(snapshot.todayCost, settings.dailyBudgetYuan, settings)
    if (level) alerts.push(level)
  }

  if (settings.perRequestBudgetYuan > 0) {
    const level = computeAlertLevel(
      snapshot.sessionCost,
      settings.perRequestBudgetYuan,
      settings,
    )
    if (level) alerts.push(level)
  }

  return {
    withinBudget: !alerts.includes('exceeded'),
    alerts: [...new Set(alerts)],
  }
}

export function checkAndEnforce(
  _breakdown: CostBreakdown,
  settings: CostControlSettings,
): {
  exceeded: boolean
  reason?: string
  level?: CostAlertLevel
  currentCost: number
  limit: number
} {
  if (!settings.enabled) return { exceeded: false, currentCost: 0, limit: 0 }

  const snapshot = getCostSnapshot()

  if (settings.dailyBudgetYuan > 0) {
    const level = computeAlertLevel(snapshot.todayCost, settings.dailyBudgetYuan, settings)
    if (level === 'exceeded') {
      return {
        exceeded: true,
        reason: `Daily budget exceeded: ¥${snapshot.todayCost.toFixed(4)} / ¥${settings.dailyBudgetYuan.toFixed(2)}`,
        level: 'exceeded',
        currentCost: snapshot.todayCost,
        limit: settings.dailyBudgetYuan,
      }
    }
    if (level) {
      return {
        exceeded: false,
        reason: `Daily budget ${level === 'critical' ? 'critical' : 'warning'}: ¥${snapshot.todayCost.toFixed(4)} / ¥${settings.dailyBudgetYuan.toFixed(2)}`,
        level,
        currentCost: snapshot.todayCost,
        limit: settings.dailyBudgetYuan,
      }
    }
  }

  if (settings.perRequestBudgetYuan > 0) {
    const level = computeAlertLevel(
      snapshot.sessionCost,
      settings.perRequestBudgetYuan,
      settings,
    )
    if (level === 'exceeded') {
      return {
        exceeded: true,
        reason: `Per-request budget exceeded: ¥${snapshot.sessionCost.toFixed(4)} / ¥${settings.perRequestBudgetYuan.toFixed(2)}`,
        level: 'exceeded',
        currentCost: snapshot.sessionCost,
        limit: settings.perRequestBudgetYuan,
      }
    }
  }

  return { exceeded: false, currentCost: snapshot.todayCost, limit: settings.dailyBudgetYuan }
}

export { estimateInputTokens }
