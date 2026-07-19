import { describe, expect, it } from 'vitest'
import {
  findMarketDemandTouchpointReplacementForTask,
  type MarketDemandTouchpointReplacementStore,
} from './market-demand.touchpoint-replacements.js'

describe('market demand touchpoint replacements', () => {
  it('matches a replacement by the original task title after the replacement file name changes', () => {
    const store: MarketDemandTouchpointReplacementStore = {
      generatedAt: '2026-07-12T00:00:00.000Z',
      updatedAt: '2026-07-12T00:00:00.000Z',
      replacements: [
        {
          id: 'task:weibo:1:old-weibo.csv',
          source: 'manual-old',
          platform: 'weibo',
          platformLabel: '微博',
          taskName: '旧替换标题',
          radarSourceName: '微博热搜榜 / 实时热点',
          rankingSource: '旧榜单',
          rank: '1',
          heatScore: '100万',
          currentTitle: '',
          currentUrl: '',
          recommendedFileName: 'old-weibo.csv',
          dropFilePath: 'D:\\1052-OS\\data\\market-demand\\exports\\weibo-raw\\old-weibo.csv',
          reason: '旧替换',
          suggestedAction: '授权导出评论及回复',
          replacementTitle: '旧替换标题',
          replacementUrl: 'https://m.weibo.cn/search?containerid=old',
          replacementRank: '1',
          replacementHeatScore: '100万',
          importedAt: '2026-07-11T00:00:00.000Z',
          importedFrom: 'old.csv',
        },
        {
          id: 'matrix-open:weibo-hot-summary-01',
          source: 'public-hotspot-snapshot',
          platform: 'weibo',
          platformLabel: '微博',
          taskName: '新热搜标题',
          radarSourceName: '微博热搜榜 / 实时热点',
          rankingSource: '今日热榜首页公开聚合',
          rank: '1',
          heatScore: '196万',
          currentTitle: '旧记录覆盖后的矩阵标题',
          currentUrl: '',
          recommendedFileName: 'weibo-rank-1-新热搜标题.csv',
          dropFilePath: 'D:\\1052-OS\\data\\market-demand\\exports\\weibo-raw\\weibo-rank-1-新热搜标题.csv',
          reason: '公开热点候选',
          suggestedAction: '授权导出评论及回复',
          replacementTitle: '新热搜标题',
          replacementUrl: 'https://m.weibo.cn/search?containerid=100103type%3D1%26q%3Dtopic',
          replacementRank: '1',
          replacementHeatScore: '196万',
          importedAt: '2026-07-12T00:00:00.000Z',
          importedFrom: 'hotspots.csv',
        },
      ],
    }

    const replacement = findMarketDemandTouchpointReplacementForTask(store, {
      platform: 'weibo',
      name: '旧热搜任务名',
      recommendedFileName: 'old-weibo.csv',
      dropFilePath: 'D:\\1052-OS\\data\\market-demand\\exports\\weibo-raw\\old-weibo.csv',
    })

    expect(replacement?.replacementTitle).toBe('新热搜标题')
    expect(replacement?.recommendedFileName).toBe('weibo-rank-1-新热搜标题.csv')
  })
})
