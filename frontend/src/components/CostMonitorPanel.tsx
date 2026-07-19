import { useCostMonitor } from '../hooks/useCostMonitor'
import type { CostSnapshot, CostAlertRecord } from '../api/agent'

function formatYuan(value: number) {
  return `¥${value.toFixed(2)}`
}

function formatYuanPrecise(value: number) {
  if (value < 0.01) return `¥${value.toFixed(4)}`
  return `¥${value.toFixed(2)}`
}

function formatToken(value: number) {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`
  if (value >= 10_000) return `${(value / 10_000).toFixed(1)} 万`
  return new Intl.NumberFormat('zh-CN').format(Math.round(value))
}

function formatTime(value: number) {
  return new Date(value).toLocaleString('zh-CN', {
    hour12: false,
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function BudgetBar(props: { current: number; limit: number; warnPct: number; criticalPct: number }) {
  const { current, limit, warnPct, criticalPct } = props
  const pct = limit > 0 ? Math.min((current / limit) * 100, 100) : 0
  const color = pct >= criticalPct ? '#ef4444' : pct >= warnPct ? '#f59e0b' : '#22c55e'

  return (
    <div className="cost-budget-bar-container" style={{ marginTop: 8 }}>
      <div className="cost-budget-bar-track" style={{ height: 6, borderRadius: 3, background: '#333' }}>
        <div
          style={{
            width: `${pct}%`,
            height: '100%',
            borderRadius: 3,
            background: color,
            transition: 'width 0.5s ease',
          }}
        />
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: '#888', marginTop: 4 }}>
        <span>{formatYuan(current)}</span>
        <span>{formatYuan(limit)}</span>
      </div>
    </div>
  )
}

function SnapshotCards(props: { snapshot: CostSnapshot }) {
  const { snapshot } = props

  return (
    <div className="usage-metrics-row" style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 16 }}>
      <MetricCard label="今日成本" value={formatYuanPrecise(snapshot.todayCost)} note="Asia/Hong_Kong" />
      <MetricCard label="本次会话" value={formatYuanPrecise(snapshot.sessionCost)} note="当前会话累计" />
      <MetricCard label="本月成本" value={formatYuanPrecise(snapshot.thisMonthCost)} note="月初至今" />
      <MetricCard label="总计" value={formatYuanPrecise(snapshot.totalCost)} note="所有历史" />
    </div>
  )
}

function MetricCard(props: { label: string; value: string; note: string }) {
  return (
    <article className="usage-metric-card" style={{ flex: '1 1 140px', minWidth: 120 }}>
      <div className="usage-metric-label">{props.label}</div>
      <div className="usage-metric-value">{props.value}</div>
      <div className="usage-metric-note">{props.note}</div>
    </article>
  )
}

function ModelBreakdown(props: { byModel: CostSnapshot['byModel'] }) {
  const entries = Object.entries(props.byModel).sort(([, a], [, b]) => b.cost - a.cost)
  if (entries.length === 0) return null

  return (
    <details style={{ marginTop: 16 }}>
      <summary style={{ cursor: 'pointer', color: '#aaa', fontSize: 14 }}>按模型细分</summary>
      <table style={{ width: '100%', marginTop: 8, fontSize: 13, borderCollapse: 'collapse' }}>
        <thead>
          <tr style={{ color: '#888' }}>
            <th style={{ textAlign: 'left', padding: '4px 8px' }}>模型</th>
            <th style={{ textAlign: 'right', padding: '4px 8px' }}>输入 Token</th>
            <th style={{ textAlign: 'right', padding: '4px 8px' }}>输出 Token</th>
            <th style={{ textAlign: 'right', padding: '4px 8px' }}>成本</th>
          </tr>
        </thead>
        <tbody>
          {entries.map(([modelId, data]) => (
            <tr key={modelId} style={{ borderTop: '1px solid #222' }}>
              <td style={{ padding: '4px 8px', color: '#ccc' }}>{modelId}</td>
              <td style={{ padding: '4px 8px', textAlign: 'right' }}>{formatToken(data.inputTokens)}</td>
              <td style={{ padding: '4px 8px', textAlign: 'right' }}>{formatToken(data.outputTokens)}</td>
              <td style={{ padding: '4px 8px', textAlign: 'right', color: '#f59e0b' }}>
                {formatYuanPrecise(data.cost)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  )
}

function AlertList(props: { alerts: CostAlertRecord[] }) {
  if (props.alerts.length === 0) return null

  return (
    <details style={{ marginTop: 16 }}>
      <summary style={{ cursor: 'pointer', color: '#aaa', fontSize: 14 }}>
        最近告警 ({props.alerts.length})
      </summary>
      <div style={{ maxHeight: 200, overflowY: 'auto', marginTop: 8 }}>
        {props.alerts.map((alert) => (
          <div
            key={alert.id}
            style={{
              padding: '8px 12px',
              marginBottom: 4,
              borderRadius: 6,
              background:
                alert.level === 'exceeded'
                  ? '#3b1111'
                  : alert.level === 'critical'
                    ? '#3b2f11'
                    : '#1a2a1a',
              fontSize: 13,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span
                style={{
                  color:
                    alert.level === 'exceeded'
                      ? '#ef4444'
                      : alert.level === 'critical'
                        ? '#f59e0b'
                        : '#22c55e',
                  fontWeight: 600,
                }}
              >
                {alert.level === 'exceeded' ? '已超限' : alert.level === 'critical' ? '严重' : '警告'}
              </span>
              <span style={{ color: '#888' }}>{formatTime(alert.timestamp)}</span>
            </div>
            <div style={{ color: '#ccc', marginTop: 4, whiteSpace: 'pre-wrap' }}>
              {alert.message}
            </div>
            <div style={{ color: '#666', marginTop: 2, fontSize: 11 }}>
              当前: {formatYuan(alert.currentCost)} / 上限: {formatYuan(alert.limit)}
              {alert.sentToFeishu ? ' · 已推送飞书' : ''}
              {alert.sentAsNotification ? ' · 已发通知' : ''}
            </div>
          </div>
        ))}
      </div>
    </details>
  )
}

export default function CostMonitorPanel() {
  const { status, loading, error, refresh } = useCostMonitor()

  if (loading && !status) {
    return (
      <aside className="token-usage-panel">
        <div className="token-usage-loading">正在加载成本监控数据...</div>
      </aside>
    )
  }

  if (!status) {
    return (
      <aside className="token-usage-panel">
        <div className="token-usage-error" style={{ color: '#ef4444' }}>
          {error || '无法加载成本数据'}
        </div>
        <button onClick={refresh} style={{ marginTop: 8 }}>
          重试
        </button>
      </aside>
    )
  }

  return (
    <aside className="token-usage-panel">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
        <h3 style={{ margin: 0, fontSize: 16 }}>API 成本监控</h3>
        <button onClick={refresh} style={{ fontSize: 12, padding: '4px 12px' }}>
          刷新
        </button>
      </div>

      <SnapshotCards snapshot={status.snapshot} />

      {status.settings.enabled && status.settings.dailyBudgetYuan > 0 && (
        <div style={{ marginTop: 12 }}>
          <div style={{ fontSize: 13, color: '#aaa', marginBottom: 4 }}>每日预算</div>
          <BudgetBar
            current={status.snapshot.todayCost}
            limit={status.settings.dailyBudgetYuan}
            warnPct={status.settings.warnThresholdPercent}
            criticalPct={status.settings.criticalThresholdPercent}
          />
        </div>
      )}

      <ModelBreakdown byModel={status.snapshot.byModel} />
      <AlertList alerts={status.recentAlerts} />

      {status.settings.enabled && (
        <div style={{ marginTop: 16, fontSize: 12, color: '#666' }}>
          每日上限: {formatYuan(status.settings.dailyBudgetYuan)}
          {status.settings.autoStopOnDailyLimit ? ' · 超限自动停止' : ' · 仅告警不停止'}
          {' · '}最大工具轮次: {status.settings.maxToolRounds}
        </div>
      )}
    </aside>
  )
}
