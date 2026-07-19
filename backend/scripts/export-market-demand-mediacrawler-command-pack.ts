import fs from 'node:fs/promises'
import path from 'node:path'
import { config } from '../src/config.js'

type Args = {
  dispatchDir: string
  outputDir: string
  mediaCrawlerDir: string
  saveRoot: string
}

type MediaCrawlerSeed = {
  platform: string
  seedId: string
  taskName: string
  rankingSource?: string
  rank?: string | number
  heatScore?: string | number
  seedUrl: string
  keyword: string
  recommendedOutputFileName: string
  dropFilePath: string
  targetCommentRows: number
  targetReplyRows: number
}

type SeedCommand = {
  seedId: string
  platform: string
  mediaCrawlerPlatform: string
  mode: 'search' | 'detail'
  commandFile: string
  saveDataPath: string
  expectedOutputFileName: string
}

type CommandPackManifest = {
  generatedAt: string
  objective: '客户需求报告'
  dispatchDir: string
  outputDir: string
  mediaCrawlerDir: string
  saveRoot: string
  summary: {
    seeds: number
    platforms: number
    searchCommands: number
    detailCommands: number
    targetCommentRows: number
    targetReplyRows: number
  }
  commands: SeedCommand[]
}

const PLATFORM_ARGS: Record<string, string> = {
  weibo: 'wb',
  xiaohongshu: 'xhs',
  douyin: 'dy',
  kuaishou: 'ks',
}

const PLATFORM_LABELS: Record<string, string> = {
  weibo: '微博',
  xiaohongshu: '小红书',
  douyin: '抖音',
  kuaishou: '快手',
}

async function main() {
  const args = await parseArgs(process.argv.slice(2))
  const result = await exportCommandPack(args)
  console.log(JSON.stringify(result, null, 2))
}

async function exportCommandPack(args: Args): Promise<CommandPackManifest> {
  const dispatchDir = path.resolve(args.dispatchDir)
  const outputDir = path.resolve(args.outputDir)
  const seedPath = path.join(dispatchDir, '00-all-mediacrawler-seeds.json')
  const seedFile = JSON.parse(await fs.readFile(seedPath, 'utf-8')) as { seeds?: MediaCrawlerSeed[] }
  const seeds = (seedFile.seeds ?? []).filter((seed) => PLATFORM_ARGS[seed.platform])
  const seedCommands: SeedCommand[] = []

  await fs.mkdir(outputDir, { recursive: true })
  await fs.mkdir(path.join(outputDir, 'seeds'), { recursive: true })
  await fs.mkdir(path.resolve(args.saveRoot), { recursive: true })

  for (const seed of seeds) {
    const command = buildSeedCommand(seed, args)
    seedCommands.push(command)
    await fs.writeFile(
      path.join(outputDir, command.commandFile),
      renderSeedCommand(seed, command, args),
      'utf-8',
    )
    await fs.writeFile(
      path.join(outputDir, powerShellCommandFile(command.commandFile)),
      renderSeedPowerShellScript(seed, command, args),
      'utf-8',
    )
  }

  const platforms = unique(seeds.map((seed) => seed.platform))
  for (const platform of platforms) {
    const platformCommands = seedCommands.filter((command) => command.platform === platform)
    await fs.writeFile(
      path.join(outputDir, `${platform}-run-all.cmd`),
      renderPlatformCommand(platform, platformCommands),
      'utf-8',
    )
  }

  await fs.writeFile(path.join(outputDir, '00-run-first-sample.cmd'), renderFirstSampleCommand(seedCommands), 'utf-8')
  await fs.writeFile(path.join(outputDir, '00-run-all.cmd'), renderAllCommand(platforms), 'utf-8')
  await fs.writeFile(path.join(outputDir, '00-execution-cockpit.cmd'), renderExecutionCockpitCommand(), 'utf-8')
  await fs.writeFile(path.join(outputDir, '00-audit-output.cmd'), renderAuditOutputCommand(), 'utf-8')
  await fs.writeFile(path.join(outputDir, '00-sync-ledger-dry-run.cmd'), renderLedgerSyncCommand(false), 'utf-8')
  await fs.writeFile(path.join(outputDir, '00-sync-ledger-commit.cmd'), renderLedgerSyncCommand(true), 'utf-8')
  await fs.writeFile(path.join(outputDir, '00-dry-run-closeout.cmd'), renderCloseoutCommand(false), 'utf-8')
  await fs.writeFile(path.join(outputDir, '00-commit-closeout.cmd'), renderCloseoutCommand(true), 'utf-8')

  const manifest: CommandPackManifest = {
    generatedAt: new Date().toISOString(),
    objective: '客户需求报告',
    dispatchDir,
    outputDir,
    mediaCrawlerDir: path.resolve(args.mediaCrawlerDir),
    saveRoot: path.resolve(args.saveRoot),
    summary: {
      seeds: seedCommands.length,
      platforms: platforms.length,
      searchCommands: seedCommands.filter((command) => command.mode === 'search').length,
      detailCommands: seedCommands.filter((command) => command.mode === 'detail').length,
      targetCommentRows: seeds.reduce((sum, seed) => sum + numberValue(seed.targetCommentRows), 0),
      targetReplyRows: seeds.reduce((sum, seed) => sum + numberValue(seed.targetReplyRows), 0),
    },
    commands: seedCommands,
  }
  await fs.writeFile(path.join(outputDir, 'manifest.json'), `${toAsciiJson(manifest)}\n`, 'utf-8')
  await fs.writeFile(path.join(outputDir, 'README.md'), renderReadme(manifest, seeds), 'utf-8')
  return manifest
}

