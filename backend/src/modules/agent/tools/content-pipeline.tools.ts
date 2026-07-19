/**
 * content-pipeline — 内容生产到分发全链路工具。
 *
 * 串联：内容生成 → 格式适配 → 分发准备
 *
 * 调用 CODEX++ (通过 1052 proxy) 生成内容，返回各平台适配好的文案，
 * agent 可后续调用 publish/SAU 工具分发。
 */

import type { AgentTool } from '../agent.tool.types.js'

const PROXY_BASE = `http://127.0.0.1:${process.env.PORT || 10053}/api/codex-proxy`
const MAX_OUTPUT_CHARS = 60_000
const TIMEOUT_MS = 5 * 60 * 1000

type PipelineArgs = {
  topic: string
  platforms: string[]
  style?: '专业' | '通俗' | '教程' | '热点评论'
  generateImages?: boolean
}

const PLATFORM_LABELS: Record<string, string> = {
  douyin: '抖音（短视频口播文案，30-60秒）',
  xiaohongshu: '小红书（图文笔记风格，标题+正文+标签）',
  bilibili: 'B站（中视频文案，适合5-15分钟解说）',
  kuaishou: '快手（短平快风格）',
  gzh: '公众号（长文排版，包含引言、小标题、段落）',
}

const STYLE_PROMPTS: Record<string, string> = {
  '专业': '保持严谨专业的技术/行业分析风格，数据准确，逻辑清晰。',
  '通俗': '用通俗易懂的语言，让非专业读者也能轻松理解。',
  '教程': '步骤式教程风格，从零开始，循序渐进，包含实操指导。',
  '热点评论': '结合最新热点事件进行评论分析，时效性强，观点鲜明。',
}

async function callLlm(
  prompt: string,
  signal: AbortSignal,
): Promise<string> {
  const apiKey = process.env.CODEX_PROXY_API_KEY
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`

  const res = await fetch(`${PROXY_BASE}/v1/chat/completions`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model: 'gpt-5.5',
      messages: [
        {
          role: 'system',
          content:
            '你是一个专业的内容创作者，擅长为不同平台创作适配的内容。' +
            '根据用户要求的主题和平台，生成对应的文案。' +
            '注意各平台的特点：抖音要短小精悍，小红书要图文并茂，B站要有深度，公众号要结构完整。' +
            '返回格式：用 ===平台名=== 分隔各平台的内容。',
        },
        { role: 'user', content: prompt },
      ],
      max_tokens: 8_192,
      temperature: 0.7,
      stream: false,
    }),
    signal,
  })

  if (!res.ok) {
    const text = await res.text().catch(() => '(empty body)')
    throw new Error(`content-pipeline: upstream returned ${res.status} — ${text.slice(0, 500)}`)
  }

  const data = (await res.json()) as {
    choices?: { message?: { content?: string } }[]
  }
  const content = data.choices?.[0]?.message?.content
  if (!content) throw new Error('content-pipeline: upstream returned an empty response')
  return content
}

export const pipelineTools: AgentTool[] = [
  {
    name: 'content_pipeline',
    description:
      '全链路内容生产与分发。' +
      '输入主题和平台列表，自动完成：' +
      '1) 调用 CODEX++ 生成内容 2) 适配各平台格式。' +
      '平台支持: douyin, xiaohongshu, bilibili, kuaishou, gzh(公众号)。' +
      '生成的内容可通过 publish 或 sau_upload_* 工具分发。',
    parameters: {
      type: 'object',
      properties: {
        topic: {
          type: 'string',
          description: '内容主题，如"装配式建筑成本分析"',
        },
        platforms: {
          type: 'array',
          items: { type: 'string', enum: ['douyin', 'xiaohongshu', 'bilibili', 'kuaishou', 'gzh'] },
          description: '目标发布平台列表',
        },
        style: {
          type: 'string',
          enum: ['专业', '通俗', '教程', '热点评论'],
          description: '内容风格（默认 通俗）',
        },
        generateImages: {
          type: 'boolean',
          description: '是否生成配图（默认 true）',
        },
      },
      required: ['topic', 'platforms'],
      additionalProperties: false,
    },
    execute: async (rawArgs) => {
      const args = rawArgs as PipelineArgs
      const style = args.style || '通俗'
      const platforms = args.platforms
      const hasGzh = platforms.includes('gzh')

      if (!Array.isArray(platforms) || platforms.length === 0) {
        return { error: '请至少指定一个发布平台。' }
      }

      // Build prompt
      const platformDesc = platforms
        .map((p) => `  - ${p}: ${PLATFORM_LABELS[p] || p}`)
        .join('\n')

      const contentPrompt = [
        `主题：${args.topic}`,
        `风格：${style}`,
        '',
        STYLE_PROMPTS[style] || STYLE_PROMPTS['通俗'],
        '',
        '目标平台及格式要求：',
        platformDesc,
        '',
        hasGzh
          ? '注意：公众号需要完整的排版，包括引言、小标题、段落分隔和结尾引导关注。'
          : '',
        '',
        '请为每个平台生成适配的内容，用 ===平台名=== 分隔。',
        '每个平台的内容应包括标题和正文。',
        ...(args.generateImages !== false
          ? ['同时为内容推荐 3-5 个配图描述（AI 生成或素材库选取）。']
          : []),
      ]
        .filter(Boolean)
        .join('\n')

      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)

      try {
        const content = await callLlm(contentPrompt, controller.signal)
        const truncated =
          content.length > MAX_OUTPUT_CHARS
            ? content.slice(0, MAX_OUTPUT_CHARS) + '\n...[输出截断]'
            : content

        const platformSummary = platforms
          .map((p) => {
            const label = PLATFORM_LABELS[p] || p
            const pubTool =
              p === 'gzh'
                ? 'wechat-publisher skill'
                : `sau_upload_video（视频）或 sau_upload_note（图文）`
            return `  - ${p} (${label}) → 使用 ${pubTool} 发布`
          })
          .join('\n')

        return {
          status: 'content_ready',
          topic: args.topic,
          style,
          platforms,
          content: truncated,
          summary: `已为 ${platforms.join(', ')} 生成内容`,
          publish_guide: `内容已生成完毕。请检查后调用以下工具分发：\n${platformSummary}`,
          ...(hasGzh
            ? { gzh_note: '公众号内容需使用 wechat-publisher skill 处理排版和封面。' }
            : {}),
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err)
        return {
          status: 'error',
          error: `内容生成失败: ${message}`,
          fallback_plan: [
            { step: 1, action: 'CODEX++ 生成内容', detail: `用 ${style} 风格撰写「${args.topic}」` },
            { step: 2, action: '格式适配', detail: `适配 ${platforms.join(', ')} 各平台格式` },
          ],
        }
      } finally {
        clearTimeout(timer)
      }
    },
  },
]
