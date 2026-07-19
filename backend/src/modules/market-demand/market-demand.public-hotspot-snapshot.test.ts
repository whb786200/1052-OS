import { describe, expect, it } from 'vitest'
import {
  blockedOrLoginReason,
  parseXiaohongshuHomeHotspots,
  parseTophubHomeHotspots,
  renderMarketDemandPublicHotspotReplacementCsv,
  type MarketDemandPublicHotspotCandidate,
} from './market-demand.public-hotspot-snapshot.js'
import type { MarketDemandTrafficRadarTouchpoint } from './market-demand.traffic-radar-matrix.js'

const TOPHUB_SAMPLE = `
<div class="cc-cd" id="node-weibo">
  <div class="cc-cd-lb"><img src="s.weibo.com.png"><span> 微博 </span></div>
  <span class="cc-cd-sb-st"> 热搜榜 </span>
  <div class="cc-cd-cb-l nano-content">
    <a href="https://s.weibo.com/weibo?q=%23topic-a%23" target="_blank" itemid="1">
      <div class="cc-cd-cb-ll">
        <span class="s h">1</span>
        <span class="t">热搜 A</span>
        <span class="e">200万</span>
      </div>
    </a>
    <a href="/weibo?q=%23topic-b%23" target="_blank" itemid="2">
      <div class="cc-cd-cb-ll">
        <span class="s ">2</span>
        <span class="t">热搜 B &amp; 诉求</span>
        <span class="e">100万</span>
      </div>
    </a>
  </div>
</div>
<div class="cc-cd" id="node-douyin">
  <div class="cc-cd-lb"><span> 抖音 </span></div>
  <span class="cc-cd-sb-st"> 总榜 </span>
  <div class="cc-cd-cb-l nano-content">
    <a href="https://www.douyin.com/hot/1" target="_blank" itemid="3">
      <div class="cc-cd-cb-ll">
        <span class="s h">1</span>
        <span class="t">抖音热点</span>
        <span class="e">999万</span>
      </div>
    </a>
  </div>
</div>
<div class="cc-cd" id="node-ignored">
  <div class="cc-cd-lb"><span> 微博 </span></div>
  <span class="cc-cd-sb-st"> 明星榜 </span>
  <a href="https://example.com/ignored"><span class="s">1</span><span class="t">忽略</span><span class="e">1</span></a>
</div>
`

function touchpoint(overrides: Partial<MarketDemandTrafficRadarTouchpoint>): MarketDemandTrafficRadarTouchpoint {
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

describe('market demand public hotspot snapshot', () => {
  it('extracts public Xiaohongshu explore notes from the home page', () => {
    const candidates = parseXiaohongshuHomeHotspots(
      `
        <a href="/explore/644b829000000000140264de"></a>
        <a href="/explore/644b829000000000140264de?xsec_token=abc&amp;xsec_source=">
          挑战不开店做100个蛋糕-连载volg 11！
        </a>
        <a href="/explore/648338d300000000130309a3?xsec_token=def">
          夏天通勤包怎么选
        </a>
      `,
      {
        collectedAt: '2026-07-12T00:00:00.000Z',
        limitPerPlatform: 10,
        rankingSource: '小红书公开首页测试',
        sourceUrl: 'https://www.xiaohongshu.com/',
      },
    )

    expect(candidates).toHaveLength(2)
    expect(candidates.map((item) => item.platform)).toEqual(['xiaohongshu', 'xiaohongshu'])
    expect(candidates[0].title).toBe('挑战不开店做100个蛋糕-连载volg 11！')
    expect(candidates[0].url).toBe(
      'https://www.xiaohongshu.com/explore/644b829000000000140264de?xsec_token=abc&xsec_source=',
    )
    expect(candidates[0].heatScore).toBe('public-home')
  })

  it('extracts public hotspot candidates from supported Tophub cards', () => {
    const candidates = parseTophubHomeHotspots(TOPHUB_SAMPLE, {
      collectedAt: '2026-07-12T00:00:00.000Z',
      limitPerPlatform: 2,
      rankingSource: '今日热榜测试',
      sourceUrl: 'https://tophub.today/',
    })

    expect(candidates).toHaveLength(3)
    expect(candidates.map((item) => item.platform)).toEqual(['weibo', 'weibo', 'douyin'])
    expect(candidates[1].title).toBe('热搜 B & 诉求')
    expect(candidates[1].url).toBe('https://tophub.today/weibo?q=%23topic-b%23')
    expect(candidates.find((item) => item.title === '忽略')).toBeUndefined()
  })

  it('detects login and verification pages without treating normal pages as blocked', () => {
    expect(blockedOrLoginReason('<title>Sina Visitor System</title>')).toContain('微博返回访客系统')
    expect(blockedOrLoginReason('<html>请完成验证码安全验证</html>')).toContain('验证码')
    expect(blockedOrLoginReason('<html><a>登录</a><h1>快手热榜</h1></html>')).toBe('')
  })

  it('renders a touchpoint replacement csv mapped to radar slots', () => {
    const candidate: MarketDemandPublicHotspotCandidate = {
      id: 'weibo-hot-summary:1:test',
      platform: 'weibo',
      platformLabel: '微博',
      radarSourceId: 'weibo-hot-summary',
      radarSourceName: '微博热搜榜 / 实时热点',
      rankingSource: '今日热榜测试',
      sourceUrl: 'https://tophub.today/',
      rank: '1',
      title: '热搜 A',
      url: 'https://s.weibo.com/weibo?q=%23topic-a%23',
      heatScore: '200万',
      collectedAt: '2026-07-12T00:00:00.000Z',
      evidenceUse: 'seed-only',
      complianceNote: '榜单只作为选题入口；评论和回复必须回到原平台授权导出。',
    }

    const csv = renderMarketDemandPublicHotspotReplacementCsv([candidate], [touchpoint({})])

    expect(csv).toContain('matrix-open:weibo-hot-summary-01')
    expect(csv).toContain('public-hotspot-snapshot')
    expect(csv).toContain('热搜 A')
    expect(csv).toContain('weibo-rank-1-热搜-A-')
    expect(csv).not.toContain('weibo-hot.csv')
  })
})