function buildSeedCommand(seed: MediaCrawlerSeed, args: Args): SeedCommand {
  const mediaCrawlerPlatform = PLATFORM_ARGS[seed.platform]
  const mode = isDetailUrl(seed.platform, seed.seedUrl) ? 'detail' : 'search'
  return {
    seedId: seed.seedId,
    platform: seed.platform,
    mediaCrawlerPlatform,
    mode,
    commandFile: path.join('seeds', `${seed.seedId}-${mode}.cmd`),
    saveDataPath: path.join(path.resolve(args.saveRoot), seed.seedId),
    expectedOutputFileName: seed.recommendedOutputFileName,
  }
}

function renderSeedCommand(seed: MediaCrawlerSeed, command: SeedCommand, args: Args): string {
  return [
    '@echo off',
    'chcp 65001 >nul',
    'setlocal',
    `powershell -NoProfile -ExecutionPolicy Bypass -File "%~dpn0.ps1"`,
    'exit /b %ERRORLEVEL%',
    'endlocal',
    '',
  ].join('\r\n')
}

function renderSeedPowerShellScript(seed: MediaCrawlerSeed, command: SeedCommand, args: Args): string {
  const maxComments = Math.max(10, numberValue(seed.targetCommentRows))
  const maxNotes = command.mode === 'detail' ? 1 : Math.max(1, Math.ceil(maxComments / 20))
  const mediaCrawlerDir = path.resolve(args.mediaCrawlerDir)
  const mcArgs = [
    'run',
    'python',
    '-X',
    'utf8',
    'main.py',
    '--platform',
    command.mediaCrawlerPlatform,
    '--lt',
    'qrcode',
    '--type',
    command.mode,
    '--get_comment',
    'true',
    '--get_sub_comment',
    'true',
    '--max_comments_count_singlenotes',
    String(maxComments),
    '--crawler_max_notes_count',
    String(maxNotes),
    '--max_concurrency_num',
    '1',
    '--save_data_option',
    'jsonl',
    '--save_data_path',
    command.saveDataPath,
    ...(command.mode === 'detail'
      ? ['--specified_id', seed.seedUrl]
      : ['--keywords', seed.keyword || seed.taskName]),
  ]

  return [
    "$ErrorActionPreference = 'Stop'",
    "[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)",
    "$env:PYTHONUTF8 = '1'",
    "$env:UV_LINK_MODE = 'copy'",
    `$saveDataPath = ${psString(command.saveDataPath)}`,
    `$logPath = Join-Path $saveDataPath ${psString(`run-${seed.seedId}.log`)}`,
    'New-Item -ItemType Directory -Force -Path $saveDataPath | Out-Null',
    '$startedAt = Get-Date',
    `Set-Location -LiteralPath ${psString(mediaCrawlerDir)}`,
    "if (-not (Test-Path -LiteralPath '.venv\\Scripts\\python.exe')) {",
    '  $uvSyncErrorActionPreference = $ErrorActionPreference',
    "  $ErrorActionPreference = 'Continue'",
    '  try {',
    '    & uv sync --python 3.12',
    '    $uvSyncExit = $LASTEXITCODE',
    '  } finally {',
    '    $ErrorActionPreference = $uvSyncErrorActionPreference',
    '  }',
    '  if ($uvSyncExit -ne 0) { exit $uvSyncExit }',
    '}',
    '',
    `Write-Host ${psString(`[${seed.seedId}] log: `)} $logPath`,
    `Write-Host ${psString(`[${seed.seedId}] ${PLATFORM_LABELS[seed.platform] ?? seed.platform} - ${seed.taskName}`)}`,
    `Write-Host ${psString(`ranking: ${seed.rankingSource ?? ''} ${seed.rank ?? ''} ${seed.heatScore ?? ''}`)}`,
    `Write-Host ${psString(`expected return file: ${seed.recommendedOutputFileName}`)}`,
    `Write-Host ${psString(`save data path: ${command.saveDataPath}`)}`,
    'Write-Host ""',
    '# python -X utf8',
    `$mcArgs = @(${mcArgs.map(psString).join(', ')})`,
    '$header = @(',
    `  ${psString(`seedId=${seed.seedId}`)},`,
    `  ${psString(`platform=${seed.platform}`)},`,
    `  ${psString(`mode=${command.mode}`)},`,
    `  ${psString(`commandFile=${command.commandFile}`)},`,
    "  ('startedAt=' + $startedAt.ToString('o')),",
    `  ${psString('command=uv ')} + ($mcArgs -join ' '),`,
    `  ${psString('---')}`,
    ')',
    '$header | Set-Content -LiteralPath $logPath -Encoding UTF8',
    '$mcErrorActionPreference = $ErrorActionPreference',
    "$ErrorActionPreference = 'Continue'",
    'try {',
    '  & uv @mcArgs 2>&1 | Tee-Object -FilePath $logPath -Append',
    '  $mcExit = $LASTEXITCODE',
    '} finally {',
    '  $ErrorActionPreference = $mcErrorActionPreference',
    '}',
    "$detectedFailure = ''",
    "$runLogText = Get-Content -LiteralPath $logPath -Raw -Encoding UTF8 -ErrorAction SilentlyContinue",
    "if ($null -eq $runLogText) { $runLogText = '' }",
    "$runLogText = $runLogText.Replace([string][char]0, '')",
    "$supportedOutputFiles = @(Get-ChildItem -LiteralPath $saveDataPath -Recurse -File -ErrorAction SilentlyContinue | Where-Object { $_.Extension -match '^\\.(jsonl|json|csv|xlsx|tsv)$' -and $_.Name -notmatch '^(manifest|README|run-)' })",
    "if ($runLogText -match 'Login .* failed by qrcode|login failed .*not found qrcode|have not found qrcode') {",
    "  $detectedFailure = 'login-failed'",
    '} elseif ($mcExit -eq 0 -and $supportedOutputFiles.Count -eq 0) {',
    "  $detectedFailure = 'no-supported-output'",
    '}',
    'if ($mcExit -eq 0 -and $detectedFailure) {',
    '  if ($detectedFailure -eq "login-failed") { $mcExit = 91 } else { $mcExit = 92 }',
    '}',
    "$finishedAt = Get-Date",
    `@(${psString('---')}, ('finishedAt=' + $finishedAt.ToString('o')), ('exitCode=' + $mcExit), ('supportedOutputFiles=' + $supportedOutputFiles.Count), ('detectedFailure=' + $detectedFailure)) | Add-Content -LiteralPath $logPath -Encoding UTF8`,
    'Write-Host ""',
    'if ($mcExit -ne 0) {',
    `  Write-Host ${psString(`[${seed.seedId}] MediaCrawler exited with code `)} $mcExit ${psString('. Record the breakpoint in run-ledger.csv before retrying. Log: ')} $logPath`,
    '  exit $mcExit',
    '}',
    `Write-Host ${psString(`[${seed.seedId}] finished. Inspect jsonl comments under ${command.saveDataPath}. Log: `)} $logPath`,
    'exit 0',
    '',
  ].join('\r\n')
}

