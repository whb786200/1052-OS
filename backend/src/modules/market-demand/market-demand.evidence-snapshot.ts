import fs from 'node:fs/promises'
import path from 'node:path'
import { config } from '../../config.js'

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
    platform: string
    label: string
    rawSamples: number
    demandSignals: number
    replies: number
    status: string
    missing: string[]
    nextSeed: string
    target: string
    command: string
    seedCommandPath: string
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

type CompletionAudit = {
  status?: string
  complete?: boolean
  failedGates?: number
  observations?: number
  demandSignals?: number
  sources?: number
  latestReport?: {
    fileName?: string
  }
  pipeline?: {
    scanned?: number
    filesPresent?: number
    ready?: number
    imported?: number
    normalizedRows?: number
    acceptedRows?: number
    dryRun?: boolean
  }
  platforms?: Array<{
    platform: string
    label?: string
    rawSamples?: number
    demandSignals?: number
    replies?: number
    status?: string
  }>
}

type MediaCrawlerAudit = {
  summary?: {
    seeds?: number
    ready?: number
    needsReview?: number
    missing?: number
    supportedFiles?: number
    normalizedRows?: number
    replyRows?: number
  }
}

type MediaCrawlerRunDiagnosis = {
  cdp?: {
    port?: number
    accessible?: boolean
    browser?: string
    error?: string
  }
  summary?: Record<string, number>
  seeds?: Array<{
    seedId: string
    platform: string
    status: string
    nextAction?: string
    logFile?: string
  }>
}

type AuthorizedPipeline = {
  dryRun?: boolean
  scanned?: number
  filesPresent?: number
  ready?: number
  imported?: number
  normalizedRows?: number
  acceptedRows?: number
}

type NextRequiredSamples = {
  runnerDir?: string
  platforms?: Array<{
    platform: string
    platformLabel?: string
    selected?: {
      seedId: string
      commandPath?: string
      seedCommandPath?: string
      saveDataPath?: string
      targetCommentRows?: number
      targetReplyRows?: number
    }
  }>
}

type PlatformAuthStatus = {
  summary?: {
    cookieHintPresent?: number
    noCookieHint?: number
    cdpUnavailable?: boolean
  }
  platforms?: Array<{
    platform: string
    status: string
    matchedCookieNames?: string[]
    nextAction?: string
  }>
}

type PlatformLoginConfirmation = {
  platform?: string
  confirmedAt?: string
  operator?: string
  note?: string
}

type PlatformLoginConfirmationStatus = {
  loginConfirmed: boolean
  loginConfirmedAt: string
  loginConfirmedAfterFailure: boolean
}

const REQUIRED_PLATFORMS = ['weibo', 'xiaohongshu', 'douyin', 'kuaishou']
const PLATFORM_LABELS: Record<string, string> = {
  weibo: 'Weibo',
  xiaohongshu: 'Xiaohongshu',
  douyin: 'Douyin',
  kuaishou: 'Kuaishou',
}

