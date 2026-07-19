/**
 * 1052-OS Function Calling 诊断脚本
 * 测试 MiniMax-M2.7 是否支持 function calling
 * 用法: node scripts/test-function-calling.mjs
 */

import https from 'node:https'
import fs from 'node:fs'

const settings = JSON.parse(fs.readFileSync(new URL('../../data/settings.json', import.meta.url), 'utf-8'))
const { baseUrl, modelId, apiKey } = settings.llm

// 测试1: 直接用 MiniMax API 发送一个带工具的请求
async function testMiniMaxFunctionCalling() {
  const url = new URL(baseUrl.replace(/\/+$/, '') + '/chat/completions')

  const body = JSON.stringify({
    model: modelId,
    messages: [
      { role: 'user', content: '请读取文件 D:\\1052-OS\\README.md 的前5行' }
    ],
    tools: [
      {
        type: 'function',
        function: {
          name: 'filesystem_read_file',
          description: '读取本地文件',
          parameters: {
            type: 'object',
            properties: {
              path: { type: 'string', description: '文件路径' }
            },
            required: ['path']
          }
        }
      }
    ],
    stream: false,
  })

  console.log('=== 测试 MiniMax Function Calling ===')
  console.log('URL:', url.toString())
  console.log('Model:', modelId)
  console.log()

  return new Promise((resolve) => {
    const req = https.request(
      {
        method: 'POST',
        hostname: url.hostname,
        port: url.port || 443,
        path: url.pathname + url.search,
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`,
          'Content-Length': Buffer.byteLength(body).toString(),
        },
      },
      (res) => {
        console.log('HTTP Status:', res.statusCode)
        console.log('Headers:', JSON.stringify(res.headers, null, 2))

        let data = ''
        res.on('data', chunk => { data += chunk })
        res.on('end', () => {
          console.log('Raw Response:')
          console.log(data.substring(0, 2000))
          console.log()

          try {
            const parsed = JSON.parse(data)
            const choice = parsed.choices?.[0]
            const finishReason = choice?.finish_reason
            const toolCalls = choice?.message?.tool_calls
            const content = choice?.message?.content

            console.log('finish_reason:', finishReason)
            console.log('tool_calls:', toolCalls ? JSON.stringify(toolCalls, null, 2) : '无')
            console.log('content (前200字):', (content || '').substring(0, 200))
            console.log()

            if (finishReason === 'tool_calls' || toolCalls?.length > 0) {
              console.log('✅ MiniMax 支持 Function Calling！工具调用正常。')
              console.log('工具调用结果:', JSON.stringify(toolCalls, null, 2))
            } else if (finishReason === 'stop' && !toolCalls) {
              console.log('❌ MiniMax 不支持 Function Calling（返回普通文本，无 tool_calls）')
              console.log('这说明 MiniMax-M2.7 可能不支持 function calling，或者需要特殊参数。')
            } else {
              console.log('⚠️  未知的 finish_reason:', finishReason)
            }

            // 检查 usage
            if (parsed.usage) {
              console.log()
              console.log('Usage:', JSON.stringify(parsed.usage, null, 2))
            }
          } catch (e) {
            console.error('JSON 解析失败:', e.message)
            console.log('原始响应:', data.substring(0, 500))
          }
          resolve()
        })
      }
    )
    req.on('error', e => { console.error('请求错误:', e.message); resolve() })
    req.write(body)
    req.end()
  })
}

// 测试2: 测试 1052-OS agent API 端点
async function testAgentAPI() {
  console.log()
  console.log('=== 测试 1052-OS Agent Chat API ===')
  console.log()

  const body = JSON.stringify({
    messages: [
      { role: 'user', content: '说 hello' }
    ]
  })

  return new Promise((resolve) => {
    const req = https.request(
      {
        method: 'POST',
        hostname: 'localhost',
        port: 10053,
        path: '/api/agent/chat',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`,
          'Content-Length': Buffer.byteLength(body).toString(),
        },
      },
      (res) => {
        console.log('HTTP Status:', res.statusCode)
        let data = ''
        res.on('data', chunk => { data += chunk })
        res.on('end', () => {
          try {
            const parsed = JSON.parse(data)
            console.log('Response:', JSON.stringify(parsed, null, 2).substring(0, 2000))
          } catch (e) {
            console.log('Raw:', data.substring(0, 1000))
          }
          resolve()
        })
      }
    )
    req.on('error', e => { console.error('Agent API 请求错误:', e.message); resolve() })
    req.write(body)
    req.end()
  })
}

async function main() {
  await testMiniMaxFunctionCalling()
  await testAgentAPI()
}

main().catch(console.error)
