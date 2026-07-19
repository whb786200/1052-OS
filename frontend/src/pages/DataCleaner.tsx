import { useMemo, useState, type ChangeEvent } from 'react'
import {
  PROFILE_LABELS,
  runCleaning,
  type CleaningProfile,
  type CleaningResult,
} from '../api/cleaning'
import { IconDatabase, IconRefresh, IconUpload } from '../components/Icons'

const PROFILE_ORDER: CleaningProfile[] = ['general', 'crm', 'finance', 'survey', 'document']

const PROFILE_HINTS: Record<CleaningProfile, string> = {
  general: '适合销售、运营、名单类表格，覆盖去重、格式统一、补全和异常标注。',
  crm: '按手机号合并客户，统一邮箱、公司名比对名、跟进状态和首次接触日期。',
  finance: '处理合并单元格、金额、日期、科目编码、借贷方向和借贷金额校验。',
  survey: '识别无效答卷，合并多选题，归一评分、开放题和年龄段。',
  document: '清理 TXT、MD、DOCX 文本，统一空白、换行、重复行并生成敏感字段提示。',
}

function formatPercent(value: number) {
  return `${(value * 100).toFixed(1)}%`
}

function formatNumber(value: number) {
  return new Intl.NumberFormat('zh-CN').format(value)
}

function getColumns(result: CleaningResult | null) {
  if (!result?.previewRows.length) return []
  return Object.keys(result.previewRows[0]).slice(0, 10)
}

