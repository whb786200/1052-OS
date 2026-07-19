import type { AgentTool } from '../agent.tool.types.js'
import { generateHappyHorseVideo } from '../../images/happyhorse.service.js'

export const happyhorseTools: AgentTool[] = [
  {
    name: 'happyhorse_generate',
    description:
      'Generate a short video from an image using Alibaba Cloud HappyHorse (快乐小马) AI video model. The image-to-video model takes a reference image and optional text prompt, then generates a video with motion matching the description. Use this when the user wants to turn a static image into a short video clip (3-15 seconds). Requires a configured HappyHorse API key in settings. The image must be accessible via a public URL or a 1052 OS internal URL (/api/generated-images/..., /api/agent/uploads/...). Generation takes 1-5 minutes; the tool polls until complete and returns the video URL.',
    parameters: {
      type: 'object',
      properties: {
        imageUrl: {
          type: 'string',
          description:
            'Public URL of the input image. Supports HTTP/HTTPS URLs and 1052 OS internal paths (/api/generated-images/..., /api/agent/uploads/...). The image must be JPEG, JPG, PNG, or WEBP format, at least 300px in each dimension, and max 20MB.',
        },
        prompt: {
          type: 'string',
          description:
            'Optional text description of the desired motion/dynamics in the video. Describes what should move and how. E.g., "河水流动，柳枝随风摇摆", or "The cat blinks and turns its head slowly". Max 2500 Chinese characters or 5000 non-Chinese characters.',
        },
        duration: {
          type: 'number',
          description:
            'Video duration in seconds. Range 3-15. Default 5. Longer durations take more processing time.',
        },
        resolution: {
          type: 'string',
          enum: ['720P', '1080P'],
          description: 'Output resolution. 720P uses fewer credits/quota than 1080P. Default 720P.',
        },
        watermark: {
          type: 'boolean',
          description:
            'Whether to include the "Happy Horse" watermark. Default true. Set to false to remove watermark (if your API plan allows it).',
        },
        seed: {
          type: 'number',
          description: 'Optional random seed for reproducibility. Range 0-2147483647.',
        },
      },
      required: ['imageUrl'],
      additionalProperties: false,
    },
    execute: async (args) => {
      const input = (args ?? {}) as Record<string, unknown>
      if (typeof input.imageUrl !== 'string' || !input.imageUrl.trim()) {
        return { error: 'imageUrl is required and must be a non-empty string.' }
      }

      // Resolve internal URLs to external-facing URLs
      let imageUrl = input.imageUrl.trim()
      if (imageUrl.startsWith('/api/')) {
        // For internal URLs, prepend the configured public URL or use as-is (agent will resolve)
        // The DashScope API needs a publicly accessible URL, so try to use it as-is
        // if it's already a full URL
        if (!imageUrl.startsWith('http')) {
          return {
            error:
              'Image URL must be a publicly accessible HTTP/HTTPS URL or a full URL. Internal paths like ' +
              imageUrl +
              ' cannot be accessed by the HappyHorse API directly. Please upload the image to a public service first, or use a full external URL.',
          }
        }
      }

      const result = await generateHappyHorseVideo({
        imageUrl,
        prompt: typeof input.prompt === 'string' ? input.prompt : undefined,
        duration: typeof input.duration === 'number' ? input.duration : undefined,
        resolution: input.resolution === '1080P' ? '1080P' : undefined,
        watermark: typeof input.watermark === 'boolean' ? input.watermark : undefined,
        seed: typeof input.seed === 'number' ? input.seed : undefined,
      })

      return {
        ...result,
        videoUrl: result.video.url,
        summary: `视频已生成 (${result.duration}秒, ${result.resolution})`,
      }
    },
  },
]
