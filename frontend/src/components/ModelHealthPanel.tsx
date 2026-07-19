import { useState, useEffect, useCallback } from 'react'
import { AgentApi, type ModelHealthRecord } from '../api/agent'

function statusColor(status: ModelHealthRecord['status']) {
  switch (status) {
    case 'healthy': return '#22c55e'
    case 'degraded': return '#f59e0b'
    case 'unhealthy': return '#ef4444'
    default: return '#888'
  }
}

function statusLabel(status: ModelHealthRecord['status']) {
  switch (status) {
    case 'healthy': return '健康'
    case 'degraded': return '延迟高'
    case 'unhealthy': return '不可用'
    default: return '未知'
  }
}

function formatTime(value: number) {
  if (!value) return '—'
  return new Date(value).toLocaleTimeString('zh-CN', { hour12: false })
}

function formatMs(value: number) {
  if (!value) return '—'
  if (value < 1000) return `${value}ms`
  return `${(value / 1000).toFixed(1)}s`
}

export default function ModelHealthPanel() {
  const [records, setRecords] = useState<ModelHealthRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [probing, setProbing] = useState(false)

  const fetch = useCallback(async () => {
    try {
      const data = await AgentApi.getModelsHealth()
      setRecords(data.profiles)
    } catch {
      // silent
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetch()
  }, [fetch])

  const probe = useCallback(async () => {
    setProbing(true)
    try {
      const data = await AgentApi.probeModelsHealth()
      setRecords(data.profiles)
    } catch {
      // silent
    } finally {
      setProbing(false)
    }
  }, [])

  if (loading) {
    return (
      <aside className="token-usage-panel">
        <div className="token-usage-loading">正在加载模型健康数据...</div>
      </aside>
    )
  }

  if (records.length === 0) {
    return (
      <aside className="token-usage-panel">
        <div style={{ color: '#888', fontSize: 13 }}>暂无已配置的模型</div>
      </aside>
    )
  }

  const healthy = records.filter((r) => r.status === 'healthy').length
  const degraded = records.filter((r) => r.status === 'degraded').length
  const unhealthy = records.filter((r) => r.status === 'unhealthy').length

  return (
    <aside className="token-usage-panel">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
        <h3 style={{ margin: 0, fontSize: 16 }}>模型健康</h3>
        <button onClick={probe} disabled={probing} style={{ fontSize: 12, padding: '4px 12px' }}>
          {probing ? '探测中...' : '重新探测'}
        </button>
      </div>

      <div style={{ display: 'flex', gap: 12, marginBottom: 10, fontSize: 13, color: '#aaa' }}>
        <span style={{ color: '#22c55e' }}>健康 {healthy}</span>
        <span style={{ color: '#f59e0b' }}>延迟 {degraded}</span>
        <span style={{ color: '#ef4444' }}>不可用 {unhealthy}</span>
      </div>

      <div style={{ maxHeight: 280, overflowY: 'auto' }}>
        {records.map((rec) => (
          <div
            key={rec.profileId}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              padding: '6px 8px',
              borderTop: '1px solid #222',
              fontSize: 13,
              opacity: rec.status === 'unhealthy' ? 0.5 : 1,
            }}
          >
            <span style={{
              width: 8,
              height: 8,
              borderRadius: '50%',
              background: statusColor(rec.status),
              flexShrink: 0,
            }} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ color: '#ccc', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {rec.name}
              </div>
              {rec.lastError && (
                <div style={{ color: '#ef4444', fontSize: 11, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {rec.lastError}
                </div>
              )}
            </div>
            <div style={{ textAlign: 'right', flexShrink: 0 }}>
              <div style={{ color: statusColor(rec.status) }}>{statusLabel(rec.status)}</div>
              <div style={{ color: '#666', fontSize: 11 }}>
                {formatMs(rec.lastResponseMs)} · {formatTime(rec.lastChecked)}
              </div>
            </div>
          </div>
        ))}
      </div>
    </aside>
  )
}