export async function getMarketDemandEvidenceSnapshot(options: { date?: string } = {}): Promise<MarketDemandEvidenceSnapshot> {
  const date = options.date || localDateStamp()
  const reportDir = path.join(config.dataDir, 'market-demand', 'reports')
  const completionPath = path.join(reportDir, `customer-demand-completion-audit-${date}.json`)
  const mediaCrawlerPath = path.join(reportDir, `market-demand-mediacrawler-output-audit-${date}.json`)
  const pipelinePath = path.join(reportDir, `authorized-collector-pipeline-${date}.json`)
  const nextSamplesPath = path.join(reportDir, `market-demand-next-required-samples-${date}.json`)
  const diagnosisPath = path.join(reportDir, `market-demand-mediacrawler-run-diagnosis-${date}.json`)
  const platformAuthPath = path.join(reportDir, `market-demand-platform-auth-status-${date}.json`)
  const publicAccessProbePath = path.join(reportDir, `public-social-access-probe-${date}.json`)
  const platformLoginConfirmationsPath = path.join(config.dataDir, 'market-demand', 'auth', 'platform-login-confirmations.json')

  const completion = await readJsonMaybe<CompletionAudit>(completionPath)
  const mediaCrawler = await readJsonMaybe<MediaCrawlerAudit>(mediaCrawlerPath)
  const pipeline = await readJsonMaybe<AuthorizedPipeline>(pipelinePath)
  const nextSamples = await readJsonMaybe<NextRequiredSamples>(nextSamplesPath)
  const diagnosis = await readJsonMaybe<MediaCrawlerRunDiagnosis>(diagnosisPath)
  const platformAuth = await readJsonMaybe<PlatformAuthStatus>(platformAuthPath)
  const platformLoginConfirmations =
    (await readJsonMaybe<Record<string, PlatformLoginConfirmation>>(platformLoginConfirmationsPath)) ?? {}

  const evidenceByPlatform = new Map((completion?.platforms ?? []).map((platform) => [platform.platform, platform]))
  const nextByPlatform = new Map((nextSamples?.platforms ?? []).map((platform) => [platform.platform, platform]))
  const diagnosisBySeed = new Map((diagnosis?.seeds ?? []).map((seed) => [seed.seedId, seed]))
  const authByPlatform = new Map((platformAuth?.platforms ?? []).map((platform) => [platform.platform, platform]))
  const requiredPlatforms = await Promise.all(REQUIRED_PLATFORMS.map(async (platform) => {
    const evidence = evidenceByPlatform.get(platform)
    const next = nextByPlatform.get(platform)
    const selected = next?.selected
    const seedCommandPath = selected?.seedCommandPath || seedCommandPathFromCommand(selected?.commandPath)
    const seedDiagnosis = selected?.seedId ? diagnosisBySeed.get(selected.seedId) : undefined
    const auth = authByPlatform.get(platform)
    const loginConfirmation = await getPlatformLoginConfirmationStatus(
      platform,
      seedDiagnosis?.logFile || '',
      platformLoginConfirmations,
    )
    const needsFreshLoginConfirmation =
      ['failed-login', 'failed-risk-verification', 'failed-qrcode'].includes(seedDiagnosis?.status || '') &&
      !loginConfirmation.loginConfirmedAfterFailure
    const loginConfirmationNextAction = needsFreshLoginConfirmation
      ? `Complete normal platform login, then run: powershell -NoProfile -ExecutionPolicy Bypass -File tools\\market-demand-confirm-platform-login.ps1 -Platform ${platform}`
      : loginConfirmation.loginConfirmed
        ? 'Login confirmation is recorded. The next authorized sample loop may retry this platform if cookie hints remain present.'
        : 'No login confirmation has been recorded. This does not block first login, but no-prompt retries will wait for platform cookie hints.'
    const authNextAction =
      needsFreshLoginConfirmation
        ? loginConfirmationNextAction
        : seedDiagnosis?.status === 'failed-login' || seedDiagnosis?.status === 'failed-risk-verification'
        ? seedDiagnosis.nextAction || auth?.nextAction || ''
        : auth?.nextAction || ''
    const rawSamples = numberValue(evidence?.rawSamples)
    const demandSignals = numberValue(evidence?.demandSignals)
    const replies = numberValue(evidence?.replies)
    return {
      platform,
      label: PLATFORM_LABELS[platform] || next?.platformLabel || evidence?.label || platform,
      rawSamples,
      demandSignals,
      replies,
      status: evidence?.status || 'unknown',
      missing: missingMarketDemandEvidence(rawSamples, demandSignals, replies),
      nextSeed: selected?.seedId || '',
      target: selected ? `${numberValue(selected.targetCommentRows)}/${numberValue(selected.targetReplyRows)}` : '',
      command: safePlatformRunCommand(platform, nextSamples?.runnerDir, selected?.commandPath, seedCommandPath),
      seedCommandPath,
      saveDataPath: selected?.saveDataPath || '',
      diagnosisStatus: seedDiagnosis?.status || '',
      diagnosisNextAction: seedDiagnosis?.nextAction || '',
      diagnosisLogFile: seedDiagnosis?.logFile || '',
      authStatus: auth?.status || '',
      authCookieHints: auth?.matchedCookieNames ?? [],
      authNextAction,
      ...loginConfirmation,
      loginConfirmationNextAction,
    }
  }))

  const gateStatus = deriveEvidenceGateStatus({
    completionStatus: completion?.status,
    completionComplete: completion?.complete,
    completionFailedGates: completion?.failedGates,
    requiredPlatforms,
  })

  return {
    generatedAt: new Date().toISOString(),
    status: {
      completion: gateStatus.completion,
      complete: gateStatus.complete,
      failedGates: gateStatus.failedGates,
      latestReport: completion?.latestReport?.fileName || '',
    },
    totals: {
      observations: numberValue(completion?.observations),
      demandSignals: numberValue(completion?.demandSignals),
      sources: numberValue(completion?.sources),
    },
    pipeline: {
      scanned: numberValue(pipeline?.scanned ?? completion?.pipeline?.scanned),
      filesPresent: numberValue(pipeline?.filesPresent ?? completion?.pipeline?.filesPresent),
      ready: numberValue(pipeline?.ready ?? completion?.pipeline?.ready),
      imported: numberValue(pipeline?.imported ?? completion?.pipeline?.imported),
      normalizedRows: numberValue(pipeline?.normalizedRows ?? completion?.pipeline?.normalizedRows),
      acceptedRows: numberValue(pipeline?.acceptedRows ?? completion?.pipeline?.acceptedRows),
      dryRun: Boolean(pipeline?.dryRun ?? completion?.pipeline?.dryRun),
    },
    mediaCrawler: {
      seeds: numberValue(mediaCrawler?.summary?.seeds),
      ready: numberValue(mediaCrawler?.summary?.ready),
      needsReview: numberValue(mediaCrawler?.summary?.needsReview),
      missing: numberValue(mediaCrawler?.summary?.missing),
      supportedFiles: numberValue(mediaCrawler?.summary?.supportedFiles),
      normalizedRows: numberValue(mediaCrawler?.summary?.normalizedRows),
      replyRows: numberValue(mediaCrawler?.summary?.replyRows),
    },
    mediaCrawlerDiagnosis: {
      total: numberValue(diagnosis?.summary?.total),
      ready: numberValue(diagnosis?.summary?.ready),
      needsReview: numberValue(diagnosis?.summary?.['needs-review']),
      noRunLog: numberValue(diagnosis?.summary?.['no-run-log']),
      failedCdp: numberValue(diagnosis?.summary?.['failed-cdp']),
      failedLogin: numberValue(diagnosis?.summary?.['failed-login']),
      failedRiskVerification: numberValue(diagnosis?.summary?.['failed-risk-verification']),
      failedQrcode: numberValue(diagnosis?.summary?.['failed-qrcode']),
      ranNoOutput: numberValue(diagnosis?.summary?.['ran-no-output']),
      failed: numberValue(diagnosis?.summary?.failed),
      missing: numberValue(diagnosis?.summary?.missing),
      cdp: {
        port: numberValue(diagnosis?.cdp?.port),
        accessible: Boolean(diagnosis?.cdp?.accessible),
        browser: diagnosis?.cdp?.browser || '',
        error: diagnosis?.cdp?.error || '',
      },
    },
    platformAuth: {
      cookieHintPresent: numberValue(platformAuth?.summary?.cookieHintPresent),
      noCookieHint: numberValue(platformAuth?.summary?.noCookieHint),
      cdpUnavailable: Boolean(platformAuth?.summary?.cdpUnavailable),
      loginConfirmed: requiredPlatforms.filter((platform) => platform.loginConfirmed).length,
      loginConfirmedAfterFailure: requiredPlatforms.filter((platform) => platform.loginConfirmedAfterFailure).length,
    },
    requiredPlatforms,
    gates: {
      canGenerateFinalReport: gateStatus.complete,
      blocker: gateStatus.complete
        ? 'none'
        : 'Missing real comments, reply chains, and demand signals for required high-flow Chinese platforms.',
    },
    nextCommands: [
      'D:\\1052-OS\\tools\\market-demand-login-confirm-and-collect.cmd',
      'D:\\1052-OS\\tools\\market-demand-open-platform-login-pages.cmd',
      'D:\\1052-OS\\tools\\market-demand-confirm-platform-logins.cmd',
      'D:\\1052-OS\\tools\\market-demand-platform-auth-status.cmd',
      'D:\\1052-OS\\tools\\market-demand-public-social-access-probe.cmd --timeout-ms 20000',
      'D:\\1052-OS\\tools\\market-demand-run-next-required-samples.cmd --check-only',
      'D:\\1052-OS\\tools\\market-demand-run-next-required-samples.cmd',
      'D:\\1052-OS\\tools\\market-demand-mediacrawler-run-diagnosis.cmd',
      'D:\\1052-OS\\tools\\market-demand-closeout-after-collection.cmd --check-only',
      'D:\\1052-OS\\tools\\market-demand-inbox-closeout-dry-run.cmd',
    ],
    inputs: {
      completionAudit: completionPath,
      mediaCrawlerAudit: mediaCrawlerPath,
      mediaCrawlerRunDiagnosis: diagnosisPath,
      platformAuthStatus: platformAuthPath,
      publicAccessProbe: publicAccessProbePath,
      authorizedPipeline: pipelinePath,
      nextRequiredSamples: nextSamplesPath,
      platformLoginConfirmations: platformLoginConfirmationsPath,
    },
  }
}