function renderPlatformCommand(platform: string, commands: SeedCommand[]): string {
  return [
    '@echo off',
    'chcp 65001 >nul',
    'setlocal',
    `echo Running ${PLATFORM_LABELS[platform] ?? platform} MediaCrawler tasks: ${commands.length}`,
    ...commands.flatMap((command) => [
      `call "%~dp0${command.commandFile}"`,
      'if errorlevel 1 exit /b %ERRORLEVEL%',
    ]),
    'endlocal',
    '',
  ].join('\r\n')
}

function renderFirstSampleCommand(commands: SeedCommand[]): string {
  const samples = unique(commands.map((command) => command.platform))
    .map((platform) => commands.find((command) => command.platform === platform))
    .filter((command): command is SeedCommand => Boolean(command))
  return [
    '@echo off',
    'chcp 65001 >nul',
    'setlocal',
    'echo Running one authorized sample per platform. Stop here if any platform login, field, or permission check fails.',
    ...samples.flatMap((command) => [
      `call "%~dp0${command.commandFile}"`,
      'if errorlevel 1 exit /b %ERRORLEVEL%',
    ]),
    'endlocal',
    '',
  ].join('\r\n')
}

function renderAllCommand(platforms: string[]): string {
  return [
    '@echo off',
    'chcp 65001 >nul',
    'setlocal',
    'echo Running all MediaCrawler command-pack tasks. Use only after first-sample validation passes.',
    ...platforms.flatMap((platform) => [
      `call "%~dp0${platform}-run-all.cmd"`,
      'if errorlevel 1 exit /b %ERRORLEVEL%',
    ]),
    'endlocal',
    '',
  ].join('\r\n')
}

