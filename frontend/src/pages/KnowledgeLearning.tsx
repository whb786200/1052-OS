import { useMemo, useState } from 'react'

const MODULE_PATH = '/knowledge-learning/index.html'

export default function KnowledgeLearning() {
  const [reloadKey, setReloadKey] = useState(0)
  const moduleUrl = useMemo(
    () => `${MODULE_PATH}?v=20260710-module&reload=${reloadKey}`,
    [reloadKey],
  )

  return (
    <div className="page knowledge-learning-page">
      <div className="page-header knowledge-learning-header">
        <div>
          <h1>知识学习库</h1>
          <p className="muted">
            将 IMA 资料、关键基础设施场景、教程和执行工作流整合为 1052 OS 的学习模块。
          </p>
        </div>
        <div className="knowledge-learning-actions">
          <button
            className="knowledge-learning-action secondary"
            type="button"
            onClick={() => setReloadKey((value) => value + 1)}
          >
            刷新模块
          </button>
          <a className="knowledge-learning-action" href={moduleUrl} target="_blank" rel="noreferrer">
            新窗口打开
          </a>
        </div>
      </div>

      <div className="knowledge-learning-frame-shell">
        <iframe
          key={reloadKey}
          className="knowledge-learning-frame"
          src={moduleUrl}
          title="知识学习库"
        />
      </div>
    </div>
  )
}
