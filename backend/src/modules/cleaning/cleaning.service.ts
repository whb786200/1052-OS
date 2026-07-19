import fs from 'node:fs/promises'
import path from 'node:path'
import unzipper from 'unzipper'
import { HttpError } from '../../http-error.js'
import { config } from '../../config.js'
import type {
  CleaningDiagnostics,
  CleaningIssue,
  CleaningOptions,
  CleaningProfile,
  CleaningResult,
  ColumnDiagnostic,
  ColumnType,
  DuplicateGroup,
} from './cleaning.types.js'

type TableData = {
  columns: string[]
  rows: Record<string, string>[]
  sourceRows: number[]
  mergedCellsFilled?: number
}

type ParsedInput =
  | {
      kind: 'table'
      table: TableData
      notes: string[]
    }
  | {
      kind: 'document'
      text: string
      notes: string[]
    }

type TableContext = {
  columns: string[]
  rows: Record<string, string>[]
  sourceRows: number[]
  issues: CleaningIssue[]
  steps: string[]
  changedCells: number
}

const MAX_UPLOAD_BYTES = 20 * 1024 * 1024
const PREVIEW_ROWS = 30
const JOB_ROOT = path.join(config.dataDir, 'cleaning-tool', 'jobs')
const TEXT_EXTENSIONS = new Set(['.txt', '.md', '.markdown', '.log'])
const TABLE_EXTENSIONS = new Set(['.csv', '.tsv', '.json', '.xlsx'])
const DOCUMENT_EXTENSIONS = new Set(['.docx', ...TEXT_EXTENSIONS])
const PROFILE_LABEL: Record<CleaningProfile, string> = {
  general: '通用数据清洗',
  crm: 'CRM 客户清洗',
  finance: '财务报表清洗',
  survey: '问卷调研清洗',
  document: '文档文本清洗',
}

const STATUS_MAP = new Map<string, string>([
  ['未联系', '未联系'],
  ['未沟通', '未联系'],
  ['待联系', '未联系'],
  ['新客户', '未联系'],
  ['跟进', '跟进中'],
  ['跟进中', '跟进中'],
  ['已联系', '跟进中'],
  ['沟通中', '跟进中'],
  ['意向', '跟进中'],
  ['成交', '已成交'],
  ['已成交', '已成交'],
  ['签约', '已成交'],
  ['赢单', '已成交'],
  ['流失', '已流失'],
  ['已流失', '已流失'],
  ['失败', '已流失'],
  ['无效', '已流失'],
])

const COMPANY_SUFFIXES = [
  '有限责任公司',
  '股份有限公司',
  '集团有限公司',
  '有限公司',
  '公司',
  '集团',
]

const PHONE_PREFIX_HINTS: Record<string, string> = {
  '130': '联通号段',
  '131': '联通号段',
  '132': '联通号段',
  '133': '电信号段',
  '134': '移动号段',
  '135': '移动号段',
  '136': '移动号段',
  '137': '移动号段',
  '138': '移动号段',
  '139': '移动号段',
  '145': '联通号段',
  '147': '移动号段',
  '149': '电信号段',
  '150': '移动号段',
  '151': '移动号段',
  '152': '移动号段',
  '153': '电信号段',
  '155': '联通号段',
  '156': '联通号段',
  '157': '移动号段',
  '158': '移动号段',
  '159': '移动号段',
  '166': '联通号段',
  '173': '电信号段',
  '175': '联通号段',
  '176': '联通号段',
  '177': '电信号段',
  '178': '移动号段',
  '180': '电信号段',
  '181': '电信号段',
  '182': '移动号段',
  '183': '移动号段',
  '184': '移动号段',
  '185': '联通号段',
  '186': '联通号段',
  '187': '移动号段',
  '188': '移动号段',
  '189': '电信号段',
  '191': '电信号段',
  '193': '电信号段',
  '195': '移动号段',
  '196': '联通号段',
  '198': '移动号段',
  '199': '电信号段',
}

export function getUploadLimit() {
  return MAX_UPLOAD_BYTES
}

export async function runCleaningJob(
  file: Express.Multer.File | undefined,
  profile: CleaningProfile,
  options: CleaningOptions,
): Promise<CleaningResult> {
  if (!file) throw new HttpError(400, '请先上传需要清洗的文件')
  if (file.size > MAX_UPLOAD_BYTES) throw new HttpError(400, '文件超过 20MB 限制')

  const parsed = await parseInput(file)
  const jobId = createJobId()
  const jobDir = path.join(JOB_ROOT, jobId)
  await fs.mkdir(jobDir, { recursive: true })

  if (parsed.kind === 'document' || profile === 'document') {
    return cleanDocument(jobId, jobDir, file.originalname, parsed)
  }

  const context: TableContext = {
    columns: [...parsed.table.columns],
    rows: parsed.table.rows.map((row) => ({ ...row })),
    sourceRows: [...parsed.table.sourceRows],
    issues: [],
    steps: [...parsed.notes],
    changedCells: 0,
  }

  const originalRows = context.rows.length
  const initialDiagnostics = diagnoseTable(context.columns, context.rows, context.sourceRows, profile)
  context.steps.push(
    `完成诊断：${initialDiagnostics.rowCount} 行，${initialDiagnostics.columnCount} 列，疑似重复 ${initialDiagnostics.duplicateRows} 行。`,
  )

  normalizeWhitespaceForAllText(context)
  switch (profile) {
    case 'crm':
      cleanCrmTable(context)
      break
    case 'finance':
      cleanFinanceTable(context)
      break
    case 'survey':
      cleanSurveyTable(context)
      break
    case 'general':
    default:
      cleanGeneralTable(context, options)
      break
  }

  const duplicateGroups = detectDuplicateGroups(context.columns, context.rows, context.sourceRows, profile)
  if (options.applyDedup && profile === 'crm') {
    mergeDuplicateCustomersByPhone(context)
  } else if (options.applyDedup && profile !== 'survey') {
    removeDuplicateRows(context, duplicateGroups)
  } else if (duplicateGroups.length > 0) {
    context.steps.push('已生成重复项预览，未确认前不会删除重复行。')
  }

  if (profile === 'crm') sortByFirstContactDate(context)
  fillMissingValues(context)
  validateTable(context, profile)

  const diagnostics = diagnoseTable(context.columns, context.rows, context.sourceRows, profile)
  const cleanedCsv = toCsv(context.columns, context.rows)
  const report = buildTableReport({
    fileName: file.originalname,
    profile,
    originalRows,
    context,
    diagnostics,
    initialDiagnostics,
    duplicateGroups,
    applyDedup: options.applyDedup,
  })

  const cleanedName = 'cleaned-data.csv'
  const reportName = 'cleaning-report.txt'
  await fs.writeFile(path.join(jobDir, cleanedName), cleanedCsv, 'utf-8')
  await fs.writeFile(path.join(jobDir, reportName), report, 'utf-8')

  return {
    jobId,
    profile,
    kind: 'table',
    fileName: file.originalname,
    diagnostics,
    summary: {
      originalRows,
      cleanedRows: context.rows.length,
      removedRows: originalRows - context.rows.length,
      changedCells: context.changedCells,
      issueCount: context.issues.length,
    },
    duplicateGroups,
    issues: context.issues.slice(0, 500),
    previewRows: context.rows.slice(0, PREVIEW_ROWS),
    steps: context.steps,
    artifacts: [
      { label: '清洗后数据 CSV', fileName: cleanedName, url: fileUrl(jobId, cleanedName) },
      { label: '清洗报告 TXT', fileName: reportName, url: fileUrl(jobId, reportName) },
    ],
  }
}

