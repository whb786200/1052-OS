import { describe, expect, it } from 'vitest'
import { auditMarketDemandBulkTemplateRows } from './market-demand.bulk-template-audit.js'
import type { MarketDemandDropboxStatus, MarketDemandDropboxTask } from './market-demand.dropbox.js'

const dropFilePath = 'D:\\1052-OS\\data\\market-demand\\exports\\weibo-raw\\weibo-hot.csv'
const unknownDropFilePath = 'D:\\1052-OS\\data\\market-demand\\exports\\weibo-raw\\not-in-current-dropbox.csv'

function task(): MarketDemandDropboxTask {
  return {
    platform: 'weibo',
    label: '微博',
    name: '微博热搜样本',
    url: 'https://weibo.com/detail/hot',
    rankingSource: '微博热搜榜',
    rank: '1',
    heatScore: '100000',
    recommendedFileName: 'weibo-hot.csv',
    dropFolder: 'D:\\1052-OS\\data\\market-demand\\exports\\weibo-raw',
    dropFilePath,
    targetCommentRows: 80,
    targetReplyRows: 16,
    exists: false,
    status: 'missing',
    rawRows: 0,
    normalizedRows: 0,
    skippedRows: 0,
    articleUrlRows: 0,
    authorRows: 0,
    publishedAtRows: 0,
    replyRows: 0,
    warnings: [],
  }
}

function dropbox(): MarketDemandDropboxStatus {
  return {
    generatedAt: '2026-07-12T00:00:00.000Z',
    summary: {
      tasks: 1,
      filesPresent: 0,
      ready: 0,
      imported: 0,
      needsReview: 0,
      missing: 1,
      targetCommentRows: 80,
      targetReplyRows: 16,
    },
    platforms: [
      {
        platform: 'weibo',
        label: '微博',
        tasks: 1,
        filesPresent: 0,
        ready: 0,
        missing: 1,
        targetCommentRows: 80,
        targetReplyRows: 16,
      },
    ],
    tasks: [task()],
  }
}

describe('market demand filled-template audit', () => {
  it('marks untouched generated templates as empty-template', async () => {
    const audit = await auditMarketDemandBulkTemplateRows(
      'empty-template.csv',
      [
        {
          slotId: 'weibo-hot-summary-01',
          dropFilePath,
          platform: 'weibo',
          sourceName: '微博热搜样本',
          content: '',
          replyTo: '',
        },
        {
          slotId: 'weibo-hot-summary-02',
          dropFilePath,
          platform: 'weibo',
          sourceName: '微博热搜样本',
          content: '',
          replyTo: '',
        },
      ],
      dropbox(),
    )

    expect(audit.status).toBe('empty-template')
    expect(audit.rawRows).toBe(2)
    expect(audit.contentRows).toBe(0)
    expect(audit.skippedBlankRows).toBe(2)
    expect(audit.summary.routedFiles).toBe(0)
    expect(audit.nextActions[0]).toContain('模板尚未回填真实 content')
  })

  it('skips blank template rows and marks routable real rows ready', async () => {
    const audit = await auditMarketDemandBulkTemplateRows(
      'filled.csv',
      [
        {
          slotId: 'weibo-hot-summary-01',
          dropFilePath,
          platform: 'weibo',
          sourceName: '微博热搜样本',
          rankingSource: '微博热搜榜',
          publishedAt: '2026-07-12',
          articleTitle: '热搜正文',
          articleUrl: 'https://weibo.com/detail/hot',
          author: '真实用户A',
          content: '这个问题很多人都在问，价格和售后需要更透明。',
          replyTo: '',
        },
        {
          slotId: 'weibo-hot-summary-02',
          dropFilePath,
          platform: 'weibo',
          content: '',
        },
      ],
      dropbox(),
    )

    expect(audit.status).toBe('ready')
    expect(audit.rawRows).toBe(2)
    expect(audit.contentRows).toBe(1)
    expect(audit.skippedBlankRows).toBe(1)
    expect(audit.summary.routedFiles).toBe(1)
    expect(audit.summary.readyFiles).toBe(1)
    expect(audit.files[0]?.slotIds).toEqual(['weibo-hot-summary-01'])
  })

  it('marks filled rows without a current dropbox route as unroutable', async () => {
    const audit = await auditMarketDemandBulkTemplateRows(
      'unroutable.csv',
      [
        {
          slotId: 'weibo-hot-summary-01',
          platform: 'weibo',
          sourceName: '微博热搜样本',
          content: '真实评论存在，但是采集员误删了投递路径列。',
          articleUrl: 'https://weibo.com/detail/hot',
          author: '真实用户A',
          publishedAt: '2026-07-12',
        },
        {
          slotId: 'weibo-hot-summary-02',
          dropFilePath: unknownDropFilePath,
          platform: 'weibo',
          sourceName: '微博热搜样本',
          content: '真实评论存在，但是这个文件不是当前投递箱登记的目标。',
          articleUrl: 'https://weibo.com/detail/hot-2',
          author: '真实用户B',
          publishedAt: '2026-07-12',
        },
      ],
      dropbox(),
    )

    expect(audit.status).toBe('unroutable')
    expect(audit.missingDropFilePathRows).toBe(1)
    expect(audit.unregisteredPaths).toEqual([unknownDropFilePath])
    expect(audit.summary.routedFiles).toBe(0)
    expect(audit.nextActions.join('\n')).toContain('缺 dropFilePath')
    expect(audit.nextActions.join('\n')).toContain('未登记投递路径')
  })

  it('keeps routed login or captcha exports in needs-review', async () => {
    const audit = await auditMarketDemandBulkTemplateRows(
      'needs-review.csv',
      [
        {
          slotId: 'weibo-hot-summary-01',
          dropFilePath,
          platform: 'weibo',
          sourceName: '微博热搜样本',
          rankingSource: '微博热搜榜',
          publishedAt: '2026-07-12',
          articleTitle: '热搜正文',
          articleUrl: 'https://weibo.com/detail/hot',
          author: '系统提示',
          content: '请先登录后查看评论，验证码校验失败。',
          replyTo: '',
        },
      ],
      dropbox(),
    )

    expect(audit.status).toBe('needs-review')
    expect(audit.summary.routedFiles).toBe(1)
    expect(audit.summary.needsReviewFiles).toBe(1)
    expect(audit.files[0]?.projectedStatus).toBe('needs-review')
    expect(audit.files[0]?.warnings.join('\n')).toContain('collector error/login/captcha')
  })
})
