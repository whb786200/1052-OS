/**
 * codex-deepseek-proxy
 * Translates OpenAI Responses API (/v1/responses) -> DeepSeek Chat Completions API.
 * Supports SSE streaming for Codex CLI compatibility.
 *
 * Usage: node codex-deepseek-proxy.mjs
 * Codex config: point base_url to http://127.0.0.1:15722/v1
 */

import http from 'node:http'

const CFG = {
  port: 15722,
  deepseekBase: 'https://api.deepseek.com',
  deepseekKey: process.env.DEEPSEEK_API_KEY,
  defaultModel: 'deepseek-chat',
}

if (!CFG.deepseekKey) {
  throw new Error('DEEPSEEK_API_KEY is required')
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    req.on('data', c => chunks.push(c))
    req.on('end', () => {
      try { resolve(JSON.parse(Buffer.concat(chunks).toString() || '{}')) }
      catch (e) { reject(new Error('Invalid JSON: ' + e.message)) }
    })
    req.on('error', reject)
  })
}

function toChatCompletions(body) {
  const messages = []
  for (const item of (body.input || [])) {
    if (item.type === 'message') {
      const role = (item.role === 'developer' ? 'system' : item.role) || 'user'
      const text = Array.isArray(item.content) ? item.content.map(c => c.text || '').join('') : (item.content || '')
      messages.push({ role, content: text })
    } else if (['user', 'assistant', 'system'].includes(item.role)) {
      const text = Array.isArray(item.content) ? item.content.map(c => c.text || '').join('') : (item.content || '')
      messages.push({ role: item.role === 'developer' ? 'system' : item.role, content: text })
    }
  }
  if (body.instructions) messages.unshift({ role: 'system', content: body.instructions })

  const chatBody = {
    model: body.model || CFG.defaultModel,
    messages,
    max_tokens: body.max_output_tokens ?? 16384,
    stream: body.stream === true,
  }
  if (body.temperature !== undefined) chatBody.temperature = body.temperature
  if (body.tools?.length) {
    chatBody.tools = body.tools.filter(t => (t.name || t.function?.name || '').trim().length > 0).map(t => {
      const rawParams = t.input_schema || t.function?.parameters || {}
      const params = rawParams.type === 'object' ? rawParams : { type: 'object', properties: rawParams.properties || {} }
      return { type: 'function', function: { name: t.name || t.function?.name || '', description: t.description || t.function?.description || '', parameters: params, strict: false } }
    })
  }
  return chatBody
}

function buildResponseData(chatData, model) {
  const choice = chatData.choices?.[0]?.message || {}
  const output = []
  if (choice.content) {
    output.push({ type: 'message', role: 'assistant', content: [{ type: 'output_text', text: choice.content }] })
  }
  for (const tc of (choice.tool_calls || [])) {
    output.push({ type: 'function_call', id: tc.id, call_id: tc.id, name: tc.function?.name, arguments: tc.function?.arguments })
  }
  const usage = chatData.usage || {}
  return {
    id: `resp_${Date.now()}`,
    object: 'response',
    created_at: Math.floor(Date.now() / 1000),
    model: model || chatData.model,
    output,
    usage: {
      input_tokens: usage.prompt_tokens || usage.input_tokens || 0,
      output_tokens: usage.completion_tokens || usage.output_tokens || 0,
      total_tokens: (usage.prompt_tokens || usage.input_tokens || 0) + (usage.completion_tokens || usage.output_tokens || 0),
    },
    status: 'completed',
  }
}

function json(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json' })
  res.end(JSON.stringify(data))
}

function sendSSE(res, data) {
  res.write(`data: ${JSON.stringify(data)}\n\n`)
}

const server = http.createServer(async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', '*')
  if (req.method === 'OPTIONS') return res.writeHead(200).end()

  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`)
  const path = url.pathname

  try {
    if (path === '/health' || path === '/v1') return json(res, 200, { ok: true, service: 'codex-deepseek-proxy' })
    if (path === '/v1/models') return json(res, 200, {
      object: 'list',
      data: [
        { id: 'deepseek-chat', object: 'model', created: Date.now(), owned_by: 'deepseek' },
        { id: 'deepseek-reasoner', object: 'model', created: Date.now(), owned_by: 'deepseek' },
      ],
    })
    if (path !== '/v1/responses') return json(res, 404, { error: 'not_found' })
    if (req.method !== 'POST') return json(res, 405, { error: 'method_not_allowed' })

    const reqBody = await readBody(req)
    const useStream = reqBody.stream === true
    const chatBody = toChatCompletions(reqBody)

    // Chat Completions API — always call non-streaming for simplicity
    chatBody.stream = false
    const dsRes = await fetch(`${CFG.deepseekBase}/v1/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${CFG.deepseekKey}` },
      body: JSON.stringify(chatBody),
    })

    if (!dsRes.ok) {
      const errText = await dsRes.text().catch(() => '')
      return json(res, dsRes.status, { error: `DeepSeek error: ${dsRes.status}`, detail: errText.slice(0, 500) })
    }

    const chatData = await dsRes.json()
    const respData = buildResponseData(chatData, reqBody.model)
    const respId = respData.id
    const createdAt = respData.created_at

    if (useStream) {
      // SSE streaming: emit simplified events that Codex CLI understands
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
        'X-Accel-Buffering': 'no',
      })

      // response.created
      sendSSE(res, { type: 'response.created', response: { id: respId, ...respData } })

      // output_item.added + content_part.added + text.delta for each text output
      for (const out of respData.output) {
        if (out.type === 'message') {
          const itemId = `item_${Date.now()}`
          sendSSE(res, { type: 'response.output_item.added', response_id: respId, item: { id: itemId, type: 'message', role: 'assistant', content: out.content } })
          for (const part of out.content) {
            sendSSE(res, { type: 'response.content_part.added', response_id: respId, item_id: itemId, part })
            if (part.type === 'output_text' && part.text) {
              sendSSE(res, { type: 'response.text.delta', response_id: respId, item_id: itemId, content_part_index: 0, delta: part.text })
            }
          }
        }
      }

      // response.completed
      sendSSE(res, { type: 'response.completed', response: respData })
      res.end()
    } else {
      json(res, 200, respData)
    }
  } catch (err) {
    console.error('proxy error:', err)
    json(res, 500, { error: err.message })
  }
})

server.listen(CFG.port, () => console.log(`codex-deepseek-proxy running on :${CFG.port}`))
