import { describe, expect, it } from 'vitest'
import { normalizeCollectorExport } from './market-demand.normalize.js'

describe('market demand collector normalizer', () => {
  it('normalizes native nested MediaCrawler JSON and preserves reply hierarchy', async () => {
    const result = await normalizeCollectorExport(
      'xiaohongshu-native.json',
      Buffer.from(
        JSON.stringify({
          data: {
            comments: [
              {
                comment_id: 'c-root-001',
                note_id: '66aabbcc0000000012345678',
                xsec_token: 'sample_xsec_token',
                source_keyword: '装修 避坑 预算',
                nickname: 'sample-owner',
                content: '想先看一份预算清单，怕签合同后不断加项。',
                create_time: 1783752600,
                parent_comment_id: '0',
                sub_comment_count: '2',
              },
              {
                comment_id: 'c-reply-001',
                note_id: '66aabbcc0000000012345678',
                xsec_token: 'sample_xsec_token',
                source_keyword: '装修 避坑 预算',
                nickname: 'sample-replier',
                content: '最好把材料品牌、面积、人工费拆开，不然不好比价。',
                create_time: 1783752660,
                parent_comment_id: 'c-root-001',
                sub_comment_count: '0',
              },
            ],
          },
        }),
        'utf8',
      ),
      {
        platform: 'xiaohongshu',
        sourceName: 'MediaCrawler native sample',
        rankingSource: 'authorized collector sample',
      },
    )

    expect(result.rawRows).toBe(2)
    expect(result.normalizedRows).toBe(2)
    expect(result.skippedRows).toBe(0)
    expect(result.rows[0]).toMatchObject({
      platform: 'xiaohongshu',
      sourceName: '装修 避坑 预算',
      articleUrl: 'https://www.xiaohongshu.com/explore/66aabbcc0000000012345678?xsec_token=sample_xsec_token',
      author: 'sample-owner',
      publishedAt: '2026-07-11',
      replyTo: '',
    })
    expect(result.rows[1]).toMatchObject({
      articleUrl: 'https://www.xiaohongshu.com/explore/66aabbcc0000000012345678?xsec_token=sample_xsec_token',
      author: 'sample-replier',
      replyTo: 'c-root-001',
    })
  })

  it('normalizes common MediaCrawler JSONL platform ids into traceable URLs', async () => {
    const jsonl = [
      {
        platform: 'weibo',
        source_keyword: 'phone recommendation budget',
        note_id: 'Oabc123456',
        user_id: '1234567890',
        nickname: 'sample-user-a',
        comment_content: 'Need a stable phone under 3000, battery and after-sales matter most.',
        create_date_time: '2026-07-11 09:30:00',
        comment_like_count: '18',
        parent_comment_id: '',
      },
      {
        platform: 'douyin',
        source_keyword: 'AI tools recommendation review',
        aweme_id: '7380000000000000000',
        nickname: 'sample-user-c',
        text: 'Can it export comments and replies to Excel? Need a team dashboard.',
        comment_time: '2026-07-11',
        sub_comment_count: '3',
        parent_id: 'root-2',
      },
      {
        platform: 'kuaishou',
        source_keyword: 'test review avoid pitfalls recommendation',
        video_id: '3xtgrbz3q9c5fuw',
        user_name: 'sample-user-d',
        comment_text: 'Need comments plus second-level replies, and resume from breakpoint after failure.',
        publish_time: '2026-07-11T11:00:00Z',
        comments_count: '6',
        root_id: 'root-3',
      },
    ].map((row) => JSON.stringify(row)).join('\n')

    const result = await normalizeCollectorExport('mediacrawler.jsonl', Buffer.from(jsonl, 'utf8'), {
      platform: 'weibo',
      sourceName: 'MediaCrawler JSONL sample',
      rankingSource: 'authorized collector sample',
    })

    expect(result.rawRows).toBe(3)
    expect(result.normalizedRows).toBe(3)
    expect(result.rows.map((row) => row.articleUrl)).toEqual([
      'https://weibo.com/1234567890/Oabc123456',
      'https://www.douyin.com/video/7380000000000000000',
      'https://www.kuaishou.com/short-video/3xtgrbz3q9c5fuw',
    ])
    expect(result.rows.map((row) => row.replyTo)).toEqual(['', 'root-2', 'root-3'])
  })

  it('normalizes Octopus-style Chinese CSV headers and platform labels', async () => {
    const csv = [
      '平台,当前页面网址,页面标题,用户昵称,评论文本,父评论ID,点赞数,采集时间,搜索词',
      '小红书,https://www.xiaohongshu.com/explore/abc123,装修避坑清单,预算焦虑用户,有没有低预算也能避坑的材料清单,顶级,12,2026-07-12 09:00:00,装修 避坑 预算',
      '小红书,https://www.xiaohongshu.com/explore/abc123,装修避坑清单,装修答主,先把材料品牌和人工费拆开，不然后面不好比价,root-001,8,2026-07-12 09:05:00,装修 避坑 预算',
    ].join('\n')

    const result = await normalizeCollectorExport('octopus-export.csv', Buffer.from(csv, 'utf8'), {
      platform: 'other',
      sourceName: 'Octopus export sample',
      rankingSource: 'authorized collector sample',
    })

    expect(result.rawRows).toBe(2)
    expect(result.normalizedRows).toBe(2)
    expect(result.rows[0]).toMatchObject({
      platform: 'xiaohongshu',
      sourceName: '装修 避坑 预算',
      articleTitle: '装修避坑清单',
      articleUrl: 'https://www.xiaohongshu.com/explore/abc123',
      author: '预算焦虑用户',
      content: '有没有低预算也能避坑的材料清单',
      replyTo: '',
      heatScore: '12',
    })
    expect(result.rows[1]).toMatchObject({
      platform: 'xiaohongshu',
      author: '装修答主',
      replyTo: 'root-001',
      heatScore: '8',
    })
  })
})
