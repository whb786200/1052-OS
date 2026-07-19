import http from 'node:http'

const promptZh =
  '\u751f\u6210\u4e00\u5f20\u6781\u7b80\u98ce\u683c\u7684\u9ed1\u732b\u6d77\u62a5\uff0c' +
  '\u767d\u5e95\uff0c\u5355\u4e3b\u4f53\uff0c\u9002\u5408\u505a\u5c01\u9762'

const body = JSON.stringify({
  messages: [{ role: 'user', content: promptZh }],
})

const req = http.request(
  {
    hostname: '127.0.0.1',
    port: 10053,
    path: '/api/agent/chat',
    method: 'POST',
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Length': Buffer.byteLength(body),
    },
  },
  (res) => {
    let data = ''
    res.setEncoding('utf8')
    res.on('data', (chunk) => {
      data += chunk
    })
    res.on('end', () => {
      console.log(`HTTP ${res.statusCode}`)
      console.log(data)
    })
  },
)

req.on('error', (error) => {
  console.error('request failed:', error.message)
  process.exitCode = 1
})

req.write(body, 'utf8')
req.end()