export default function DataCleaner() {
  const [file, setFile] = useState<File | null>(null)
  const [profile, setProfile] = useState<CleaningProfile>('general')
  const [applyDedup, setApplyDedup] = useState(false)
  const [result, setResult] = useState<CleaningResult | null>(null)
  const [loading, setLoading] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)

  const previewColumns = useMemo(() => getColumns(result), [result])
  const hasDuplicateDeletes = Boolean(result?.duplicateGroups.some((group) => group.deleteRows.length > 0))

  const onFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const nextFile = event.target.files?.[0] ?? null
    setFile(nextFile)
    setResult(null)
    setApplyDedup(false)
    setNotice(null)
  }

  const submit = async (dedup: boolean) => {
    if (!file) {
      setNotice('请先选择一个需要清洗的文件')
      return
    }

    setLoading(true)
    setNotice(null)
    try {
      const next = await runCleaning(file, profile, dedup)
      setResult(next)
      setApplyDedup(dedup)
    } catch (error) {
      setNotice(error instanceof Error ? error.message : '清洗失败')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="page data-cleaner">
      <header className="page-header">
        <div>
          <h1>数据和文档清洗</h1>
          <div className="muted">上传本地文件，先诊断预览，再确认清洗并下载结果和报告</div>
        </div>
        <div className="toolbar">
          <button className="chip" type="button" onClick={() => submit(false)} disabled={loading}>
            <IconRefresh size={14} />
            {loading ? '处理中' : '诊断预览'}
          </button>
          <button className="chip primary" type="button" onClick={() => submit(true)} disabled={loading}>
            <IconDatabase size={14} />
            确认清洗
          </button>
        </div>
      </header>

      <section className="cleaner-uploader">
        <label className="cleaner-dropzone">
          <IconUpload size={28} />
          <span>{file ? file.name : '选择 CSV / TSV / JSON / XLSX / TXT / MD / DOCX 文件'}</span>
          <small>{file ? `${(file.size / 1024).toFixed(1)} KB` : '文件仅在本地后端处理，结果写入 data/cleaning-tool/jobs'}</small>
          <input
            type="file"
            accept=".csv,.tsv,.json,.xlsx,.txt,.md,.markdown,.docx"
            onChange={onFileChange}
          />
        </label>

        <div className="cleaner-profile-grid">
          {PROFILE_ORDER.map((item) => (
            <button
              key={item}
              className={'cleaner-profile' + (profile === item ? ' active' : '')}
              type="button"
              onClick={() => {
                setProfile(item)
                setResult(null)
              }}
            >
              <span>{PROFILE_LABELS[item]}</span>
              <small>{PROFILE_HINTS[item]}</small>
            </button>
          ))}
        </div>
      </section>

      {notice ? <div className="cleaner-notice">{notice}</div> : null}

      {result ? (
        <>
          <section className="cleaner-summary">
            <div>
              <span>原始行数</span>
              <strong>{formatNumber(result.summary.originalRows)}</strong>
            </div>
            <div>
              <span>清洗后行数</span>
              <strong>{formatNumber(result.summary.cleanedRows)}</strong>
            </div>
            <div>
              <span>删除行数</span>
              <strong>{formatNumber(result.summary.removedRows)}</strong>
            </div>
            <div>
              <span>异常数量</span>
              <strong>{formatNumber(result.summary.issueCount)}</strong>
            </div>
            <div>
              <span>修改单元格</span>
              <strong>{formatNumber(result.summary.changedCells)}</strong>
            </div>
          </section>

          <section className="cleaner-actions-band">
            <div>
              <strong>{applyDedup ? '已执行确认清洗' : '当前是诊断预览'}</strong>
              <span>
                {hasDuplicateDeletes && !applyDedup
                  ? '检测到可删除的重复行，确认清洗后才会真正移除。'
                  : '报告已记录每一步处理详情。'}
              </span>
            </div>
            <div className="toolbar">
              {result.artifacts.map((artifact) => (
                <a className="chip" href={artifact.url} download={artifact.fileName} key={artifact.fileName}>
                  {artifact.label}
                </a>
              ))}
            </div>
          </section>

          <section className="cleaner-layout">
            <div className="cleaner-panel">
              <h2>列诊断</h2>
              <div className="cleaner-table-wrap">
                <table className="cleaner-table">
                  <thead>
                    <tr>
                      <th>列名</th>
                      <th>空值</th>
                      <th>占比</th>
                      <th>类型</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.diagnostics.columns.map((column) => (
                      <tr key={column.name}>
                        <td>{column.name}</td>
                        <td>{column.missingCount}</td>
                        <td>{formatPercent(column.missingRatio)}</td>
                        <td>{column.type}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="cleaner-panel">
              <h2>重复项确认</h2>
              {result.duplicateGroups.length ? (
                <div className="cleaner-duplicates">
                  {result.duplicateGroups.slice(0, 12).map((group) => (
                    <div className="cleaner-duplicate" key={group.key}>
                      <strong>{group.key}</strong>
                      <span>涉及原始行：{group.rows.join(', ')}</span>
                      <span>确认后删除：{group.deleteRows.join(', ')}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="empty-state compact">没有发现需要确认的重复项</div>
              )}
            </div>
          </section>

          <section className="cleaner-layout">
            <div className="cleaner-panel">
              <h2>异常标注</h2>
              {result.issues.length ? (
                <div className="cleaner-issue-list">
                  {result.issues.slice(0, 80).map((issue, index) => (
                    <div className="cleaner-issue" key={`${issue.row}-${issue.column ?? 'row'}-${index}`}>
                      <span>第 {issue.row} 行</span>
                      <strong>{issue.column ?? '整行'}</strong>
                      <em>{issue.reason}</em>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="empty-state compact">未发现明显异常</div>
              )}
            </div>

            <div className="cleaner-panel">
              <h2>处理步骤</h2>
              <ol className="cleaner-steps">
                {result.steps.map((step, index) => (
                  <li key={`${step}-${index}`}>{step}</li>
                ))}
              </ol>
            </div>
          </section>

          <section className="cleaner-panel">
            <h2>结果预览</h2>
            {previewColumns.length ? (
              <div className="cleaner-table-wrap preview">
                <table className="cleaner-table">
                  <thead>
                    <tr>
                      {previewColumns.map((column) => (
                        <th key={column}>{column}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {result.previewRows.map((row, index) => (
                      <tr key={index}>
                        {previewColumns.map((column) => (
                          <td key={column}>{row[column]}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="empty-state compact">暂无预览数据</div>
            )}
          </section>
        </>
      ) : (
        <section className="cleaner-empty">
          <div className="empty-title">选择场景并上传文件后开始</div>
          <p>建议先点“诊断预览”，确认重复项和异常标注，再点“确认清洗”。</p>
        </section>
      )}
    </div>
  )
}
