export type ModelPricing = {
  modelId: string
  displayName: string
  inputPricePer1K: number
  outputPricePer1K: number
  cacheReadPricePer1K?: number
  cacheWritePricePer1K?: number
  provider: string
  effectiveDate: number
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

export type CostAlertLevel = 'warn' | 'critical' | 'exceeded'

export type CostAlertRecord = {
  id: string
  level: CostAlertLevel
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
  configuredPricing: ModelPricingSummary[]
}

export type ModelPricingSummary = {
  modelId: string
  displayName: string
  inputPricePer1K: number
  outputPricePer1K: number
}