async function parseInput(file: Express.Multer.File): Promise<ParsedInput> {
  const ext = path.extname(file.originalname).toLowerCase()
  if (!TABLE_EXTENSIONS.has(ext) && !DOCUMENT_EXTENSIONS.has(ext)) {
    throw new HttpError(400, '暂支持 CSV、TSV、JSON、XLSX、TXT、MD、DOCX 文件')
  }

  if (ext === '.csv') return { kind: 'table', table: parseDelimited(file.buffer, ','), notes: ['已读取 CSV 表格。'] }
  if (ext === '.tsv') return { kind: 'table', table: parseDelimited(file.buffer, '\t'), notes: ['已读取 TSV 表格。'] }
  if (ext === '.json') return { kind: 'table', table: parseJsonTable(file.buffer), notes: ['已读取 JSON 表格。'] }
  if (ext === '.xlsx') return parseXlsx(file.buffer)
  if (ext === '.docx') return { kind: 'document', text: await readDocxText(file.buffer), notes: ['已读取 DOCX 文档正文。'] }

  return {
    kind: 'document',
    text: decodeText(file.buffer),
    notes: ['已读取文本文件。'],
  }
}

function parseDelimited(buffer: Buffer, delimiter: string): TableData {
  const text = decodeText(buffer)
  const lines = parseCsvRows(text, delimiter).filter((row) => row.some((cell) => cell.trim() !== ''))
  if (lines.length === 0) throw new HttpError(400, '文件中没有可读取的数据行')
  const columns = makeUniqueColumns(lines[0].map((cell, index) => cell.trim() || `列${index + 1}`))
  const rows = lines.slice(1).map((line) => rowFromValues(columns, line))
  return { columns, rows, sourceRows: rows.map((_, index) => index + 2) }
}

function parseJsonTable(buffer: Buffer): TableData {
  const parsed = JSON.parse(decodeText(buffer)) as unknown
  const items = Array.isArray(parsed) ? parsed : [parsed]
  const objects: Record<string, unknown>[] = items.map((item) =>
    item && typeof item === 'object' && !Array.isArray(item)
      ? (item as Record<string, unknown>)
      : { value: item },
  )
  const columns = makeUniqueColumns([...new Set(objects.flatMap((item) => Object.keys(item)))])
  const rows = objects.map((item) => {
    const row: Record<string, string> = {}
    for (const column of columns) row[column] = stringifyCell(item[column])
    return row
  })
  return { columns, rows, sourceRows: rows.map((_, index) => index + 1) }
}

async function parseXlsx(buffer: Buffer): Promise<ParsedInput> {
  const directory = await unzipper.Open.buffer(buffer)
  const readEntry = async (entryPath: string) => {
    const entry = directory.files.find((item) => item.path === entryPath)
    return entry ? (await entry.buffer()).toString('utf8') : ''
  }
  const sharedStrings = parseSharedStrings(await readEntry('xl/sharedStrings.xml'))
  const sheetPath = (await findFirstWorksheetPath(readEntry)) ?? 'xl/worksheets/sheet1.xml'
  const sheetXml = await readEntry(sheetPath)
  if (!sheetXml) throw new HttpError(400, 'XLSX 中没有可读取的工作表')
  const grid = parseWorksheetGrid(sheetXml, sharedStrings)
  const mergedCellsFilled = fillMergedRanges(grid, sheetXml)
  const nonEmptyRows = [...grid.entries()]
    .map(([rowNumber, values]) => ({ rowNumber, values }))
    .filter(({ values }) => values.some((value) => value.trim() !== ''))
    .sort((a, b) => a.rowNumber - b.rowNumber)
  if (nonEmptyRows.length === 0) throw new HttpError(400, 'XLSX 工作表为空')

  const header = nonEmptyRows[0]
  const columns = makeUniqueColumns(header.values.map((cell, index) => cell.trim() || `列${index + 1}`))
  const rows = nonEmptyRows.slice(1).map(({ values }) => rowFromValues(columns, values))
  return {
    kind: 'table',
    table: {
      columns,
      rows,
      sourceRows: nonEmptyRows.slice(1).map((item) => item.rowNumber),
      mergedCellsFilled,
    },
    notes: [`已读取 XLSX 首个工作表。${mergedCellsFilled ? `已用左上角值填充 ${mergedCellsFilled} 个合并单元格。` : ''}`],
  }
}

