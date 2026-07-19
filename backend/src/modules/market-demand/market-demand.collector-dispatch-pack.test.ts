import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import unzipper from 'unzipper'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { MarketPlatform } from './market-demand.types.js'

const tempDirs: string[] = []

describe('market demand collector dispatch pack', () => {
  afterEach(async () => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
    vi.resetModules()
    await Promise.all(tempDirs.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true })))
  })

  it('exports MediaCrawler seed and keyword files into the dispatch ZIP', async () => {
    const dataDir = await makeTempDir()
    vi.stubEnv('DATA_DIR', dataDir)
    vi.doMock('./market-demand.collector-seed-pack.js', () => ({
      getMarketDemandCollectorSeedPack: vi.fn(async () => seedPack(dataDir)),
      renderMarketDemandCollectorSeedPackCsv: vi.fn((pack: { platforms: Array<{ platform: string; tasks: SeedTask[] }> }) =>
        [
          'seedId,platform,taskName,seedUrl,recommendedOutputFileName,dropFilePath,targetCommentRows,targetReplyRows',
          ...pack.platforms.flatMap((platform) =>
            platform.tasks.map((task) =>
              [
                task.seedId,
                platform.platform,
                task.taskName,
                task.seedUrl,
                task.recommendedOutputFileName,
                task.dropFilePath,
                task.targetCommentRows,
                task.targetReplyRows,
              ].join(','),
            ),
          ),
        ].join('\n') + '\n',
      ),
    }))
    vi.doMock('./market-demand.collector-run-ledger.js', () => ({
      getMarketDemandCollectorRunLedger: vi.fn(async () => runLedger()),
      renderMarketDemandCollectorRunLedgerCsv: vi.fn(() => 'seedId,status\n'),
      renderMarketDemandCollectorRunLedgerMarkdown: vi.fn(() => '# Run ledger\n'),
    }))
    vi.doMock('./market-demand.dropbox.js', () => ({
      getMarketDemandDropboxStatus: vi.fn(async () => ({ tasks: [] })),
      renderMarketDemandDropboxBulkTemplateCsv: vi.fn(() => 'platform,content\n'),
    }))
    vi.resetModules()

    const {
      buildMarketDemandCollectorDispatchPackZip,
      exportMarketDemandCollectorDispatchPack,
    } = await import('./market-demand.collector-dispatch-pack.js')

    const pack = await exportMarketDemandCollectorDispatchPack({ date: '20260712', perPlatform: 1 })
    const zip = await buildMarketDemandCollectorDispatchPackZip(pack)
    const directory = await unzipper.Open.buffer(zip.buffer)
    const entries = directory.files.map((file) => file.path).sort()

    expect(pack.summary).toMatchObject({
      platforms: 4,
      seeds: 4,
    })
    expect(entries).toEqual(
      expect.arrayContaining([
        '00-all-mediacrawler-seeds.csv',
        '00-all-mediacrawler-seeds.json',
        '01-weibo/mediacrawler-keywords.txt',
        '01-weibo/mediacrawler-seeds.csv',
        '02-xiaohongshu/mediacrawler-keywords.txt',
        '03-douyin/mediacrawler-keywords.txt',
        '04-kuaishou/mediacrawler-keywords.txt',
      ]),
    )
    expect(entries.filter((entry) => /returns\//.test(entry) && !/returns\/README\.md$/.test(entry))).toEqual([])

    const allSeeds = await fs.readFile(path.join(pack.outputDir, '00-all-mediacrawler-seeds.csv'), 'utf8')
    expect(allSeeds).toContain(
      'platform,seedId,taskName,rankingSource,rank,heatScore,seedUrl,keyword,recommendedOutputFileName,dropFilePath',
    )
    expect(allSeeds).toContain('weibo')
    expect(allSeeds).toContain('xiaohongshu')
    expect(allSeeds).toContain('douyin')
    expect(allSeeds).toContain('kuaishou')
  })
})

type SeedTask = {
  seedId: string
  platform: MarketPlatform
  platformLabel: string
  order: number
  taskName: string
  seedUrl: string
  accessStatus: string
  collectorRoute: string
  octopusProjectName: string
  octopusSeedColumn: 'seedUrl'
  recommendedOutputFileName: string
  dropFilePath: string
  targetCommentRows: number
  targetReplyRows: number
  requiredOutputFields: string[]
  collectionHints: string[]
  resumePolicy: string[]
  complianceRedLines: string[]
  acceptanceChecks: string[]
  afterExport: string[]
}

