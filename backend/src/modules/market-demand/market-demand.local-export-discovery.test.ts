import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'

const tempDirs: string[] = []

describe('market demand local social export discovery', () => {
  afterEach(async () => {
    vi.unstubAllEnvs()
    vi.resetModules()
    await Promise.all(tempDirs.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true })))
  })

  it('discovers and stages high-confidence ready exports into the collection dropbox', async () => {
    const tempDir = await makeTempDataDir()
    const localRoot = path.join(tempDir, 'local-downloads')
    const sourceId = '11111111-2222-3333-4444-555555555555'
    const recommendedFileName = 'weibo-rank-1-hot-source-11111111.csv'
    const dropFilePath = path.join(
      tempDir,
      'market-demand',
      'exports',
      'weibo-raw',
      recommendedFileName,
    )

    await writeManifest(tempDir, [
      {
        platform: 'weibo',
        sourceId,
        name: 'hot source',
        url: 'https://weibo.com/detail/hot',
        rankingSource: 'weibo hot',
        rank: '1',
        heatScore: '100000',
        recommendedFileName,
        dropFolder: path.dirname(dropFilePath),
        dropFilePath,
        targetCommentRows: 100,
        targetReplyRows: 20,
      },
    ])
    await fs.mkdir(localRoot, { recursive: true })
    await fs.writeFile(
      path.join(localRoot, recommendedFileName),
      csv([
        {
          platform: 'weibo',
          articleUrl: 'https://weibo.com/detail/hot',
          articleTitle: 'hot source',
          author: 'user-a',
          content: 'budget is limited and the workflow needs reply capture',
          replyTo: '',
          publishedAt: '2026-07-12',
        },
        {
          platform: 'weibo',
          articleUrl: 'https://weibo.com/detail/hot',
          articleTitle: 'hot source',
          author: 'user-b',
          content: 'need export comments and second-level replies with resume support',
          replyTo: 'user-a',
          publishedAt: '2026-07-12',
        },
      ]),
      'utf-8',
    )

    const {
      discoverMarketDemandLocalSocialExports,
      stageMarketDemandLocalReadyExports,
    } = await import('./market-demand.local-export-discovery.js')

    const discovery = await discoverMarketDemandLocalSocialExports({ roots: [localRoot] })
    const readyFile = discovery.files.find((file) => file.status === 'ready')

    expect(discovery.ready).toBe(1)
    expect(readyFile).toMatchObject({
      platform: 'weibo',
      normalizedRows: 2,
      articleUrlRows: 2,
      replyRows: 1,
      canStage: true,
      matchMethod: 'recommendedFileName',
      matchConfidence: 'high',
      matchedDropFilePath: dropFilePath,
    })

    const staged = await stageMarketDemandLocalReadyExports({ roots: [localRoot] })

    expect(staged).toMatchObject({
      stagedCount: 1,
      skippedCount: 0,
    })
    await expect(fs.readFile(dropFilePath, 'utf-8')).resolves.toContain('second-level replies')
  })

  it('does not stage ready exports that only have a medium-confidence task-name match', async () => {
    const tempDir = await makeTempDataDir()
    const localRoot = path.join(tempDir, 'local-downloads')
    const dropFilePath = path.join(
      tempDir,
      'market-demand',
      'exports',
      'xiaohongshu-raw',
      'xiaohongshu-rank-1-red-note-topic-22222222.csv',
    )

    await writeManifest(tempDir, [
      {
        platform: 'xiaohongshu',
        sourceId: '22222222-3333-4444-5555-666666666666',
        name: 'red note topic',
        url: 'https://www.xiaohongshu.com/search_result?keyword=topic',
        rankingSource: 'rednote hot',
        rank: '1',
        heatScore: '90000',
        recommendedFileName: path.basename(dropFilePath),
        dropFolder: path.dirname(dropFilePath),
        dropFilePath,
        targetCommentRows: 80,
        targetReplyRows: 16,
      },
    ])
    await fs.mkdir(localRoot, { recursive: true })
    await fs.writeFile(
      path.join(localRoot, 'xiaohongshu-red-note-topic-export.csv'),
      csv([
        {
          platform: 'xiaohongshu',
          articleUrl: 'https://www.xiaohongshu.com/explore/unmatched-note',
          articleTitle: 'red note topic',
          author: 'user-c',
          content: 'need a cheaper plan and clearer comparison before buying',
          replyTo: '',
          publishedAt: '2026-07-12',
        },
      ]),
      'utf-8',
    )

    const {
      discoverMarketDemandLocalSocialExports,
      stageMarketDemandLocalReadyExports,
    } = await import('./market-demand.local-export-discovery.js')

    const discovery = await discoverMarketDemandLocalSocialExports({ roots: [localRoot] })
    const readyFile = discovery.files.find((file) => file.status === 'ready')

    expect(discovery.ready).toBe(1)
    expect(readyFile).toMatchObject({
      canStage: false,
      matchMethod: 'taskNameInFileName',
      matchConfidence: 'medium',
      stagingReason: 'match confidence is medium',
    })

    const staged = await stageMarketDemandLocalReadyExports({ roots: [localRoot] })

    expect(staged).toMatchObject({
      stagedCount: 0,
      skippedCount: 1,
    })
    await expect(fs.stat(dropFilePath)).rejects.toMatchObject({ code: 'ENOENT' })
  })

  it('discovers and stages XLSX collector exports', async () => {
    const tempDir = await makeTempDataDir()
    const localRoot = path.join(tempDir, 'local-downloads')
    const sourceId = '33333333-4444-5555-6666-777777777777'
    const recommendedFileName = 'weibo-rank-1-hot-source-33333333.xlsx'
    const dropFilePath = path.join(
      tempDir,
      'market-demand',
      'exports',
      'weibo-raw',
      recommendedFileName,
    )

    await writeManifest(tempDir, [
      {
        platform: 'weibo',
        sourceId,
        name: 'hot source',
        url: 'https://weibo.com/detail/hot-xlsx',
        rankingSource: 'weibo hot',
        rank: '1',
        heatScore: '100000',
        recommendedFileName,
        dropFolder: path.dirname(dropFilePath),
        dropFilePath,
        targetCommentRows: 100,
        targetReplyRows: 20,
      },
    ])
    await fs.mkdir(localRoot, { recursive: true })
    await fs.writeFile(
      path.join(localRoot, recommendedFileName),
      xlsx([
        ['platform', 'articleUrl', 'articleTitle', 'author', 'content', 'replyTo', 'publishedAt'],
        ['weibo', 'https://weibo.com/detail/hot-xlsx', 'hot source', 'user-a', 'need xlsx comment export support', '', '2026-07-12'],
        ['weibo', 'https://weibo.com/detail/hot-xlsx', 'hot source', 'user-b', 'reply rows must be preserved', 'user-a', '2026-07-12'],
      ]),
    )

    const {
      discoverMarketDemandLocalSocialExports,
      stageMarketDemandLocalReadyExports,
    } = await import('./market-demand.local-export-discovery.js')

    const discovery = await discoverMarketDemandLocalSocialExports({ roots: [localRoot] })
    const readyFile = discovery.files.find((file) => file.fileName === recommendedFileName)

    expect(discovery.ready).toBe(1)
    expect(readyFile).toMatchObject({
      platform: 'weibo',
      normalizedRows: 2,
      articleUrlRows: 2,
      replyRows: 1,
      canStage: true,
      matchMethod: 'recommendedFileName',
      matchedDropFilePath: dropFilePath,
    })

    const staged = await stageMarketDemandLocalReadyExports({ roots: [localRoot] })

    expect(staged).toMatchObject({
      stagedCount: 1,
      skippedCount: 0,
    })
    await expect(fs.stat(dropFilePath)).resolves.toMatchObject({ size: expect.any(Number) })
  })

  it('normalizes XLSX collector exports when staging into a CSV dropbox target', async () => {
    const tempDir = await makeTempDataDir()
    const localRoot = path.join(tempDir, 'local-downloads')
    const sourceId = '44444444-5555-6666-7777-888888888888'
    const sourceFileName = 'weibo-rank-2-hot-source-44444444.xlsx'
    const recommendedFileName = 'weibo-rank-2-hot-source-44444444.csv'
    const dropFilePath = path.join(
      tempDir,
      'market-demand',
      'exports',
      'weibo-raw',
      recommendedFileName,
    )

    await writeManifest(tempDir, [
      {
        platform: 'weibo',
        sourceId,
        name: 'hot source csv target',
        url: 'https://weibo.com/detail/hot-xlsx-to-csv',
        rankingSource: 'weibo hot',
        rank: '2',
        heatScore: '99000',
        recommendedFileName,
        dropFolder: path.dirname(dropFilePath),
        dropFilePath,
        targetCommentRows: 100,
        targetReplyRows: 20,
      },
    ])
    await fs.mkdir(localRoot, { recursive: true })
    await fs.writeFile(
      path.join(localRoot, sourceFileName),
      xlsx([
        ['platform', 'articleUrl', 'articleTitle', 'author', 'content', 'replyTo', 'publishedAt'],
        [
          'weibo',
          'https://weibo.com/detail/hot-xlsx-to-csv',
          'hot source csv target',
          'user-a',
          'xlsx should stage as normalized csv',
          '',
          '2026-07-12',
        ],
        [
          'weibo',
          'https://weibo.com/detail/hot-xlsx-to-csv',
          'hot source csv target',
          'user-b',
          'reply relationship must survive csv staging',
          'user-a',
          '2026-07-12',
        ],
      ]),
    )

    const {
      discoverMarketDemandLocalSocialExports,
      stageMarketDemandLocalReadyExports,
    } = await import('./market-demand.local-export-discovery.js')

    const discovery = await discoverMarketDemandLocalSocialExports({ roots: [localRoot] })
    const readyFile = discovery.files.find((file) => file.fileName === sourceFileName)

    expect(discovery.ready).toBe(1)
    expect(readyFile).toMatchObject({
      platform: 'weibo',
      normalizedRows: 2,
      articleUrlRows: 2,
      replyRows: 1,
      canStage: true,
      matchMethod: 'sourceIdPrefix',
      matchedDropFilePath: dropFilePath,
    })

    const staged = await stageMarketDemandLocalReadyExports({ roots: [localRoot] })

    expect(staged).toMatchObject({
      stagedCount: 1,
      skippedCount: 0,
    })
    const stagedText = await fs.readFile(dropFilePath, 'utf-8')
    expect(stagedText).toContain('articleUrl')
    expect(stagedText).toContain('xlsx should stage as normalized csv')
    expect(stagedText).toContain('reply relationship must survive csv staging')
    expect(stagedText).not.toContain('PK\u0003\u0004')
  })

  it('discovers ready comment exports inside ZIP archives while ignoring archive planning artifacts', async () => {
    const tempDir = await makeTempDataDir()
    const localRoot = path.join(tempDir, 'local-downloads')
    const sourceId = '55555555-6666-7777-8888-999999999999'
    const recommendedFileName = 'weibo-rank-3-hot-source-55555555.csv'
    const dropFilePath = path.join(
      tempDir,
      'market-demand',
      'exports',
      'weibo-raw',
      recommendedFileName,
    )

    await writeManifest(tempDir, [
      {
        platform: 'weibo',
        sourceId,
        name: 'hot source zip return',
        url: 'https://weibo.com/detail/hot-zip-return',
        rankingSource: 'weibo hot',
        rank: '3',
        heatScore: '98000',
        recommendedFileName,
        dropFolder: path.dirname(dropFilePath),
        dropFilePath,
        targetCommentRows: 100,
        targetReplyRows: 20,
      },
    ])
    await fs.mkdir(localRoot, { recursive: true })
    await fs.writeFile(
      path.join(localRoot, 'weibo-return-pack-55555555.zip'),
      zipStore({
        'README.md': '微博 评论 回传说明\n',
        'return-template.csv': 'platform,articleUrl,content\n',
        [`returns/${recommendedFileName}`]: csv([
          {
            platform: 'weibo',
            articleUrl: 'https://weibo.com/detail/hot-zip-return',
            articleTitle: 'hot source zip return',
            author: 'user-a',
            content: 'zip return should be found as a real comment export',
            replyTo: '',
            publishedAt: '2026-07-12',
          },
          {
            platform: 'weibo',
            articleUrl: 'https://weibo.com/detail/hot-zip-return',
            articleTitle: 'hot source zip return',
            author: 'user-b',
            content: 'archive staging should keep reply rows',
            replyTo: 'user-a',
            publishedAt: '2026-07-12',
          },
        ]),
      }),
    )

    const {
      discoverMarketDemandLocalSocialExports,
      stageMarketDemandLocalReadyExports,
    } = await import('./market-demand.local-export-discovery.js')

    const discovery = await discoverMarketDemandLocalSocialExports({ roots: [localRoot] })
    const readyFile = discovery.files.find((file) => file.archiveEntryPath === `returns/${recommendedFileName}`)

    expect(discovery.ready).toBe(1)
    expect(discovery.candidates).toBe(1)
    expect(discovery.ignoredArtifacts).toBe(1)
    expect(readyFile).toMatchObject({
      platform: 'weibo',
      normalizedRows: 2,
      replyRows: 1,
      canStage: true,
      matchMethod: 'recommendedFileName',
      matchedDropFilePath: dropFilePath,
      archiveEntryPath: `returns/${recommendedFileName}`,
    })

    const staged = await stageMarketDemandLocalReadyExports({ roots: [localRoot] })

    expect(staged).toMatchObject({
      stagedCount: 1,
      skippedCount: 0,
    })
    const stagedText = await fs.readFile(dropFilePath, 'utf-8')
    expect(stagedText).toContain('zip return should be found as a real comment export')
    expect(stagedText).toContain('archive staging should keep reply rows')
  })

  it('ignores dispatch pack planning artifacts while keeping real returns discoverable', async () => {
    const tempDir = await makeTempDataDir()
    const dispatchRoot = path.join(
      tempDir,
      'market-demand',
      'dispatch',
      'market-demand-collector-dispatch-pack-20260712',
    )
    const platformDir = path.join(dispatchRoot, '01-weibo')
    const returnsDir = path.join(platformDir, 'returns')
    await fs.mkdir(returnsDir, { recursive: true })
    await fs.writeFile(path.join(dispatchRoot, 'README.md'), '微博 评论 链接\n', 'utf-8')
    await fs.writeFile(path.join(dispatchRoot, '00-all-return-template.csv'), 'platform,articleUrl,content\n', 'utf-8')
    await fs.writeFile(path.join(platformDir, 'run-ledger.md'), '微博 评论 链接\n', 'utf-8')
    await fs.writeFile(path.join(platformDir, 'mediacrawler-keywords.txt'), '微博\n评论\n', 'utf-8')
    await fs.writeFile(path.join(returnsDir, 'README.md'), '微博 评论 链接\n', 'utf-8')
    await fs.writeFile(
      path.join(returnsDir, 'weibo-rank-1-hot-source-11111111.csv'),
      csv([
        {
          platform: 'weibo',
          articleUrl: 'https://weibo.com/detail/hot',
          articleTitle: 'hot source',
          author: 'user-a',
          content: 'need comment reply export with resume support',
          replyTo: '',
          publishedAt: '2026-07-12',
        },
      ]),
      'utf-8',
    )

    const { discoverMarketDemandLocalSocialExports } = await import(
      './market-demand.local-export-discovery.js'
    )

    const discovery = await discoverMarketDemandLocalSocialExports({ roots: [dispatchRoot] })

    expect(discovery.scannedFiles).toBe(6)
    expect(discovery.ignoredArtifacts).toBe(5)
    expect(discovery.candidates).toBe(1)
    expect(discovery.roots[0].candidateFiles).toBe(1)
    expect(discovery.platforms.find((item) => item.platform === 'weibo')).toMatchObject({
      files: 1,
      ready: 1,
      normalizedRows: 1,
    })
  })
})