async function findFirstWorksheetPath(readEntry: (entryPath: string) => Promise<string>) {
  const workbookXml = await readEntry('xl/workbook.xml')
  const relsXml = await readEntry('xl/_rels/workbook.xml.rels')
  const sheetMatch = workbookXml.match(/<sheet\b[^>]*r:id="([^"]+)"/)
  if (!sheetMatch) return null
  const relRegex = /<Relationship\b[^>]*Id="([^"]+)"[^>]*Target="([^"]+)"/g
  let match: RegExpExecArray | null
  while ((match = relRegex.exec(relsXml))) {
    if (match[1] === sheetMatch[1]) {
      const target = match[2].replace(/^\/+/, '')
      return target.startsWith('xl/') ? target : `xl/${target}`
    }
  }
  return null
}

function parseSharedStrings(xml: string) {
  const strings: string[] = []
  const siRegex = /<si\b[\s\S]*?<\/si>/g
  const tRegex = /<t\b[^>]*>([\s\S]*?)<\/t>/g
  let siMatch: RegExpExecArray | null
  while ((siMatch = siRegex.exec(xml))) {
    const parts: string[] = []
    let tMatch: RegExpExecArray | null
    while ((tMatch = tRegex.exec(siMatch[0]))) parts.push(decodeXml(tMatch[1]))
    strings.push(parts.join(''))
  }
  return strings
}

function parseWorksheetGrid(xml: string, sharedStrings: string[]) {
  const grid = new Map<number, string[]>()
  const rowRegex = /<row\b[^>]*r="(\d+)"[^>]*>([\s\S]*?)<\/row>/g
  let rowMatch: RegExpExecArray | null
  while ((rowMatch = rowRegex.exec(xml))) {
    const rowNumber = Number(rowMatch[1])
    const values: string[] = []
    const cellRegex = /<c\b([^>]*)>([\s\S]*?)<\/c>/g
    let cellMatch: RegExpExecArray | null
    while ((cellMatch = cellRegex.exec(rowMatch[2]))) {
      const attrs = cellMatch[1]
      const body = cellMatch[2]
      const ref = attrs.match(/\br="([A-Z]+\d+)"/)?.[1]
      const colIndex = ref ? columnNameToIndex(ref.replace(/\d+/g, '')) : values.length
      values[colIndex] = readCellValue(attrs, body, sharedStrings)
    }
    grid.set(rowNumber, values.map((value) => value ?? ''))
  }
  return grid
}

function readCellValue(attrs: string, body: string, sharedStrings: string[]) {
  const type = attrs.match(/\bt="([^"]+)"/)?.[1]
  if (type === 'inlineStr') {
    return [...body.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((match) => decodeXml(match[1])).join('')
  }
  const value = body.match(/<v>([\s\S]*?)<\/v>/)?.[1] ?? ''
  if (type === 's') return sharedStrings[Number(value)] ?? ''
  return decodeXml(value)
}

function fillMergedRanges(grid: Map<number, string[]>, xml: string) {
  let filled = 0
  const mergeRegex = /<mergeCell\b[^>]*ref="([A-Z]+\d+):([A-Z]+\d+)"/g
  let match: RegExpExecArray | null
  while ((match = mergeRegex.exec(xml))) {
    const start = parseCellRef(match[1])
    const end = parseCellRef(match[2])
    const value = grid.get(start.row)?.[start.col] ?? ''
    if (!value) continue
    for (let row = start.row; row <= end.row; row += 1) {
      const values = grid.get(row) ?? []
      for (let col = start.col; col <= end.col; col += 1) {
        if (!values[col]) {
          values[col] = value
          filled += 1
        }
      }
      grid.set(row, values)
    }
  }
  return filled
}

async function readDocxText(buffer: Buffer) {
  const directory = await unzipper.Open.buffer(buffer)
  const entry = directory.files.find((item) => item.path === 'word/document.xml')
  if (!entry) throw new HttpError(400, 'DOCX 中没有可读取的正文')
  const xml = (await entry.buffer()).toString('utf8')
  return [...xml.matchAll(/<w:p\b[\s\S]*?<\/w:p>/g)]
    .map((paragraph) =>
      [...paragraph[0].matchAll(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g)]
        .map((match) => decodeXml(match[1]))
        .join(''),
    )
    .join('\n')
}

function cleanGeneralTable(context: TableContext, options: CleaningOptions) {
  context.steps.push('执行通用清洗：日期、金额、客户名称、手机号、身份证号、地区和空值规则。')
  normalizeNamedTextColumn(context, ['客户名称', '客户名', '姓名', '联系人'], cleanName)
  normalizePhoneColumn(context)
  normalizeDateColumns(context, ['日期', '销售日期', '下单日期', '成交日期'])
  normalizeAmountColumns(context, ['金额', '销售额', '成交金额', '订单金额'])
  normalizeIdColumn(context)
  fillRegionFromPhone(context)
  if (!options.applyDedup) context.steps.push('重复项处于预览状态，等待用户确认后再去重。')
}

function cleanCrmTable(context: TableContext) {
  context.steps.push('执行 CRM 清洗：手机号、邮箱、公司名比对、跟进状态、重复客户合并和首次接触日期排序。')
  normalizePhoneColumn(context)
  normalizeEmailColumn(context)
  normalizeFollowStatus(context)
  normalizeDateColumns(context, ['首次接触日期', '接触日期', '创建日期', '日期'])
  addCompanyCompareColumn(context)
}

function cleanFinanceTable(context: TableContext) {
  context.steps.push('执行财务清洗：金额、日期、科目编码、借贷方向和借贷金额交叉校验。')
  normalizeDateColumns(context, ['日期', '记账日期', '凭证日期', '业务日期'])
  normalizeAmountColumns(context, ['金额', '借方金额', '贷方金额', '发生额', '余额'])
  normalizeAccountCode(context)
  normalizeDebitCredit(context)
  crossValidateDebitCredit(context)
}

function cleanSurveyTable(context: TableContext) {
  const original = context.rows.length
  normalizeSurveyFields(context)
  const invalid = findInvalidSurveyRows(context)
  const invalidSet = new Set(invalid)
  for (const index of invalid) addIssue(context, index, undefined, '无效答卷')
  context.rows = context.rows.filter((_, index) => !invalidSet.has(index))
  context.sourceRows = context.sourceRows.filter((_, index) => !invalidSet.has(index))
  mergeMultiSelectColumns(context)
  context.steps.push(`执行问卷清洗：删除无效答卷 ${original - context.rows.length} 行，合并多选题并归一评分、开放题和年龄段。`)
}

function normalizeWhitespaceForAllText(context: TableContext) {
  for (let rowIndex = 0; rowIndex < context.rows.length; rowIndex += 1) {
    for (const column of context.columns) {
      const current = context.rows[rowIndex][column]
      const next = normalizeSpaces(toHalfWidth(current))
      setCell(context, rowIndex, column, next)
    }
  }
}

function normalizeNamedTextColumn(context: TableContext, aliases: string[], cleaner: (value: string) => string) {
  const column = findColumn(context.columns, aliases)
  if (!column) return
  for (let rowIndex = 0; rowIndex < context.rows.length; rowIndex += 1) {
    setCell(context, rowIndex, column, cleaner(context.rows[rowIndex][column] ?? ''))
  }
}

function normalizePhoneColumn(context: TableContext) {
  const column = findColumn(context.columns, ['手机号', '手机', '电话', '联系电话', '客户电话'])
  if (!column) return
  for (let rowIndex = 0; rowIndex < context.rows.length; rowIndex += 1) {
    const normalized = normalizePhone(context.rows[rowIndex][column] ?? '')
    setCell(context, rowIndex, column, normalized)
    if (normalized && !/^1\d{10}$/.test(normalized)) {
      addIssue(context, rowIndex, column, '号码异常')
    }
  }
}

function normalizeEmailColumn(context: TableContext) {
  const column = findColumn(context.columns, ['邮箱', '电子邮箱', 'email', 'mail'])
  if (!column) return
  for (let rowIndex = 0; rowIndex < context.rows.length; rowIndex += 1) {
    const email = (context.rows[rowIndex][column] ?? '').trim().toLowerCase()
    setCell(context, rowIndex, column, email)
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      addIssue(context, rowIndex, column, '邮箱格式异常')
    }
  }
}

