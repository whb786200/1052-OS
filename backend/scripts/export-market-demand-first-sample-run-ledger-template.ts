import fs from 'node:fs/promises'
import path from 'node:path'
import { config } from '../src/config.js'

type Args = {
  date: string
  input: string
  output: string
  csvOutput: string
}

type FirstSampleWorkbench = {
  generatedAt: string
  objective: '客户需求报告'
  runnerDir: string
  rows: Array<{
    platform: string
    platformLabel: string
    seedId: string
    mode: string
    taskName: string
    rankingSource: string
    rank: string
    heatScore: string
    seedUrl: string
    commandPath: string
    saveDataPath: string
    expectedOutputFileName: string
    dropFilePath: string
    targetCommentRows: number
    targetReplyRows: number
    auditStatus: string
    normalizedRows: number
    replyRows: number
    warnings: string[]
  }>
}

type TemplateRow = {
  seedId: string
  platform: string
  platformLabel: string
  taskName: string
  seedUrl: string
  status: string
  currentPage: string
  resumeFromPage: string
  currentCommentRows: string
  currentReplyRows: string
  targetCommentRows: number
  targetReplyRows: number
  lastCursor: string
  lastCommentAt: string
  outputFilePath: string
  recommendedOutputFileName: string
  dropFilePath: string
  saveDataPath: string
  commandPath: string
  operator: string
  notes: string
}

async function main() {
  const args = await parseArgs(process.argv.slice(2))
  const workbench = JSON.parse(await fs.readFile(args.input, 'utf-8')) as FirstSampleWorkbench
  const rows = workbench.rows.map(toTemplateRow)
  await writeFile(args.csvOutput, renderCsv(rows))
  await writeFile(args.output, renderMarkdown(workbench, rows, args.csvOutput))
  console.log(
    JSON.stringify(
      {
        output: path.resolve(args.output),
        csvOutput: path.resolve(args.csvOutput),
        source: path.resolve(args.input),
        rows: rows.length,
        platforms: [...new Set(rows.map((row) => row.platform))],
      },
      null,
      2,
    ),
  )
}

function toTemplateRow(row: FirstSampleWorkbench['rows'][number]): TemplateRow {
  return {
    seedId: row.seedId,
    platform: row.platform,
    platformLabel: row.platformLabel,
    taskName: row.taskName,
    seedUrl: row.seedUrl,
    status: row.auditStatus === 'ready' ? 'completed' : row.auditStatus === 'needs-review' ? 'partial' : 'queued',
    currentPage: '',
    resumeFromPage: '',
    currentCommentRows: row.normalizedRows ? String(row.normalizedRows) : '',
    currentReplyRows: row.replyRows ? String(row.replyRows) : '',
    targetCommentRows: row.targetCommentRows,
    targetReplyRows: row.targetReplyRows,
    lastCursor: '',
    lastCommentAt: '',
    outputFilePath: '',
    recommendedOutputFileName: row.expectedOutputFileName,
    dropFilePath: row.dropFilePath,
    saveDataPath: row.saveDataPath,
    commandPath: row.commandPath,
    operator: '',
    notes: row.warnings.length ? row.warnings.join('; ') : '',
  }
}

function renderMarkdown(workbench: FirstSampleWorkbench, rows: TemplateRow[], csvOutput: string): string {
  return [
    '# 首轮样本采集进度台账模板',
    '',
    `生成时间：${new Date().toISOString()}`,
    `目标：${workbench.objective}`,
    `来源工作台：${workbench.generatedAt}`,
    `Runner：${workbench.runnerDir}`,
    `CSV 模板：${path.resolve(csvOutput)}`,
    '',
    '## 用法',
    '',
    '1. 打开 `tools\\market-demand-operator-console.cmd`，选择 `2` 运行首轮授权样本。',
    '2. 每个平台跑完后，在 CSV 中回填 status、currentPage、resumeFromPage、currentCommentRows、currentReplyRows、lastCursor、lastCommentAt、outputFilePath、operator、notes。',
    '3. 允许的 status：queued、running、stalled、partial、completed、failed。',
    '4. 卡住时填 stalled 或 partial，并记录 resumeFromPage 或 lastCursor；下次只恢复该 seed。',
    '5. 导入台账：',
    '',
    '```bat',
    `cd /d D:\\1052-OS\\backend`,
    `npx tsx scripts\\import-market-demand-collector-run-ledger.ts --input "${path.resolve(csvOutput)}" --output "..\\data\\market-demand\\reports\\market-demand-collector-run-ledger-${localDateStamp()}.md" --csv-output "..\\data\\market-demand\\reports\\market-demand-collector-run-ledger-${localDateStamp()}.csv"`,
    '```',
    '',
    '## 首轮样本',
    '',
    '| 平台 | seed | 默认状态 | 目标评论/回复 | 输出目录 | 命令 |',
    '| --- | --- | --- | ---: | --- | --- |',
    ...rows.map(
      (row) =>
        `| ${row.platformLabel} | ${row.seedId} | ${row.status} | ${row.targetCommentRows}/${row.targetReplyRows} | ${escapeCell(row.saveDataPath)} | ${escapeCell(row.commandPath)} |`,
    ),
    '',
    '## 填写口径',
    '',
    '- completed：已导出可解析评论文件，且 dry-run 审计能识别真实评论/回复。',
    '- partial：有部分评论文件，但回复不足、字段不全、触发限流或需要补采。',
    '- stalled：运行卡住，必须填写 currentPage 或 lastCursor。',
    '- failed：链接不可访问、权限不足、平台阻断或工具运行失败。',
    '- outputFilePath 应填写实际导出的 CSV/JSONL/XLSX 文件；只有目录时先保留 saveDataPath，并在 notes 说明。',
    '',
  ].join('\n')
}

function renderCsv(rows: TemplateRow[]): string {
  const headers: Array<keyof TemplateRow> = [
    'seedId',
    'platform',
    'platformLabel',
    'taskName',
    'seedUrl',
    'status',
    'currentPage',
    'resumeFromPage',
    'currentCommentRows',
    'currentReplyRows',
    'targetCommentRows',
    'targetReplyRows',
    'lastCursor',
    'lastCommentAt',
    'outputFilePath',
    'recommendedOutputFileName',
    'dropFilePath',
    'saveDataPath',
    'commandPath',
    'operator',
    'notes',
  ]
  return `\uFEFF${[headers.join(','), ...rows.map((row) => headers.map((header) => csvCell(row[header])).join(','))].join('\n')}\n`
}

async function parseArgs(argv: string[]): Promise<Args> {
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
  const reportDir = path.join(config.dataDir, 'market-demand', 'reports')
  return {
    date,
    input:
      stringFlag(flags, 'input') ||
      path.join(reportDir, `market-demand-first-sample-workbench-${date}.json`),
    output:
      stringFlag(flags, 'output') ||
      path.join(reportDir, `market-demand-first-sample-run-ledger-template-${date}.md`),
    csvOutput:
      stringFlag(flags, 'csv-output') ||
      stringFlag(flags, 'csvOutput') ||
      path.join(reportDir, `market-demand-first-sample-run-ledger-template-${date}.csv`),
  }
}

async function writeFile(filePath: string, content: string) {
  const absolute = path.resolve(filePath)
  await fs.mkdir(path.dirname(absolute), { recursive: true })
  await fs.writeFile(absolute, content, 'utf-8')
}

function csvCell(value: unknown): string {
  const text = String(value ?? '')
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

function escapeCell(value: string): string {
  return value.replaceAll('|', '\\|').replace(/\r?\n/g, ' ')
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

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
