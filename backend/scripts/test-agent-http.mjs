// 测试 Agent Chat 流式（HTTP版）
import http from 'node:http'

const body = JSON.stringify({ messages: [{ role: 'user', content: '请读取 D:\\1052-OS\\README.md 的前3行，直接调用工具，不要只描述' }] })

const req = http.request({
  hostname: '127.0.0.1', port: 10053, path: '/api/agent/chat/stream',
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) }
}, (res) => {
  console.log('HTTP Status:', res.statusCode)
  let raw = ''
  let toolCalls = []
  let texts = []
  let errors = []
  res.on('data', c => { raw += c.toString() })
  res.on('end', () => {
    // 解析所有 SSE 事件
    const lines = raw.split('\n')
    for (const line of lines) {
      if (line.startsWith('data: ')) {
        const d = line.slice(6).trim()
        if (!d || d.startsWith(':')) continue
        try {
          const obj = JSON.parse(d)
          if (obj.type === 'tool_call') toolCalls.push(obj)
          else if (obj.type === 'error') errors.push(obj)
          else if (obj.type === 'done') {}
          else if (obj.content || obj.text || obj.message) {
            const txt = obj.content || obj.text || obj.message?.content || ''
            if (txt) texts.push(txt.substring(0, 200))
          }
        } catch {}
      }
    }
    console.log('\n=== 结果汇总 ===')
    console.log('工具调用次数:', toolCalls.length)
    if (toolCalls.length > 0) {
      console.log('✅ 工具调用成功!')
      console.log(JSON.stringify(toolCalls.slice(0,3), null, 2).substring(0, 1500))
    } else {
      console.log('❌ 无工具调用')
      console.log('文本片段:', texts.slice(0,5).join('\n---\n'))
    }
    if (errors.length > 0) {
      console.log('错误:', JSON.stringify(errors, null, 2).substring(0, 500))
    }
  })
})

req.on('error', e => console.error('失败:', e.message))
req.write(body)
req.end()