function normalizeDateColumns(context: TableContext, aliases: string[]) {
  for (const column of context.columns.filter((item) => includesAny(item, aliases) || /日期|date/i.test(item))) {
    for (let rowIndex = 0; rowIndex < context.rows.length; rowIndex += 1) {
      const value = context.rows[rowIndex][column]
      if (!value) continue
      const normalized = normalizeDate(value)
      if (normalized) setCell(context, rowIndex, column, normalized)
      else addIssue(context, rowIndex, column, '日期格式异常')
    }
  }
}

function normalizeAmountColumns(context: TableContext, aliases: string[]) {
  for (const column of context.columns.filter((item) => includesAny(item, aliases) || /金额|销售额|amount|price|cost|fee/i.test(item))) {
    for (let rowIndex = 0; rowIndex < context.rows.length; rowIndex += 1) {
      const value = context.rows[rowIndex][column]
      if (!value) continue
      const parsed = parseAmount(value)
      if (parsed == null) {
        addIssue(context, rowIndex, column, '金额格式异常')
      } else {
        setCell(context, rowIndex, column, parsed.toFixed(2))
      }
    }
  }
}

function normalizeIdColumn(context: TableContext) {
  const column = findColumn(context.columns, ['身份证号', '身份证', '证件号'])
  if (!column) return
  for (let rowIndex = 0; rowIndex < context.rows.length; rowIndex += 1) {
    const value = (context.rows[rowIndex][column] ?? '').trim().toUpperCase()
    setCell(context, rowIndex, column, value)
    if (value && !/^\d{17}[\dX]$/.test(value)) addIssue(context, rowIndex, column, '身份证号异常')
  }
}

function fillRegionFromPhone(context: TableContext) {
  const regionColumn = findColumn(context.columns, ['地区', '区域', '所在地'])
  const phoneColumn = findColumn(context.columns, ['手机号', '手机', '电话', '联系电话'])
  if (!regionColumn || !phoneColumn) return
  for (let rowIndex = 0; rowIndex < context.rows.length; rowIndex += 1) {
    if ((context.rows[rowIndex][regionColumn] ?? '').trim()) continue
    const prefix = (context.rows[rowIndex][phoneColumn] ?? '').slice(0, 3)
    const hint = PHONE_PREFIX_HINTS[prefix]
    if (hint) setCell(context, rowIndex, regionColumn, hint)
  }
}

function normalizeFollowStatus(context: TableContext) {
  const column = findColumn(context.columns, ['跟进状态', '状态', '客户状态'])
  if (!column) return
  for (let rowIndex = 0; rowIndex < context.rows.length; rowIndex += 1) {
    const raw = (context.rows[rowIndex][column] ?? '').trim()
    if (!raw) continue
    const key = [...STATUS_MAP.keys()].find((item) => raw.includes(item))
    const next = key ? STATUS_MAP.get(key)! : '跟进中'
    setCell(context, rowIndex, column, next)
  }
}

function mergeDuplicateCustomersByPhone(context: TableContext) {
  const phoneColumn = findColumn(context.columns, ['手机号', '手机', '电话', '联系电话'])
  if (!phoneColumn) return
  const seen = new Map<string, number>()
  const remove = new Set<number>()
  for (let rowIndex = 0; rowIndex < context.rows.length; rowIndex += 1) {
    const phone = context.rows[rowIndex][phoneColumn]
    if (!/^1\d{10}$/.test(phone)) continue
    const existing = seen.get(phone)
    if (existing == null) {
      seen.set(phone, rowIndex)
      continue
    }
    for (const column of context.columns) {
      if (!context.rows[existing][column] && context.rows[rowIndex][column]) {
        setCell(context, existing, column, context.rows[rowIndex][column])
      }
    }
    appendRemark(context, existing, `合并自原始第 ${context.sourceRows[rowIndex]} 行`)
    remove.add(rowIndex)
  }
  if (remove.size > 0) {
    context.rows = context.rows.filter((_, index) => !remove.has(index))
    context.sourceRows = context.sourceRows.filter((_, index) => !remove.has(index))
    context.steps.push(`已按手机号合并重复客户 ${remove.size} 行。`)
  }
}

function addCompanyCompareColumn(context: TableContext) {
  const companyColumn = findColumn(context.columns, ['公司名', '公司名称', '企业名称', '单位名称'])
  if (!companyColumn) return
  const compareColumn = ensureColumn(context, '公司名比对名')
  const groups = new Map<string, number[]>()
  for (let rowIndex = 0; rowIndex < context.rows.length; rowIndex += 1) {
    const value = normalizeCompany(context.rows[rowIndex][companyColumn] ?? '')
    setCell(context, rowIndex, compareColumn, value)
    if (!value) continue
    groups.set(value, [...(groups.get(value) ?? []), rowIndex])
  }
  for (const [company, indexes] of groups) {
    if (indexes.length > 1) {
      for (const index of indexes) addIssue(context, index, companyColumn, `公司名疑似重复：${company}`)
    }
  }
}

