// 1052-OS 工具调用诊断脚本
// 用法: node scripts/test-tc-http.mjs
import http from 'node:http'
import https from 'node:https'
import fs from 'node:fs'

const settings = JSON.parse(fs.readFileSync(new URL('../../data/settings.json', import.meta.url), 'utf-8'))
const { baseUrl, modelId, apiKey } = settings.llm

// 1. 测试 MiniMax 直接 API — function calling
async function testMiniMaxFC() {
  return new Promise((resolve) => {
    const url = new URL(baseUrl.replace(/\/+$/, '') + '/chat/completions')
    const body = JSON.stringify({
      model: modelId,
      messages: [{ role: 'user', content: '用 tool 读取 D:\\1052-OS\\README.md 的前3行' }],
      tools: [
        {
          type: 'function',
          function: {
            name: 'filesystem_read_file',
            description: '读取本地文件内容',
            parameters: {
              type: 'object',
              properties: { path: { type: 'string', description: '文件绝对路径' } },
              required: ['path']
            }
          }
        }
      ],
      stream: false,
    })

    const mod = url.protocol === 'https:' ? https : http
    const req = mod.request(
      { hostname: url.hostname, port: url.port || (url.protocol === 'https:' ? 443 : 80),
        path: url.pathname, method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + apiKey,
                   'Content-Length': Buffer.byteLength(body) } },
      (res) => {
        let data = ''
        res.on('data', c => { data += c })
        res.on('end', () => {
          try {
            const p = JSON.parse(data)
            const msg = p.choices?.[0]?.message
            console.log('=== MiniMax 直接 API 测试 ===')
            console.log('finish_reason:', msg?.finish_reason)
            console.log('tool_calls:', JSON.stringify(msg?.tool_calls || '无', null, 2))
            console.log('content (前200字):', (msg?.content || '').substring(0, 200))
            console.log('usage:', JSON.stringify(p.usage || {}))
            if (msg?.finish_reason === 'tool_calls' || (msg?.tool_calls?.length ?? 0) > 0) {
              console.log('✅ 结论: MiniMax 支持 function calling')
            } else {
              console.log('❌ 结论: MiniMax 不支持 function calling')
              console.log('   建议: 改用支持 function calling 的模型 (如 DeepSeek V4, GPT-4, Claude)')
            }
          } catch (e) {
            console.log('解析失败:', e.message)
            console.log('原始:', data.substring(0, 500))
          }
          resolve()
        })
      }
    )
    req.on('error', e => { console.error('请求失败:', e.message); resolve() })
    req.write(body)
    req.end()
  })
}

// 2. 测试 1052-OS agent-chat 流式 API
async function testAgentChat() {
  return new Promise((resolve) => {
    const body = JSON.stringify({ messages: [{ role: 'user', content: '说 hello' }] })
    const req = http.request(
      { hostname: '127.0.0.1', port: 10053, path: '/api/agent/chat',
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) } },
      (res) => {
        let data = ''
        res.on('data', c => { data += c })
        res.on('end', () => {
          console.log('\n=== 1052-OS Agent Chat API 测试 ===')
          console.log('HTTP Status:', res.statusCode)
          try {
            const p = JSON.parse(data)
            console.log('响应:', JSON.stringify(p, null, 2).substring(0, 1000))
          } catch {
            console.log('原始:', data.substring(0, 500))
          }
          resolve()
        })
      }
    )
    req.on('error', e => { console.error('Agent API 失败:', e.message); resolve() })
    req.write(body)
    req.end()
  })
}

// 3. 检查 settings.json 当前配置
function checkSettings() {
  console.log('\n=== settings.json 当前关键配置 ===')
  console.log('activeProfileId:', settings.llm?.activeProfileId)
  console.log('当前模型 (baseUrl + modelId):', settings.llm?.baseUrl, '/', settings.llm?.modelId)
  console.log('progressiveDisclosureEnabled:', settings.agent?.progressiveDisclosureEnabled)
  console.log('fullAccess:', settings.agent?.fullAccess)
  console.log('streaming:', settings.agent?.streaming)
  console.log('taskRoutes (agent-chat):', JSON.stringify(settings.llm?.taskRoutes?.filter(t => t.task === 'agent-chat'), null, 2))
}

async function main() {
  checkSettings()
  await testMiniMaxFC()
  await testAgentChat()
}

main().catch(console.error)
