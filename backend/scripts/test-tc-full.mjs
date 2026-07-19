// 1052-OS 工具调用完整诊断 v2
import http from 'node:http'
import https from 'node:https'
import fs from 'node:fs'

const settings = JSON.parse(fs.readFileSync(new URL('../../data/settings.json', import.meta.url), 'utf-8'))
const { baseUrl, modelId, apiKey } = settings.llm
const isHttps = baseUrl.startsWith('https:')
const httpMod = isHttps ? https : http

function req(url, path, body, token) {
  return new Promise((resolve) => {
    const u = new URL(url.replace(/\/+$/, '') + path)
    const mod = u.protocol === 'https:' ? https : http
    const b = JSON.stringify(body)
    const req = mod.request({
      hostname: u.hostname, port: u.port || (u.protocol === 'https:' ? 443 : 80),
      path: u.pathname, method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token, 'Content-Length': Buffer.byteLength(b) }
    }, (res) => {
      let d = ''
      res.on('data', c => { d += c })
      res.on('end', () => resolve({ status: res.statusCode, body: d }))
    })
    req.on('error', e => resolve({ status: 0, body: '', error: e.message }))
    req.write(b)
    req.end()
  })
}

async function main() {
  console.log('=== 1052-OS 完整诊断 ===\n')

  // 1. 检查配置
  console.log('【配置检查】')
  console.log('  模型:', baseUrl, modelId)
  console.log('  progressiveDisclosureEnabled:', settings.agent?.progressiveDisclosureEnabled)
  console.log('  fullAccess:', settings.agent?.fullAccess)
  const profile = settings.llm?.profiles?.find(p => p.id === settings.llm?.activeProfileId)
  console.log('  当前profile:', profile?.name, '| provider:', profile?.provider)
  console.log()

  // 2. MiniMax function calling 测试（完整版）
  console.log('【测试1】MiniMax 直接 function calling')
  const fcResult = await req(baseUrl, '/chat/completions', {
    model: modelId,
    messages: [{ role: 'user', content: '用tool读取D:\\1052-OS\\README.md的前3行，直接调用工具' }],
    tools: [
      { type: 'function', function: {
        name: 'filesystem_read_file',
        description: '读取文件',
        parameters: { type: 'object', properties: { path: { type: 'string' } }, required: ['path'] }
      }}
    ],
    stream: false,
  }, apiKey)

  if (fcResult.error) {
    console.log('  ❌ 请求失败:', fcResult.error)
  } else {
    console.log('  HTTP状态:', fcResult.status)
    try {
      const p = JSON.parse(fcResult.body)
      const msg = p.choices?.[0]?.message
      console.log('  finish_reason:', msg?.finish_reason)
      console.log('  tool_calls 数量:', msg?.tool_calls?.length ?? 0)
      if (msg?.tool_calls?.length > 0) {
        console.log('  工具调用详情:', JSON.stringify(msg.tool_calls, null, 2))
        console.log('  ✅ 结论: MiniMax 返回了 tool_calls，function calling 正常')
      } else {
        console.log('  文本内容(前300字):', (msg?.content || '').substring(0, 300))
        console.log('  ⚠️  结论: 模型识别了工具但没有返回 structured tool_calls')
        console.log('     可能原因: MiniMax-M2.7 对工具调用格式支持不完整')
      }
    } catch(e) {
      console.log('  解析失败:', fcResult.body.substring(0, 300))
    }
  }
  console.log()

  // 3. 1052-OS agent-chat 流式（观察 tool_call 事件）
  console.log('【测试2】1052-OS Agent Chat 流式（观察 tool_call）')
  const chatBody = { messages: [{ role: 'user', content: '请读取 D:\\1052-OS\\README.md 的前3行' }] }
  const b = JSON.stringify(chatBody)
  const chatReq = httpMod.request({
    hostname: '127.0.0.1', port: 10053, path: '/api/agent/chat/stream',
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(b) }
  }, (res) => {
    let events = []
    let raw = ''
    res.on('data', c => {
      raw += c.toString()
      // 解析 SSE 行
      const lines = raw.split('\n')
      raw = lines.pop() || ''
      for (const line of lines) {
        if (line.startsWith('data: ')) {
          const d = line.slice(6)
          if (d && d !== ': hb' && d !== ': hb\n') {
            try {
              const obj = JSON.parse(d)
              events.push(obj)
            } catch {}
          }
        }
      }
    })
    res.on('end', () => {
      console.log('  HTTP状态:', res.statusCode)
      console.log('  事件数量:', events.length)
      const toolCallEvents = events.filter(e => e.type === 'tool_call' || (e.tool && e.tool_call))
      const toolResultEvents = events.filter(e => e.type === 'tool_result' || (e.result && e.tool))
      const textEvents = events.filter(e => e.type === 'text' || e.type === 'content' || e.type === 'message')
      const errorEvents = events.filter(e => e.type === 'error')
      const upgradeEvents = events.filter(e => e.type === 'upgrade' || e.type === 'upgrade_progress')

      console.log('  事件类型分布:')
      console.log('    text/message:', textEvents.length)
      console.log('    tool_call:', toolCallEvents.length)
      console.log('    tool_result:', toolResultEvents.length)
      console.log('    upgrade:', upgradeEvents.length)
      console.log('    error:', errorEvents.length)
      if (errorEvents.length > 0) console.log('    错误详情:', JSON.stringify(errorEvents, null, 2).substring(0, 500))
      if (toolCallEvents.length > 0) console.log('  ✅ 工具调用事件:', JSON.stringify(toolCallEvents, null, 2).substring(0, 1000))
      if (upgradeEvents.length > 0) console.log('  升级事件:', JSON.stringify(upgradeEvents, null, 2).substring(0, 500))
      if (toolCallEvents.length === 0 && upgradeEvents.length === 0 && errorEvents.length === 0) {
        console.log('  ❌ 无工具调用事件，模型只返回了文本')
        console.log('     可能原因: progressiveDisclosureEnabled=false 时工具是否正确传入？')
      }
    })
  })
  chatReq.on('error', e => console.log('  Agent API 失败:', e.message))
  chatReq.write(b)
  chatReq.end()
}

main().catch(console.error)