function normalizeAccountCode(context: TableContext) {
  const column = findColumn(context.columns, ['科目编码', '科目代码', '会计科目编码'])
  if (!column) return
  const values = context.rows.map((row) => onlyDigits(row[column] ?? '')).filter(Boolean)
  const width = Math.max(4, Math.min(12, ...values.map((value) => value.length)))
  for (let rowIndex = 0; rowIndex < context.rows.length; rowIndex += 1) {
    const value = onlyDigits(context.rows[rowIndex][column] ?? '')
    if (value) setCell(context, rowIndex, column, value.padStart(width, '0'))
  }
}

function normalizeDebitCredit(context: TableContext) {
  const column = findColumn(context.columns, ['借贷方向', '方向'])
  if (!column) return
  for (let rowIndex = 0; rowIndex < context.rows.length; rowIndex += 1) {
    const value = context.rows[rowIndex][column] ?? ''
    if (!value) continue
    if (/借|debit|dr/i.test(value)) setCell(context, rowIndex, column, '借')
    else if (/贷|credit|cr/i.test(value)) setCell(context, rowIndex, column, '贷')
    else addIssue(context, rowIndex, column, '借贷方向异常')
  }
}

function crossValidateDebitCredit(context: TableContext) {
  const debitColumn = findColumn(context.columns, ['借方金额', '借方'])
  const creditColumn = findColumn(context.columns, ['贷方金额', '贷方'])
  const directionColumn = findColumn(context.columns, ['借贷方向', '方向'])
  if (!debitColumn && !creditColumn) return
  for (let rowIndex = 0; rowIndex < context.rows.length; rowIndex += 1) {
    const debit = debitColumn ? Number(context.rows[rowIndex][debitColumn] || 0) : 0
    const credit = creditColumn ? Number(context.rows[rowIndex][creditColumn] || 0) : 0
    if ((debit > 0 && credit > 0) || (debit === 0 && credit === 0)) {
      addIssue(context, rowIndex, undefined, '借方金额+贷方金额异常')
    }
    const direction = directionColumn ? context.rows[rowIndex][directionColumn] : ''
    if (direction === '借' && credit > 0) addIssue(context, rowIndex, creditColumn, '借贷方向与金额不一致')
    if (direction === '贷' && debit > 0) addIssue(context, rowIndex, debitColumn, '借贷方向与金额不一致')
  }
}

function normalizeSurveyFields(context: TableContext) {
  for (const column of context.columns) {
    if (/评分|满意度|score|rating/i.test(column)) {
      for (let rowIndex = 0; rowIndex < context.rows.length; rowIndex += 1) {
        const value = context.rows[rowIndex][column]
        if (!value) continue
        const number = Math.round(Number(value))
        if (!Number.isFinite(number) || number < 1 || number > 5) addIssue(context, rowIndex, column, '评分超出范围')
        else setCell(context, rowIndex, column, String(number))
      }
    }
    if (/建议|意见|开放|文本|备注|comment|feedback/i.test(column)) {
      for (let rowIndex = 0; rowIndex < context.rows.length; rowIndex += 1) {
        setCell(context, rowIndex, column, normalizeOpenText(context.rows[rowIndex][column] ?? ''))
      }
    }
    if (/年龄|age/i.test(column)) {
      for (let rowIndex = 0; rowIndex < context.rows.length; rowIndex += 1) {
        setCell(context, rowIndex, column, normalizeAgeRange(context.rows[rowIndex][column] ?? ''))
      }
    }
  }
}

function findInvalidSurveyRows(context: TableContext) {
  const timeColumn = findColumn(context.columns, ['答题时间', '作答时长', '用时', '耗时'])
  const invalid = new Set<number>()
  if (timeColumn) {
    for (let rowIndex = 0; rowIndex < context.rows.length; rowIndex += 1) {
      const seconds = parseDurationSeconds(context.rows[rowIndex][timeColumn] ?? '')
      if (seconds != null && seconds < 10) invalid.add(rowIndex)
    }
  }

  for (let rowIndex = 0; rowIndex < context.rows.length; rowIndex += 1) {
    const optionValues = context.columns
      .filter((column) => /评分|满意度|题|q\d+|question/i.test(column))
      .map((column) => context.rows[rowIndex][column])
      .filter(Boolean)
    if (optionValues.length >= 5 && new Set(optionValues).size === 1) invalid.add(rowIndex)
  }
  return [...invalid].sort((a, b) => a - b)
}

function mergeMultiSelectColumns(context: TableContext) {
  const groups = new Map<string, string[]>()
  for (const column of context.columns) {
    const match = column.match(/^(.+?)(?:[_-]?(?:选项|choice|option)?\s*\d+|[（(].+[）)])$/i)
    if (!match) continue
    const key = match[1].trim()
    if (key.length < 2) continue
    groups.set(key, [...(groups.get(key) ?? []), column])
  }
  for (const [key, columns] of groups) {
    if (columns.length < 2) continue
    const mergedColumn = ensureColumn(context, key)
    for (let rowIndex = 0; rowIndex < context.rows.length; rowIndex += 1) {
      const selected = columns
        .map((column) => context.rows[rowIndex][column])
        .filter((value) => value && !/^(0|否|false|no)$/i.test(value))
      setCell(context, rowIndex, mergedColumn, [...new Set(selected)].join(','))
    }
  }
}

function detectDuplicateGroups(
  columns: string[],
  rows: Record<string, string>[],
  sourceRows: number[],
  profile: CleaningProfile,
): DuplicateGroup[] {
  const keyColumns =
    profile === 'crm'
      ? [findColumn(columns, ['手机号', '手机', '电话', '联系电话'])].filter(Boolean)
      : [
          findColumn(columns, ['客户名称', '客户名', '姓名', '联系人']),
          findColumn(columns, ['手机号', '手机', '电话', '联系电话']),
        ].filter(Boolean)
  if (keyColumns.length === 0) return []
  const groups = new Map<string, number[]>()
  rows.forEach((row, index) => {
    const key = keyColumns.map((column) => row[column!] ?? '').join('|').trim()
    if (!key || key.replace(/\|/g, '') === '') return
    groups.set(key, [...(groups.get(key) ?? []), index])
  })
  return [...groups.entries()]
    .filter(([, indexes]) => indexes.length > 1)
    .map(([key, indexes]) => ({
      key,
      rows: indexes.map((index) => sourceRows[index]),
      deleteRows: indexes.slice(1).map((index) => sourceRows[index]),
    }))
}