export function deriveEvidenceGateStatus(input: {
  completionStatus?: string
  completionComplete?: boolean
  completionFailedGates?: number
  requiredPlatforms: Array<{ status: string; missing: string[] }>
}): { completion: string; complete: boolean; failedGates: number } {
  const requiredFailedGates = input.requiredPlatforms.filter(
    (platform) => platform.status !== 'pass' || platform.missing.length > 0,
  ).length
  const failedGates = Math.max(numberValue(input.completionFailedGates), requiredFailedGates)
  const complete = Boolean(input.completionComplete) && failedGates === 0
  return {
    completion: complete ? input.completionStatus || 'complete' : failedGates > 0 ? 'incomplete' : input.completionStatus || 'unknown',
    complete,
    failedGates,
  }
}

export function missingMarketDemandEvidence(rawSamples: number, demandSignals: number, replies: number): string[] {
  const missing: string[] = []
  if (rawSamples <= 0) missing.push('comments')
  if (demandSignals <= 0) missing.push('demand signals')
  if (replies <= 0) missing.push('reply chains')
  return missing
}

export function renderMarketDemandEvidenceSnapshotMarkdown(snapshot: MarketDemandEvidenceSnapshot): string {
  return [
    '# Market Demand Evidence Snapshot',
    '',
    `Generated at: ${snapshot.generatedAt}`,
    `Completion: ${snapshot.status.completion}`,
    `Failed gates: ${snapshot.status.failedGates}`,
    `Latest report: ${snapshot.status.latestReport || 'none'}`,
    '',
    '## Current Evidence',
    '',
    `- Observations: ${snapshot.totals.observations}`,
    `- Demand signals: ${snapshot.totals.demandSignals}`,
    `- Sources: ${snapshot.totals.sources}`,
    `- Authorized pipeline: scanned=${snapshot.pipeline.scanned}, filesPresent=${snapshot.pipeline.filesPresent}, ready=${snapshot.pipeline.ready}, imported=${snapshot.pipeline.imported}, normalizedRows=${snapshot.pipeline.normalizedRows}, acceptedRows=${snapshot.pipeline.acceptedRows}, dryRun=${snapshot.pipeline.dryRun}`,
    `- MediaCrawler output: seeds=${snapshot.mediaCrawler.seeds}, ready=${snapshot.mediaCrawler.ready}, needsReview=${snapshot.mediaCrawler.needsReview}, missing=${snapshot.mediaCrawler.missing}, supportedFiles=${snapshot.mediaCrawler.supportedFiles}, rows=${snapshot.mediaCrawler.normalizedRows}, replies=${snapshot.mediaCrawler.replyRows}`,
    `- MediaCrawler diagnosis: total=${snapshot.mediaCrawlerDiagnosis.total}, ready=${snapshot.mediaCrawlerDiagnosis.ready}, needsReview=${snapshot.mediaCrawlerDiagnosis.needsReview}, noRunLog=${snapshot.mediaCrawlerDiagnosis.noRunLog}, failedLogin=${snapshot.mediaCrawlerDiagnosis.failedLogin}, failedCdp=${snapshot.mediaCrawlerDiagnosis.failedCdp}, riskVerification=${snapshot.mediaCrawlerDiagnosis.failedRiskVerification}`,
    `- MediaCrawler CDP: port=${snapshot.mediaCrawlerDiagnosis.cdp.port}, accessible=${snapshot.mediaCrawlerDiagnosis.cdp.accessible}, browser=${snapshot.mediaCrawlerDiagnosis.cdp.browser || 'unknown'}, error=${snapshot.mediaCrawlerDiagnosis.cdp.error || 'none'}`,
    `- Platform auth hints: cookieHintPresent=${snapshot.platformAuth.cookieHintPresent}, noCookieHint=${snapshot.platformAuth.noCookieHint}, cdpUnavailable=${snapshot.platformAuth.cdpUnavailable}, loginConfirmed=${snapshot.platformAuth.loginConfirmed}, loginConfirmedAfterFailure=${snapshot.platformAuth.loginConfirmedAfterFailure}`,
    '',
    '## Required Platform Evidence',
    '',
    '| platform | status | current samples/signals/replies | missing | next seed | diagnosis | auth | login confirmation | next action | auth next action | target comments/replies | command |',
    '| --- | --- | ---: | --- | --- | --- | --- | --- | --- | --- | ---: | --- |',
    ...snapshot.requiredPlatforms.map((platform) =>
      [
        platform.label,
        platform.status,
        `${platform.rawSamples}/${platform.demandSignals}/${platform.replies}`,
        platform.missing.join(', ') || 'none',
        platform.nextSeed,
        platform.diagnosisStatus || 'none',
        platform.authStatus || 'none',
        platform.loginConfirmed
          ? `${platform.loginConfirmedAt}${platform.loginConfirmedAfterFailure ? ' (after last failure)' : ' (stale)'}`
          : 'none',
        platform.diagnosisNextAction,
        platform.authNextAction,
        platform.target,
        platform.command,
      ]
        .map(escapeMarkdownCell)
        .join(' | '),
    ).map((line) => `| ${line} |`),
    '',
    '## Gate',
    '',
    `Final customer-demand report can be accepted: ${snapshot.gates.canGenerateFinalReport}`,
    `Blocker: ${snapshot.gates.blocker}`,
    '',
    '## Next Commands',
    '',
    ...snapshot.nextCommands.map((command) => `- \`${command}\``),
    '',
    '## Inputs',
    '',
    ...Object.entries(snapshot.inputs).map(([key, value]) => `- ${key}: ${value}`),
    '',
  ].join('\n')
}

