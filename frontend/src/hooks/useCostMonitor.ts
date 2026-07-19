import { useState, useEffect, useCallback } from 'react'
import { AgentApi, type CostStatusResponse } from '../api/agent'

export function useCostMonitor(pollIntervalMs = 30_000) {
  const [status, setStatus] = useState<CostStatusResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetch = useCallback(async () => {
    try {
      const data = await AgentApi.getCostStatus()
      setStatus(data)
      setError(null)
    } catch (e) {
      setError((e as Error).message || 'Failed to load cost data')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetch()
  }, [fetch])

  useEffect(() => {
    if (pollIntervalMs <= 0) return
    const timer = setInterval(fetch, pollIntervalMs)
    return () => clearInterval(timer)
  }, [fetch, pollIntervalMs])

  return { status, loading, error, refresh: fetch }
}