function removeDuplicateRows(context: TableContext, duplicateGroups: DuplicateGroup[]) {
  const deleteRows = new Set(duplicateGroups.flatMap((group) => group.deleteRows))
  if (deleteRows.size === 0) return
  context.rows = context.rows.filter((_, index) => !deleteRows.has(context.sourceRows[index]))
  context.sourceRows = context.sourceRows.filter((rowNumber) => !deleteRows.has(rowNumber))
  context.steps.push(`已确认并删除重复行 ${deleteRows.size} 行。`)
}

function fillMissingValues(context: TableContext) {
  const diagnostics = diagnoseTable(context.columns, context.rows, context.sourceRows, 'general')
  for (const column of context.columns) {
    const diagnostic = diagnostics.columns.find((item) => item.name === column)
    if (!diagnostic || diagnostic.missingCount === 0) continue
    if (diagnostic.type === 'number') {
      const values = context.rows.map((row) => Number(row[column])).filter((value) => Number.isFinite(value))
      const mean = values.reduce((sum, value) => sum + value, 0) / Math.max(values.length, 1)
      for (let rowIndex = 0; rowIndex < context.rows.length; rowIndex += 1) {
        if (!context.rows[rowIndex][column]) setCell(context, rowIndex, column, mean.toFixed(2))
      }
    } else {
      for (let rowIndex = 0; rowIndex < context.rows.length; rowIndex += 1) {
        if (!context.rows[rowIndex][column]) setCell(context, rowIndex, column, '未知')
      }
    }
  }
}

function validateTable(context: TableContext, profile: CleaningProfile) {
  const today = new Date()
  const amountColumns = context.columns.filter((column) => /金额|销售额|amount|借方|贷方|发生额/i.test(column))
  const dateColumns = context.columns.filter((column) => /日期|date/i.test(column))
  for (const column of amountColumns) {
    const values = context.rows.map((row) => Number(row[column])).filter((value) => Number.isFinite(value))
    const sorted = [...values].sort((a, b) => a - b)
    const p95 = sorted[Math.floor(sorted.length * 0.95)] ?? 0
    for (let rowIndex = 0; rowIndex < context.rows.length; rowIndex += 1) {
      const value = Number(context.rows[rowIndex][column])
      if (!Number.isFinite(value)) continue
      if (value < 0) addIssue(context, rowIndex, column, '金额为负数')
      if (value > Math.max(100_000_000, p95 * 5)) addIssue(context, rowIndex, column, '金额异常大值')
    }
  }
  for (const column of dateColumns) {
    for (let rowIndex = 0; rowIndex < context.rows.length; rowIndex += 1) {
      const parsed = parseDateParts(context.rows[rowIndex][column])
      if (!parsed) continue
      const date = new Date(parsed.year, parsed.month - 1, parsed.day)
      if (date.getTime() > today.getTime() + 24 * 3600 * 1000) addIssue(context, rowIndex, column, '日期为未来日期')
      if (parsed.year <= 1900) addIssue(context, rowIndex, column, '日期年份明显错误')
    }
  }
  if (profile !== 'finance') ensureRemarkColumnHasIssues(context)
}

function ensureRemarkColumnHasIssues(context: TableContext) {
  if (context.issues.length === 0) return
  for (const issue of context.issues) {
    const rowIndex = context.sourceRows.indexOf(issue.row)
    if (rowIndex >= 0) appendRemark(context, rowIndex, issue.reason)
  }
}

function sortByFirstContactDate(context: TableContext) {
  const column = findColumn(context.columns, ['首次接触日期', '接触日期', '创建日期'])
  if (!column) return
  const combined = context.rows.map((row, index) => ({ row, sourceRow: context.sourceRows[index] }))
  combined.sort((a, b) => {
    const da = normalizeDate(a.row[column]) || '9999-12-31'
    const db = normalizeDate(b.row[column]) || '9999-12-31'
    return da.localeCompare(db)
  })
  context.rows = combined.map((item) => item.row)
  context.sourceRows = combined.map((item) => item.sourceRow)
}

function diagnoseTable(
  columns: string[],
  rows: Record<string, string>[],
  sourceRows: number[],
  profile: CleaningProfile,
): CleaningDiagnostics {
  const columnDiagnostics: ColumnDiagnostic[] = columns.map((column) => {
    const values = rows.map((row) => row[column] ?? '')
    const missingCount = values.filter((value) => !value.trim()).length
    return {
      name: column,
      missingCount,
      missingRatio: rows.length === 0 ? 0 : missingCount / rows.length,
      type: inferColumnType(values),
    }
  })
  const duplicateRows = detectDuplicateGroups(columns, rows, sourceRows, profile).reduce(
    (sum, group) => sum + group.deleteRows.length,
    0,
  )
  return {
    rowCount: rows.length,
    columnCount: columns.length,
    columns: columnDiagnostics,
    duplicateRows,
  }
}

function inferColumnType(values: string[]): ColumnType {
  const nonEmpty = values.map((value) => value.trim()).filter(Boolean)
  if (nonEmpty.length === 0) return 'empty'
  let numbers = 0
  let dates = 0
  for (const value of nonEmpty) {
    if (parseAmount(value) != null || /^-?\d+(\.\d+)?$/.test(value)) numbers += 1
    if (normalizeDate(value)) dates += 1
  }
  if (numbers === nonEmpty.length) return 'number'
  if (dates === nonEmpty.length) return 'date'
  if (numbers > 0 || dates > 0) return 'mixed'
  return 'text'
}

