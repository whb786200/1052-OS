import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { marked } from '../frontend/node_modules/marked/lib/marked.esm.js'
import { chromium } from '../frontend/node_modules/playwright/index.mjs'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const seriesRoot = path.join(repoRoot, 'docs', 'media-assistant-series')
const packageRoot = path.join(seriesRoot, 'packages')
const entries = JSON.parse(await fs.readFile(path.join(seriesRoot, 'series.json'), 'utf8'))

marked.use({ gfm: true, breaks: false })

async function firstExistingPath(candidates) {
  for (const candidate of candidates.filter(Boolean)) {
    try {
      await fs.access(candidate)
      return candidate
    } catch {
      // Continue to the next installed browser candidate.
    }
  }
  return undefined
}

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

function articleHtml(entry, markdown) {
  const body = marked.parse(markdown)
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${escapeHtml(entry.title)}</title>
  <style>
    *{box-sizing:border-box}
    body{margin:0;overflow-x:hidden;background:#f5f7f6;color:#1b2521;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","Microsoft YaHei",sans-serif;line-height:1.82}
    main{box-sizing:border-box;max-width:760px;margin:0 auto;background:#fff;padding:28px 30px 48px}
    .series{margin:0 0 18px;color:#087f4f;font-size:13px;font-weight:700}
    .cover{display:block;width:100%;height:auto;margin:0 0 28px;border-radius:6px}
    h1{margin:0 0 24px;font-size:30px;line-height:1.35;color:#102019}
    h2{margin:38px 0 14px;padding-left:12px;border-left:4px solid #00a968;font-size:22px;line-height:1.45;color:#102019}
    p{margin:14px 0;font-size:16px}
    strong{color:#087f4f}
    blockquote{margin:28px 0 0;padding:16px 18px;border-left:3px solid #00a968;background:#f1f8f4;color:#4a5e54;font-size:14px}
    blockquote p{margin:0;font-size:14px}
    table{display:block;width:100%;max-width:100%;overflow-x:auto;margin:20px 0;border-collapse:collapse;font-size:14px}
    th,td{padding:10px 11px;border:1px solid #d8e3dd;text-align:left;vertical-align:top}
    th{background:#edf7f1;color:#0c633f;font-weight:700}
    code{padding:2px 5px;border-radius:3px;background:#edf2ef;color:#0b6841;font-family:Consolas,monospace;font-size:.92em}
    pre{overflow:auto;margin:18px 0;padding:14px 16px;background:#0d1813;color:#d7efe3;border-radius:6px}
    pre code{padding:0;background:transparent;color:inherit}
    hr{border:0;border-top:1px solid #dce5e0;margin:32px 0}
    @media(max-width:640px){main{padding:20px 18px 36px}h1{font-size:26px}h2{font-size:20px}table{font-size:12px}th,td{padding:8px}}
  </style>
</head>
<body>
  <main>
    <div class="series">媒讯助手 · WHB 蜘蛛王媒体雷达系列</div>
    <img class="cover" src="cover.png" alt="${escapeHtml(entry.title)}">
    ${body}
  </main>
</body>
</html>`
}

function coverHtml(entry, index) {
  const platformNodes = [
    ['公众号', -67, -94], ['微博', 4, -116], ['小红书', 76, -88], ['抖音', 108, -20],
    ['快手', 82, 58], ['B站', 12, 92], ['知乎', -65, 69], ['其他', -108, -8],
  ]
  const nodes = platformNodes.map(([label, x, y], nodeIndex) => {
    const length = Math.sqrt(x * x + y * y)
    const angle = Math.atan2(y, x) * 180 / Math.PI
    return `<div class="leg" style="width:${length}px;transform:rotate(${angle}deg)"></div>
      <div class="node ${nodeIndex < 5 ? 'active' : ''}" style="transform:translate(${x}px,${y}px)"><span>${label}</span></div>`
  }).join('')

  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><style>
  *{box-sizing:border-box}html,body{margin:0;width:900px;height:383px;overflow:hidden;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","Microsoft YaHei",sans-serif;background:#06100c}
  .cover{position:relative;width:900px;height:383px;overflow:hidden;background:radial-gradient(circle at 77% 48%,rgba(0,214,128,.14),transparent 28%),linear-gradient(135deg,#071711,#050908 70%)}
  .grid{position:absolute;inset:0;opacity:.16;background-image:linear-gradient(rgba(0,201,120,.25) 1px,transparent 1px),linear-gradient(90deg,rgba(0,201,120,.25) 1px,transparent 1px);background-size:32px 32px}
  .copy{position:absolute;z-index:3;left:54px;top:48px;width:550px;color:#effff7}
  .brand{font-size:15px;font-weight:800;color:#18d98b}.brand b{display:inline-block;margin-right:10px;padding:5px 9px;border:1px solid rgba(24,217,139,.65);color:#fff}
  h1{margin:35px 0 14px;max-width:540px;font-size:45px;line-height:1.14;font-weight:900}
  .digest{max-width:520px;color:rgba(239,255,247,.62);font-size:18px;line-height:1.55}
  .number{position:absolute;left:55px;bottom:35px;color:#18d98b;font:700 14px/1 Consolas,monospace}
  .radar{position:absolute;right:10px;top:22px;width:292px;height:292px;border:1px solid rgba(24,217,139,.16);border-radius:50%;z-index:2}
  .radar:before,.radar:after{content:"";position:absolute;inset:36px;border:1px solid rgba(24,217,139,.13);border-radius:50%}.radar:after{inset:72px}
  .cross-x,.cross-y{position:absolute;background:rgba(24,217,139,.10)}.cross-x{left:0;right:0;top:50%;height:1px}.cross-y{top:0;bottom:0;left:50%;width:1px}
  .spider{position:absolute;left:146px;top:146px;width:0;height:0}
  .body{position:absolute;left:-42px;top:-51px;width:84px;height:102px;border:2px solid #16d984;border-radius:42px;background:rgba(0,81,48,.72);box-shadow:0 0 28px rgba(0,224,134,.26);z-index:3}
  .eyes{display:flex;justify-content:center;gap:14px;margin-top:18px}.eye{width:18px;height:18px;border-radius:50%;background:#f7fff9;box-shadow:inset 0 0 0 5px #1d2924}
  .whb{margin-top:7px;text-align:center;color:#18d98b;font:800 24px/1 Consolas,monospace}
  .leg{position:absolute;left:0;top:0;height:2px;transform-origin:left;background:linear-gradient(90deg,#16d984,rgba(22,217,132,.15));z-index:1}
  .node{position:absolute;left:-7px;top:-7px;width:14px;height:14px;border:2px solid #668178;border-radius:50%;background:#09110e;z-index:2}.node.active{border-color:#f2bd19;box-shadow:0 0 10px rgba(242,189,25,.35)}
  .node span{position:absolute;left:50%;top:-24px;transform:translateX(-50%);white-space:nowrap;color:rgba(235,255,246,.52);font-size:11px}.node.active span{color:#f2bd19}
  .footer{position:absolute;right:48px;bottom:28px;color:rgba(239,255,247,.38);font:12px/1.2 Consolas,monospace;z-index:3}
</style></head><body><div class="cover"><div class="grid"></div><div class="copy"><div class="brand"><b>WHB</b>媒讯助手 · 蜘蛛王媒体雷达</div><h1>${escapeHtml(entry.title)}</h1><div class="digest">${escapeHtml(entry.digest)}</div></div><div class="number">SERIES ${String(index + 1).padStart(2, '0')} / ${String(entries.length).padStart(2, '0')}</div><div class="radar"><div class="cross-x"></div><div class="cross-y"></div><div class="spider">${nodes}<div class="body"><div class="eyes"><i class="eye"></i><i class="eye"></i></div><div class="whb">WHB</div></div></div></div><div class="footer">MEDIA RADAR · COMMENT INSIGHTS · DEMAND COCKPIT</div></div></body></html>`
}

await fs.rm(packageRoot, { recursive: true, force: true })
await fs.mkdir(packageRoot, { recursive: true })

for (let index = 0; index < entries.length; index += 1) {
  const entry = entries[index]
  const sourcePath = path.join(seriesRoot, entry.source)
  const markdown = await fs.readFile(sourcePath, 'utf8')
  const outputDir = path.join(packageRoot, entry.slug)
  await fs.mkdir(outputDir, { recursive: true })
  await fs.writeFile(path.join(outputDir, 'article.md'), markdown, 'utf8')
  await fs.writeFile(path.join(outputDir, 'wechat.html'), articleHtml(entry, markdown), 'utf8')
  await fs.writeFile(path.join(outputDir, 'cover.html'), coverHtml(entry, index), 'utf8')
  await fs.writeFile(path.join(outputDir, 'manifest.json'), JSON.stringify({
    title: entry.title,
    digest: entry.digest,
    author: 'WHB',
    cover_image: 'cover.png',
    outputs: { wechat: { html: 'wechat.html' } },
  }, null, 2) + '\n', 'utf8')
}

const browserExecutable = await firstExistingPath([
  process.env.EDGE_PATH,
  process.platform === 'win32' ? 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe' : undefined,
  process.platform === 'win32' ? 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe' : undefined,
])
const browser = await chromium.launch({ headless: true, executablePath: browserExecutable })
try {
  const page = await browser.newPage({ viewport: { width: 900, height: 383 }, deviceScaleFactor: 2 })
  for (const entry of entries) {
    const outputDir = path.join(packageRoot, entry.slug)
    await page.goto(pathToFileURL(path.join(outputDir, 'cover.html')).href, { waitUntil: 'load' })
    await page.screenshot({ path: path.join(outputDir, 'cover.png'), fullPage: false })
  }
} finally {
  await browser.close()
}

const indexCards = entries.map((entry, index) => `<article><img src="${entry.slug}/cover.png" alt="${escapeHtml(entry.title)}"><div><span>${String(index + 1).padStart(2, '0')}</span><h2>${escapeHtml(entry.title)}</h2><p>${escapeHtml(entry.digest)}</p><a href="${entry.slug}/wechat.html">打开公众号预览</a></div></article>`).join('')
const indexHtml = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>媒讯助手系列文章</title><style>*{box-sizing:border-box}body{margin:0;overflow-x:hidden;background:#07110d;color:#effff7;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","Microsoft YaHei",sans-serif}main{width:100%;max-width:1100px;margin:auto;padding:42px 24px 72px}header{margin-bottom:34px}h1{overflow-wrap:anywhere;font-size:40px;margin:0 0 12px}header p{color:#8eaaa0}section{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:18px}article{min-width:0;overflow:hidden;border:1px solid #1b3f31;background:#0a1812;border-radius:6px}article img{display:block;width:100%;height:auto}article div{min-width:0;padding:18px 20px 22px}span{color:#18d98b;font:700 13px Consolas,monospace}h2{overflow-wrap:anywhere;font-size:21px;margin:8px 0 9px}article p{min-height:48px;overflow-wrap:anywhere;color:#8eaaa0;line-height:1.6}a{color:#18d98b;text-decoration:none;font-weight:700}@media(max-width:760px){main{padding:28px 16px 56px}section{grid-template-columns:minmax(0,1fr)}h1{font-size:31px}}</style></head><body><main><header><h1>媒讯助手：WHB 蜘蛛王媒体雷达</h1><p>从采集断点到客户需求驾驶舱，9 篇真实建设记录。</p></header><section>${indexCards}</section></main></body></html>`
await fs.writeFile(path.join(packageRoot, 'index.html'), indexHtml, 'utf8')

const verificationBrowser = await chromium.launch({ headless: true, executablePath: browserExecutable })
try {
  const targets = [
    path.join(packageRoot, 'index.html'),
    ...entries.map(entry => path.join(packageRoot, entry.slug, 'wechat.html')),
  ]
  for (const width of [390, 900]) {
    const page = await verificationBrowser.newPage({ viewport: { width, height: 1200 } })
    for (const target of targets) {
      await page.goto(pathToFileURL(target).href, { waitUntil: 'load' })
      const metrics = await page.evaluate(() => ({
        innerWidth: window.innerWidth,
        scrollWidth: document.documentElement.scrollWidth,
      }))
      if (metrics.scrollWidth > metrics.innerWidth + 1) {
        throw new Error(`Horizontal overflow at ${width}px: ${target} (${metrics.scrollWidth} > ${metrics.innerWidth})`)
      }
    }
    await page.close()
  }
} finally {
  await verificationBrowser.close()
}

console.log(`Built ${entries.length} article packages at ${packageRoot}`)
