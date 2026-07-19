import fs from 'node:fs/promises'
import path from 'node:path'
import { config } from '../src/config.js'
import {
  importMarketDemandCollectorDispatchReturnFolder,
  type MarketDemandCollectorDispatchReturnFolderImportSummary,
} from './import-market-demand-collector-dispatch-return-folder.js'
import {
  stageMarketDemandCollectorDispatchReturns,
  type MarketDemandCollectorDispatchReturnStageResult,
} from '../src/modules/market-demand/market-demand.collector-dispatch-returns.js'
import {
  runMarketDemandCloseout,
  type MarketDemandCloseoutSummary,
} from '../src/modules/market-demand/market-demand.closeout.js'

type Args = {
  inbox: string
  outputDir: string
  output: string
  markdownOutput: string
  date: string
  maxFiles: number
  overwrite: boolean
  writeInbox: boolean
  stageReturns: boolean
  stageLocalReady: boolean
  importReady: boolean
  generateReport: boolean
  forceReport: boolean
}

type InboxCloseoutSummary = {
  generatedAt: string
  inbox: string
  outputs: {
    json: string
    markdown: string
    inboxJson: string
    inboxMarkdown: string
  }
  mode: {
    writeInbox: boolean
    stageReturns: boolean
    stageLocalReady: boolean
    importReady: boolean
    generateReport: boolean
    forceReport: boolean
    overwrite: boolean
  }
  folderImport: {
    dryRun: boolean
    scannedFiles: number
    localUploadCandidates: number
    acceptedCount: number
    skippedCount: number
    readyAfterUpload: number
    missingAfterUpload: number
  }
  dispatchReturns: MarketDemandCollectorDispatchReturnStageResult['summary'] & {
    dryRun: boolean
  }
  localStage: {
    attempted: boolean
    ready: number
    stageable: number
    stagedCount: number
    skippedCount: number
  }
  closeout: {
    status: string
    failedGates: number
    observations: number
    demandSignals: number
    missingRequiredPlatforms: string[]
    latestReport?: string
    importedCount: number
    failedImportCount: number
    closeoutMarkdown: string
    completionAuditMarkdown: string
  }
  nextActions: string[]
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  await fs.mkdir(args.inbox, { recursive: true })
  await fs.mkdir(args.outputDir, { recursive: true })

  const inboxJson = path.join(args.outputDir, `collector-return-inbox-import-${args.date}.json`)
  const inboxMarkdown = path.join(args.outputDir, `collector-return-inbox-import-${args.date}.md`)
  const folderImport = await importMarketDemandCollectorDispatchReturnFolder({
    inputs: [args.inbox],
    recursive: true,
    overwrite: args.overwrite,
    dryRun: !args.writeInbox,
    maxFiles: args.maxFiles,
    output: inboxJson,
    markdownOutput: inboxMarkdown,
  })

  const dispatchReturns = await stageMarketDemandCollectorDispatchReturns({
    overwrite: args.overwrite,
    dryRun: !args.stageReturns,
  })

  const closeout = await runMarketDemandCloseout({
    stageLocalReady: args.stageLocalReady,
    importReady: args.importReady,
    generateReport: args.generateReport,
    forceReport: args.forceReport,
    outputDir: args.outputDir,
    date: args.date,
    writeOutputs: true,
  })

  const summary = buildSummary(args, folderImport, dispatchReturns, closeout, {
    inboxJson,
    inboxMarkdown,
  })

  await fs.writeFile(args.output, `${JSON.stringify(summary, null, 2)}\n`, 'utf-8')
  await fs.writeFile(args.markdownOutput, renderMarkdown(summary), 'utf-8')

  console.log(
    JSON.stringify(
      {
        output: path.resolve(args.output),
        markdownOutput: path.resolve(args.markdownOutput),
        status: summary.closeout.status,
        failedGates: summary.closeout.failedGates,
        scannedFiles: summary.folderImport.scannedFiles,
        acceptedCount: summary.folderImport.acceptedCount,
        dispatchReady: summary.dispatchReturns.ready,
        dispatchStaged: summary.dispatchReturns.staged,
        localReady: summary.localStage.ready,
        localStageable: summary.localStage.stageable,
        localStaged: summary.localStage.stagedCount,
        importedCount: summary.closeout.importedCount,
        missingRequiredPlatforms: summary.closeout.missingRequiredPlatforms,
      },
      null,
      2,
    ),
  )
}

