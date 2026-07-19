import type { LLMProfile } from '../settings/settings.types.js'
import { appendBackendRuntimeLog } from '../../runtime-logs.js'

export type ModelHealthStatus = 'unknown' | 'healthy' | 'degraded' | 'unhealthy'

export type ModelHealthRecord = {
  profileId: string
  baseUrl: string
  modelId: string
  name: string
  status: ModelHealthStatus
  lastChecked: number
  lastResponseMs: number
  lastError?: string
  consecutiveFails: number
}

const PROBE_TIMEOUT_MS = 5_000
const PROBE_MAX_TOKENS = 1
const MAX_CONSECUTIVE_FAILS = 3
const DEGRADED_LATENCY_MS = 10_000

const healthMap = new Map<string, ModelHealthRecord>()
let healthLoopTimer: ReturnType<typeof setInterval> | null = null

function makeRecord(profile: LLMProfile): ModelHealthRecord {
  return {
    profileId: profile.id,
    baseUrl: profile.baseUrl,
    modelId: profile.modelId,
    name: profile.name,
    status: 'unknown',
    lastChecked: 0,
    lastResponseMs: 0,
    consecutiveFails: 0,
  }
}

async function probeModelHealth(profile: LLMProfile): Promise<ModelHealthRecord> {
  const record = healthMap.get(profile.id) ?? makeRecord(profile)
  const started = Date.now()

  // Try /v1/chat/completions health check endpoint first (supported by some proxies)
  const healthUrl = `${profile.baseUrl.replace(/\/+$/, '')}/chat/completions`
  const body = JSON.stringify({
    model: profile.modelId,
    messages: [{ role: 'user', content: 'hi' }],
    max_tokens: PROBE_MAX_TOKENS,
  })

  try {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS)

    const response = await fetch(healthUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(profile.apiKey ? { Authorization: `Bearer ${profile.apiKey}` } : {}),
      },
      body,
      signal: controller.signal,
    })

    clearTimeout(timeout)
    const elapsed = Date.now() - started

    if (response.ok) {
      record.status = elapsed > DEGRADED_LATENCY_MS ? 'degraded' : 'healthy'
      record.lastError = undefined
      record.consecutiveFails = 0
      record.lastResponseMs = elapsed
    } else {
      const text = await response.text().catch(() => '')
      record.status = 'unhealthy'
      record.lastError = `HTTP ${response.status}: ${text.slice(0, 200)}`
      record.consecutiveFails += 1
      record.lastResponseMs = elapsed
    }
  } catch (error) {
    const elapsed = Date.now() - started
    record.status = 'unhealthy'
    record.lastError = (error as Error).message?.slice(0, 200) ?? 'unknown error'
    record.consecutiveFails += 1
    record.lastResponseMs = elapsed
  }

  record.lastChecked = Date.now()
  healthMap.set(profile.id, record)

  if (record.consecutiveFails >= MAX_CONSECUTIVE_FAILS) {
    appendBackendRuntimeLog(
      'warn',
      `Model ${profile.name} (${profile.modelId}) unhealthy for ${record.consecutiveFails} consecutive probes: ${record.lastError}`,
      record,
    )
  }

  return record
}

export async function probeAllProfiles(profiles: LLMProfile[]): Promise<ModelHealthRecord[]> {
  const results = await Promise.allSettled(
    profiles.map((p) => probeModelHealth(p)),
  )

  return results.map((r, i) => {
    if (r.status === 'fulfilled') return r.value
    const profile = profiles[i]!
    const record: ModelHealthRecord = {
      ...makeRecord(profile),
      status: 'unhealthy',
      lastChecked: Date.now(),
      lastError: (r.reason as Error)?.message?.slice(0, 200) ?? 'probe failed',
      consecutiveFails: (healthMap.get(profile.id)?.consecutiveFails ?? 0) + 1,
    }
    healthMap.set(profile.id, record)
    return record
  })
}

export function startHealthCheckLoop(
  getProfiles: () => LLMProfile[] | Promise<LLMProfile[]>,
  intervalMs = 180_000,
) {
  if (healthLoopTimer) clearInterval(healthLoopTimer)
  void (async () => probeAllProfiles(await getProfiles()))()

  healthLoopTimer = setInterval(() => {
    void (async () => probeAllProfiles(await getProfiles()))()
  }, intervalMs)
}

export function stopHealthCheckLoop() {
  if (healthLoopTimer) {
    clearInterval(healthLoopTimer)
    healthLoopTimer = null
  }
}

export function getHealthRecord(profileId: string): ModelHealthRecord | undefined {
  return healthMap.get(profileId)
}

export function getAllHealthRecords(): ModelHealthRecord[] {
  return Array.from(healthMap.values())
}

export function getHealthyProfiles(profiles: LLMProfile[]): LLMProfile[] {
  return profiles.filter((p) => {
    const record = healthMap.get(p.id)
    if (!record) return true // unknown = assume healthy
    return record.status === 'healthy' || record.status === 'degraded'
  })
}

export function getUnhealthyProfiles(profiles: LLMProfile[]): LLMProfile[] {
  return profiles.filter((p) => {
    const record = healthMap.get(p.id)
    if (!record) return false
    return record.status === 'unhealthy' && record.consecutiveFails >= MAX_CONSECUTIVE_FAILS
  })
}

export function updateHealthAfterCall(
  profileId: string,
  ok: boolean,
  elapsedMs: number,
  error?: string,
) {
  const record = healthMap.get(profileId)
  if (!record) return

  record.lastChecked = Date.now()
  record.lastResponseMs = elapsedMs

  if (ok) {
    record.status = elapsedMs > DEGRADED_LATENCY_MS ? 'degraded' : 'healthy'
    record.lastError = undefined
    record.consecutiveFails = 0
  } else {
    record.status = 'unhealthy'
    record.lastError = error?.slice(0, 200)
    record.consecutiveFails += 1
  }

  healthMap.set(profileId, record)
}
