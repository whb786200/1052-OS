import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'
import { config } from '../../config.js'
import type { MarketPlatform } from './market-demand.types.js'

export type MarketDemandDropboxFileSignature = {
  sha256: string
  size: number
}

export type MarketDemandDropboxImportLedgerEntry = {
  dropFilePath: string
  fileSignature: string
  fileSize: number
  importedAt: string
  batchId: string
  platform: MarketPlatform
  sourceName: string
  acceptedCount: number
  skippedCount: number
  normalizedRows: number
}

type MarketDemandDropboxImportLedgerFile = {
  updatedAt: string
  entries: MarketDemandDropboxImportLedgerEntry[]
}

const LEDGER_FILE = path.join(config.dataDir, 'market-demand', 'collection-dropbox-imports.json')

export async function getMarketDemandDropboxImportLedger(): Promise<{
  file: string
  entries: MarketDemandDropboxImportLedgerEntry[]
  byPath: Map<string, MarketDemandDropboxImportLedgerEntry[]>
}> {
  const ledger = await readLedger()
  const byPath = new Map<string, MarketDemandDropboxImportLedgerEntry[]>()
  for (const entry of ledger.entries) {
    const key = normalizePath(entry.dropFilePath)
    const entries = byPath.get(key) ?? []
    entries.push(entry)
    byPath.set(key, entries)
  }
  for (const entries of byPath.values()) {
    entries.sort((a, b) => b.importedAt.localeCompare(a.importedAt))
  }
  return { file: LEDGER_FILE, entries: ledger.entries, byPath }
}

export async function findMarketDemandDropboxImport(
  dropFilePath: string,
  fileSignature: string | undefined,
): Promise<MarketDemandDropboxImportLedgerEntry | undefined> {
  if (!fileSignature) return undefined
  const ledger = await getMarketDemandDropboxImportLedger()
  return ledger.byPath
    .get(normalizePath(dropFilePath))
    ?.find((entry) => entry.fileSignature === fileSignature)
}

export async function recordMarketDemandDropboxImport(
  entry: MarketDemandDropboxImportLedgerEntry,
): Promise<MarketDemandDropboxImportLedgerEntry> {
  const ledger = await readLedger()
  const normalizedEntry = {
    ...entry,
    dropFilePath: path.resolve(entry.dropFilePath),
  }
  ledger.entries = [
    normalizedEntry,
    ...ledger.entries.filter(
      (item) =>
        normalizePath(item.dropFilePath) !== normalizePath(normalizedEntry.dropFilePath) ||
        item.fileSignature !== normalizedEntry.fileSignature,
    ),
  ].slice(0, 1000)
  ledger.updatedAt = new Date().toISOString()
  await fs.mkdir(path.dirname(LEDGER_FILE), { recursive: true })
  await fs.writeFile(LEDGER_FILE, `${JSON.stringify(ledger, null, 2)}\n`, 'utf-8')
  return normalizedEntry
}

export function fileSignature(buffer: Buffer): MarketDemandDropboxFileSignature {
  return {
    sha256: crypto.createHash('sha256').update(buffer).digest('hex'),
    size: buffer.byteLength,
  }
}

async function readLedger(): Promise<MarketDemandDropboxImportLedgerFile> {
  try {
    const parsed = JSON.parse(await fs.readFile(LEDGER_FILE, 'utf-8')) as Partial<MarketDemandDropboxImportLedgerFile>
    return {
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date(0).toISOString(),
      entries: Array.isArray(parsed.entries)
        ? parsed.entries.map(normalizeEntry).filter(isLedgerEntry)
        : [],
    }
  } catch (error) {
    const typed = error as NodeJS.ErrnoException
    if (typed.code === 'ENOENT') return { updatedAt: new Date(0).toISOString(), entries: [] }
    throw error
  }
}

function isLedgerEntry(
  entry: MarketDemandDropboxImportLedgerEntry | undefined,
): entry is MarketDemandDropboxImportLedgerEntry {
  return Boolean(entry)
}

function normalizeEntry(entry: unknown): MarketDemandDropboxImportLedgerEntry | undefined {
  if (!entry || typeof entry !== 'object') return undefined
  const value = entry as Record<string, unknown>
  const dropFilePath = clean(value.dropFilePath)
  const fileSignatureValue = clean(value.fileSignature)
  const batchId = clean(value.batchId)
  if (!dropFilePath || !fileSignatureValue || !batchId) return undefined
  return {
    dropFilePath: path.resolve(dropFilePath),
    fileSignature: fileSignatureValue,
    fileSize: numberValue(value.fileSize),
    importedAt: clean(value.importedAt) || new Date(0).toISOString(),
    batchId,
    platform: parsePlatform(value.platform),
    sourceName: clean(value.sourceName),
    acceptedCount: numberValue(value.acceptedCount),
    skippedCount: numberValue(value.skippedCount),
    normalizedRows: numberValue(value.normalizedRows),
  }
}

function parsePlatform(value: unknown): MarketPlatform {
  const platform = clean(value)
  if (
    platform === 'wechat' ||
    platform === 'xiaohongshu' ||
    platform === 'douyin' ||
    platform === 'kuaishou' ||
    platform === 'bilibili' ||
    platform === 'weibo' ||
    platform === 'zhihu' ||
    platform === 'v2ex' ||
    platform === 'stackexchange' ||
    platform === 'other'
  ) {
    return platform
  }
  return 'other'
}

function normalizePath(value: string): string {
  return path.resolve(value).toLowerCase()
}

function numberValue(value: unknown): number {
  const parsed = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN
  return Number.isFinite(parsed) ? parsed : 0
}

function clean(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}