function buildSummary(
  args: Args,
  folderImport: MarketDemandCollectorDispatchReturnFolderImportSummary,
  dispatchReturns: MarketDemandCollectorDispatchReturnStageResult,
  closeout: MarketDemandCloseoutSummary,
  extraOutputs: { inboxJson: string; inboxMarkdown: string },
): InboxCloseoutSummary {
  const folderSkippedCount = folderImport.skippedLocalFiles.length + folderImport.upload.skippedCount
  const summary: InboxCloseoutSummary = {
    generatedAt: new Date().toISOString(),
    inbox: path.resolve(args.inbox),
    outputs: {
      json: path.resolve(args.output),
      markdown: path.resolve(args.markdownOutput),
      inboxJson: path.resolve(extraOutputs.inboxJson),
      inboxMarkdown: path.resolve(extraOutputs.inboxMarkdown),
    },
    mode: {
      writeInbox: args.writeInbox,
      stageReturns: args.stageReturns,
      stageLocalReady: args.stageLocalReady,
      importReady: args.importReady,
      generateReport: args.generateReport,
      forceReport: args.forceReport,
      overwrite: args.overwrite,
    },
    folderImport: {
      dryRun: folderImport.dryRun,
      scannedFiles: folderImport.scannedFiles,
      localUploadCandidates: folderImport.upload.rawFiles,
      acceptedCount: folderImport.upload.acceptedCount,
      skippedCount: folderSkippedCount,
      readyAfterUpload: folderImport.upload.returns.summary.ready,
      missingAfterUpload: folderImport.upload.returns.summary.missing,
    },
    dispatchReturns: {
      ...dispatchReturns.summary,
      dryRun: dispatchReturns.dryRun,
    },
    localStage: {
      attempted: Boolean(closeout.localStage?.attempted),
      ready: closeout.localStage?.ready ?? 0,
      stageable: closeout.localStage?.stageable ?? 0,
      stagedCount: closeout.localStage?.stagedCount ?? 0,
      skippedCount: closeout.localStage?.skippedCount ?? 0,
    },
    closeout: {
      status: closeout.completion.status,
      failedGates: closeout.completion.failedGates,
      observations: closeout.completion.observations,
      demandSignals: closeout.completion.demandSignals,
      missingRequiredPlatforms: closeout.completion.missingRequiredPlatforms,
      latestReport: closeout.report?.fileName ?? closeout.completion.latestReport,
      importedCount: closeout.import.importedCount,
      failedImportCount: closeout.import.failedCount,
      closeoutMarkdown: closeout.outputs.closeoutMarkdown,
      completionAuditMarkdown: closeout.outputs.completionAuditMarkdown,
    },
    nextActions: [],
  }
  summary.nextActions = nextActions(summary)
  return summary
}

function nextActions(summary: InboxCloseoutSummary): string[] {
  if (summary.closeout.status === 'complete') {
    return ['Completion audit passed. Archive the latest customer demand report as the final version.']
  }
  const actions: string[] = []
  if (!summary.mode.writeInbox) {
    actions.push('Dry-run only: review acceptedCount. If it is correct, rerun with --write-inbox.')
  } else if (summary.folderImport.acceptedCount > 0 && !summary.mode.stageReturns) {
    actions.push('Returns were written. Rerun with --stage-returns to copy ready returns into the collection dropbox.')
  }
  if (summary.dispatchReturns.ready > 0 && !summary.mode.stageReturns) {
    actions.push('Dispatch returns are ready but not staged. Use --stage-returns after review.')
  }
  if (summary.dispatchReturns.staged > 0 && !summary.mode.importReady) {
    actions.push('Staged dropbox files are ready. Use --import-ready to import them into the demand evidence store.')
  }
  if (summary.localStage.ready > 0 && !summary.mode.stageLocalReady) {
    actions.push('Local exported files are ready. Use --stage-local-ready after review, or run after-export with --commit.')
  }
  if (summary.localStage.stagedCount > 0 && !summary.mode.importReady) {
    actions.push('Local exports were staged into the dropbox. Use --import-ready to import them.')
  }
  if (summary.closeout.importedCount > 0 && !summary.mode.generateReport) {
    actions.push('New rows were imported. Use --generate-report to refresh the customer demand report.')
  }
  if (summary.closeout.missingRequiredPlatforms.length) {
    actions.push(`Still missing required platforms: ${summary.closeout.missingRequiredPlatforms.join(', ')}.`)
  }
  if (!summary.folderImport.localUploadCandidates) {
    actions.push('Put authorized comment/reply exports into the collector-return-inbox folder, then rerun this pipeline.')
  }
  return actions.length ? actions : ['Rerun the pipeline after the next authorized collector export.']
}