async function cleanDocument(
  jobId: string,
  jobDir: string,
  fileName: string,
  parsed: ParsedInput,
): Promise<CleaningResult> {
  const text = parsed.kind === 'document' ? parsed.text : toCsv(parsed.table.columns, parsed.table.rows)
  const originalLines = text.split(/\r?\n/).length
  const cleaned = cleanDocumentText(text)
  const cleanedLines = cleaned.split(/\r?\n/).filter(Boolean).length
  const issues = detectDocumentIssues(cleaned)
  const report = [
    `文件：${fileName}`,
    `清洗场景：${PROFILE_LABEL.document}`,
    `原始行数：${originalLines}`,
    `清洗后非空行数：${cleanedLines}`,
    `发现异常：${issues.length}`,
    '',
    '处理详情：',
    ...parsed.notes.map((item) => `- ${item}`),
    '- 全角字符转半角',
    '- 统一换行并清理首尾空格',
    '- 合并连续空行',
    '- 删除连续重复行',
    '- 检测手机号、邮箱、身份证号等潜在结构化字段',
    '',
    '异常摘要：',
    ...(issues.length ? issues.map((item) => `- 第 ${item.row} 行：${item.reason}`) : ['- 未发现明显异常']),
  ].join('\n')

  const cleanedName = 'cleaned-document.txt'
  const reportName = 'cleaning-report.txt'
  await fs.writeFile(path.join(jobDir, cleanedName), cleaned, 'utf-8')
  await fs.writeFile(path.join(jobDir, reportName), report, 'utf-8')

  return {
    jobId,
    profile: 'document',
    kind: 'document',
    fileName,
    diagnostics: {
      rowCount: originalLines,
      columnCount: 1,
      columns: [{ name: '正文', missingCount: 0, missingRatio: 0, type: 'text' }],
      duplicateRows: Math.max(0, originalLines - cleanedLines),
    },
    summary: {
      originalRows: originalLines,
      cleanedRows: cleanedLines,
      removedRows: Math.max(0, originalLines - cleanedLines),
      changedCells: 0,
      issueCount: issues.length,
    },
    duplicateGroups: [],
    issues,
    previewRows: cleaned
      .split(/\r?\n/)
      .filter(Boolean)
      .slice(0, PREVIEW_ROWS)
      .map((line, index) => ({ 行号: String(index + 1), 内容: line })),
    steps: parsed.notes.concat(['已完成文档清洗并生成报告。']),
    artifacts: [
      { label: '清洗后文档 TXT', fileName: cleanedName, url: fileUrl(jobId, cleanedName) },
      { label: '清洗报告 TXT', fileName: reportName, url: fileUrl(jobId, reportName) },
    ],
  }
}

function buildTableReport(input: {
  fileName: string
  profile: CleaningProfile
  originalRows: number
  context: TableContext
  diagnostics: CleaningDiagnostics
  initialDiagnostics: CleaningDiagnostics
  duplicateGroups: DuplicateGroup[]
  applyDedup: boolean
}) {
  const { fileName, profile, originalRows, context, diagnostics, initialDiagnostics, duplicateGroups, applyDedup } =
    input
  return [
    `文件：${fileName}`,
    `清洗场景：${PROFILE_LABEL[profile]}`,
    `原始行数：${originalRows}`,
    `清洗后行数：${context.rows.length}`,
    `删除行数：${originalRows - context.rows.length}`,
    `修改单元格：${context.changedCells}`,
    `异常数量：${context.issues.length}`,
    '',
    '第1步 · 诊断',
    `- 总行数：${initialDiagnostics.rowCount}`,
    `- 总列数：${initialDiagnostics.columnCount}`,
    `- 疑似重复行数：${initialDiagnostics.duplicateRows}`,
    ...initialDiagnostics.columns.map(
      (column) =>
        `- ${column.name}：空值 ${column.missingCount}（${formatPercent(column.missingRatio)}），类型 ${column.type}`,
    ),
    '',
    '第2步 · 去重/合并',
    duplicateGroups.length
      ? `- 发现 ${duplicateGroups.length} 组重复，候选删除行：${duplicateGroups.flatMap((group) => group.deleteRows).join(', ')}`
      : '- 未发现重复项',
    applyDedup ? '- 已按确认选项执行去重' : '- 本次仅预览重复项，未删除',
    '',
    '第3步 · 格式统一 / 第4步 · 补全 / 第5步 · 校验',
    ...context.steps.map((step) => `- ${step}`),
    '',
    '清洗后列诊断',
    ...diagnostics.columns.map(
      (column) =>
        `- ${column.name}：空值 ${column.missingCount}（${formatPercent(column.missingRatio)}），类型 ${column.type}`,
    ),
    '',
    '异常明细（最多 500 条）',
    ...(context.issues.length
      ? context.issues
          .slice(0, 500)
          .map((issue) => `- 原始第 ${issue.row} 行${issue.column ? ` / ${issue.column}` : ''}：${issue.reason}`)
      : ['- 未发现明显异常']),
  ].join('\n')
}

function cleanDocumentText(text: string) {
  const lines = toHalfWidth(text)
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => normalizeSpaces(line).trim())
  const cleaned: string[] = []
  for (const line of lines) {
    if (!line) {
      if (cleaned[cleaned.length - 1] !== '') cleaned.push('')
      continue
    }
    if (line === cleaned[cleaned.length - 1]) continue
    cleaned.push(line)
  }
  return cleaned.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n'
}

function detectDocumentIssues(text: string): CleaningIssue[] {
  const issues: CleaningIssue[] = []
  text.split(/\r?\n/).forEach((line, index) => {
    if (/\b1\d{10}\b/.test(line)) issues.push({ row: index + 1, reason: '包含手机号' })
    if (/[^\s@]+@[^\s@]+\.[^\s@]+/.test(line)) issues.push({ row: index + 1, reason: '包含邮箱' })
    if (/\b\d{17}[\dXx]\b/.test(line)) issues.push({ row: index + 1, reason: '包含身份证号' })
  })
  return issues
}

function setCell(context: TableContext, rowIndex: number, column: string, value: string) {
  const current = context.rows[rowIndex][column] ?? ''
  if (current !== value) {
    context.rows[rowIndex][column] = value
    context.changedCells += 1
  }
}

function addIssue(context: TableContext, rowIndex: number, column: string | undefined, reason: string) {
  context.issues.push({ row: context.sourceRows[rowIndex] ?? rowIndex + 1, column, reason })
}

function ensureColumn(context: TableContext, column: string) {
  if (context.columns.includes(column)) return column
  context.columns.push(column)
  for (const row of context.rows) row[column] = ''
  return column
}

function appendRemark(context: TableContext, rowIndex: number, reason: string) {
  const column = ensureColumn(context, '备注')
  const current = context.rows[rowIndex][column] ?? ''
  if (current.split('; ').includes(reason)) return
  setCell(context, rowIndex, column, current ? `${current}; ${reason}` : reason)
}

function parseCsvRows(text: string, delimiter: string) {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]
    const next = text[index + 1]
    if (char === '"') {
      if (quoted && next === '"') {
        cell += '"'
        index += 1
      } else {
        quoted = !quoted
      }
      continue
    }
    if (!quoted && char === delimiter) {
      row.push(cell)
      cell = ''
      continue
    }
    if (!quoted && (char === '\n' || char === '\r')) {
      if (char === '\r' && next === '\n') index += 1
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
      continue
    }
    cell += char
  }
  row.push(cell)
  rows.push(row)
  return rows
}

