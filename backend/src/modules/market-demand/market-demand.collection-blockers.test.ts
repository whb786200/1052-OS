import path from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  overlayMarketDemandCollectionBlockersDropboxStatus,
  type MarketDemandCollectionBlockers,
  type MarketDemandCollectionBlockerRow,
} from './market-demand.collection-blockers.js'
import type { MarketDemandDropboxStatus, MarketDemandDropboxTask } from './market-demand.dropbox.js'

describe('market demand collection blockers', () => {
  it('overlays live dropbox task status onto blocker rows and summary', () => {
    const dropFilePath = path.resolve('tmp', 'market-demand', 'weibo-return.csv')
    const blockers: MarketDemandCollectionBlockers = {
      generatedAt: '2026-07-13T00:00:00.000Z',
      objective: 'customer demand report',
      status: 'blocked-by-missing-returns',
      paths: {
        completionAudit: 'completion.json',
        outputAudit: 'output.json',
        firstSampleWorkbench: 'workbench.json',
        ledgerCsv: 'ledger.csv',
      },
      summary: {
        completionStatus: 'incomplete',
        failedGates: 1,
        missingRequiredPlatforms: ['weibo'],
        readyOutputs: 0,
        needsReviewOutputs: 0,
        missingOutputs: 1,
        blockerRows: 1,
        targetCommentRows: 100,
        targetReplyRows: 20,
      },
      rows: [blockerRow(dropFilePath)],
      acceptanceChecks: [],
      nextActions: ['collect weibo return'],
    }

    const result = overlayMarketDemandCollectionBlockersDropboxStatus(blockers, dropboxStatus(dropFilePath))

    expect(result.status).toBe('ready-for-closeout')
    expect(result.summary).toMatchObject({
      readyOutputs: 1,
      needsReviewOutputs: 0,
      missingOutputs: 0,
      blockerRows: 1,
      targetCommentRows: 120,
      targetReplyRows: 24,
    })
    expect(result.rows[0]).toMatchObject({
      auditStatus: 'ready',
      normalizedRows: 118,
      replyRows: 24,
      targetCommentRows: 120,
      targetReplyRows: 24,
    })
  })
})

function blockerRow(dropFilePath: string): MarketDemandCollectionBlockerRow {
  return {
    platform: 'weibo',
    platformLabel: 'Weibo',
    platformStatus: 'fail',
    seedId: 'weibo-01',
    mode: 'search',
    taskName: 'hot topic',
    rankingSource: 'hot list',
    rank: '1',
    heatScore: '1000',
    seedUrl: 'https://example.com/weibo',
    commandPath: 'run-weibo.cmd',
    saveDataPath: 'returns/weibo-01',
    expectedOutputFileName: 'weibo-return.csv',
    dropFilePath,
    auditStatus: 'missing',
    ledgerStatus: 'queued',
    currentPage: '',
    resumeFromPage: '',
    normalizedRows: 0,
    replyRows: 0,
    targetCommentRows: 100,
    targetReplyRows: 20,
    warnings: [],
    action: 'collect weibo return',
  }
}

function dropboxStatus(dropFilePath: string): MarketDemandDropboxStatus {
  return {
    generatedAt: '2026-07-13T00:01:00.000Z',
    summary: {
      tasks: 1,
      filesPresent: 1,
      ready: 1,
      imported: 0,
      needsReview: 0,
      missing: 0,
      targetCommentRows: 120,
      targetReplyRows: 24,
    },
    platforms: [
      {
        platform: 'weibo',
        label: 'Weibo',
        tasks: 1,
        filesPresent: 1,
        ready: 1,
        missing: 0,
        targetCommentRows: 120,
        targetReplyRows: 24,
      },
    ],
    tasks: [dropboxTask(dropFilePath)],
  }
}

function dropboxTask(dropFilePath: string): MarketDemandDropboxTask {
  return {
    platform: 'weibo',
    label: 'Weibo',
    name: 'hot topic',
    url: 'https://example.com/weibo',
    rankingSource: 'hot list',
    rank: '1',
    heatScore: '1000',
    recommendedFileName: 'weibo-return.csv',
    dropFolder: path.dirname(dropFilePath),
    dropFilePath,
    targetCommentRows: 120,
    targetReplyRows: 24,
    exists: true,
    status: 'ready',
    rawRows: 120,
    normalizedRows: 118,
    skippedRows: 2,
    articleUrlRows: 118,
    authorRows: 118,
    publishedAtRows: 118,
    replyRows: 24,
    warnings: [],
  }
}
