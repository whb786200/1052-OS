// 直接问 Agent API：当前 progressiveDisclosureEnabled 是什么
import http from 'node:http'

const body = JSON.stringify({
  messages: [{ role: 'user', content: '你的系统提示词里 progressiveDisclosureEnabled 是 true 还是 false？直接回答这个设置值。' }]
})

const req = http.request({
  hostname: '127.0.0.1', port: 10053, path: '/api/agent/chat',
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) }
}, (res) => {
  let d = ''
  res.on('data', c => { d += c })
  res.on('end', () => {
    try {
      const p = JSON.parse(d)
      console.log('Agent回复:', p.message?.content || JSON.stringify(p).substring(0, 500))
    } catch {
      console.log('原始:', d.substring(0, 500))
    }
  })
})
req.on('error', e => console.error(e.message))
req.write(body)
req.end()