function seedPack(dataDir: string) {
  const platforms: Array<{ platform: MarketPlatform; label: string; taskCount: number; targetCommentRows: number; targetReplyRows: number; collectorRoute: string; tasks: SeedTask[] }> = [
    platformSeed(dataDir, 'weibo', '微博', 'https://s.weibo.com/weibo?q=%23%E7%83%AD%E9%97%A8%E8%AF%9D%E9%A2%98%23', '热门话题'),
    platformSeed(dataDir, 'xiaohongshu', '小红书', 'https://www.xiaohongshu.com/search_result?keyword=%E8%A3%85%E4%BF%AE%20%E9%81%BF%E5%9D%91', '装修 避坑'),
    platformSeed(dataDir, 'douyin', '抖音', 'https://www.douyin.com/search/AI%E5%B7%A5%E5%85%B7%20%E6%B5%8B%E8%AF%84', 'AI工具 测评'),
    platformSeed(dataDir, 'kuaishou', '快手', 'https://www.kuaishou.com/search/video?searchKey=%E6%B5%8B%E8%AF%84%20%E9%81%BF%E5%9D%91', '测评 避坑'),
  ]
  return {
    generatedAt: '2026-07-12T00:00:00.000Z',
    objective: '客户需求报告' as const,
    completionStatus: 'incomplete',
    sourceSummary: {
      tasks: 4,
      loginRequired: 0,
      blocked: 0,
      unknown: 0,
      publicPage: 4,
      targetCommentRows: 40,
      targetReplyRows: 8,
    },
    totals: {
      seeds: 4,
      targetCommentRows: 40,
      targetReplyRows: 8,
    },
    importInstructions: [],
    operatorRules: [],
    outputContract: [],
    closeoutSteps: [],
    platforms,
  }
}

function platformSeed(dataDir: string, platform: MarketPlatform, label: string, seedUrl: string, taskName: string) {
  const task: SeedTask = {
    seedId: `${platform}-01`,
    platform,
    platformLabel: label,
    order: 1,
    taskName,
    seedUrl,
    accessStatus: 'public-page',
    collectorRoute: 'authorized test route',
    octopusProjectName: `WHB-${label}-01`,
    octopusSeedColumn: 'seedUrl',
    recommendedOutputFileName: `${platform}-return.csv`,
    dropFilePath: path.join(dataDir, 'market-demand', 'exports', `${platform}-raw`, `${platform}-return.csv`),
    targetCommentRows: 10,
    targetReplyRows: 2,
    requiredOutputFields: [],
    collectionHints: [],
    resumePolicy: [],
    complianceRedLines: [],
    acceptanceChecks: [],
    afterExport: [],
  }
  return {
    platform,
    label,
    taskCount: 1,
    targetCommentRows: 10,
    targetReplyRows: 2,
    collectorRoute: 'authorized test route',
    tasks: [task],
  }
}

function runLedger() {
  const platforms = (['weibo', 'xiaohongshu', 'douyin', 'kuaishou'] as MarketPlatform[]).map((platform) => ({
    platform,
    label: platform,
    tasks: [
      {
        seedId: `${platform}-01`,
        status: 'queued',
        needsResume: false,
        targetCommentRows: 10,
        targetReplyRows: 2,
        currentCommentRows: 0,
        currentReplyRows: 0,
      },
    ],
  }))
  return {
    generatedAt: '2026-07-12T00:00:00.000Z',
    objective: '客户需求报告',
    completionStatus: 'incomplete',
    sourceSeedSummary: {
      seeds: 4,
      targetCommentRows: 40,
      targetReplyRows: 8,
    },
    summary: {
      seeds: 4,
      queued: 4,
      running: 0,
      stalled: 0,
      partial: 0,
      completed: 0,
      failed: 0,
      needsResume: 0,
      targetCommentRows: 40,
      targetReplyRows: 8,
      currentCommentRows: 0,
      currentReplyRows: 0,
    },
    platforms,
  }
}

async function makeTempDir(): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'market-demand-dispatch-pack-'))
  tempDirs.push(dir)
  return dir
}
