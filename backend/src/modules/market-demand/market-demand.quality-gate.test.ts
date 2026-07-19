import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  collectorContentWarnings,
  hasBlockingCollectorContentWarning,
  type NormalizedCollectorRow,
} from './market-demand.normalize.js'

function row(content: string): NormalizedCollectorRow {
  return {
    platform: 'weibo',
    sourceName: 'quality-gate-test',
    rankingSource: 'test',
    rank: '',
    heatScore: '',
    publishedAt: '2026-07-12',
    articleTitle: 'test article',
    articleUrl: 'https://weibo.com/detail/test',
    author: 'tester',
    content,
    replyTo: '',
  }
}

describe('market demand quality gate', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.resetModules()
  })

  it('does not block realistic user comments', () => {
    const warnings = collectorContentWarnings([
      row('这个评论区很多人在问价格和售后，最好能给一个更省心的方案。'),
      row('同感，买之前最想确认后面出问题有没有人处理。'),
    ])

    expect(warnings).toEqual([])
    expect(hasBlockingCollectorContentWarning(warnings)).toBe(false)
  })

  it('blocks placeholder, template, and login/captcha content', () => {
    const warnings = collectorContentWarnings([
      row('dryrun'),
      row('填真实一级评论；不要填写示例文案、榜单标题或采集失败页'),
      row('请先登录后查看评论，验证码校验失败'),
    ])

    expect(warnings).toEqual(
      expect.arrayContaining([
        expect.stringContaining('placeholder/test content detected'),
        expect.stringContaining('template instruction copied into content'),
        expect.stringContaining('collector error/login/captcha content detected'),
      ]),
    )
    expect(hasBlockingCollectorContentWarning(warnings)).toBe(true)
  })

  it('rejects a standard import made only of blocked content without writing observations', async () => {
    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'market-demand-quality-'))
    vi.stubEnv('DATA_DIR', tempDir)
    vi.resetModules()

    const { importMarketDemandObservations } = await import('./market-demand.service.js')
    const { getMarketDemandCompletionAudit } = await import('./market-demand.completion.js')

    const before = await getMarketDemandCompletionAudit()
    await expect(
      importMarketDemandObservations({
        platform: 'weibo',
        fileName: 'blocked.csv',
        buffer: Buffer.from(
          [
            'platform,sourceName,articleUrl,author,publishedAt,content,replyTo',
            'weibo,blocked,https://weibo.com/detail/test,u1,2026-07-12,dryrun,',
            'weibo,blocked,https://weibo.com/detail/test,u2,2026-07-12,sample reply,u1',
          ].join('\n'),
          'utf-8',
        ),
      }),
    ).rejects.toMatchObject({
      status: 422,
    })
    const after = await getMarketDemandCompletionAudit()

    expect(before.totals.observations).toBe(0)
    expect(after.totals.observations).toBe(0)
    expect(after.observations).toBe(0)
    expect(after.demandSignals).toBe(0)
    expect(after.failedGates).toBe(after.gates.filter((gate) => gate.status === 'fail').length)
    expect(after.missingRequiredPlatforms).toEqual(['wechat', 'weibo', 'xiaohongshu', 'douyin', 'kuaishou'])
    await fs.rm(tempDir, { recursive: true, force: true })
  })

  it('requires reply-chain evidence for required high-flow platforms', async () => {
    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'market-demand-reply-gate-'))
    vi.stubEnv('DATA_DIR', tempDir)
    vi.resetModules()

    const now = '2026-07-13T00:00:00.000Z'
    const observations = [
      observation('wechat', 'wechat-root', ''),
      observation('wechat', 'wechat-reply', 'wechat-root'),
      observation('weibo', 'weibo-root', ''),
      observation('xiaohongshu', 'xhs-root', ''),
      observation('xiaohongshu', 'xhs-reply', 'xhs-root'),
      observation('douyin', 'douyin-root', ''),
      observation('douyin', 'douyin-reply', 'douyin-root'),
      observation('kuaishou', 'kuaishou-root', ''),
      observation('kuaishou', 'kuaishou-reply', 'kuaishou-root'),
    ]
    await fs.mkdir(path.join(tempDir, 'market-demand'), { recursive: true })
    await fs.writeFile(
      path.join(tempDir, 'market-demand', 'state.json'),
      JSON.stringify(
        {
          sources: [],
          sessions: [],
          observations,
          imports: [
            {
              id: 'import-1',
              fileName: 'reply-gate.csv',
              platform: 'weibo',
              sourceName: 'reply gate',
              importedAt: now,
              rowCount: observations.length,
              acceptedCount: observations.length,
              skippedCount: 0,
            },
          ],
          candidates: [],
          radarRuns: [],
          reports: [],
          updatedAt: now,
        },
        null,
        2,
      ),
      'utf-8',
    )

    const { getMarketDemandCompletionAudit } = await import('./market-demand.completion.js')
    const audit = await getMarketDemandCompletionAudit()
    const requiredGate = audit.gates.find((gate) => gate.id === 'required-high-flow-platforms')
    const weibo = audit.platforms.find((platform) => platform.platform === 'weibo')

    expect(weibo).toMatchObject({
      rawSamples: 1,
      demandSignals: 1,
      replies: 0,
      status: 'fail',
    })
    expect(requiredGate).toMatchObject({
      status: 'fail',
    })
    expect(requiredGate?.requirement).toContain('回复链')
    expect(requiredGate?.evidence).toContain('微博(raw=1, signals=1, replies=0)')
    expect(audit.missingRequiredPlatforms).toContain('weibo')

    await fs.rm(tempDir, { recursive: true, force: true })
  })
})

function observation(platform: NormalizedCollectorRow['platform'], id: string, replyTo: string) {
  return {
    id,
    sourceName: `${platform} source`,
    platform,
    articleTitle: `${platform} title`,
    articleUrl: `https://example.com/${platform}/post`,
    author: `${id}-author`,
    content: '我需要更清楚的价格、售后和对比方案，购买前想先确认真实体验。',
    replyTo,
    publishedAt: '2026-07-13',
    rankingSource: 'quality gate',
    rank: '1',
    score: '100',
    importedAt: '2026-07-13T00:00:00.000Z',
    demandCategory: 'price',
    demandStage: 'evaluation',
    isDemandSignal: true,
    demandSignalScore: 4,
    demandSignalReason: 'explicit need',
    sentimentScore: 0,
    keywords: ['价格', '售后'],
    personaSignals: ['购买前比价'],
  }
}
