import fs from 'node:fs/promises'
import path from 'node:path'
import { HttpError } from '../../http-error.js'
import { config } from '../../config.js'
import { getSettings } from '../settings/settings.service.js'

const VIDEO_DIR = path.join(config.dataDir, 'generated-videos')

const POLL_INTERVAL_MS = 15_000
const MAX_POLL_TIME_MS = 600_000 // 10 min timeout

type HappyHorseTaskStatus =
  | 'PENDING'
  | 'RUNNING'
  | 'SUCCEEDED'
  | 'FAILED'
  | 'CANCELED'
  | 'UNKNOWN'

type HappyHorseTaskResponse = {
  output?: {
    task_id?: string
    task_status?: HappyHorseTaskStatus
    video_url?: string
    submit_time?: string
    scheduled_time?: string
    end_time?: string
    orig_prompt?: string
    code?: string
    message?: string
  }
  request_id?: string
}

type GeneratedVideo = {
  fileName: string
  relativePath: string
  url: string
  sizeBytes: number | null
}

export type HappyHorseResult = {
  modelId: string
  prompt: string
  duration: number
  resolution: string
  video: GeneratedVideo
  markdown: string
  taskId: string
  usage: {
    duration: number
    outputVideoDuration: number
    resolution: number
  }
}

async function ensureDir(dir: string) {
  await fs.mkdir(dir, { recursive: true })
}

function publicVideoUrl(relativePath: string) {
  return (
    '/api/generated-videos/' +
    relativePath.split(path.sep).map(encodeURIComponent).join('/')
  )
}

function filePrefix(now: Date) {
  const year = String(now.getFullYear())
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  const hour = String(now.getHours()).padStart(2, '0')
  const minute = String(now.getMinutes()).padStart(2, '0')
  const second = String(now.getSeconds()).padStart(2, '0')
  return {
    folder: `${year}-${month}`,
    stamp: `${year}${month}${day}-${hour}${minute}${second}`,
  }
}

async function persistVideo(buffer: Buffer) {
  const now = new Date()
  const { folder, stamp } = filePrefix(now)
  const dir = path.join(VIDEO_DIR, folder)
  await ensureDir(dir)
  const fileName = `${stamp}.mp4`
  const fullPath = path.join(dir, fileName)
  await fs.writeFile(fullPath, buffer)
  const relativePath = path.join(folder, fileName)
  return {
    fileName,
    relativePath,
    url: publicVideoUrl(relativePath),
    sizeBytes: buffer.byteLength,
  }
}

async function downloadVideo(videoUrl: string): Promise<Buffer> {
  const response = await fetch(videoUrl, { signal: AbortSignal.timeout(120_000) })
  if (!response.ok) {
    throw new HttpError(
      502,
      `Failed to download generated video: ${response.status}`,
    )
  }
  return Buffer.from(await response.arrayBuffer())
}