async function makeTempDataDir(): Promise<string> {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'market-demand-local-export-'))
  tempDirs.push(tempDir)
  vi.stubEnv('DATA_DIR', tempDir)
  vi.resetModules()
  return tempDir
}

async function writeManifest(tempDir: string, rows: unknown[]) {
  const manifestDir = path.join(
    tempDir,
    'market-demand',
    'exports',
    'collection-dropbox',
    '20260712',
  )
  await fs.mkdir(manifestDir, { recursive: true })
  await fs.writeFile(
    path.join(manifestDir, 'collection-dropbox-manifest.json'),
    JSON.stringify({ generatedAt: '2026-07-12T00:00:00.000Z', rows }, null, 2),
    'utf-8',
  )
}

function csv(rows: Record<string, string>[]): string {
  const headers = ['platform', 'articleUrl', 'articleTitle', 'author', 'content', 'replyTo', 'publishedAt']
  return [
    headers.join(','),
    ...rows.map((row) => headers.map((header) => csvCell(row[header] ?? '')).join(',')),
  ].join('\n')
}

function csvCell(value: string): string {
  return /[",\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value
}

function xlsx(rows: string[][]): Buffer {
  return zipStore({
    '[Content_Types].xml':
      '<?xml version="1.0" encoding="UTF-8"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
      '</Types>',
    'xl/workbook.xml':
      '<?xml version="1.0" encoding="UTF-8"?>' +
      '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      '<sheets><sheet name="Sheet1" sheetId="1" r:id="rId1"/></sheets></workbook>',
    'xl/_rels/workbook.xml.rels':
      '<?xml version="1.0" encoding="UTF-8"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
      '</Relationships>',
    'xl/worksheets/sheet1.xml':
      '<?xml version="1.0" encoding="UTF-8"?>' +
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>' +
      rows.map((row, rowIndex) => {
        const rowNumber = rowIndex + 1
        return `<row r="${rowNumber}">${row
          .map((value, columnIndex) => {
            const ref = `${columnName(columnIndex)}${rowNumber}`
            return `<c r="${ref}" t="inlineStr"><is><t>${xml(value)}</t></is></c>`
          })
          .join('')}</row>`
      }).join('') +
      '</sheetData></worksheet>',
  })
}

function zipStore(entries: Record<string, string>): Buffer {
  const localParts: Buffer[] = []
  const centralParts: Buffer[] = []
  let offset = 0
  for (const [name, text] of Object.entries(entries)) {
    const fileName = Buffer.from(name, 'utf8')
    const content = Buffer.from(text, 'utf8')
    const crc = crc32(content)
    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(20, 4)
    local.writeUInt16LE(0, 6)
    local.writeUInt16LE(0, 8)
    local.writeUInt16LE(0, 10)
    local.writeUInt16LE(0, 12)
    local.writeUInt32LE(crc, 14)
    local.writeUInt32LE(content.length, 18)
    local.writeUInt32LE(content.length, 22)
    local.writeUInt16LE(fileName.length, 26)
    local.writeUInt16LE(0, 28)
    localParts.push(local, fileName, content)

    const central = Buffer.alloc(46)
    central.writeUInt32LE(0x02014b50, 0)
    central.writeUInt16LE(20, 4)
    central.writeUInt16LE(20, 6)
    central.writeUInt16LE(0, 8)
    central.writeUInt16LE(0, 10)
    central.writeUInt16LE(0, 12)
    central.writeUInt16LE(0, 14)
    central.writeUInt32LE(crc, 16)
    central.writeUInt32LE(content.length, 20)
    central.writeUInt32LE(content.length, 24)
    central.writeUInt16LE(fileName.length, 28)
    central.writeUInt16LE(0, 30)
    central.writeUInt16LE(0, 32)
    central.writeUInt16LE(0, 34)
    central.writeUInt16LE(0, 36)
    central.writeUInt32LE(0, 38)
    central.writeUInt32LE(offset, 42)
    centralParts.push(central, fileName)
    offset += local.length + fileName.length + content.length
  }
  const centralSize = centralParts.reduce((sum, item) => sum + item.length, 0)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(0, 4)
  end.writeUInt16LE(0, 6)
  end.writeUInt16LE(Object.keys(entries).length, 8)
  end.writeUInt16LE(Object.keys(entries).length, 10)
  end.writeUInt32LE(centralSize, 12)
  end.writeUInt32LE(offset, 16)
  end.writeUInt16LE(0, 20)
  return Buffer.concat([...localParts, ...centralParts, end])
}

function crc32(buffer: Buffer): number {
  let crc = 0xffffffff
  for (const byte of buffer) {
    crc = (crc >>> 8) ^ CRC_TABLE[(crc ^ byte) & 0xff]
  }
  return (crc ^ 0xffffffff) >>> 0
}

const CRC_TABLE = Array.from({ length: 256 }, (_, index) => {
  let crc = index
  for (let bit = 0; bit < 8; bit += 1) {
    crc = crc & 1 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1
  }
  return crc >>> 0
})

function columnName(index: number): string {
  let value = ''
  let current = index + 1
  while (current > 0) {
    const mod = (current - 1) % 26
    value = String.fromCharCode(65 + mod) + value
    current = Math.floor((current - mod) / 26)
  }
  return value
}

function xml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}