async function getPlatformLoginConfirmationStatus(
  platform: string,
  diagnosisLogFile: string,
  confirmations: Record<string, PlatformLoginConfirmation>,
): Promise<PlatformLoginConfirmationStatus> {
  const confirmation = confirmations[platform]
  const confirmedAt = typeof confirmation?.confirmedAt === 'string' ? confirmation.confirmedAt : ''
  const confirmedTime = confirmedAt ? Date.parse(confirmedAt) : Number.NaN
  if (!Number.isFinite(confirmedTime)) {
    return {
      loginConfirmed: false,
      loginConfirmedAt: '',
      loginConfirmedAfterFailure: false,
    }
  }

  let loginConfirmedAfterFailure = true
  if (diagnosisLogFile) {
    const logStats = await fs.stat(diagnosisLogFile).catch(() => null)
    if (logStats?.isFile()) {
      loginConfirmedAfterFailure = confirmedTime > logStats.mtime.getTime()
    }
  }

  return {
    loginConfirmed: true,
    loginConfirmedAt: new Date(confirmedTime).toISOString(),
    loginConfirmedAfterFailure,
  }
}

async function readJsonMaybe<T>(filePath: string): Promise<T | undefined> {
  try {
    const text = await fs.readFile(filePath, 'utf-8')
    return JSON.parse(stripBom(text)) as T
  } catch {
    return undefined
  }
}

function numberValue(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : Number(value) || 0
}

function escapeMarkdownCell(value: unknown): string {
  return String(value ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ')
}

function safePlatformRunCommand(platform: string, runnerDir?: string, fallbackCommand?: string, seedCommandPath?: string): string {
  if (!runnerDir && seedCommandPath) {
    runnerDir = path.dirname(path.dirname(seedCommandPath))
  }
  if (runnerDir) {
    return `${path.join(path.resolve(config.dataDir, '..'), 'tools', 'market-demand-run-required-platform-sample.cmd')} ${platform} --runner "${runnerDir}"`
  }
  if (fallbackCommand && !seedCommandPathFromCommand(fallbackCommand)) return fallbackCommand
  return `${path.join(path.resolve(config.dataDir, '..'), 'tools', 'market-demand-run-required-platform-sample.cmd')} ${platform}`
}

function seedCommandPathFromCommand(commandPath?: string): string {
  if (!commandPath || !/[\\/]seeds[\\/]/.test(commandPath)) return ''
  return commandPath
}

function stripBom(text: string): string {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text
}

function localDateStamp(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]))
  return `${values.year}${values.month}${values.day}`
}