export async function generateHappyHorseVideo(input: {
  imageUrl: string
  prompt?: string
  duration?: number
  resolution?: string
  watermark?: boolean
  seed?: number
}): Promise<HappyHorseResult> {
  const settings = await getSettings()
  const { apiKey, baseUrl, modelId } = settings.happyhorse

  if (!apiKey) {
    throw new HttpError(400, 'HappyHorse API key is not configured. Set it in settings > happyhorse.')
  }

  // Validate image URL format
  const imageUrl = input.imageUrl
  if (!imageUrl || typeof imageUrl !== 'string') {
    throw new HttpError(400, 'Image URL is required.')
  }

  const prompt = input.prompt ?? ''
  const duration = typeof input.duration === 'number'
    ? Math.min(Math.max(Math.floor(input.duration), 3), 15)
    : 5
  const resolution = input.resolution === '1080P' ? '1080P' : '720P'

  const body: Record<string, unknown> = {
    model: modelId,
    input: {
      prompt,
      media: [{ type: 'first_frame', url: imageUrl }],
    },
    parameters: {
      resolution,
      duration,
    },
  }

  if (input.watermark === false) {
    body.parameters = { ...body.parameters as Record<string, unknown>, watermark: false }
  }
  if (typeof input.seed === 'number') {
    body.parameters = { ...body.parameters as Record<string, unknown>, seed: input.seed }
  }

  // Step 1: Create task
  const createUrl = baseUrl.replace(/\/+$/, '') + '/api/v1/services/aigc/video-generation/video-synthesis'

  let response: Response
  try {
    response = await fetch(createUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
        'X-DashScope-Async': 'enable',
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(30_000),
    })
  } catch (error) {
    const msg = (error as Error).message
    throw new HttpError(
      502,
      msg.includes('timed out') || msg.includes('abort')
        ? 'HappyHorse 任务创建请求超时，请稍后重试。'
        : `Unable to reach HappyHorse API: ${msg}`,
    )
  }

  const createBody = await response.text().catch(() => '')
  if (!response.ok) {
    throw new HttpError(
      response.status,
      `HappyHorse API returned ${response.status}: ${parseError(createBody).slice(0, 500)}`,
    )
  }

  let taskData: HappyHorseTaskResponse
  try {
    taskData = JSON.parse(createBody) as HappyHorseTaskResponse
  } catch {
    throw new HttpError(502, 'HappyHorse API returned invalid JSON.')
  }

  const taskId = taskData.output?.task_id
  if (!taskId) {
    throw new HttpError(502, 'HappyHorse API did not return a task ID.')
  }

  // Step 2: Poll for result
  const taskUrl = baseUrl.replace(/\/+$/, '') + `/api/v1/tasks/${taskId}`
  const deadline = Date.now() + MAX_POLL_TIME_MS

  let videoUrl: string | undefined
  while (Date.now() < deadline) {
    await sleep(POLL_INTERVAL_MS)

    let pollResponse: Response
    try {
      pollResponse = await fetch(taskUrl, {
        headers: { Authorization: `Bearer ${apiKey}` },
        signal: AbortSignal.timeout(30_000),
      })
    } catch (error) {
      const msg = (error as Error).message
      throw new HttpError(502, `HappyHorse 轮询请求失败: ${msg}`)
    }

    const pollBody = await pollResponse.text().catch(() => '')
    if (!pollResponse.ok) {
      throw new HttpError(
        pollResponse.status,
        `HappyHorse poll returned ${pollResponse.status}: ${parseError(pollBody).slice(0, 500)}`,
      )
    }

    let pollData: HappyHorseTaskResponse
    try {
      pollData = JSON.parse(pollBody) as HappyHorseTaskResponse
    } catch {
      throw new HttpError(502, 'HappyHorse poll returned invalid JSON.')
    }

    const status = pollData.output?.task_status
    if (status === 'SUCCEEDED') {
      videoUrl = pollData.output?.video_url
      break
    }
    if (status === 'FAILED') {
      throw new HttpError(
        502,
        `HappyHorse 视频生成失败: ${pollData.output?.message ?? '未知错误'}`,
      )
    }
    if (status === 'CANCELED') {
      throw new HttpError(502, 'HappyHorse 视频生成任务已取消。')
    }
  }

  if (!videoUrl) {
    throw new HttpError(504, 'HappyHorse 视频生成超时，请稍后重试。')
  }

  // Step 3: Download and persist video
  const videoBuffer = await downloadVideo(videoUrl)
  const video = await persistVideo(videoBuffer)

  return {
    modelId,
    prompt: prompt || '(no prompt)',
    duration,
    resolution,
    video,
    markdown: `![Generated Video](${video.url})`,
    taskId,
    usage: {
      duration,
      outputVideoDuration: duration,
      resolution: resolution === '1080P' ? 1080 : 720,
    },
  }
}

function parseError(body: string): string {
  try {
    const parsed = JSON.parse(body) as {
      code?: string
      message?: string
      output?: { code?: string; message?: string }
    }
    return parsed.output?.message ?? parsed.message ?? parsed.code ?? body
  } catch {
    return body
  }
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}
