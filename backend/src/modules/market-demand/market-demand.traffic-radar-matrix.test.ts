import { describe, expect, it } from 'vitest'
import {
  renderMarketDemandTrafficRadarCollectionTemplateCsv,
  type MarketDemandTrafficRadarTouchpoint,
} from './market-demand.traffic-radar-matrix.js'

function touchpoint(
  overrides: Partial<MarketDemandTrafficRadarTouchpoint>,
): MarketDemandTrafficRadarTouchpoint {
  return {
    order: 1,
    slotId: 'weibo-hot-summary-01',
    platform: 'weibo',
    platformLabel: '微博',
    radarSourceId: 'weibo-hot-summary',
    radarSourceName: '微博热搜榜 / 实时热点',
    radarSourceUrl: 'https://s.weibo.com/top/summary',
    accessMode: 'public-page',
    sourcePriority: 1,
    slotIndex: 1,
    slotCount: 10,
    status: 'required-gap',
    currentEvidence: 'samples=0; signals=0; replies=0',
    targetCommentRows: 80,
    targetReplyRows: 16,
    selectedTitle: '',
    selectedUrl: '',
    selectedRank: '',
    selectedHeatScore: '',
    suggestedDropboxTaskName: '微博热搜样本',
    suggestedRecommendedFileName: 'weibo-hot.csv',
    suggestedDropFilePath: 'D:\\1052-OS\\data\\market-demand\\exports\\weibo-raw\\weibo-hot.csv',
    selectionRule: '选评论密集热搜正文',
    captureRoute: '授权导出评论及回复',
    exportExpectation: '保留评论链',
    acceptanceGate: '真实评论/回复',
    ...overrides,
  }
}

describe('market demand traffic radar matrix', () => {
  it('renders collection templates only for touchpoints mapped to dropbox paths', () => {
    const csv = renderMarketDemandTrafficRadarCollectionTemplateCsv([
      touchpoint({ slotId: 'weibo-routable-01' }),
      touchpoint({
        slotId: 'wechat-unrouted-01',
        platform: 'wechat',
        platformLabel: '公众号',
        suggestedRecommendedFileName: '',
        suggestedDropFilePath: '',
      }),
    ])

    expect(csv).toContain('slotId,recommendedFileName,dropFilePath')
    expect(csv).toContain('weibo-routable-01')
    expect(csv).not.toContain('wechat-unrouted-01')
    expect(csv.match(/weibo-routable-01/g)).toHaveLength(2)
  })
})