function renderCloseoutCommand(commit: boolean): string {
  const command = commit
    ? 'tools\\market-demand-inbox-closeout-commit.cmd'
    : 'tools\\market-demand-inbox-closeout-dry-run.cmd'
  return [
    '@echo off',
    'chcp 65001 >nul',
    'setlocal',
    'cd /d "D:\\1052-OS"',
    `call ${command}`,
    'endlocal',
    '',
  ].join('\r\n')
}

function renderAuditOutputCommand(): string {
  return [
    '@echo off',
    'chcp 65001 >nul',
    'setlocal',
    'cd /d "D:\\1052-OS"',
    'call tools\\market-demand-mediacrawler-output-audit.cmd --runner "%~dp0."',
    'endlocal',
    '',
  ].join('\r\n')
}

function renderExecutionCockpitCommand(): string {
  return [
    '@echo off',
    'chcp 65001 >nul',
    'setlocal',
    'cd /d "D:\\1052-OS"',
    'call tools\\market-demand-collector-execution-cockpit.cmd --runner "%~dp0."',
    'endlocal',
    '',
  ].join('\r\n')
}

function renderLedgerSyncCommand(commit: boolean): string {
  return [
    '@echo off',
    'chcp 65001 >nul',
    'setlocal',
    'cd /d "D:\\1052-OS"',
    `call tools\\market-demand-mediacrawler-ledger-sync.cmd${commit ? ' --write' : ''}`,
    'endlocal',
    '',
  ].join('\r\n')
}

