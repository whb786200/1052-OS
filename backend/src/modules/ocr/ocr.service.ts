import fs from 'node:fs/promises'
import path from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { HttpError } from '../../http-error.js'
import { getSettings } from '../settings/settings.service.js'
import { UAPIS_BASE_URL } from '../uapis/uapis.catalog.js'

const execFileAsync = promisify(execFile)

export type OcrInput = {
  /** base64-encoded image data or public URL */
  image?: string
  /** Local file path on the server */
  imagePath?: string
}

export type OcrResult = {
  provider: 'uapis' | 'custom-model' | 'tesseract'
  text: string
}

/**
 * Resolve OCR input to a base64 data URI or public URL.
 * Supports three formats:
 *   1. `image` (base64 or URL) — used as-is
 *   2. `imagePath` (local file) — read and converted to base64
 *   3. Channel media URLs stored in the data dir — converted to server-relative URL
 */
async function resolveImageInput(input: OcrInput): Promise<string> {
  // Direct image string (base64 or URL)
  if (input.image && typeof input.image === 'string' && input.image.trim()) {
    return input.image.trim()
  }

  // Local file path
  if (input.imagePath && typeof input.imagePath === 'string') {
    const resolvedPath = input.imagePath.trim()
    try {
      const stat = await fs.stat(resolvedPath)
      if (!stat.isFile()) throw new Error('不是有效文件')
    } catch {
      throw new HttpError(400, `OCR 无法读取本地文件: ${resolvedPath}`)
    }

    const ext = path.extname(resolvedPath).toLowerCase().replace('.', '')
    const mime = ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg'
    const buffer = await fs.readFile(resolvedPath)
    return `data:${mime};base64,${buffer.toString('base64')}`
  }

  throw new HttpError(400, 'OCR 输入不能为空：需要 image（base64/URL）或 imagePath（本地文件路径）')
}

/**
 * Perform OCR on an image.
 *
 * Accepts either a base64-encoded image string or a publicly accessible URL.
 * The provider is determined by the user's OCR settings:
 *   - `uapis`: calls the built-in UAPIs OCR endpoint (POST /api/v1/image/ocr)
 *   - `custom-model`: calls an OpenAI-compatible vision model endpoint
 *   - `tesseract`: calls local Tesseract OCR engine
 */
export async function performOcr(input: OcrInput): Promise<OcrResult> {
  const image = await resolveImageInput(input)
  if (!image) {
    throw new HttpError(400, 'OCR 输入不能为空：需要 base64 图片数据或图片 URL')
  }

  const settings = await getSettings()
  const { provider } = settings.ocr

  if (provider === 'custom-model') {
    return performOcrWithModel(image, settings.ocr)
  }

  if (provider === 'tesseract') {
    return performOcrWithTesseract(image, settings.ocr)
  }

  return performOcrWithUapis(image, settings.uapis.apiKey)
}

async function performOcrWithUapis(
  image: string,
  uapisApiKey: string,
): Promise<OcrResult> {
  const url = `${UAPIS_BASE_URL}/api/v1/image/ocr`
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    accept: 'application/json',
  }
  if (uapisApiKey) {
    headers.authorization = `Bearer ${uapisApiKey}`
  }

  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify({ image }),
  })

  if (!res.ok) {
    const body = await res.text().catch(() => '')
    throw new HttpError(
      res.status,
      `UAPIs OCR 请求失败 (HTTP ${res.status}): ${body || res.statusText}`,
    )
  }

  const data = (await res.json()) as { text?: string; result?: string; data?: unknown }
  const text =
    typeof data.text === 'string'
      ? data.text
      : typeof data.result === 'string'
        ? data.result
        : JSON.stringify(data.data ?? data)

  return { provider: 'uapis', text }
}

