import { Router } from 'express'

export const codexProxyRouter = Router()

// Upstream base: CC-Switch local proxy (http://127.0.0.1:15721).
// Override via CODEX_PROXY_BASE_URL env var if using a different relay.
const UPSTREAM_BASE = (process.env.CODEX_PROXY_BASE_URL || 'http://127.0.0.1:15721').replace(/\/+$/, '')

/**
 * Proxy OpenAI-compatible API requests through local ccNexus proxy.
 *
 * Codex tool → 1052-OS (localhost:10053) → ccNexus (localhost:3000) → upstream API
 */
codexProxyRouter.all('*', async (req, res) => {
  try {
    // Rewrite path: strip /api/codex-proxy prefix, keep /v1/...
    const targetPath = req.path.replace(/^\/api\/codex-proxy/, '')
    const query = req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : ''
    const targetUrl = `${UPSTREAM_BASE}${targetPath}${query}`

    const headers: Record<string, string> = {}

    // If CODEX_PROXY_API_KEY is set, pass it upstream (local ccNexus may or may not need it).
    const apiKey = process.env.CODEX_PROXY_API_KEY
    if (apiKey) {
      headers.Authorization = `Bearer ${apiKey}`
    }

    // Preserve content-type from original request (e.g. application/json for SSE)
    const contentType = req.headers['content-type']
    if (typeof contentType === 'string') headers['Content-Type'] = contentType

    const accept = req.headers['accept']
    if (typeof accept === 'string') headers['Accept'] = accept

    const upstreamRes = await fetch(targetUrl, {
      method: req.method,
      headers,
      body: req.method !== 'GET' && req.method !== 'HEAD' ? JSON.stringify(req.body) : undefined,
    })

    const contentType_ = upstreamRes.headers.get('content-type') ?? ''
    const isStream = contentType_.includes('text/event-stream') || contentType_.includes('text/plain')

    if (isStream) {
      // SSE streaming path (Responses API streaming, Chat Completions streaming)
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8')
      res.setHeader('Cache-Control', 'no-cache, no-transform')
      res.setHeader('Connection', 'keep-alive')
      res.setHeader('X-Accel-Buffering', 'no')
      res.flushHeaders()

      const reader = upstreamRes.body?.getReader()
      if (!reader) {
        res.status(502).json({ error: 'upstream body is empty' })
        return
      }

      const decoder = new TextDecoder()
      try {
        while (true) {
          const { done, value } = await reader.read()
          if (done) break
          res.write(decoder.decode(value, { stream: true }))
        }
      } finally {
        reader.releaseLock()
      }
      res.end()
    } else {
      // Non-streaming path
      const body = await upstreamRes.text()
      res.status(upstreamRes.status)
      if (contentType_) res.setHeader('Content-Type', contentType_)
      res.send(body)
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'proxy error'
    console.error('[codex-proxy]', message)
    res.status(502).json({ error: `Codex proxy error: ${message}` })
  }
})