function renderReadme(manifest: CommandPackManifest, seeds: MediaCrawlerSeed[]): string {
  const byPlatform = unique(seeds.map((seed) => seed.platform))
  return [
    '# MediaCrawler 单触点执行命令包',
    '',
    `生成时间：${manifest.generatedAt}`,
    `派发包：${manifest.dispatchDir}`,
    `MediaCrawler：${manifest.mediaCrawlerDir}`,
    `输出目录：${manifest.saveRoot}`,
    '',
    '## 先读这几条',
    '',
    '- 这些命令只用于本地授权验证和研究型小样本采集，不自动绕过登录、验证码、风控、签名、访问控制、付费权限或频率限制。',
    '- MediaCrawler 当前许可证是非商业学习/研究用途；商用系统必须换成合规授权数据源/API，或取得作者书面许可。',
    '- 首轮从项目根目录运行 `tools\\market-demand-run-first-sample.cmd --runner "<本目录>"`，每个平台 1 个触点，并先经过逐平台授权门禁。',
    '- 运行 `00-execution-cockpit.cmd` 可刷新采集执行看板，集中查看每个 seed 的命令、输出、审计状态和下一步。',
    '- 单触点输出会写入 `collector-return-inbox\\mediacrawler-output\\<seedId>\\<platform>\\jsonl`，后续 dry-run 会从 inbox 体系里检查。',
    '- 运行 `00-audit-output.cmd` 可逐 seed 检查本地输出是否包含可解析评论、回复、原文链接和阻断告警。',
    '- 运行 `00-sync-ledger-dry-run.cmd` 可预览台账更新；确认后再运行 `00-sync-ledger-commit.cmd` 写入断点/完成状态。',
    '',
    '## 汇总',
    '',
    `- 平台：${manifest.summary.platforms}`,
    `- 触点：${manifest.summary.seeds}`,
    `- search 命令：${manifest.summary.searchCommands}`,
    `- detail 命令：${manifest.summary.detailCommands}`,
    `- 目标评论/回复：${manifest.summary.targetCommentRows} / ${manifest.summary.targetReplyRows}`,
    '',
    '## 推荐入口',
    '',
    '- 首选入口：回到项目根目录运行 `tools\\market-demand-operator-console.cmd`，选 `2` 跑每个平台首个授权样本。',
    '- 直接入口：回到项目根目录运行 `tools\\market-demand-run-first-sample.cmd --runner "<本目录>"`。',
    '- 监控入口：采集时保持 `tools\\market-demand-collector-watch-dry-run.cmd` 打开，先观察匹配和字段审计，不直接入库。',
    '- 收口入口：dry-run 确认 ready 后，才运行 `00-commit-closeout.cmd` 或项目根目录的 `tools\\market-demand-closeout-after-collection.cmd --commit`。',
    '',
    '## 执行顺序',
    '',
    '1. 运行 `00-execution-cockpit.cmd` 查看当前采集执行看板。',
    '2. 回到项目根目录运行 `tools\\market-demand-run-first-sample.cmd --runner "<本目录>"`。',
    '3. 检查输出目录中是否出现 `*_comments_*.jsonl`，并确认内容是真实评论/回复，不是登录页、验证码页、错误页或空结果。',
    '4. 运行 `00-audit-output.cmd` 查看每个 seed 是否解析到真实评论、回复和可追溯原文链接。',
    '5. 运行 `00-sync-ledger-dry-run.cmd` 预览采集台账更新，确认后运行 `00-sync-ledger-commit.cmd`。',
    '6. 单平台扩大运行：`weibo-run-all.cmd`、`xiaohongshu-run-all.cmd`、`douyin-run-all.cmd`、`kuaishou-run-all.cmd`。',
    '7. 全量运行：`00-run-all.cmd`。',
    '8. 回到项目根目录运行 `00-dry-run-closeout.cmd`。',
    '9. dry-run 显示 ready 后再运行 `00-commit-closeout.cmd`。',
    '',
    '## 成功判定',
    '',
    '- 对每个平台至少先看到 1 个 seed 输出真实评论文件，再扩大到单平台全量脚本。',
    '- `00-audit-output.cmd` 中 ready 数增加，并且 warnings 不应显示登录页、验证码页、空结果、字段缺失或错误页。',
    '- 输出里必须能追溯平台、原文/笔记/视频链接、评论正文、评论时间；二级回复应能追溯父评论或回复关系。',
    '- `00-sync-ledger-dry-run.cmd` 能识别当前评论数、回复数、running/partial/completed 状态。',
    '- `00-dry-run-closeout.cmd` 能把输出映射到对应 dropFilePath，才进入 commit。',
    '',
    '## 失败或卡住时',
    '',
    '- 登录、二维码、验证码、访问限制、权限不足、空结果都先停止扩大采集。',
    '- 卡在某一页或某个 cursor 时，先把 `run-ledger.csv` 里的 currentPage、resumeFromPage、lastCursor、notes 补上。',
    '- 下次只从对应 seed 的单触点脚本恢复，不要直接全量重跑。',
    '- 如果输出看似成功但 dry-run 仍 missing，先检查 `save data path` 下是否有 jsonl/csv/xlsx，以及文件是否包含真实评论字段。',
    '- 无水印图片/视频下载器、截图、热榜标题、搜索结果页不能替代评论/回复证据。',
    '',
    '## 平台脚本',
    '',
    ...byPlatform.map((platform) => `- ${PLATFORM_LABELS[platform] ?? platform}：\`${platform}-run-all.cmd\``),
    '',
    '## 单触点脚本',
    '',
    ...manifest.commands.map(
      (command) =>
        `- ${command.seedId} ${command.mode}：\`${command.commandFile}\` -> ${command.expectedOutputFileName}`,
    ),
    '',
  ].join('\n')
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
  const dispatchDir = stringFlag(flags, 'dispatch') || (await latestDispatchDir())
  const outputDir = stringFlag(flags, 'output') || path.join(dispatchDir, '99-mediacrawler-runner')
  return {
    dispatchDir,
    outputDir,
    mediaCrawlerDir: stringFlag(flags, 'mediacrawler-dir') || path.join(config.dataDir, 'tools', 'MediaCrawler'),
    saveRoot:
      stringFlag(flags, 'save-root') ||
      path.join(config.dataDir, 'market-demand', 'collector-return-inbox', 'mediacrawler-output'),
  }
}

