/**
 * publish tools — 一键分发中心。
 *
 * 将内容生成(CODEX++) → 多平台发布(SAU) 整合为一次 Agent 调用。
 * 支持的平台：抖音、小红书、B站、快手、公众号
 */

import { execSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import path from 'node:path'
import type { AgentTool } from '../agent.tool.types.js'

const VENV_DIR = path.resolve(process.env.SAU_VENV_DIR || 'D:\\1052-OS\\.venv-sau')
const SAU_CLI = path.join(VENV_DIR, 'Scripts', 'sau.exe')

const MAX_OUTPUT_CHARS = 60_000
const DEFAULT_TIMEOUT_MS = 10 * 60 * 1000

const PLATFORMS = ['douyin', 'xiaohongshu', 'bilibili', 'kuaishou'] as const

type PublishArgs = {
  platform: 'douyin' | 'xiaohongshu' | 'bilibili' | 'kuaishou' | 'all'
  file: string
  title: string
  desc?: string
  account?: string
  images?: string[]
}

function runSau(args: string[]): string {
  if (!existsSync(SAU_CLI)) {
    throw new Error(`SAU not installed. Run: "${VENV_DIR}\\Scripts\\python.exe" -m pip install social-auto-upload`)
  }
  const result = execSync(`"${SAU_CLI}" ${args.join(' ')}`, {
    cwd: VENV_DIR,
    timeout: DEFAULT_TIMEOUT_MS,
    maxBuffer: MAX_OUTPUT_CHARS,
    env: {
      ...process.env,
      VIRTUAL_ENV: VENV_DIR,
      PATH: `${path.join(VENV_DIR, 'Scripts')}${path.delimiter}${process.env.PATH ?? ''}`,
    },
  })
  return result.toString().trim()
}

export const publishTools: AgentTool[] = [
  {
    name: 'publish',
    description:
      '一键发布内容到社交媒体平台。支持单平台发布或全平台分发。' +
      '使用前需确保账号已登录（让用户先执行 login）。',
    parameters: {
      type: 'object',
      properties: {
        platform: {
          type: 'string',
          enum: ['douyin', 'xiaohongshu', 'bilibili', 'kuaishou', 'all'],
          description: '发布目标平台，all=全平台分发',
        },
        file: {
          type: 'string',
          description: '视频文件路径',
        },
        title: {
          type: 'string',
          description: '发布标题',
        },
        desc: {
          type: 'string',
          description: '发布描述/文案',
        },
        account: {
          type: 'string',
          description: '账号名（默认 default）',
        },
      },
      required: ['platform', 'file', 'title'],
      additionalProperties: false,
    },
    execute: async (rawArgs) => {
      const args = rawArgs as PublishArgs
      const account = args.account || 'default'
      const results: { platform: string; success: boolean; message: string }[] = []
      const targets = args.platform === 'all' ? [...PLATFORMS] : [args.platform]

      for (const platform of targets) {
        try {
          const cmdArgs = [
            platform,
            'upload-video',
            '--account', account,
            '--file', args.file,
            '--title', args.title,
          ]
          if (args.desc) cmdArgs.push('--desc', args.desc)

          const output = runSau(cmdArgs)
          results.push({ platform, success: true, message: output.slice(0, 200) })
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err)
          results.push({ platform, success: false, message: msg.slice(0, 200) })
        }
      }

      const succeeded = results.filter(r => r.success).length
      const failed = results.filter(r => !r.success).length

      return {
        summary: `${args.platform === 'all' ? '全平台' : args.platform}分发完成：${succeeded}成功/${failed}失败`,
        details: results,
        recommendation:
          failed > 0
            ? '失败的平台可能需要先登录：让用户执行 sau login <平台> <账号名>'
            : undefined,
      }
    },
  },
]
