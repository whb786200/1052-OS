import { createHash } from 'node:crypto'
import type { LLMApiFormat, LLMProfile, LLMProviderKind } from '../settings/settings.types.js'

export type FreeModelDefinition = {
  baseUrl: string
  modelId: string
  displayName: string
  provider: LLMProviderKind
  apiFormat?: LLMApiFormat
  needsKey: boolean
  rateLimit?: string
}

function hashId(parts: string[]) {
  const hash = createHash('sha256')
  for (const part of parts) hash.update(part).update('\n')
  return `free_${hash.digest('hex').slice(0, 12)}`
}

export const BUILTIN_FREE_MODELS: readonly FreeModelDefinition[] = [
  {
    baseUrl: 'https://oai.endpoints.kepler.ai.cloud.ovh.net/v1',
    modelId: 'Meta-Llama-3.3-70B-Instruct',
    displayName: 'OVHcloud · Llama 3.3 70B',
    provider: 'openai-compatible',
    apiFormat: 'openai-compatible',
    needsKey: false,
    rateLimit: '2 RPM (匿名)',
  },
  {
    baseUrl: 'https://oai.endpoints.kepler.ai.cloud.ovh.net/v1',
    modelId: 'DeepSeek-R1-Distill-Llama-70B',
    displayName: 'OVHcloud · DeepSeek R1 70B',
    provider: 'openai-compatible',
    apiFormat: 'openai-compatible',
    needsKey: false,
    rateLimit: '2 RPM (匿名)',
  },
  {
    baseUrl: 'https://api.groq.com/openai/v1',
    modelId: 'meta-llama/llama-4-scout-17b-16e-instruct',
    displayName: 'Groq · Llama 4 Scout',
    provider: 'openai-compatible',
    apiFormat: 'openai-compatible',
    needsKey: true,
    rateLimit: '30 RPM / 14,400 RPD',
  },
  {
    baseUrl: 'https://api.groq.com/openai/v1',
    modelId: 'qwen-2.5-32b',
    displayName: 'Groq · Qwen 2.5 32B',
    provider: 'openai-compatible',
    apiFormat: 'openai-compatible',
    needsKey: true,
  },
  {
    baseUrl: 'https://models.github.ai/inference',
    modelId: 'gpt-4o-mini',
    displayName: 'GitHub Models · GPT-4o Mini',
    provider: 'openai-compatible',
    apiFormat: 'openai-compatible',
    needsKey: true,
    rateLimit: '15 RPM / 150 RPD',
  },
  {
    baseUrl: 'https://models.github.ai/inference',
    modelId: 'gpt-4.1-nano',
    displayName: 'GitHub Models · GPT-4.1 Nano',
    provider: 'openai-compatible',
    apiFormat: 'openai-compatible',
    needsKey: true,
  },
  {
    baseUrl: 'https://openrouter.ai/api/v1',
    modelId: 'google/gemini-2.5-flash-lite',
    displayName: 'OpenRouter · Gemini 2.5 Flash Lite',
    provider: 'openai-compatible',
    apiFormat: 'openai-compatible',
    needsKey: true,
    rateLimit: '20 RPM / 50 RPD',
  },
  {
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    modelId: 'gemini-2.5-flash',
    displayName: 'Gemini · 2.5 Flash (免费)',
    provider: 'openai-compatible',
    apiFormat: 'openai-compatible',
    needsKey: true,
    rateLimit: '10-15 RPM / 250-500 RPD',
  },
]

const ENV_KEY_MAP: Record<string, string> = {
  groq: 'GROQ_API_KEY',
  'github-models': 'GITHUB_TOKEN',
  openrouter: 'OPENROUTER_API_KEY',
  google: 'GEMINI_API_KEY',
}

export function getFreeModelDefinitions(): readonly FreeModelDefinition[] {
  return BUILTIN_FREE_MODELS
}

export function getFreeModelsNoKey(): readonly FreeModelDefinition[] {
  return BUILTIN_FREE_MODELS.filter((d) => !d.needsKey)
}

export function resolveFreeModelApiKey(def: FreeModelDefinition): string | undefined {
  const envVar = ENV_KEY_MAP[def.provider]
  if (!envVar) return undefined
  const key = process.env[envVar]?.trim()
  return key && key.length > 0 ? key : undefined
}

export function getFreeModelsWithKey(): readonly FreeModelDefinition[] {
  return BUILTIN_FREE_MODELS.filter((d) => {
    if (!d.needsKey) return true
    return Boolean(resolveFreeModelApiKey(d))
  })
}

export function profileMatchesFreeModel(
  profile: Pick<LLMProfile, 'baseUrl' | 'modelId'>,
  def: FreeModelDefinition,
): boolean {
  return (
    profile.baseUrl.replace(/\/+$/, '') === def.baseUrl.replace(/\/+$/, '') &&
    profile.modelId === def.modelId
  )
}

export function findExistingFreeModelProfile(
  def: FreeModelDefinition,
  profiles: LLMProfile[],
): LLMProfile | undefined {
  return profiles.find((p) => profileMatchesFreeModel(p, def))
}

export function buildFreeModelProfile(def: FreeModelDefinition): LLMProfile {
  const apiKey = def.needsKey ? (resolveFreeModelApiKey(def) ?? '') : ''
  return {
    id: hashId(['free', def.provider, def.baseUrl, def.modelId]),
    name: def.displayName,
    kind: 'cloud',
    provider: def.provider,
    apiFormat: def.apiFormat ?? 'openai-compatible',
    baseUrl: def.baseUrl,
    modelId: def.modelId,
    apiKey,
    enabled: !def.needsKey || apiKey.length > 0,
    detected: true,
    source: 'free-model-registry',
    lastSeenAt: Date.now(),
  }
}
