import { randomUUID } from 'node:crypto'
import { createNotification } from '../notifications/notifications.service.js'
import { addAlertRecord } from './cost-monitor.service.js'
import type { CostAlertLevel, CostAlertRecord, CostControlSettings } from './cost-monitor.types.js'

const lastAlertTimestamps = new Map<string, number>()

function alertCooldownKey(level: CostAlertLevel, reason: string): string {
  return `${level}:${reason}`
}

function isOnCooldown(key: string, cooldownMinutes: number): boolean {
  const last = lastAlertTimestamps.get(key)
  if (last && Date.now() - last < cooldownMinutes * 60 * 1000) return true
  lastAlertTimestamps.set(key, Date.now())
  return false
}

function buildAlertText(params: {
  level: CostAlertLevel
  currentCost: number
  limit: number
  modelId: string
  reason: string
}): string {
  const emoji = params.level === 'exceeded' ? '🚨' : params.level === 'critical' ? '⚠️' : '📊'
  const label =
    params.level === 'exceeded'
      ? '预算已超限'
      : params.level === 'critical'
        ? '严重告警'
        : '提醒'

  return [
    `${emoji} 1052 OS 成本${label}`,
    `当前: ¥${params.currentCost.toFixed(4)} / 上限: ¥${params.limit.toFixed(2)}`,
    `模型: ${params.modelId}`,
    `原因: ${params.reason}`,
    `时间: ${new Date().toLocaleString('zh-CN', { timeZone: 'Asia/Hong_Kong' })}`,
  ].join('\n')
}

// ── Public API ────────────────────────────────────────────────────────
// Sends alert through 1052-OS native notification system.
// Real-time cost warnings/exceeded events are already yielded through
// the agent SSE stream as cost-warning / cost-exceeded events, so they
// reach the user through whatever channel (web / Feishu / WeChat) the
// conversation is happening in.

export async function sendCostAlert(params: {
  level: CostAlertLevel
  currentCost: number
  limit: number
  modelId: string
  reason: string
  settings: CostControlSettings
}): Promise<CostAlertRecord | null> {
  const { level, currentCost, limit, modelId, reason, settings } = params

  const cooldownMin =
    settings.alertCooldownMinutes > 0 ? settings.alertCooldownMinutes : 5
  const cooldownKey = alertCooldownKey(level, reason)

  if (isOnCooldown(cooldownKey, cooldownMin)) return null

  const message = buildAlertText({ level, currentCost, limit, modelId, reason })

  // Create in-app notification (1052-OS native)
  let sentAsNotification = false
  const notifLevel =
    level === 'exceeded' ? 'error' : level === 'critical' ? 'warning' : 'info'
  try {
    await createNotification({
      level: notifLevel,
      title: `API 成本${level === 'exceeded' ? '超限' : level === 'critical' ? '严重告警' : '提醒'}`,
      message,
    })
    sentAsNotification = true
  } catch {
    // Notification creation failure should not block the agent
  }

  const record: CostAlertRecord = {
    id: randomUUID(),
    level,
    message,
    currentCost,
    limit,
    modelId,
    timestamp: Date.now(),
    sentToFeishu: false,
    sentAsNotification,
  }

  addAlertRecord(record)
  return record
}

export function clearAlertCooldowns() {
  lastAlertTimestamps.clear()
}
