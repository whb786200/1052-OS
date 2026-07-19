import fs from 'node:fs/promises'
import path from 'node:path'
import { config } from '../src/config.js'
import { getLatestMarketDemandCollectorDispatchPack } from '../src/modules/market-demand/market-demand.collector-dispatch-pack.js'
import { getMarketDemandCollectorFieldMapping } from '../src/modules/market-demand/market-demand.collector-field-mapping.js'

type SeedFile = {
  generatedAt?: string
  route?: string
  seeds?: SeedRow[]
}

type SeedRow = {
  platform: string
  seedId: string
  taskName: string
  rankingSource: string
  rank: string
  heatScore: string
  seedUrl: string
  keyword: string
  recommendedOutputFileName: string
  dropFilePath: string
  targetCommentRows: number
  targetReplyRows: number
}

type Args = {
  outputDir?: string
  reportOutput: string
  csvOutput: string
  jsonOutput: string
}

type TemplateIndexRow = SeedRow & {
  templatePath: string
  relativeTemplatePath: string
}

type TemplateExportSummary = {
  generatedAt: string
  dispatchDir: string
  outputDir: string
  reportOutput: string
  csvOutput: string
  jsonOutput: string
  seeds: number
  targetCommentRows: number
  targetReplyRows: number
  platforms: Array<{
    platform: string
    seeds: number
    targetCommentRows: number
    targetReplyRows: number
  }>
  rows: TemplateIndexRow[]
}

const DATE = localDateStamp()

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const summary = await exportReturnFileTemplates(args)
  console.log(
    JSON.stringify(
      {
        outputDir: path.resolve(summary.outputDir),
        reportOutput: path.resolve(summary.reportOutput),
        csvOutput: path.resolve(summary.csvOutput),
        jsonOutput: path.resolve(summary.jsonOutput),
        seeds: summary.seeds,
        targetCommentRows: summary.targetCommentRows,
        targetReplyRows: summary.targetReplyRows,
        platforms: summary.platforms,
      },
      null,
      2,
    ),
  )
}

async function exportReturnFileTemplates(args: Args): Promise<TemplateExportSummary> {
  const pack = await getLatestMarketDemandCollectorDispatchPack()
  if (!pack) throw new Error('No market-demand collector dispatch pack found.')

  const seedFilePath = path.join(pack.outputDir, '00-all-mediacrawler-seeds.json')
  const seedFile = JSON.parse(await fs.readFile(seedFilePath, 'utf-8')) as SeedFile
  const seeds = seedFile.seeds ?? []
  const outputDir = path.resolve(args.outputDir || path.join(pack.outputDir, '98-return-file-templates'))

  await resetDirectory(outputDir)
  await fs.mkdir(outputDir, { recursive: true })

  const rows: TemplateIndexRow[] = []
  for (const seed of seeds) {
    const platformDir = path.join(outputDir, seed.platform)
    await fs.mkdir(platformDir, { recursive: true })
    const filePath = path.join(platformDir, path.basename(seed.recommendedOutputFileName))
    await fs.writeFile(filePath, renderSeedTemplateCsv(seed), 'utf-8')
    rows.push({
      ...seed,
      templatePath: filePath,
      relativeTemplatePath: path.relative(outputDir, filePath).replace(/\\/g, '/'),
    })
  }

  const summary: TemplateExportSummary = {
    generatedAt: new Date().toISOString(),
    dispatchDir: pack.outputDir,
    outputDir,
    reportOutput: path.resolve(args.reportOutput),
    csvOutput: path.resolve(args.csvOutput),
    jsonOutput: path.resolve(args.jsonOutput),
    seeds: rows.length,
    targetCommentRows: rows.reduce((sum, row) => sum + numberValue(row.targetCommentRows), 0),
    targetReplyRows: rows.reduce((sum, row) => sum + numberValue(row.targetReplyRows), 0),
    platforms: summarizePlatforms(rows),
    rows,
  }

  await writeText(args.reportOutput, renderMarkdown(summary))
  await writeText(args.csvOutput, renderIndexCsv(summary.rows))
  await writeText(args.jsonOutput, `${JSON.stringify(summary, null, 2)}\n`)
  await writeText(path.join(outputDir, 'README.md'), renderTemplateReadme(summary))
  await writeText(path.join(outputDir, '00-template-index.csv'), renderIndexCsv(summary.rows))
  await writeText(path.join(outputDir, '00-template-index.json'), `${JSON.stringify(summary, null, 2)}\n`)

  return summary
}

function renderSeedTemplateCsv(seed: SeedRow): string {
  const headers = getMarketDemandCollectorFieldMapping().templateHeaders
  const baseRow = {
    platform: seed.platform,
    sourceName: seed.taskName,
    rankingSource: seed.rankingSource,
    rank: seed.rank,
    heatScore: seed.heatScore,
    publishedAt: '',
    articleTitle: seed.taskName,
    articleUrl: seed.seedUrl,
    author: '',
    content: '',
    replyTo: '',
  }
  const rows = [
    baseRow,
    {
      ...baseRow,
      replyTo: '',
    },
  ]
  return `\uFEFF${[
    headers.join(','),
    ...rows.map((row) => headers.map((header) => csvCell(row[header as keyof typeof row])).join(',')),
  ].join('\n')}\n`
}

