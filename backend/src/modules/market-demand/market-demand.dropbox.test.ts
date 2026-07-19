import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'

describe('market demand collection dropbox', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.resetModules()
  })

  it('keeps files without reply chains in needs-review when replies are targeted', async () => {
    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'market-demand-dropbox-'))
    vi.stubEnv('DATA_DIR', tempDir)
    vi.resetModules()

    const dropFilePath = path.join(tempDir, 'market-demand', 'exports', 'weibo-raw', 'weibo-hot.csv')
    await writeManifest(tempDir, dropFilePath)
    await fs.mkdir(path.dirname(dropFilePath), { recursive: true })
    await fs.writeFile(
      dropFilePath,
      csv([
        ['weibo', 'https://weibo.com/123/Oabc', 'hot topic', 'user-a', 'need price comparison and after-sales clarity', '', '2026-07-13'],
        ['weibo', 'https://weibo.com/123/Oabc', 'hot topic', 'user-b', 'also care whether export can resume after failure', '', '2026-07-13'],
      ]),
      'utf-8',
    )

    const { getMarketDemandDropboxStatus } = await import('./market-demand.dropbox.js')
    const withoutReplies = await getMarketDemandDropboxStatus()

    expect(withoutReplies.summary).toMatchObject({
      filesPresent: 1,
      ready: 0,
      needsReview: 1,
    })
    expect(withoutReplies.tasks[0]).toMatchObject({
      status: 'needs-review',
      normalizedRows: 2,
      articleUrlRows: 2,
      replyRows: 0,
    })
    expect(withoutReplies.tasks[0]?.warnings).toContain('missing reply relationship for task target')

    await fs.writeFile(
      dropFilePath,
      csv([
        ['weibo', 'https://weibo.com/123/Oabc', 'hot topic', 'user-a', 'need price comparison and after-sales clarity', '', '2026-07-13'],
        ['weibo', 'https://weibo.com/123/Oabc', 'hot topic', 'user-b', 'reply export should keep the conversation thread', 'user-a', '2026-07-13'],
      ]),
      'utf-8',
    )

    const withReplies = await getMarketDemandDropboxStatus()

    expect(withReplies.summary).toMatchObject({
      filesPresent: 1,
      ready: 1,
      needsReview: 0,
    })
    expect(withReplies.tasks[0]).toMatchObject({
      status: 'ready',
      normalizedRows: 2,
      articleUrlRows: 2,
      replyRows: 1,
    })

    await fs.rm(tempDir, { recursive: true, force: true })
  })
})

async function writeManifest(tempDir: string, dropFilePath: string) {
  const manifestDir = path.join(tempDir, 'market-demand', 'exports', 'collection-dropbox', '20260713')
  await fs.mkdir(manifestDir, { recursive: true })
  await fs.writeFile(
    path.join(manifestDir, 'collection-dropbox-manifest.json'),
    JSON.stringify(
      {
        generatedAt: '2026-07-13T00:00:00.000Z',
        rows: [
          {
            platform: 'weibo',
            name: 'hot topic',
            url: 'https://weibo.com/123/Oabc',
            rankingSource: 'weibo hot',
            rank: '1',
            heatScore: '100000',
            recommendedFileName: path.basename(dropFilePath),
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
}

function csv(rows: string[][]): string {
  return [
    'platform,articleUrl,articleTitle,author,content,replyTo,publishedAt',
    ...rows.map((row) => row.map(csvCell).join(',')),
  ].join('\n')
}

function csvCell(value: string): string {
  return /[",\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value
}
