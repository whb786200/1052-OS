import fs from 'node:fs/promises'
import path from 'node:path'
import unzipper from 'unzipper'
import { config } from '../../config.js'

export type MarketDemandMediaCrawlerInstallStatus = 'ready' | 'installed' | 'failed'

export type MarketDemandMediaCrawlerInstallResult = {
  generatedAt: string
  target: string
  status: MarketDemandMediaCrawlerInstallStatus
  archiveFileName?: string
  bytes?: number
  overwritten: boolean
  requiredFiles: Array<{ file: string; present: boolean }>
  message: string
}

const REQUIRED_FILES = ['main.py', 'pyproject.toml', 'README.md']

export async function getMarketDemandMediaCrawlerInstallStatus(): Promise<MarketDemandMediaCrawlerInstallResult> {
  const target = mediaCrawlerTarget()
  const verified = await verifyMediaCrawler(target)
  return {
    generatedAt: new Date().toISOString(),
    target,
    status: verified.ready ? 'ready' : 'failed',
    overwritten: false,
    requiredFiles: verified.requiredFiles,
    message: verified.ready ? 'MediaCrawler 已就绪。' : 'MediaCrawler 未就绪。',
  }
}

export async function installMarketDemandMediaCrawlerArchive(options: {
  archiveFileName: string
  buffer: Buffer
  overwrite?: boolean
}): Promise<MarketDemandMediaCrawlerInstallResult> {
  const target = mediaCrawlerTarget()
  const toolsRoot = path.resolve(config.dataDir, 'tools')
  await fs.mkdir(toolsRoot, { recursive: true })

  const existing = await verifyMediaCrawler(target)
  if (existing.ready && !options.overwrite) {
    return {
      generatedAt: new Date().toISOString(),
      target,
      status: 'ready',
      archiveFileName: options.archiveFileName,
      bytes: options.buffer.byteLength,
      overwritten: false,
      requiredFiles: existing.requiredFiles,
      message: 'MediaCrawler 已存在且通过校验；未启用 overwrite，未重复安装。',
    }
  }

  const tempDir = path.join(toolsRoot, `.mediacrawler-upload-${Date.now()}`)
  await fs.mkdir(tempDir, { recursive: true })
  try {
    const extractedRoot = await extractZipBuffer(options.buffer, tempDir)
    const projectRoot = await findMediaCrawlerRoot(extractedRoot)
    if (!projectRoot) {
      return failed(target, options, false, '压缩包中未找到 MediaCrawler 项目根目录。', [])
    }
    const verified = await verifyMediaCrawler(projectRoot)
    if (!verified.ready) {
      return failed(target, options, false, '压缩包未通过 MediaCrawler 必需文件校验。', verified.requiredFiles)
    }
    const hadExistingTarget = await pathExists(target)
    if (hadExistingTarget) {
      if (!options.overwrite && !existing.ready) {
        return failed(target, options, false, `目标目录已存在但不完整：${target}；如确认替换请启用 overwrite。`, existing.requiredFiles)
      }
      await safeRemove(target, toolsRoot)
    }
    await fs.mkdir(path.dirname(target), { recursive: true })
    await fs.rename(projectRoot, target)
    return {
      generatedAt: new Date().toISOString(),
      target,
      status: 'installed',
      archiveFileName: options.archiveFileName,
      bytes: options.buffer.byteLength,
      overwritten: hadExistingTarget,
      requiredFiles: verified.requiredFiles,
      message: 'MediaCrawler 已安装并通过校验。',
    }
  } catch (error) {
    return failed(target, options, false, error instanceof Error ? error.message : String(error), [])
  } finally {
    await safeRemove(tempDir, toolsRoot).catch(() => {})
  }
}

async function extractZipBuffer(buffer: Buffer, tempDir: string): Promise<string> {
  const archive = await unzipper.Open.buffer(buffer)
  const extractDir = path.join(tempDir, 'extract')
  await fs.mkdir(extractDir, { recursive: true })
  for (const entry of archive.files) {
    const normalizedPath = normalizeArchivePath(entry.path)
    if (!normalizedPath || entry.type === 'Directory') continue
    const outputPath = path.resolve(extractDir, normalizedPath)
    if (!outputPath.startsWith(`${path.resolve(extractDir)}${path.sep}`)) {
      throw new Error(`压缩包包含不安全路径：${entry.path}`)
    }
    await fs.mkdir(path.dirname(outputPath), { recursive: true })
    await fs.writeFile(outputPath, await entry.buffer())
  }
  return extractDir
}

async function findMediaCrawlerRoot(root: string): Promise<string | undefined> {
  const queue: Array<{ directory: string; depth: number }> = [{ directory: root, depth: 0 }]
  while (queue.length) {
    const current = queue.shift()
    if (!current) continue
    const verified = await verifyMediaCrawler(current.directory)
    if (verified.ready) return current.directory
    if (current.depth >= 3) continue
    const entries = await fs.readdir(current.directory, { withFileTypes: true }).catch(() => [])
    for (const entry of entries) {
      if (entry.isDirectory() && !entry.name.startsWith('.') && entry.name !== '__MACOSX') {
        queue.push({ directory: path.join(current.directory, entry.name), depth: current.depth + 1 })
      }
    }
  }
  return undefined
}

async function verifyMediaCrawler(directory: string): Promise<{
  ready: boolean
  requiredFiles: Array<{ file: string; present: boolean }>
}> {
  const requiredFiles = await Promise.all(
    REQUIRED_FILES.map(async (file) => ({ file, present: await pathExists(path.join(directory, file)) })),
  )
  return {
    ready: requiredFiles.every((file) => file.present),
    requiredFiles,
  }
}

function failed(
  target: string,
  options: { archiveFileName: string; buffer: Buffer },
  overwritten: boolean,
  message: string,
  requiredFiles: Array<{ file: string; present: boolean }>,
): MarketDemandMediaCrawlerInstallResult {
  return {
    generatedAt: new Date().toISOString(),
    target,
    status: 'failed',
    archiveFileName: options.archiveFileName,
    bytes: options.buffer.byteLength,
    overwritten,
    requiredFiles,
    message,
  }
}

async function safeRemove(targetPath: string, allowedRoot: string): Promise<void> {
  const resolvedTarget = path.resolve(targetPath)
  const resolvedRoot = path.resolve(allowedRoot)
  if (resolvedTarget === resolvedRoot || !resolvedTarget.startsWith(`${resolvedRoot}${path.sep}`)) {
    throw new Error(`Refusing to remove outside tools root: ${resolvedTarget}`)
  }
  await fs.rm(resolvedTarget, { recursive: true, force: true })
}

async function pathExists(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath)
    return true
  } catch {
    return false
  }
}

function mediaCrawlerTarget(): string {
  return path.resolve(config.dataDir, 'tools', 'MediaCrawler')
}

function normalizeArchivePath(value: string): string {
  return value.replace(/\\/g, '/').replace(/^\/+/, '').trim()
}
