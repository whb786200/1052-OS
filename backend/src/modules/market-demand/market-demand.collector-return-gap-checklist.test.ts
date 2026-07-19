import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'

const tempDirs: string[] = []

describe('market demand collector return gap checklist', () => {
  afterEach(async () => {
    vi.unstubAllEnvs()
    vi.resetModules()
    await Promise.all(tempDirs.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true })))
  })

  it('renders missing dispatch returns as an operator checklist without staging data', async () => {
    const dataDir = await makeTempDir()
    vi.stubEnv('DATA_DIR', dataDir)
    vi.resetModules()

    await createDispatchFixture(dataDir)

    const {
      getMarketDemandCollectorReturnGapChecklist,
      renderMarketDemandCollectorReturnGapChecklistCsv,
      renderMarketDemandCollectorReturnGapChecklistMarkdown,
    } = await import('./market-demand.collector-return-gap-checklist.js')

    const checklist = await getMarketDemandCollectorReturnGapChecklist()
    const markdown = renderMarketDemandCollectorReturnGapChecklistMarkdown(checklist)
    const csvText = renderMarketDemandCollectorReturnGapChecklistCsv(checklist.items)

    expect(checklist.summary).toMatchObject({
      total: 1,
      missing: 1,
      needsReview: 0,
      ready: 0,
      targetCommentRows: 100,
      targetReplyRows: 20,
    })
    expect(checklist.items[0]).toMatchObject({
      platform: 'weibo',
      seedId: 'weibo-01',
      taskName: '中华人民共和国外交部郑重声明',
      seedUrl: 'https://s.weibo.com/weibo?q=test',
      rankingSource: '微博热搜榜',
      rank: '1',
      heatScore: '999万',
      expectedFileName: 'weibo-rank-1-test.csv',
      status: 'missing',
      normalizedRows: 0,
    })
    expect(checklist.items[0].collectorRoute).toContain('授权导出')
    expect(checklist.items[0].nextAction).toContain('weibo-rank-1-test.csv')
    expect(markdown).toContain('## 缺口明细')
    expect(markdown).toContain('https://s.weibo.com/weibo?q=test')
    expect(csvText).toContain('order,platform,platformLabel,status')
    expect(csvText).toContain('weibo-rank-1-test.csv')
  })
})

async function createDispatchFixture(dataDir: string) {
  const dispatchRoot = path.join(dataDir, 'market-demand', 'dispatch', 'market-demand-collector-dispatch-pack-20260712')
  const platformDir = path.join(dispatchRoot, '01-weibo')
  const returnsDir = path.join(platformDir, 'returns')
  const dropFilePath = path.join(dataDir, 'market-demand', 'exports', 'weibo-raw', 'weibo-rank-1-test.csv')

  await fs.mkdir(returnsDir, { recursive: true })
  await fs.writeFile(
    path.join(platformDir, 'seeds.csv'),
    csv([
      {
        seedId: 'weibo-01',
        platform: 'weibo',
        platformLabel: '微博',
        order: '1',
        taskName: '中华人民共和国外交部郑重声明',
        seedUrl: 'https://s.weibo.com/weibo?q=test',
        rankingSource: '微博热搜榜',
        rank: '1',
        heatScore: '999万',
        collectorRoute: '微博授权导出评论及回复。',
        recommendedOutputFileName: 'weibo-rank-1-test.csv',
        dropFilePath,
        targetCommentRows: '100',
        targetReplyRows: '20',
      },
    ]),
    'utf8',
  )
  await fs.writeFile(
    path.join(dispatchRoot, 'manifest.json'),
    `${JSON.stringify({
      generatedAt: '2026-07-12T00:00:00.000Z',
      objective: '客户需求报告',
      completionStatus: 'incomplete',
      outputDir: dispatchRoot,
      summary: {
        platforms: 1,
        seeds: 1,
        queued: 1,
        stalled: 0,
        partial: 0,
        completed: 0,
        targetCommentRows: 100,
        targetReplyRows: 20,
      },
      files: [],
      platforms: [
        {
          platform: 'weibo',
          label: '微博',
          directory: platformDir,
          seedCount: 1,
          targetCommentRows: 100,
          targetReplyRows: 20,
          returnTemplateRows: 2,
          files: [],
        },
      ],
    })}\n`,
    'utf8',
  )
}

async function makeTempDir() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'market-demand-gap-checklist-'))
  tempDirs.push(dir)
  return dir
}

function csv(rows: Array<Record<string, string>>) {
  const headers = Object.keys(rows[0] ?? {})
  return `${headers.join(',')}\n${rows
    .map((row) => headers.map((header) => csvCell(row[header])).join(','))
    .join('\n')}\n`
}

function csvCell(value: string) {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value
}
