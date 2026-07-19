import fs from 'node:fs/promises'
import path from 'node:path'
import { config } from '../src/config.js'

type Args = {
  date: string
  reportsDir: string
  output: string
  jsonOutput: string
}

type JsonAuditItem = {
  file: string
  path: string
  size: number
  modifiedAt: string
  status: 'valid' | 'invalid' | 'unreadable'
  asciiSafe: boolean
  error: string
}

type JsonAudit = {
  generatedAt: string
  reportsDir: string
  summary: {
    total: number
    valid: number
    invalid: number
    unreadable: number
    asciiSafe: number
    requiresUtf8Encoding: number
    totalBytes: number
  }
  invalidItems: JsonAuditItem[]
  unreadableItems: JsonAuditItem[]
  requiresUtf8EncodingItems: JsonAuditItem[]
  largestItems: JsonAuditItem[]
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const audit = await buildAudit(args.reportsDir, args.jsonOutput)

  await writeFile(args.jsonOutput, `${toAsciiJson(audit)}\n`)
  await writeFile(args.output, renderMarkdown(audit))

  console.log(
    toAsciiJson(
      {
        output: path.resolve(args.output),
        jsonOutput: path.resolve(args.jsonOutput),
        total: audit.summary.total,
        valid: audit.summary.valid,
        invalid: audit.summary.invalid,
        unreadable: audit.summary.unreadable,
        asciiSafe: audit.summary.asciiSafe,
        requiresUtf8Encoding: audit.summary.requiresUtf8Encoding,
      },
      2,
    ),
  )

  if (audit.summary.invalid > 0 || audit.summary.unreadable > 0) {
    process.exitCode = 2
  }
}

async function buildAudit(reportsDir: string, currentJsonOutput: string): Promise<JsonAudit> {
  const resolvedReportsDir = path.resolve(reportsDir)
  const currentOutputPath = path.resolve(currentJsonOutput).toLowerCase()
  const files = (await safeReadDir(resolvedReportsDir))
    .filter((entry) => entry.isFile() && entry.name.toLowerCase().endsWith('.json'))
    .map((entry) => path.join(resolvedReportsDir, entry.name))
    .filter((filePath) => path.resolve(filePath).toLowerCase() !== currentOutputPath)
    .sort((left, right) => left.localeCompare(right))

  const items = await Promise.all(files.map((filePath) => auditJsonFile(filePath)))
  const invalidItems = items.filter((item) => item.status === 'invalid')
  const unreadableItems = items.filter((item) => item.status === 'unreadable')
  const valid = items.filter((item) => item.status === 'valid')
  const asciiSafe = items.filter((item) => item.asciiSafe)
  const requiresUtf8EncodingItems = items.filter((item) => !item.asciiSafe)
  const totalBytes = items.reduce((sum, item) => sum + item.size, 0)

  return {
    generatedAt: new Date().toISOString(),
    reportsDir: resolvedReportsDir,
    summary: {
      total: items.length,
      valid: valid.length,
      invalid: invalidItems.length,
      unreadable: unreadableItems.length,
      asciiSafe: asciiSafe.length,
      requiresUtf8Encoding: requiresUtf8EncodingItems.length,
      totalBytes,
    },
    invalidItems,
    unreadableItems,
    requiresUtf8EncodingItems,
    largestItems: [...items].sort((left, right) => right.size - left.size).slice(0, 12),
  }
}

