import { describe, expect, it } from 'vitest'
import { scoreMarketDemandWorkorderPriority } from './market-demand.workorder.js'

describe('market demand collection workorder priority', () => {
  it('prioritizes high-traffic hot list seeds over generic high-intent search seeds', () => {
    const hotListScore = scoreMarketDemandWorkorderPriority({
      platform: 'douyin',
      status: 'missing',
      rank: '1',
      heatScore: '205687611次播放',
      rankingSource: '抖音热榜',
      manifestPriority: 1000,
      missingRequired: true,
    })
    const searchScore = scoreMarketDemandWorkorderPriority({
      platform: 'douyin',
      status: 'missing',
      rank: '3',
      heatScore: '',
      rankingSource: '抖音高意图搜索入口',
      manifestPriority: 1507,
      missingRequired: true,
    })

    expect(hotListScore).toBeGreaterThan(searchScore)
  })

  it('parses Chinese heat units when scoring hot list seeds', () => {
    const millionLevelScore = scoreMarketDemandWorkorderPriority({
      platform: 'kuaishou',
      status: 'missing',
      rank: '1',
      heatScore: '1195.4万',
      rankingSource: '快手热榜',
      manifestPriority: 1000,
      missingRequired: true,
    })
    const noHeatScore = scoreMarketDemandWorkorderPriority({
      platform: 'kuaishou',
      status: 'missing',
      rank: '1',
      heatScore: '',
      rankingSource: '快手热榜',
      manifestPriority: 1000,
      missingRequired: true,
    })

    expect(millionLevelScore).toBeGreaterThan(noHeatScore)
  })
})
