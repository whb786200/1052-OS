/**
 * social-auto-upload (SAU) — 多平台视频/图文一键发布工具。
 *
 * 调用本地安装的 `sau` CLI，支持抖音、小红书、Bilibili、快手等平台。
 * 文档：https://github.com/dreammis/social-auto-upload
 *
 * 环境：Python 3.12 venv at D:\1052-OS\.venv-sau\
 */

import { execSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import path from 'node:path'
import type { AgentTool } from '../agent.tool.types.js'

const VENV_DIR = path.resolve(process.env.SAU_VENV_DIR || 'D:\\1052-OS\\.venv-sau')
const SAU_CLI = path.join(VENV_DIR, 'Scripts', 'sau.exe')

const MAX_OUTPUT_CHARS = 60_000
const DEFAULT_TIMEOUT_MS = 5 * 60 * 1000

type SauArgs = {
  action: 'login' | 'check' | 'upload-video' | 'upload-note'
  platform: 'douyin' | 'xiaohongshu' | 'bilibili' | 'kuaishou'
  account: string
  file?: string
  images?: string[]
  title?: string
  desc?: string
  note?: string
  tid?: number
}

function ensureSau(): void {
  if (!existsSync(SAU_CLI)) {
    throw new Error(
      `SAU CLI not found at ${SAU_CLI}. Run: ` +
        `"${VENV_DIR}\\Scripts\\python.exe" -m pip install social-auto-upload`,
    )
  }
}

function runSau(args: string[], timeoutMs: number): string {
  ensureSau()
  const result = execSync(`"${SAU_CLI}" ${args.join(' ')}`, {
    cwd: VENV_DIR,
    timeout: timeoutMs,
    maxBuffer: MAX_OUTPUT_CHARS,
    env: {
      ...process.env,
      VIRTUAL_ENV: VENV_DIR,
      PATH: `${path.join(VENV_DIR, 'Scripts')}${path.delimiter}${process.env.PATH ?? ''}`,
    },
  })
  return result.toString().trim()
}

export const sauTools: AgentTool[] = [
  {
    name: 'sau_login',
    description:
      'Log in to a social media platform account for auto-upload. ' +
      'Supported: douyin, xiaohongshu, bilibili, kuaishou. ' +
      'Opens a browser-based OAuth login flow, saves session to disk.',
    parameters: {
      type: 'object',
      properties: {
        platform: {
          type: 'string',
          enum: ['douyin', 'xiaohongshu', 'bilibili', 'kuaishou'],
          description: 'Platform to log in to.',
        },
        account: {
          type: 'string',
          description: 'A nickname for this account (e.g. "work", "personal").',
        },
      },
      required: ['platform', 'account'],
      additionalProperties: false,
    },
    execute: async (rawArgs) => {
      const args = rawArgs as SauArgs
      const output = runSau([args.platform, 'login', '--account', args.account], DEFAULT_TIMEOUT_MS)
      return { action: 'login', platform: args.platform, account: args.account, result: output }
    },
  },
  {
    name: 'sau_check',
    description:
      'Check whether a saved account login session is still valid for auto-upload.',
    parameters: {
      type: 'object',
      properties: {
        platform: {
          type: 'string',
          enum: ['douyin', 'xiaohongshu', 'bilibili', 'kuaishou'],
          description: 'Platform.',
        },
        account: {
          type: 'string',
          description: 'Account nickname to check.',
        },
      },
      required: ['platform', 'account'],
      additionalProperties: false,
    },
    execute: async (rawArgs) => {
      const args = rawArgs as SauArgs
      const output = runSau([args.platform, 'check', '--account', args.account], DEFAULT_TIMEOUT_MS)
      return { action: 'check', platform: args.platform, account: args.account, result: output }
    },
  },
  {
    name: 'sau_upload_video',
    description:
      'Upload a video file to a social media platform with title and description. ' +
      'Platforms: douyin, xiaohongshu, bilibili, kuaishou.',
    parameters: {
      type: 'object',
      properties: {
        platform: { type: 'string', enum: ['douyin', 'xiaohongshu', 'bilibili', 'kuaishou'], description: 'Target platform.' },
        account: { type: 'string', description: 'Account nickname (login first via sau_login).' },
        file: { type: 'string', description: 'Path to the video file.' },
        title: { type: 'string', description: 'Video title.' },
        desc: { type: 'string', description: 'Video description / caption.' },
        tid: { type: 'number', description: 'Bilibili category ID.' },
      },
      required: ['platform', 'account', 'file', 'title'],
      additionalProperties: false,
    },
    execute: async (rawArgs) => {
      const args = rawArgs as SauArgs
      const cmdArgs = [args.platform, 'upload-video', '--account', args.account, '--file', args.file!, '--title', args.title!]
      if (args.desc) cmdArgs.push('--desc', args.desc)
      if (args.tid) cmdArgs.push('--tid', String(args.tid))
      const output = runSau(cmdArgs, DEFAULT_TIMEOUT_MS)
      return { action: 'upload-video', platform: args.platform, account: args.account, file: args.file, result: output }
    },
  },
  {
    name: 'sau_upload_note',
    description:
      'Upload image-based note (图文) to douyin, xiaohongshu, or kuaishou.',
    parameters: {
      type: 'object',
      properties: {
        platform: { type: 'string', enum: ['douyin', 'xiaohongshu', 'kuaishou'], description: 'Target platform.' },
        account: { type: 'string', description: 'Account nickname.' },
        images: { type: 'array', items: { type: 'string' }, description: 'Paths to images.' },
        title: { type: 'string', description: 'Note title.' },
        note: { type: 'string', description: 'Note body text.' },
      },
      required: ['platform', 'account', 'images', 'title'],
      additionalProperties: false,
    },
    execute: async (rawArgs) => {
      const args = rawArgs as SauArgs
      const cmdArgs = [args.platform, 'upload-note', '--account', args.account, '--title', args.title!]
      for (const img of args.images ?? []) cmdArgs.push('--images', img)
      if (args.note) cmdArgs.push('--note', args.note)
      const output = runSau(cmdArgs, DEFAULT_TIMEOUT_MS)
      return { action: 'upload-note', platform: args.platform, account: args.account, images: args.images, result: output }
    },
  },
]
