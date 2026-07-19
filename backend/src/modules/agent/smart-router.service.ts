import type { LLMProfile } from '../settings/settings.types.js'
import { getHealthyProfiles } from './model-health.service.js'
import {
  getFreeModelDefinitions,
  profileMatchesFreeModel,
} from './free-model-registry.service.js'

type RoutedProfile = LLMProfile & { priority: number; reason: string }

function isFreeModel(profile: LLMProfile): boolean {
  return getFreeModelDefinitions().some((def) => profileMatchesFreeModel(profile, def))
}

function isLowCostModel(profile: LLMProfile): boolean {
  const sig = `${profile.baseUrl} ${profile.modelId}`.toLowerCase()
  return /deepseek|minimax|gpt-4o-mini|gpt-4.1-mini|gpt-4.1-nano|gemini.*flash/.test(sig)
}

function assignPriority(profile: LLMProfile, isHealthy: boolean): RoutedProfile {
  const free = isFreeModel(profile)
  const lowCost = isLowCostModel(profile)

  let priority: number
  let reason: string

  if (free && isHealthy) {
    priority = 1
    reason = 'free+healthy'
  } else if (free && !isHealthy) {
    priority = 6
    reason = 'free+unknown'
  } else if (lowCost && isHealthy) {
    priority = 2
    reason = 'low-cost+healthy'
  } else if (isHealthy) {
    priority = 3
    reason = 'paid+healthy'
  } else if (!isHealthy) {
    priority = 5
    reason = 'unknown'
  } else {
    priority = 7
    reason = 'degraded'
  }

  return { ...profile, priority, reason }
}

export async function getSmartRoutedProfiles(
  allProfiles: LLMProfile[],
): Promise<LLMProfile[]> {
  const enabled = allProfiles.filter((p) => p.enabled)
  if (enabled.length === 0) return []

  const healthyProfiles = getHealthyProfiles(enabled)
  const healthyIds = new Set(healthyProfiles.map((p) => p.id))

  const routed = enabled.map((p) =>
    assignPriority(p, healthyIds.has(p.id)),
  )

  routed.sort((a, b) => a.priority - b.priority)

  // Ensure at least 1 healthy paid model is available as ultimate fallback
  const hasPaidFallback = routed.some(
    (p) => p.priority <= 3 && !isFreeModel(p) && healthyIds.has(p.id),
  )
  if (!hasPaidFallback) {
    console.warn('[smart-router] No healthy paid fallback model available. All models may be free or unhealthy.')
  }

  return routed
}

export function getRouteSummary(profiles: RoutedProfile[]): string {
  return profiles
    .slice(0, 5)
    .map((p) => `[${p.priority}:${p.reason}] ${p.name} (${p.modelId})`)
    .join(' → ')
}