function renderMarkdown(summary: InboxCloseoutSummary): string {
  return [
    '# Market Demand Inbox Closeout',
    '',
    `Generated: ${summary.generatedAt}`,
    `Inbox: ${summary.inbox}`,
    `Completion status: ${summary.closeout.status}`,
    '',
    '## Mode',
    '',
    `- write inbox: ${yesNo(summary.mode.writeInbox)}`,
    `- stage returns: ${yesNo(summary.mode.stageReturns)}`,
    `- stage local ready exports: ${yesNo(summary.mode.stageLocalReady)}`,
    `- import ready: ${yesNo(summary.mode.importReady)}`,
    `- generate report: ${yesNo(summary.mode.generateReport)}`,
    `- overwrite: ${yesNo(summary.mode.overwrite)}`,
    '',
    '## Folder Import',
    '',
    `- dry-run: ${yesNo(summary.folderImport.dryRun)}`,
    `- scanned files: ${summary.folderImport.scannedFiles}`,
    `- local upload candidates: ${summary.folderImport.localUploadCandidates}`,
    `- accepted: ${summary.folderImport.acceptedCount}`,
    `- skipped: ${summary.folderImport.skippedCount}`,
    `- ready after upload: ${summary.folderImport.readyAfterUpload}`,
    `- missing after upload: ${summary.folderImport.missingAfterUpload}`,
    '',
    '## Dispatch Returns',
    '',
    `- dry-run: ${yesNo(summary.dispatchReturns.dryRun)}`,
    `- expected: ${summary.dispatchReturns.expected}`,
    `- found: ${summary.dispatchReturns.found}`,
    `- ready: ${summary.dispatchReturns.ready}`,
    `- staged: ${summary.dispatchReturns.staged}`,
    `- missing: ${summary.dispatchReturns.missing}`,
    `- needs review: ${summary.dispatchReturns.needsReview}`,
    '',
    '## Local Export Discovery',
    '',
    `- attempted: ${yesNo(summary.localStage.attempted)}`,
    `- ready: ${summary.localStage.ready}`,
    `- stageable: ${summary.localStage.stageable}`,
    `- staged: ${summary.localStage.stagedCount}`,
    `- skipped: ${summary.localStage.skippedCount}`,
    '',
    '## Completion',
    '',
    `- observations: ${summary.closeout.observations}`,
    `- demand signals: ${summary.closeout.demandSignals}`,
    `- failed gates: ${summary.closeout.failedGates}`,
    `- imported rows batches: ${summary.closeout.importedCount}`,
    `- missing required platforms: ${summary.closeout.missingRequiredPlatforms.join(', ') || 'none'}`,
    `- latest report: ${summary.closeout.latestReport ?? 'none'}`,
    '',
    '## Outputs',
    '',
    `- inbox import JSON: ${summary.outputs.inboxJson}`,
    `- inbox import Markdown: ${summary.outputs.inboxMarkdown}`,
    `- closeout Markdown: ${summary.closeout.closeoutMarkdown}`,
    `- completion audit: ${summary.closeout.completionAuditMarkdown}`,
    '',
    '## Next Actions',
    '',
    ...summary.nextActions.map((item, index) => `${index + 1}. ${item}`),
    '',
  ].join('\n')
}

function parseArgs(argv: string[]): Args {
  const flags = new Map<string, string | boolean>()
  for (let index = 0; index < argv.length; index += 1) {
    const value = argv[index]
    if (!value.startsWith('--')) continue
    const key = value.slice(2)
    const next = argv[index + 1]
    if (!next || next.startsWith('--')) {
      flags.set(key, true)
    } else {
      flags.set(key, next)
      index += 1
    }
  }
  const date = stringFlag(flags, 'date') || localDateStamp()
  const outputDir =
    stringFlag(flags, 'output-dir') ||
    stringFlag(flags, 'outputDir') ||
    path.join(config.dataDir, 'market-demand', 'reports')
  return {
    inbox:
      stringFlag(flags, 'inbox') ||
      stringFlag(flags, 'folder') ||
      path.join(config.dataDir, 'market-demand', 'collector-return-inbox'),
    outputDir,
    output:
      stringFlag(flags, 'output') ||
      stringFlag(flags, 'json-output') ||
      path.join(outputDir, `market-demand-inbox-closeout-${date}.json`),
    markdownOutput:
      stringFlag(flags, 'markdown-output') ||
      stringFlag(flags, 'md-output') ||
      path.join(outputDir, `market-demand-inbox-closeout-${date}.md`),
    date,
    maxFiles: numberFlag(flags, 'max-files', 300),
    overwrite: booleanFlag(flags, 'overwrite'),
    writeInbox: booleanFlag(flags, 'write-inbox') || booleanFlag(flags, 'writeInbox'),
    stageReturns: booleanFlag(flags, 'stage-returns') || booleanFlag(flags, 'stageReturns'),
    stageLocalReady: booleanFlag(flags, 'stage-local-ready') || booleanFlag(flags, 'stageLocalReady'),
    importReady: booleanFlag(flags, 'import-ready') || booleanFlag(flags, 'importReady'),
    generateReport: booleanFlag(flags, 'generate-report') || booleanFlag(flags, 'generateReport'),
    forceReport: booleanFlag(flags, 'force-report') || booleanFlag(flags, 'forceReport'),
  }
}

function booleanFlag(flags: Map<string, string | boolean>, key: string): boolean {
  const value = flags.get(key)
  return value === true || value === 'true' || value === '1' || value === 'yes'
}

function stringFlag(flags: Map<string, string | boolean>, key: string): string {
  const value = flags.get(key)
  return typeof value === 'string' ? value.trim() : ''
}

function numberFlag(flags: Map<string, string | boolean>, key: string, fallback: number): number {
  const parsed = Number(stringFlag(flags, key))
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback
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

function yesNo(value: boolean): string {
  return value ? 'yes' : 'no'
}

void main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
