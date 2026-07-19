import type { AgentTool } from '../agent.tool.types.js'
import { performOcr } from '../../ocr/ocr.service.js'

export const ocrTools: AgentTool[] = [
  {
    name: 'ocr_recognize',
    description:
      'Recognize and extract text from an image using OCR. Accepts a base64-encoded image string, a publicly accessible image URL, or a local file path on the server. The backend automatically routes to either the built-in UAPIs OCR or a user-configured custom vision model based on settings. Use this when the user asks to read, extract, or recognize text from an image, screenshot, photo, scan, or document image.',
    parameters: {
      type: 'object',
      properties: {
        image: {
          type: 'string',
          description:
            'The image to recognize: a base64-encoded image string, a publicly accessible URL (http/https), or a data URI.',
        },
        imagePath: {
          type: 'string',
          description:
            'Local file path to an image on the server (e.g. a WeChat downloaded image). Alternative to `image` parameter.',
        },
      },
      additionalProperties: false,
    },
    execute: async (args) => {
      const input = (args ?? {}) as { image?: string; imagePath?: string }
      if ((!input.image || typeof input.image !== 'string') && (!input.imagePath || typeof input.imagePath !== 'string')) {
        return { ok: false, error: '缺少参数：需要 image（base64/URL）或 imagePath（本地文件路径）' }
      }
      return performOcr({ image: input.image, imagePath: input.imagePath })
    },
  },
]