function toCsv(columns: string[], rows: Record<string, string>[]) {
  return [columns, ...rows.map((row) => columns.map((column) => row[column] ?? ''))]
    .map((row) =>
      row
        .map((cell) => {
          const value = String(cell)
          return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value
        })
        .join(','),
    )
    .join('\n')
}

function rowFromValues(columns: string[], values: string[]) {
  const row: Record<string, string> = {}
  columns.forEach((column, index) => {
    row[column] = values[index] ?? ''
  })
  return row
}

function makeUniqueColumns(columns: string[]) {
  const seen = new Map<string, number>()
  return columns.map((column, index) => {
    const base = column.trim() || `列${index + 1}`
    const count = seen.get(base) ?? 0
    seen.set(base, count + 1)
    return count === 0 ? base : `${base}_${count + 1}`
  })
}

function decodeText(buffer: Buffer) {
  return buffer.toString('utf8').replace(/^\uFEFF/, '')
}

function decodeXml(value: string) {
  return value
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
}

function stringifyCell(value: unknown): string {
  if (value == null) return ''
  if (typeof value === 'object') return JSON.stringify(value)
  return String(value)
}

function toHalfWidth(value: string) {
  return value
    .replace(/[\uFF01-\uFF5E]/g, (char) => String.fromCharCode(char.charCodeAt(0) - 0xfee0))
    .replace(/\u3000/g, ' ')
}

function normalizeSpaces(value: string) {
  return value.replace(/[ \t]+/g, ' ').trim()
}

function cleanName(value: string) {
  return normalizeSpaces(toHalfWidth(value))
}

function normalizePhone(value: string) {
  const clean = toHalfWidth(value).replace(/^\+?86/, '').replace(/[\s-]+/g, '')
  const digits = onlyDigits(clean)
  return digits.length > 11 && digits.startsWith('86') ? digits.slice(2) : digits
}

function onlyDigits(value: string) {
  return toHalfWidth(value).replace(/\D/g, '')
}

function normalizeDate(value: string) {
  const trimmed = toHalfWidth(value).trim()
  if (!trimmed) return ''
  if (/^\d+(\.\d+)?$/.test(trimmed)) {
    const serial = Number(trimmed)
    if (serial > 20_000 && serial < 80_000) {
      const date = new Date(Math.round((serial - 25569) * 86400 * 1000))
      return formatDate(date)
    }
  }
  const parts = parseDateParts(trimmed)
  if (!parts) return ''
  return `${String(parts.year).padStart(4, '0')}-${String(parts.month).padStart(2, '0')}-${String(parts.day).padStart(2, '0')}`
}

function parseDateParts(value: string) {
  const trimmed = toHalfWidth(value).trim()
  const match = trimmed.match(/(\d{2,4})[./年-](\d{1,2})[./月-](\d{1,2})/)
  if (!match) return null
  let year = Number(match[1])
  if (year < 100) year += year >= 70 ? 1900 : 2000
  const month = Number(match[2])
  const day = Number(match[3])
  if (month < 1 || month > 12 || day < 1 || day > 31) return null
  return { year, month, day }
}

function formatDate(date: Date) {
  if (Number.isNaN(date.getTime())) return ''
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(
    date.getUTCDate(),
  ).padStart(2, '0')}`
}

function parseAmount(value: string) {
  const clean = toHalfWidth(value)
    .replace(/,/g, '')
    .replace(/[￥¥$元\s]/g, '')
    .trim()
  if (!clean) return null
  const negative = /^\(.*\)$/.test(clean) || clean.startsWith('-')
  const multiplier = clean.includes('万') ? 10_000 : clean.includes('千') ? 1_000 : 1
  const match = clean.replace(/[万千]/g, '').match(/-?\d+(\.\d+)?/)
  if (!match) return null
  const number = Number(match[0]) * multiplier
  return Number.isFinite(number) ? Math.abs(number) * (negative ? -1 : 1) : null
}

function normalizeCompany(value: string) {
  let clean = normalizeSpaces(toHalfWidth(value))
  for (const suffix of COMPANY_SUFFIXES) {
    if (clean.endsWith(suffix)) clean = clean.slice(0, -suffix.length)
  }
  return clean.trim()
}

function normalizeOpenText(value: string) {
  return normalizeSpaces(toHalfWidth(value).replace(/[\r\n]+/g, ' '))
}

function normalizeAgeRange(value: string) {
  const clean = toHalfWidth(value).replace(/\s/g, '')
  const match = clean.match(/(\d{1,3}).*?(\d{1,3})/)
  if (match) return `${match[1]}-${match[2]}岁`
  if (/以上|over|\+/.test(clean)) {
    const age = clean.match(/\d{1,3}/)?.[0]
    return age ? `${age}岁以上` : clean
  }
  return clean.replace(/周岁/g, '岁')
}

function parseDurationSeconds(value: string) {
  const clean = toHalfWidth(value).trim()
  if (!clean) return null
  if (/^\d+(\.\d+)?$/.test(clean)) return Number(clean)
  const minute = clean.match(/(\d+)\s*(?:分|min)/i)?.[1]
  const second = clean.match(/(\d+)\s*(?:秒|s)/i)?.[1]
  if (minute || second) return Number(minute ?? 0) * 60 + Number(second ?? 0)
  return null
}

function findColumn(columns: string[], aliases: string[]) {
  const normalizedAliases = aliases.map((alias) => alias.toLowerCase())
  return (
    columns.find((column) => normalizedAliases.includes(column.toLowerCase())) ??
    columns.find((column) => normalizedAliases.some((alias) => column.toLowerCase().includes(alias)))
  )
}

function includesAny(value: string, aliases: string[]) {
  return aliases.some((alias) => value.includes(alias))
}

function columnNameToIndex(name: string) {
  return [...name].reduce((sum, char) => sum * 26 + char.charCodeAt(0) - 64, 0) - 1
}

function parseCellRef(ref: string) {
  const match = ref.match(/^([A-Z]+)(\d+)$/)
  if (!match) return { col: 0, row: 1 }
  return { col: columnNameToIndex(match[1]), row: Number(match[2]) }
}

function formatPercent(value: number) {
  return `${(value * 100).toFixed(1)}%`
}

function createJobId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

function fileUrl(jobId: string, fileName: string) {
  return `/api/cleaning/files/${encodeURIComponent(jobId)}/${encodeURIComponent(fileName)}`
}
