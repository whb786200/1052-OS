import fs from 'node:fs/promises'
import path from 'node:path'
import {
  getMarketDemandTrafficRadarMatrixFull,
  type MarketDemandTrafficRadarTouchpoint,
  renderMarketDemandTrafficRadarCollectionTemplateCsv,
  renderMarketDemandTrafficRadarMatrixCsv,
  renderMarketDemandTrafficRadarMatrixMarkdown,
} from '../src/modules/market-demand/market-demand.traffic-radar-matrix.js'
import type { MarketPlatform } from '../src/modules/market-demand/market-demand.types.js'

type Args = {
  output: string
  csvOutput: string
  templateOutput: string
  jsonOutput: string
}

const DEFAULT_DATE = localDateStamp()
const DEFAULT_BASE = path.resolve(
  '..',
  'data',
  'market-demand',
  'reports',
  `market-demand-traffic-radar-matrix-${DEFAULT_DATE}`,
)

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const matrix = await getMarketDemandTrafficRadarMatrixFull()

  await writeText(args.output, renderMarketDemandTrafficRadarMatrixMarkdown(matrix))
  await writeText(args.csvOutput, renderMarketDemandTrafficRadarMatrixCsv(matrix.rows))
  await writeText(args.templateOutput, renderMarketDemandTrafficRadarCollectionTemplateCsv(matrix.rows))
  const platformTemplateOutputs = await writePlatformTemplates(args.templateOutput, matrix.rows)
  await writeText(args.jsonOutput, `${JSON.stringify(matrix, null, 2)}\n`)

  console.log(
    JSON.stringify(
      {
        output: path.resolve(args.output),
        csvOutput: path.resolve(args.csvOutput),
        templateOutput: path.resolve(args.templateOutput),
        platformTemplateOutputs,
        jsonOutput: path.resolve(args.jsonOutput),
        status: matrix.status,
        totalSlots: matrix.summary.totalSlots,
        requiredGapSlots: matrix.summary.requiredGapSlots,
        mappedDropboxSlots: matrix.summary.mappedDropboxSlots,
        targetCommentRows: matrix.summary.targetCommentRows,
        targetReplyRows: matrix.summary.targetReplyRows,
        missingRequiredPlatforms: matrix.summary.missingRequiredPlatforms,
      },
      null,
      2,
    ),
  )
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
  return {
    output: stringFlag(flags, 'output') || stringFlag(flags, 'markdown-output') || `${DEFAULT_BASE}.md`,
    csvOutput: stringFlag(flags, 'csv-output') || stringFlag(flags, 'csvOutput') || `${DEFAULT_BASE}.csv`,
    templateOutput:
      stringFlag(flags, 'template-output') ||
      stringFlag(flags, 'templateOutput') ||
      `${DEFAULT_BASE}-collection-template.csv`,
    jsonOutput: stringFlag(flags, 'json-output') || stringFlag(flags, 'jsonOutput') || `${DEFAULT_BASE}.json`,
  }
}

function stringFlag(flags: Map<string, string | boolean>, key: string): string {
  const value = flags.get(key)
  return typeof value === 'string' ? value.trim() : ''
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

async function writeText(filePath: string, text: string) {
  const absolute = path.resolve(filePath)
  await fs.mkdir(path.dirname(absolute), { recursive: true })
  await fs.writeFile(absolute, text, 'utf-8')
}

async function writePlatformTemplates(
  templateOutput: string,
  rows: MarketDemandTrafficRadarTouchpoint[],
): Promise<Array<{ platform: MarketPlatform; output: string; slots: number }>> {
  const platforms: MarketPlatform[] = ['weibo', 'xiaohongshu', 'douyin', 'kuaishou']
  const outputs = []
  for (const platform of platforms) {
    const platformRows = rows.filter((row) => row.platform === platform && row.suggestedDropFilePath)
    if (!platformRows.length) continue
    const output = platformTemplatePath(templateOutput, platform)
    await writeText(output, renderMarketDemandTrafficRadarCollectionTemplateCsv(platformRows))
    outputs.push({ platform, output: path.resolve(output), slots: platformRows.length })
  }
  return outputs
}

function platformTemplatePath(templateOutput: string, platform: MarketPlatform): string {
  const parsed = path.parse(templateOutput)
  return path.join(parsed.dir, `${parsed.name}-${platform}${parsed.ext || '.csv'}`)
}

void main()
  .then(() => {
    process.exit(0)
  })
  .catch((error) => {
    console.error(error)
    process.exit(1)
  })