async function auditJsonFile(filePath: string): Promise<JsonAuditItem> {
  let size = 0
  let modifiedAt = ''
  try {
    const stat = await fs.stat(filePath)
    size = stat.size
    modifiedAt = stat.mtime.toISOString()
    const raw = await fs.readFile(filePath, 'utf-8')
    JSON.parse(raw)
    const asciiSafe = !/[^\x00-\x7F]/.test(raw)
    return {
      file: path.basename(filePath),
      path: filePath,
      size,
      modifiedAt,
      status: 'valid',
      asciiSafe,
      error: '',
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    return {
      file: path.basename(filePath),
      path: filePath,
      size,
      modifiedAt,
      status: message.includes('JSON') || message.includes('position') ? 'invalid' : 'unreadable',
      asciiSafe: false,
      error: message,
    }
  }
}

function renderMarkdown(audit: JsonAudit): string {
  const lines: string[] = [
    '# Market Demand Report JSON Audit',
    '',
    `- Generated: ${audit.generatedAt}`,
    `- Reports dir: ${audit.reportsDir}`,
    `- Total JSON files: ${audit.summary.total}`,
    `- Valid: ${audit.summary.valid}`,
    `- Invalid: ${audit.summary.invalid}`,
    `- Unreadable: ${audit.summary.unreadable}`,
    `- ASCII-safe: ${audit.summary.asciiSafe}`,
    `- Requires explicit UTF-8 read: ${audit.summary.requiresUtf8Encoding}`,
    `- Total size: ${sizeLabel(audit.summary.totalBytes)}`,
    '',
    '## Result',
    '',
    audit.summary.invalid || audit.summary.unreadable
      ? 'Report JSON parseability is not clean. Fix the files below before treating report evidence as machine-readable.'
      : 'All scanned report JSON files are parseable with a UTF-8 reader.',
    '',
  ]

  if (audit.invalidItems.length) {
    lines.push('## Invalid JSON', '', '| File | Size | Error |', '| --- | ---: | --- |')
    lines.push(...audit.invalidItems.map((item) => `| ${escapeCell(item.file)} | ${sizeLabel(item.size)} | ${escapeCell(item.error)} |`))
    lines.push('')
  }

  if (audit.unreadableItems.length) {
    lines.push('## Unreadable Files', '', '| File | Size | Error |', '| --- | ---: | --- |')
    lines.push(...audit.unreadableItems.map((item) => `| ${escapeCell(item.file)} | ${sizeLabel(item.size)} | ${escapeCell(item.error)} |`))
    lines.push('')
  }

  if (audit.requiresUtf8EncodingItems.length) {
    lines.push(
      '## Requires UTF-8 Read',
      '',
      'These files are valid JSON, but contain non-ASCII text. Use `Get-Content -Raw -Encoding UTF8 ... | ConvertFrom-Json` in Windows PowerShell.',
      '',
      '| File | Size | Status |',
      '| --- | ---: | --- |',
    )
    lines.push(
      ...audit.requiresUtf8EncodingItems
        .slice(0, 80)
        .map((item) => `| ${escapeCell(item.file)} | ${sizeLabel(item.size)} | ${item.status} |`),
    )
    if (audit.requiresUtf8EncodingItems.length > 80) {
      lines.push(`| ... | ${audit.requiresUtf8EncodingItems.length - 80} more | valid |`)
    }
    lines.push('')
  }

  lines.push('## Largest JSON Files', '', '| File | Size | Status | ASCII-safe |', '| --- | ---: | --- | --- |')
  lines.push(
    ...audit.largestItems.map(
      (item) => `| ${escapeCell(item.file)} | ${sizeLabel(item.size)} | ${item.status} | ${item.asciiSafe ? 'yes' : 'no'} |`,
    ),
  )
  lines.push('')

  return `${lines.join('\n')}\n`
}

async function safeReadDir(dir: string) {
  try {
    return await fs.readdir(dir, { withFileTypes: true })
  } catch {
    return []
  }
}

async function writeFile(filePath: string, content: string) {
  const output = path.resolve(filePath)
  await fs.mkdir(path.dirname(output), { recursive: true })
  await fs.writeFile(output, content, 'utf-8')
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
  const reportsDir =
    stringFlag(flags, 'reports-dir') || stringFlag(flags, 'reportsDir') || path.join(config.dataDir, 'market-demand', 'reports')
  const output = stringFlag(flags, 'output') || path.join(reportsDir, `market-demand-report-json-audit-${date}.md`)
  const jsonOutput =
    stringFlag(flags, 'json-output') || stringFlag(flags, 'jsonOutput') || path.join(reportsDir, `market-demand-report-json-audit-${date}.json`)

  return {
    date,
    reportsDir,
    output,
    jsonOutput,
  }
}

function stringFlag(flags: Map<string, string | boolean>, key: string): string {
  const value = flags.get(key)
  return typeof value === 'string' ? value.trim() : ''
}

function escapeCell(value: string): string {
  return value.replaceAll('|', '\\|').replace(/\r?\n/g, ' ')
}

function sizeLabel(bytes: number): string {
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024 / 1024).toFixed(2)} GB`
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${bytes} B`
}

function toAsciiJson(value: unknown, space = 2): string {
  return JSON.stringify(value, null, space).replace(/[^\x00-\x7F]/g, (character) => {
    return `\\u${character.charCodeAt(0).toString(16).padStart(4, '0')}`
  })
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
