/**
 * system-status — 1052-OS 系统状态看板。
 * 一键查看所有服务、中转站、工具链的运行状态。
 */

import { execSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import path from 'node:path'
import type { AgentTool } from '../agent.tool.types.js'

function getCodexPlusInstallDir() {
  const candidateDirs = [
    process.env.LOCALAPPDATA
      ? path.join(process.env.LOCALAPPDATA, 'Programs', 'Codex++')
      : null,
    'C:\\Users\\19586\\AppData\\Local\\Programs\\Codex++',
    'D:\\Users\\19586\\AppData\\Local\\Programs\\Codex++',
  ].filter((dir): dir is string => Boolean(dir))

  return candidateDirs.find(dir => existsSync(dir)) ?? candidateDirs[0]
}

export const statusTools: AgentTool[] = [
  {
    name: 'system_status',
    description:
      '查看 1052-OS 全系统状态。' +
      '包括：CODEX++ 引擎、中转站 API、SAU 发布、密钥池、服务端口。' +
      '无需参数，直接调用即可。',
    parameters: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
    execute: async () => {
      const lines: string[] = []
      lines.push('┌────────────────────────────────────────────┐')
      lines.push('│       1052-OS 系统状态看板                 │')
      lines.push('└────────────────────────────────────────────┘')
      lines.push('')

      // ── 端口服务 ──
      lines.push('📡 服务端口')
      try {
        const netstat = execSync('netstat -ano', { timeout: 5000, encoding: 'utf8' })
        const checks: [string, number, string][] = [
          ['后端 API', 10053, '1052-OS Backend'],
          ['Codex++ 引擎', 57321, 'CODEX++ Engine'],
          ['Codex++ 管理', 57319, 'CODEX++ Manager'],
        ]
        for (const [name, port, desc] of checks) {
          const running = netstat.includes(`:${port} `)
          lines.push(`  ${running ? '🟢' : '🔴'} ${name.padEnd(14)} :${port}  ${running ? desc : '未运行'}`)
        }
      } catch {
        lines.push('  ⚠️  无法读取端口状态')
      }

      // ── API 中转 ──
      lines.push('')
      lines.push('🌐 API 中转站')
      const lxjCount = process.env.CODEX_LXJ_KEYS
        ? process.env.CODEX_LXJ_KEYS.split(',').filter(k => k.trim()).length
        : 0
      const hasFallback = Boolean(process.env.CODEX_FALLBACK_KEY)
      lines.push(`  🟢 api.lxj.asia × ${lxjCount || '?'} key${hasFallback ? '（自动轮换→DeepSeek 兜底）' : '（自动轮换，无兜底）'}`)
      lines.push('  📌 状态由代理请求自动反馈，详见 CODEX++ 调用日志')
      lines.push('  🔑 主key: 通过 CODEX_LXJ_KEYS 环境变量配置')
      lines.push(`  🔑 备用: ${hasFallback ? '通过 CODEX_FALLBACK_KEY 环境变量配置' : '未配置 (设置 CODEX_FALLBACK_KEY 启用 DeepSeek 兜底)'}`)

      // ── SAU 发布 ──
      lines.push('')
      lines.push('📤 SAU 发布引擎')
      const sauVenvDir = path.resolve(process.env.SAU_VENV_DIR || 'D:\\1052-OS\\.venv-sau')
      const sauCli = path.join(sauVenvDir, 'Scripts', 'sau.exe')
      if (existsSync(sauCli)) {
        lines.push('  🟢 SAU CLI 已安装')
        const cookieDir = path.join(sauVenvDir, 'Lib', 'site-packages', 'cookies')
        const platforms = ['douyin_uploader', 'ks_uploader', 'xiaohongshu_uploader']
        let hasAny = false
        for (const p of platforms) {
          const dir = path.join(cookieDir, p)
          if (existsSync(dir)) {
            const files = execSync(`dir /b "${dir}\\*.json" 2>nul`, { timeout: 3000, encoding: 'utf8' }).trim()
            if (files) {
              lines.push(`     ✅ ${p.replace('_uploader', '')}: 已登录`)
              hasAny = true
            }
          }
        }
        if (!hasAny) lines.push('     ⚠️  未登录任何平台（执行 publish login <平台> <账号>）')
      } else {
        lines.push('  🔴 SAU CLI 未安装')
      }

      // ── Key 池 ──
      lines.push('')
      lines.push('🔑 密钥池')
      const lxjKeyCount = process.env.CODEX_LXJ_KEYS
        ? process.env.CODEX_LXJ_KEYS.split(',').filter(k => k.trim()).length
        : 0
      lines.push(`  🟢 api.lxj.asia × ${lxjKeyCount || '0'} key（来自 CODEX_LXJ_KEYS 环境变量）`)
      lines.push(`  ${hasFallback ? '🟢' : '⚪'} DeepSeek 兜底${hasFallback ? '' : '（未配置，设置 CODEX_FALLBACK_KEY 启用）'}`)
      lines.push('  📄 密钥通过环境变量注入，避免硬编码在源码中')

      // ── CODEX++ ──
      lines.push('')
      lines.push('⚡ CODEX++')
      lines.push(`  📍 ${getCodexPlusInstallDir()}`)
      lines.push('  📝 config: ~/.codex/config.toml')
      const lang = process.env.CODEX_LANG || 'en'
      lines.push(`  🌐 语言: ${lang === 'zh' ? '中文' : '英文'}`)

      return { status: 'ok', report: lines.join('\n') }
    },
  },
]
