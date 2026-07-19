import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'

const tempDirs: string[] = []

describe('market demand collector dispatch returns', () => {
  afterEach(async () => {
    vi.unstubAllEnvs()
    vi.resetModules()
    await Promise.all(tempDirs.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true })))
  })

  it('accepts a ZIP containing native MediaCrawler JSON by matching platform ids to seed URLs', async () => {
    const dataDir = await makeTempDir()
    vi.stubEnv('DATA_DIR', dataDir)
    vi.resetModules()

    const { expectedFileName, noteId, returnsDir } = await createXhsDispatchFixture(dataDir)

    const { buildMarketDemandCollectorDispatchPackZip } = await import('./market-demand.collector-dispatch-pack.js')
    const zipRoot = await makeTempDir()
    const nativeJsonPath = path.join(zipRoot, 'native-xhs.json')
    await fs.writeFile(
      nativeJsonPath,
      JSON.stringify({
        data: {
          comments: [
            {
              comment_id: 'c-root-001',
              note_id: noteId,
              xsec_token: 'sample_xsec_token',
              platform: 'xiaohongshu',
              source_keyword: '装修 避坑 预算',
              nickname: 'sample-owner',
              content: '想先看一份预算清单，怕签合同后不断加项。',
              create_time: 1783752600,
              parent_comment_id: '0',
              sub_comment_count: '1',
            },
            {
              comment_id: 'c-reply-001',
              note_id: noteId,
              xsec_token: 'sample_xsec_token',
              platform: 'xiaohongshu',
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
    )
    const nativeStats = await fs.stat(nativeJsonPath)
    const zip = await buildMarketDemandCollectorDispatchPackZip({
      generatedAt: '2026-07-12T00:00:00.000Z',
      objective: '客户需求报告',
      completionStatus: 'incomplete',
      outputDir: zipRoot,
      summary: {
        platforms: 1,
        seeds: 1,
        queued: 1,
        stalled: 0,
        partial: 0,
        completed: 0,
        targetCommentRows: 2,
        targetReplyRows: 1,
      },
      files: [{ label: 'native-xhs.json', path: nativeJsonPath, bytes: nativeStats.size }],
      platforms: [],
    })

    const { uploadMarketDemandCollectorDispatchReturnFiles } = await import('./market-demand.collector-dispatch-returns.js')
    const result = await uploadMarketDemandCollectorDispatchReturnFiles([
      {
        originalname: 'collector-return.zip',
        buffer: zip.buffer,
        size: zip.buffer.byteLength,
      },
    ])

    expect(result).toMatchObject({
      rawFiles: 1,
      archiveCount: 1,
      expandedFileCount: 1,
      acceptedCount: 1,
      skippedCount: 0,
    })
    expect(result.writtenFiles[0]).toMatchObject({
      originalFileName: 'collector-return.zip/native-xhs.json',
      sourceArchive: 'collector-return.zip',
      expectedFileName,
      platform: 'xiaohongshu',
      seedId: 'xhs-seed-001',
      matchMethod: 'content-url',
    })
    expect(result.returns.summary).toMatchObject({
      expected: 1,
      found: 1,
      ready: 1,
      missing: 0,
      needsReview: 0,
    })
    const normalizedReturn = await fs.readFile(path.join(returnsDir, expectedFileName), 'utf8')
    expect(normalizedReturn).toContain('https://www.xiaohongshu.com/explore/66aabbcc0000000012345678?xsec_token=sample_xsec_token')
    expect(normalizedReturn).toContain('c-root-001')
  })

  it('skips seed/template files before writing returns when the dispatch ZIP is uploaded by mistake', async () => {
    const dataDir = await makeTempDir()
    vi.stubEnv('DATA_DIR', dataDir)
    vi.resetModules()

    const { expectedFileName, returnsDir, seedUrl } = await createXhsDispatchFixture(dataDir)
    const { buildMarketDemandCollectorDispatchPackZip } = await import('./market-demand.collector-dispatch-pack.js')
    const zipRoot = await makeTempDir()
    const seedFilePath = path.join(zipRoot, '00-all-mediacrawler-seeds.csv')
    await fs.writeFile(
      seedFilePath,
      csv([
        {
          platform: 'xiaohongshu',
          seedId: 'xhs-seed-001',
          taskName: '装修 避坑 预算',
          seedUrl,
          keyword: '装修 避坑 预算',
          recommendedOutputFileName: expectedFileName,
          dropFilePath: path.join(dataDir, 'market-demand', 'exports', 'xiaohongshu-raw', expectedFileName),
        },
      ]),
      'utf8',
    )
    const seedStats = await fs.stat(seedFilePath)
    const zip = await buildMarketDemandCollectorDispatchPackZip({
      generatedAt: '2026-07-12T00:00:00.000Z',
      objective: '客户需求报告',
      completionStatus: 'incomplete',
      outputDir: zipRoot,
      summary: {
        platforms: 1,
        seeds: 1,
        queued: 1,
        stalled: 0,
        partial: 0,
        completed: 0,
        targetCommentRows: 2,
        targetReplyRows: 1,
      },
      files: [{ label: '00-all-mediacrawler-seeds.csv', path: seedFilePath, bytes: seedStats.size }],
      platforms: [],
    })

    const { uploadMarketDemandCollectorDispatchReturnFiles } = await import('./market-demand.collector-dispatch-returns.js')
    const result = await uploadMarketDemandCollectorDispatchReturnFiles([
      {
        originalname: 'dispatch-pack.zip',
        buffer: zip.buffer,
        size: zip.buffer.byteLength,
      },
    ])

    expect(result).toMatchObject({
      rawFiles: 1,
      archiveCount: 1,
      expandedFileCount: 1,
      acceptedCount: 0,
      skippedCount: 1,
    })
    expect(result.skippedFiles[0]).toMatchObject({
      originalFileName: 'dispatch-pack.zip/00-all-mediacrawler-seeds.csv',
      sourceArchive: 'dispatch-pack.zip',
    })
    expect(result.skippedFiles[0]?.reason).toContain('没有可用评论/回复正文')
    await expect(fs.stat(path.join(returnsDir, expectedFileName))).rejects.toMatchObject({ code: 'ENOENT' })
  })

  it('previews matched collector returns in dry-run mode without writing into returns', async () => {
    const dataDir = await makeTempDir()
    vi.stubEnv('DATA_DIR', dataDir)
    vi.resetModules()

    const { expectedFileName, returnsDir, seedUrl } = await createXhsDispatchFixture(dataDir)
    const { uploadMarketDemandCollectorDispatchReturnFiles } = await import('./market-demand.collector-dispatch-returns.js')
    const result = await uploadMarketDemandCollectorDispatchReturnFiles(
      [
        {
          originalname: expectedFileName,
          buffer: Buffer.from(
            csv([
              {
                articleUrl: seedUrl,
                author: 'sample-author',
                content: '想看真实评论和避坑经验，预算别再被隐形加项拖高。',
                publishedAt: '2026-07-12 10:00',
              },
            ]),
            'utf8',
          ),
          size: 120,
        },
      ],
      { dryRun: true },
    )

    expect(result).toMatchObject({
      dryRun: true,
      acceptedCount: 1,
      skippedCount: 0,
    })
    expect(result.writtenFiles[0]).toMatchObject({
      expectedFileName,
      platform: 'xiaohongshu',
      seedId: 'xhs-seed-001',
      matchMethod: 'file-name',
    })
    expect(result.returns.summary).toMatchObject({
      expected: 1,
      found: 0,
      missing: 1,
    })
    await expect(fs.stat(path.join(returnsDir, expectedFileName))).rejects.toMatchObject({ code: 'ENOENT' })
  })

  it('accepts MediaCrawler JSONL under a seed-id folder when the file name is generic', async () => {
    const dataDir = await makeTempDir()
    vi.stubEnv('DATA_DIR', dataDir)
    vi.resetModules()

    const { expectedFileName, noteId, returnsDir } = await createXhsDispatchFixture(dataDir)
    const jsonl = [
      {
        platform: 'xiaohongshu',
        note_id: noteId,
        xsec_token: 'path_match_token',
        nickname: 'path-match-author',
        comment_content: 'Buyer asks how to export all comments and replies, including resume after an interrupted run.',
        create_time: 1783752600,
        parent_comment_id: '0',
      },
    ]
      .map((row) => JSON.stringify(row))
      .join('\n')
    const buffer = Buffer.from(jsonl, 'utf8')

    const { uploadMarketDemandCollectorDispatchReturnFiles } = await import('./market-demand.collector-dispatch-returns.js')
    const result = await uploadMarketDemandCollectorDispatchReturnFiles([
      {
        originalname: 'mediacrawler-output/xhs-seed-001/xhs/jsonl/detail_comments_20260713.jsonl',
        buffer,
        size: buffer.byteLength,
      },
    ])

    expect(result).toMatchObject({
      acceptedCount: 1,
      skippedCount: 0,
    })
    expect(result.writtenFiles[0]).toMatchObject({
      originalFileName: 'mediacrawler-output/xhs-seed-001/xhs/jsonl/detail_comments_20260713.jsonl',
      expectedFileName,
      platform: 'xiaohongshu',
      seedId: 'xhs-seed-001',
      matchMethod: 'seed-id',
    })
    expect(result.returns.summary).toMatchObject({
      expected: 1,
      found: 1,
      ready: 1,
      missing: 0,
    })
    const normalizedReturn = await fs.readFile(path.join(returnsDir, expectedFileName), 'utf8')
    expect(normalizedReturn).toContain('https://www.xiaohongshu.com/explore/66aabbcc0000000012345678?xsec_token=path_match_token')
    expect(normalizedReturn).toContain('Buyer asks how to export all comments and replies')
  })
})

async function createXhsDispatchFixture(dataDir: string) {
  const dispatchRoot = path.join(dataDir, 'market-demand', 'dispatch', 'market-demand-collector-dispatch-pack-20260712')
  const platformDir = path.join(dispatchRoot, '01-xiaohongshu')
  const returnsDir = path.join(platformDir, 'returns')
  const dropFilePath = path.join(dataDir, 'market-demand', 'exports', 'xiaohongshu-raw', 'xiaohongshu-native-return.csv')
  const expectedFileName = 'xiaohongshu-native-return.csv'
  const noteId = '66aabbcc0000000012345678'
  const seedUrl = `https://www.xiaohongshu.com/explore/${noteId}?xsec_token=seed_token`

  await fs.mkdir(returnsDir, { recursive: true })
  await fs.writeFile(
    path.join(platformDir, 'seeds.csv'),
    csv([
      {
        seedId: 'xhs-seed-001',
        taskName: '装修 避坑 预算',
        seedUrl,
        rankingSource: '小红书热榜',
        rank: '1',
        heatScore: '90000',
        recommendedOutputFileName: expectedFileName,
        dropFilePath,
      },
    ]),
    'utf8',
  )
  await fs.writeFile(
    path.join(dispatchRoot, 'manifest.json'),
    `${JSON.stringify({
      generatedAt: '2026-07-12T00:00:00.000Z',
      objective: '客户需求报告',
      completionStatus: 'incomplete',
      outputDir: dispatchRoot,
      summary: {
        platforms: 1,
        seeds: 1,
        queued: 1,
        stalled: 0,
        partial: 0,
        completed: 0,
        targetCommentRows: 2,
        targetReplyRows: 1,
      },
      files: [],
      platforms: [
        {
          platform: 'xiaohongshu',
          label: '小红书',
          directory: platformDir,
          seedCount: 1,
          targetCommentRows: 2,
          targetReplyRows: 1,
          returnTemplateRows: 2,
          files: [],
        },
      ],
    }, null, 2)}\n`,
    'utf8',
  )
  return { dispatchRoot, platformDir, returnsDir, dropFilePath, expectedFileName, noteId, seedUrl }
}

async function makeTempDir(): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'market-demand-dispatch-returns-'))
  tempDirs.push(dir)
  return dir
}

function csv(rows: Array<Record<string, string>>): string {
  const headers = Object.keys(rows[0] ?? {})
  return `${[headers.join(','), ...rows.map((row) => headers.map((header) => csvCell(row[header])).join(','))].join('\n')}\n`
}

function csvCell(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value
}
