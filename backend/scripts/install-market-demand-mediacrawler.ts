import { execFile } from 'node:child_process'
import fs from 'node:fs/promises'
import path from 'node:path'
import { promisify } from 'node:util'
import unzipper from 'unzipper'
import { config } from '../src/config.js'

const execFileAsync = promisify(execFile)

type InstallMethod = 'auto' | 'git' | 'zip' | 'archive' | 'check'

type Args = {
  method: InstallMethod
  target: string
  archive: string
  sourceUrl: string
  repoUrl: string
  overwrite: boolean
  keepTemp: boolean
}

type InstallResult = {
  generatedAt: string
  method: InstallMethod
  target: string
  status: 'ready' | 'installed' | 'failed'
  requiredFiles: Array<{ file: string; present: boolean }>
  message: string
  tempDir?: string
}

const REQUIRED_FILES = ['main.py', 'pyproject.toml', 'README.md']

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const result = await install(args)
  console.log(JSON.stringify(result, null, 2))
  if (result.status === 'failed') process.exitCode = 1
}

async function install(args: Args): Promise<InstallResult> {
  const target = path.resolve(args.target)
  const existing = await verifyMediaCrawler(target)
  if (existing.ready && args.method === 'check') {
    return success(args, 'ready', 'MediaCrawler 已就绪。', existing.requiredFiles)
  }
  if (args.method === 'check') {
    return failure(args, 'MediaCrawler 未就绪。', existing.requiredFiles)
  }
  if (existing.ready && !args.overwrite) {
    return success(args, 'ready', 'MediaCrawler 已存在且通过校验；未启用 overwrite，未重复安装。', existing.requiredFiles)
  }

  const toolsRoot = path.resolve(config.dataDir, 'tools')
  await fs.mkdir(toolsRoot, { recursive: true })
  const tempDir = path.join(toolsRoot, `.mediacrawler-install-${Date.now()}`)
  const tempProjectDir = path.join(tempDir, 'project')
  await fs.mkdir(tempDir, { recursive: true })

  try {
    if (args.method === 'git' || args.method === 'auto') {
      const cloned = await tryGitClone(args.repoUrl, tempProjectDir)
      if (cloned) return await finalizeInstall(args, tempProjectDir, tempDir)
      if (args.method === 'git') return failure(args, 'git clone 失败；请检查 GitHub 网络或改用 --archive 本地 ZIP。', [])
    }

    if (args.method === 'zip' || args.method === 'auto') {
      const archivePath = path.join(tempDir, 'MediaCrawler.zip')
      const downloaded = await tryDownloadZip(args.sourceUrl, archivePath)
      if (downloaded) {
        const extracted = await extractArchive(archivePath, tempDir)
        return await finalizeInstall(args, extracted, tempDir)
      }
      if (args.method === 'zip') return failure(args, 'ZIP 下载或解压失败；请检查 GitHub codeload 网络。', [])
    }

    if (args.method === 'archive') {
      if (!args.archive) return failure(args, '使用 archive 方法时必须传入 --archive。', [])
      const extracted = await extractArchive(path.resolve(args.archive), tempDir)
      return await finalizeInstall(args, extracted, tempDir)
    }

    return failure(args, '官方 git 和 ZIP 都未安装成功；可下载 ZIP 后用 --archive 指向本地文件。', [], tempDir)
  } catch (error) {
    return failure(args, error instanceof Error ? error.message : String(error), [], tempDir)
  } finally {
    if (!args.keepTemp) await safeRemove(tempDir, toolsRoot).catch(() => {})
  }
}

async function finalizeInstall(args: Args, sourceDir: string, tempDir: string): Promise<InstallResult> {
  const verified = await verifyMediaCrawler(sourceDir)
  if (!verified.ready) {
    return failure(args, '下载内容未通过 MediaCrawler 必需文件校验。', verified.requiredFiles, tempDir)
  }
  const target = path.resolve(args.target)
  const toolsRoot = path.resolve(config.dataDir, 'tools')
  const existing = await pathExists(target)
  if (existing) {
    if (!args.overwrite) {
      return failure(args, `目标目录已存在：${target}；如确认替换请加 --overwrite。`, verified.requiredFiles, tempDir)
    }
    await safeRemove(target, toolsRoot)
  }
  await fs.mkdir(path.dirname(target), { recursive: true })
  await fs.rename(sourceDir, target)
  return success(args, 'installed', 'MediaCrawler 已安装并通过校验。', verified.requiredFiles)
}

