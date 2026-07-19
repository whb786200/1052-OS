export type CleaningProfile = 'general' | 'crm' | 'finance' | 'survey' | 'document'

export type CleaningKind = 'table' | 'document'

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

export type CleaningDiagnostics = {
  rowCount: number
  columnCount: number
  columns: ColumnDiagnostic[]
  duplicateRows: number
}

export type CleaningSummary = {
  originalRows: number
  cleanedRows: number
  removedRows: number
  changedCells: number
  issueCount: number
}

export type CleaningResult = {
  jobId: string
  profile: CleaningProfile
  kind: CleaningKind
  fileName: string
  diagnostics: CleaningDiagnostics
  summary: CleaningSummary
  duplicateGroups: DuplicateGroup[]
  issues: CleaningIssue[]
  previewRows: Record<string, string>[]
  steps: string[]
  artifacts: CleaningArtifact[]
}

export type CleaningOptions = {
  applyDedup: boolean
}
