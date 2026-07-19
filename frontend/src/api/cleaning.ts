export type CleaningProfile = 'general' | 'crm' | 'finance' | 'survey' | 'document'

export type ColumnType = 'number' | 'text' | 'date' | 'mixed' | 'empty'

export type ColumnDiagnostic = {
  name: string
  missingCount: number
  missingRatio: number
  type: ColumnType
}

export type DuplicateGroup = {
  key: string
  rows: number[]
  deleteRows: number[]
}

export type CleaningIssue = {
  row: number
  column?: string
  reason: string
}

export type CleaningArtifact = {
  label: string
  fileName: string
  url: string
}

export type CleaningResult = {
  jobId: string
  profile: CleaningProfile
  kind: 'table' | 'document'
  fileName: string
  diagnostics: {
    rowCount: number
    columnCount: number
    columns: ColumnDiagnostic[]
    duplicateRows: number
  }
  summary: {
    originalRows: number
    cleanedRows: number
    removedRows: number
    changedCells: number
    issueCount: number
  }
  duplicateGroups: DuplicateGroup[]
  issues: CleaningIssue[]
  previewRows: Record<string, string>[]
  steps: string[]
  artifacts: CleaningArtifact[]
}

export const PROFILE_LABELS: Record<CleaningProfile, string> = {
  general: '通用数据',
  crm: 'CRM 客户',
  finance: '财务报表',
  survey: '问卷调研',
  document: '文档文本',
}

export async function runCleaning(file: File, profile: CleaningProfile, applyDedup: boolean) {
  const form = new FormData()
  form.append('file', file)
  form.append('profile', profile)
  form.append('applyDedup', String(applyDedup))

  const res = await fetch('/api/cleaning/jobs', {
    method: 'POST',
    body: form,
  })
  const data = (await res.json().catch(() => null)) as CleaningResult | { error?: string } | null
  if (!res.ok) {
    throw new Error((data && 'error' in data && data.error) || res.statusText || '清洗失败')
  }
  return data as CleaningResult
}