async function tryGitClone(repoUrl: string, target: string): Promise<boolean> {
  try {
    await execFileAsync('git', ['clone', '--depth', '1', '--filter=blob:none', repoUrl, target], {
      timeout: 10 * 60 * 1000,
      windowsHide: true,
      maxBuffer: 1024 * 1024,
    })
    return true
  } catch {
    return false
  }
}

async function tryDownloadZip(sourceUrl: string, archivePath: string): Promise<boolean> {
  try {
    await execFileAsync(
      'curl.exe',
      ['-L', '--retry', '3', '--retry-delay', '5', '--connect-timeout', '30', '--max-time', '600', '-o', archivePath, sourceUrl],
      {
        timeout: 11 * 60 * 1000,
        windowsHide: true,
        maxBuffer: 1024 * 1024,
      },
    )
    await extractArchive(archivePath, path.dirname(archivePath), { verifyOnly: true })
    return true
  } catch {
    return false
  }
}

async function extractArchive(
  archivePath: string,
  destination: string,
  options: { verifyOnly?: boolean } = {},
): Promise<string> {
  const directory = await unzipper.Open.file(archivePath)
  if (options.verifyOnly) return destination
  const extractDir = path.join(destination, 'extract')
  await fs.mkdir(extractDir, { recursive: true })
  await directory.extract({ path: extractDir })
  const entries = await fs.readdir(extractDir, { withFileTypes: true })
  const dirs = entries.filter((entry) => entry.isDirectory())
  if (dirs.length === 1) return path.join(extractDir, dirs[0].name)
  return extractDir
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

function success(
  args: Args,
  status: 'ready' | 'installed',
  message: string,
  requiredFiles: Array<{ file: string; present: boolean }>,
): InstallResult {
  return {
    generatedAt: new Date().toISOString(),
    method: args.method,
    target: path.resolve(args.target),
    status,
    requiredFiles,
    message,
  }
}

function failure(
  args: Args,
  message: string,
  requiredFiles: Array<{ file: string; present: boolean }>,
  tempDir?: string,
): InstallResult {
  return {
    generatedAt: new Date().toISOString(),
    method: args.method,
    target: path.resolve(args.target),
    status: 'failed',
    requiredFiles,
    message,
    tempDir,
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
  const method = methodFlag(flags, 'method') || (booleanFlag(flags, 'check') ? 'check' : 'auto')
  return {
    method,
    target: stringFlag(flags, 'target') || path.join(config.dataDir, 'tools', 'MediaCrawler'),
    archive: stringFlag(flags, 'archive'),
    sourceUrl:
      stringFlag(flags, 'source-url') ||
      stringFlag(flags, 'sourceUrl') ||
      'https://github.com/NanmiCoder/MediaCrawler/archive/refs/heads/main.zip',
    repoUrl: stringFlag(flags, 'repo-url') || stringFlag(flags, 'repoUrl') || 'https://github.com/NanmiCoder/MediaCrawler.git',
    overwrite: booleanFlag(flags, 'overwrite'),
    keepTemp: booleanFlag(flags, 'keep-temp') || booleanFlag(flags, 'keepTemp'),
  }
}

function methodFlag(flags: Map<string, string | boolean>, key: string): InstallMethod | undefined {
  const value = stringFlag(flags, key)
  if (value === 'auto' || value === 'git' || value === 'zip' || value === 'archive' || value === 'check') return value
  return undefined
}

function booleanFlag(flags: Map<string, string | boolean>, key: string): boolean {
  const value = flags.get(key)
  return value === true || value === 'true' || value === '1' || value === 'yes'
}

function stringFlag(flags: Map<string, string | boolean>, key: string): string {
  const value = flags.get(key)
  return typeof value === 'string' ? value.trim() : ''
}

void main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
