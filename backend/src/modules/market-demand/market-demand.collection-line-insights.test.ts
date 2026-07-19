import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'

describe('market demand collection line insights', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.resetModules()
  })

  it('includes collection dropbox tasks as octopus touchpoints before comments are imported', async () => {
    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'market-demand-line-'))
    vi.stubEnv('DATA_DIR', tempDir)
    vi.resetModules()

    const manifestDir = path.join(
      tempDir,
      'market-demand',
      'exports',
      'collection-dropbox',
      '20260712',
    )
    const dropFilePath = path.join(
      tempDir,
      'market-demand',
      'exports',
      'weibo-raw',
      'weibo-hot.csv',
    )
    await fs.mkdir(manifestDir, { recursive: true })
    await fs.writeFile(
      path.join(manifestDir, 'collection-dropbox-manifest.json'),
      JSON.stringify(
        {
          generatedAt: '2026-07-12T00:00:00.000Z',
          rows: [
            {
              platform: 'weibo',
              name: '微博热搜样本',
              url: 'https://weibo.com/detail/hot',
              rankingSource: '微博热搜榜',
              rank: '1',
              heatScore: '100000',
              recommendedFileName: 'weibo-hot.csv',
              dropFolder: path.dirname(dropFilePath),
              dropFilePath,
              targetCommentRows: 80,
              targetReplyRows: 16,
            },
          ],
        },
        null,
        2,
      ),
      'utf-8',
    )

    const { getMarketDemandDashboard } = await import('./market-demand.service.js')
    const dashboard = await getMarketDemandDashboard()
    const line = dashboard.collectionLineInsights.find((item) => item.lineName === '微博热搜榜')

    expect(line).toMatchObject({
      platform: 'weibo',
      lineStatus: 'ready-to-collect',
      touchpointCount: 1,
      dropboxTaskCount: 1,
      dropboxMissingCount: 1,
      targetCommentRows: 80,
      targetReplyRows: 16,
      sampleCount: 0,
      demandSignalCount: 0,
    })
    expect(line?.collectionPlanLabel).toContain('目标评论 80')
    expect(line?.nextAction).toContain('微博')

    await fs.rm(tempDir, { recursive: true, force: true })
  })
})