async function latestDispatchDir(): Promise<string> {
  const root = path.join(config.dataDir, 'market-demand', 'dispatch')
  const entries = await fs.readdir(root, { withFileTypes: true })
  const candidates = await Promise.all(
    entries
      .filter((entry) => entry.isDirectory() && entry.name.startsWith('market-demand-collector-dispatch-pack-'))
      .map(async (entry) => {
        const directory = path.join(root, entry.name)
        const manifestPath = path.join(directory, 'manifest.json')
        const stats = await fs.stat(manifestPath).catch(() => null)
        return stats?.isFile() ? { directory, mtimeMs: stats.mtimeMs } : null
      }),
  )
  const latest = candidates
    .filter((entry): entry is { directory: string; mtimeMs: number } => Boolean(entry))
    .sort((left, right) => right.mtimeMs - left.mtimeMs)[0]
  if (!latest) throw new Error(`No collector dispatch pack found under ${root}`)
  return latest.directory
}

function isDetailUrl(platform: string, url: string): boolean {
  if (!url) return false
  if (platform === 'xiaohongshu') return /xiaohongshu\.com\/explore\//i.test(url)
  if (platform === 'douyin') return /douyin\.com\/video\//i.test(url)
  if (platform === 'weibo') return /weibo\.com\/\d+|weibo\.com\/detail/i.test(url)
  if (platform === 'kuaishou') return /kuaishou\.com\/short-video|kuaishou\.com\/photo/i.test(url)
  return false
}

function cmdArg(value: string): string {
  return `"${value.replace(/%/g, '%%').replace(/"/g, '\\"')}"`
}

function psString(value: string): string {
  const encoded = Buffer.from(value, 'utf-8').toString('base64')
  return `([System.Text.Encoding]::UTF8.GetString([System.Convert]::FromBase64String('${encoded}')))`
}

function powerShellCommandFile(commandFile: string): string {
  return commandFile.replace(/\.cmd$/i, '.ps1')
}

function toAsciiJson(value: unknown): string {
  return JSON.stringify(value, null, 2).replace(/[^\x00-\x7F]/g, (character) => {
    return `\\u${character.charCodeAt(0).toString(16).padStart(4, '0')}`
  })
}

function numberValue(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : Number(value) || 0
}

function stringFlag(flags: Map<string, string | boolean>, key: string): string {
  const value = flags.get(key)
  return typeof value === 'string' ? value.trim() : ''
}

function unique(values: string[]): string[] {
  return [...new Set(values.filter(Boolean))]
}

void main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