async function performOcrWithModel(
  image: string,
  ocr: { customBaseUrl: string; customModelId: string; customApiKey: string },
): Promise<OcrResult> {
  if (!ocr.customBaseUrl.trim()) {
    throw new HttpError(400, 'OCR 自定义模型的 Base URL 未配置，请前往设置页填写')
  }
  if (!ocr.customModelId.trim()) {
    throw new HttpError(400, 'OCR 自定义模型的 Model ID 未配置，请前往设置页填写')
  }

  // Determine if image is a URL or base64
  const isUrl = /^https?:\/\//i.test(image.trim())
  const imageContent = isUrl
    ? { type: 'image_url' as const, image_url: { url: image.trim() } }
    : {
        type: 'image_url' as const,
        image_url: {
          url: image.startsWith('data:') ? image : `data:image/png;base64,${image}`,
        },
      }

  const baseUrl = ocr.customBaseUrl.trim().replace(/\/+$/, '')
  const endpoint = `${baseUrl}/v1/chat/completions`

  const headers: Record<string, string> = {
    'content-type': 'application/json',
  }
  if (ocr.customApiKey.trim()) {
    headers.authorization = `Bearer ${ocr.customApiKey.trim()}`
  }

  const res = await fetch(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model: ocr.customModelId.trim(),
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'text',
              text: '请识别并提取图片中的所有文字内容。只输出识别到的文字，不要添加任何解释或格式化。如果图片中没有文字，回复"（无文字内容）"。',
            },
            imageContent,
          ],
        },
      ],
      max_tokens: 4096,
    }),
  })

  if (!res.ok) {
    const body = await res.text().catch(() => '')
    throw new HttpError(
      res.status,
      `OCR 自定义模型请求失败 (HTTP ${res.status}): ${body || res.statusText}`,
    )
  }

  const data = (await res.json()) as {
    choices?: { message?: { content?: string } }[]
  }
  const text = data.choices?.[0]?.message?.content ?? ''

  return { provider: 'custom-model', text }
}

/**
 * Perform OCR using local Tesseract executable.
 * Supports both image URL (downloaded) and local file paths.
 */
async function performOcrWithTesseract(
  image: string,
  ocr: { tesseractPath: string; tesseractLang: string },
): Promise<OcrResult> {
  const tmpDir = path.join(
    process.env.TEMP || process.env.TMPDIR || '/tmp',
    '1052-ocr',
  )
  await fs.mkdir(tmpDir, { recursive: true })

  const inputPath = path.join(tmpDir, `input_${Date.now()}.png`)

  try {
    if (image.startsWith('data:')) {
      const base64Data = image.replace(/^data:image\/\w+;base64,/, '')
      const buffer = Buffer.from(base64Data, 'base64')
      await fs.writeFile(inputPath, buffer)
    } else if (/^https?:\/\//i.test(image)) {
      const res = await fetch(image, { signal: AbortSignal.timeout(30_000) })
      if (!res.ok) {
        throw new HttpError(502, `Tesseract OCR: 无法下载图片 (HTTP ${res.status})`)
      }
      const buffer = Buffer.from(await res.arrayBuffer())
      await fs.writeFile(inputPath, buffer)
    } else {
      throw new HttpError(400, 'Tesseract OCR: 不支持的图片格式，需要 base64 或 URL')
    }

    const tesseractPath = ocr.tesseractPath || 'tesseract'
    const lang = ocr.tesseractLang || 'eng'

    const { stdout, stderr } = await execFileAsync(tesseractPath, [
      inputPath,
      'stdout',
      '-l', lang,
      '--psm', '3',
      '--oem', '3',
    ], {
      timeout: 120_000,
      maxBuffer: 50 * 1024 * 1024,
    })

    const text = stdout?.trim() || ''
    if (!text && stderr) {
      if (stderr.includes('Error opening data file') || stderr.includes('Please make sure the TESSDATA_PREFIX')) {
        throw new HttpError(500,
          `Tesseract OCR: 语言数据文件缺失 (${lang})。请下载 ${lang}.traineddata 放到 tessdata 目录。`)
      }
    }

    return { provider: 'tesseract', text }
  } finally {
    await fs.unlink(inputPath).catch(() => {})
  }
}