function renderMarkdown(summary: TemplateExportSummary): string {
  return [
    '# Market Demand Return File Templates',
    '',
    `Generated: ${summary.generatedAt}`,
    `Dispatch pack: ${summary.dispatchDir}`,
    `Template folder: ${summary.outputDir}`,
    '',
    '## Summary',
    '',
    `- seeds: ${summary.seeds}`,
    `- target comments: ${summary.targetCommentRows}`,
    `- target replies: ${summary.targetReplyRows}`,
    '',
    '## Platforms',
    '',
    '| platform | seeds | target comments | target replies |',
    '| --- | ---: | ---: | ---: |',
    ...summary.platforms.map(
      (platform) =>
        `| ${platform.platform} | ${platform.seeds} | ${platform.targetCommentRows} | ${platform.targetReplyRows} |`,
    ),
    '',
    '## Files',
    '',
    '| platform | seed | rank | title | template | target comments/replies | drop path |',
    '| --- | --- | --- | --- | --- | ---: | --- |',
    ...summary.rows.map(
      (row) =>
        `| ${row.platform} | ${row.seedId} | ${escapeCell(row.rank)} | ${escapeCell(row.taskName)} | ${escapeCell(row.relativeTemplatePath)} | ${row.targetCommentRows}/${row.targetReplyRows} | ${escapeCell(row.dropFilePath)} |`,
    ),
    '',
    '## Rules',
    '',
    '1. These files are blank return templates, not evidence. Do not upload them unchanged.',
    '2. Fill only real authorized comments and replies visible through the normal platform flow.',
    '3. Keep articleUrl traceable and content non-empty. Use replyTo only for replies.',
    '4. Put filled files into data\\market-demand\\collector-return-inbox, then run tools\\market-demand-after-export.cmd.',
    '',
  ].join('\n')
}

function renderTemplateReadme(summary: TemplateExportSummary): string {
  return [
    '# Return File Templates',
    '',
    `Generated: ${summary.generatedAt}`,
    '',
    'This folder contains one CSV template per current dispatch seed.',
    '',
    'Use:',
    '',
    '1. Open the CSV whose filename matches the seed output filename.',
    '2. Keep platform/sourceName/rankingSource/rank/heatScore/articleTitle/articleUrl unless the source page gives a more exact original URL.',
    '3. Fill publishedAt, author, content, and replyTo from real authorized platform comments/replies.',
    '4. Delete unused blank rows or add more real rows.',
    '5. Copy filled files to data\\market-demand\\collector-return-inbox.',
    '6. Run tools\\market-demand-after-export.cmd first; only run --commit after the dry-run accepts the files.',
    '',
    'Do not upload unchanged templates. Empty content rows are rejected by the evidence gate.',
    '',
  ].join('\n')
}

function renderIndexCsv(rows: TemplateIndexRow[]): string {
  const headers = [
    'platform',
    'seedId',
    'taskName',
    'rankingSource',
    'rank',
    'heatScore',
    'seedUrl',
    'recommendedOutputFileName',
    'templatePath',
    'dropFilePath',
    'targetCommentRows',
    'targetReplyRows',
  ]
  return `\uFEFF${[
    headers.join(','),
    ...rows.map((row) => headers.map((header) => csvCell(row[header as keyof TemplateIndexRow])).join(',')),
  ].join('\n')}\n`
}

function summarizePlatforms(rows: TemplateIndexRow[]): TemplateExportSummary['platforms'] {
  const platforms = [...new Set(rows.map((row) => row.platform))].sort()
  return platforms.map((platform) => {
    const platformRows = rows.filter((row) => row.platform === platform)
    return {
      platform,
      seeds: platformRows.length,
      targetCommentRows: platformRows.reduce((sum, row) => sum + numberValue(row.targetCommentRows), 0),
      targetReplyRows: platformRows.reduce((sum, row) => sum + numberValue(row.targetReplyRows), 0),
    }
  })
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
  const reportDir = path.join(config.dataDir, 'market-demand', 'reports')
  return {
    outputDir: stringFlag(flags, 'output-dir') || stringFlag(flags, 'outputDir') || undefined,
    reportOutput:
      stringFlag(flags, 'report-output') ||
      stringFlag(flags, 'markdown-output') ||
      path.join(reportDir, `market-demand-return-file-templates-${DATE}.md`),
    csvOutput:
      stringFlag(flags, 'csv-output') ||
      stringFlag(flags, 'csvOutput') ||
      path.join(reportDir, `market-demand-return-file-templates-${DATE}.csv`),
    jsonOutput:
      stringFlag(flags, 'json-output') ||
      stringFlag(flags, 'jsonOutput') ||
      path.join(reportDir, `market-demand-return-file-templates-${DATE}.json`),
  }
}

function stringFlag(flags: Map<string, string | boolean>, key: string): string {
  const value = flags.get(key)
  return typeof value === 'string' ? value.trim() : ''
}

function numberValue(value: unknown): number {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : 0
}

function csvCell(value: unknown): string {
  const text = String(value ?? '')
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

function escapeCell(value: unknown): string {
  return String(value ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ')
}

async function writeText(filePath: string, text: string) {
  const absolute = path.resolve(filePath)
  await fs.mkdir(path.dirname(absolute), { recursive: true })
  await fs.writeFile(absolute, text, 'utf-8')
}

async function resetDirectory(directory: string) {
  try {
    await fs.rm(directory, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
  } catch (error) {
    const code = error instanceof Error && 'code' in error ? String((error as NodeJS.ErrnoException).code) : ''
    if (code !== 'ENOTEMPTY' && code !== 'EBUSY' && code !== 'EPERM') throw error
  }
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

void main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
