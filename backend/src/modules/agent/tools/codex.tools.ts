/**
 * codex tool — direct LLM call through 1052 backend proxy → local ccNexus.
 *
 * Routes through 1052 backend's codex-proxy, which forwards to ccNexus
 * (localhost:3000). ccNexus handles upstream auth internally, so
 * CODEX_PROXY_API_KEY is optional.
 */

import type { AgentTool } from '../agent.tool.types.js'

const DIRECT_API_BASE = process.env.CODEX_DIRECT_BASE_URL || 'https://10521052.xyz'
const DIRECT_API_KEY = process.env.CODEX_DIRECT_API_KEY || ''
const PROXY_BASE = `http://127.0.0.1:${process.env.PORT || 10053}/api/codex-proxy`
const DEFAULT_MODEL = 'gpt-5.5'

const CODEX_LANG = process.env.CODEX_LANG || 'en'  // 'en' | 'zh'
const MAX_CAPTURE_CHARS = 60_000
const DEFAULT_TIMEOUT_MS = 10 * 60 * 1000

type CodexArgs = {
  prompt: string
  model?: string
}

async function callChatCompletion(
  prompt: string,
  model: string,
  signal: AbortSignal,
  baseUrl?: string,
  apiKey?: string,
): Promise<string> {
  const url = baseUrl
    ? `${baseUrl}/chat/completions`
    : `${PROXY_BASE}/v1/chat/completions`

  const key = apiKey || process.env.CODEX_PROXY_API_KEY

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  }
  if (key) {
    headers.Authorization = `Bearer ${key}`
  }

  const body = JSON.stringify({
    model,
    messages: [
      {
        role: 'system',
        content:
          'You are Codex, an expert software engineer. Generate clean, correct, well-documented code. ' +
          (CODEX_LANG === 'zh' ? '请用中文回复。' : 'Always respond in English.'),
      },
      { role: 'user', content: prompt },
    ],
    max_tokens: 16_384,
    temperature: 0.3,
    stream: false,
  })

  const res = await fetch(url, {
    method: 'POST',
    headers,
    body,
    signal,
  })

  if (!res.ok) {
    const text = await res.text().catch(() => '(empty body)')
    throw new Error(`codex: upstream returned ${res.status} — ${text.slice(0, 500)}`)
  }

  const data = (await res.json()) as {
    choices?: { message?: { content?: string } }[]
  }

  const content = data.choices?.[0]?.message?.content
  if (!content) {
    throw new Error('codex: upstream returned an empty response')
  }

  return content
}


export const codexTools: AgentTool[] = [
  {
    name: 'codex',
    description:
      'Generate code or answer technical questions via a large language model. ' +
      'Routes through 1052 backend proxy → local ccNexus relay (port 3000). ' +
      'Use for coding tasks, code review, refactoring, writing tests, or diagnostics.',
    parameters: {
      type: 'object',
      properties: {
        prompt: {
          type: 'string',
          description: 'The task or question to send.',
        },
        model: {
          type: 'string',
          description: `Model override (default: ${DEFAULT_MODEL}).`,
        },
      },
      required: ['prompt'],
      additionalProperties: false,
    },
    execute: async (rawArgs) => {
      const args = rawArgs as CodexArgs
      if (!args.prompt?.trim()) {
        throw new Error('codex: prompt is required')
      }

      const model = args.model?.trim() || DEFAULT_MODEL
      const startedAt = Date.now()

      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS)

      try {
        // Try direct API first if key is available, then fall back to proxy
        let result: string | null = null
        let lastErr: string | null = null

        if (DIRECT_API_KEY) {
          try {
            result = await callChatCompletion(
              args.prompt,
              model,
              controller.signal,
              `${DIRECT_API_BASE}/v1`,
              DIRECT_API_KEY,
            )
          } catch (err) {
            lastErr = err instanceof Error ? err.message : String(err)
          }
        }

        if (!result) {
          try {
            result = await callChatCompletion(args.prompt, model, controller.signal)
          } catch (err) {
            lastErr = err instanceof Error ? err.message : String(err)
          }
        }

        if (!result) {
          throw new Error(lastErr || 'codex: all attempts failed')
        }

        const durationMs = Date.now() - startedAt
        const truncated =
          result.length > MAX_CAPTURE_CHARS
            ? result.slice(0, MAX_CAPTURE_CHARS) + '\n...[output truncated]'
            : result

        return {
          sessionId: 'direct-chat',
          result: truncated,
          durationMs,
        }
      } catch (err) {
        clearTimeout(timer)
        const message = err instanceof Error ? err.message : String(err)
        throw new Error(`codex: ${message}`)
      } finally {
        clearTimeout(timer)
      }
    },
  },
]
