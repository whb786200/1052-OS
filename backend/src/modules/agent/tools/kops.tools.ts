import { execFileSync } from 'node:child_process'
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { config } from '../../../config.js'
import { HttpError } from '../../../http-error.js'
import type { AgentTool } from '../agent.tool.types.js'
import { buildPageRaw } from '../../wiki/wiki.markdown.js'

const DEFAULT_KOPS_ROOT = process.env.KOPS_ROOT || 'D:\\Users\\19586\\Documents\\知识库运营智能体'
const DEFAULT_PYTHON = process.env.KOPS_PYTHON || 'python'
const DEFAULT_TIMEOUT_MS = 10 * 60 * 1000
const MAX_OUTPUT_CHARS = 60_000

const WIKI_RAW_ROOT = path.join(config.dataDir, 'wiki', 'raw')
const WIKI_PAGE_ROOT = path.join(config.dataDir, 'wiki', 'wiki')
const WIKI_CONCEPT_DIR = path.join(WIKI_PAGE_ROOT, '概念')
const WIKI_SYNTHESIS_DIR = path.join(WIKI_PAGE_ROOT, '综合分析')
const WIKI_LOG_PATH = path.join(WIKI_PAGE_ROOT, '操作日志.md')

type KopsSourceInput = {
  id: string
  name: string
  type: 'web' | 'local_files' | 'obsidian' | 'ima' | 'baidu_wenku' | 'zsxq'
  location: string
  tags?: string[]
  enabled?: boolean
}

type KopsRunArgs = {
  taskId?: string
  taskType?: 'knowledge_ops_cycle' | 'harvest_only' | 'distill_only' | 'insight_only'
  kopsRoot?: string
  workspaceRoot?: string
  presetName?: string
  sources: KopsSourceInput[]
  options?: Record<string, string>
  syncTo1052Wiki?: boolean
}

function assertConfirmed(value: unknown) {
  if (value !== true) {
    throw new HttpError(
      400,
      'KOPS run will write raw, distilled, and wiki artifacts. Explain the sources, workspace, and expected effect, then wait for confirmation.',
    )
  }
}

function resolveKopsPaths(kopsRoot?: string) {
  const root = path.resolve(kopsRoot || DEFAULT_KOPS_ROOT)
  const cliModuleRoot = path.join(root, 'src')
  if (!existsSync(root)) {
    throw new HttpError(404, `KOPS root not found: ${root}`)
  }
  if (!existsSync(cliModuleRoot)) {
    throw new HttpError(404, `KOPS src directory not found: ${cliModuleRoot}`)
  }
  return { root, cliModuleRoot }
}

function runKopsCli(commandArgs: string[], kopsRoot?: string) {
  const { root, cliModuleRoot } = resolveKopsPaths(kopsRoot)
  try {
    const output = execFileSync(DEFAULT_PYTHON, ['-m', 'kops.cli', ...commandArgs], {
      cwd: root,
      timeout: DEFAULT_TIMEOUT_MS,
      maxBuffer: MAX_OUTPUT_CHARS,
      env: {
        ...process.env,
        PYTHONPATH: cliModuleRoot,
      },
    })
    const stdout = output.toString().trim()
    return {
      kopsRoot: root,
      stdout,
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    throw new HttpError(500, `KOPS CLI execution failed: ${message}`)
  }
}

function parseJsonStdout<T>(commandArgs: string[], kopsRoot?: string): { kopsRoot: string; data: T } {
  const result = runKopsCli(commandArgs, kopsRoot)
  try {
    return {
      kopsRoot: result.kopsRoot,
      data: JSON.parse(result.stdout) as T,
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    throw new HttpError(500, `KOPS returned invalid JSON: ${message}`)
  }
}

function normalizeSources(value: unknown): KopsSourceInput[] {
  if (!Array.isArray(value) || value.length === 0) return []
  return value.map((item, index) => {
    if (!item || typeof item !== 'object') {
      throw new HttpError(400, `sources[${index}] must be an object`)
    }
    const source = item as Record<string, unknown>
    const id = typeof source.id === 'string' ? source.id.trim() : ''
    const name = typeof source.name === 'string' ? source.name.trim() : ''
    const type = typeof source.type === 'string' ? source.type.trim() : ''
    const location = typeof source.location === 'string' ? source.location.trim() : ''
    if (!id || !name || !type || !location) {
      throw new HttpError(400, `sources[${index}] must include id, name, type, and location`)
    }
    return {
      id,
      name,
      type: type as KopsSourceInput['type'],
      location,
      tags: Array.isArray(source.tags) ? source.tags.map(String) : [],
      enabled: source.enabled !== false,
    }
  })
}

function normalizeOptions(value: unknown): Record<string, string> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
  const record = value as Record<string, unknown>
  return Object.fromEntries(Object.entries(record).map(([key, item]) => [key, String(item)]))
}

function listKopsPresets(kopsRoot?: string) {
  const result = parseJsonStdout<string[]>(['list-presets'], kopsRoot)
  return {
    kopsRoot: result.kopsRoot,
    presetCount: result.data.length,
    presets: result.data,
  }
}

function listKopsBenchmarks(input: { category?: string; kopsRoot?: string }) {
  const commandArgs = ['list-benchmarks']
  if (input.category) {
    commandArgs.push('--category', input.category)
  }
  const result = parseJsonStdout<Array<Record<string, unknown>>>(commandArgs, input.kopsRoot)
  return {
    kopsRoot: result.kopsRoot,
    category: input.category || 'all',
    projectCount: result.data.length,
    projects: result.data,
  }
}

function showKopsBenchmarkStack(kopsRoot?: string) {
  const result = parseJsonStdout<Record<string, unknown>>(['show-benchmark-stack'], kopsRoot)
  return {
    kopsRoot: result.kopsRoot,
    ...result.data,
  }
}

function runKopsTask(args: KopsRunArgs) {
  const { root } = resolveKopsPaths(args.kopsRoot)
  const taskId = args.taskId?.trim() || `kops-${Date.now()}`
  const taskType = args.taskType?.trim() || 'knowledge_ops_cycle'
  const workspaceRoot = path.resolve(args.workspaceRoot || path.join(root, 'data'))

  const tempDir = mkdtempSync(path.join(os.tmpdir(), 'kops-task-'))
  const taskFile = path.join(tempDir, 'task.json')
  const resultFile = path.join(tempDir, 'result.json')
  const payload = {
    task_id: taskId,
    task_type: taskType,
    requested_by: '1052-os',
    workspace_root: workspaceRoot,
    preset_name: args.presetName || '',
    sources: args.sources,
    options: {
      ...(args.options || {}),
      dispatcher: '1052-os',
    },
  }

  writeFileSync(taskFile, JSON.stringify(payload, null, 2), 'utf-8')

  try {
    const runResult = runKopsCli(['run-task', '--task-file', taskFile, '--result-file', resultFile], root)
    const resultText = readFileSync(resultFile, 'utf-8')
    const resultJson = JSON.parse(resultText) as Record<string, unknown>
    return {
      kopsRoot: root,
      workspaceRoot,
      stdout: runResult.stdout.length <= 4000 ? runResult.stdout : runResult.stdout.slice(0, 4000) + '\n...[truncated]',
      result: resultJson,
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    throw new HttpError(500, `KOPS execution failed: ${message}`)
  } finally {
    rmSync(tempDir, { recursive: true, force: true })
  }
}

function buildPresetTaskArgs(input: {
  taskId?: string
  presetName: string
  kopsRoot?: string
  workspaceRoot?: string
  options?: Record<string, string>
  syncTo1052Wiki?: boolean
}): KopsRunArgs {
  return {
    taskId: input.taskId,
    taskType: 'knowledge_ops_cycle',
    kopsRoot: input.kopsRoot,
    workspaceRoot: input.workspaceRoot,
    presetName: input.presetName,
    sources: [],
    options: input.options,
    syncTo1052Wiki: input.syncTo1052Wiki,
  }
}

function buildKopsOrchestrationTemplate(input: {
  presetName: string
  taskId?: string
  kopsRoot?: string
  workspaceRoot?: string
  syncTo1052Wiki?: boolean
}) {
  const { root } = resolveKopsPaths(input.kopsRoot)
  const taskId = input.taskId?.trim() || `kops-${input.presetName}`
  const workspaceRoot = path.resolve(input.workspaceRoot || path.join(root, 'data'))
  const shellContent = [
    `$env:PYTHONPATH='${path.join(root, 'src')}'`,
    `python -m kops.cli run-preset --preset-name "${input.presetName}" --workspace-root "${workspaceRoot}" --task-id "${taskId}"`,
  ].join('\n')

  return {
    presetName: input.presetName,
    taskId,
    kopsRoot: root,
    workspaceRoot,
    syncTo1052Wiki: input.syncTo1052Wiki === true,
    shellContent,
    nodeTemplate: {
      id: `kops-${input.presetName}`,
      name: `KOPS ${input.presetName}`,
      type: 'shell',
      datasourceId: '',
      sql: '',
      enabled: true,
      shellContent,
    },
    recommendation:
      input.syncTo1052Wiki === true
        ? 'If you need wiki writeback from inside the agent-tool flow, prefer kops_run_preset with syncTo1052Wiki=true.'
        : 'For orchestration shell execution, this template is the lightest way to let 1052-OS dispatch KOPS.',
  }
}

async function syncResultTo1052Wiki(input: {
  taskId: string
  sources: KopsSourceInput[]
  result: Record<string, unknown>
}) {
  const artifacts = Array.isArray(input.result.artifacts)
    ? (input.result.artifacts as Array<Record<string, unknown>>)
    : []

  const uploadedRawPaths: string[] = []
  const uploadedDraftPages: string[] = []

  for (const artifact of artifacts) {
    const kind = typeof artifact.kind === 'string' ? artifact.kind : ''
    const filePath = typeof artifact.path === 'string' ? artifact.path : ''
    if (!filePath || !existsSync(filePath)) continue

    if (kind === 'raw_document' || kind === 'knowledge_unit') {
      const fileName = path.basename(filePath)
      const targetPath = path.posix.join('kops', input.taskId, fileName)
      const targetAbsolute = path.join(WIKI_RAW_ROOT, ...targetPath.split('/'))
      mkdirSync(path.dirname(targetAbsolute), { recursive: true })
      writeFileSync(targetAbsolute, readFileSync(filePath))
      uploadedRawPaths.push(targetPath.replace(/\\/g, '/'))
      continue
    }

    if (kind === 'wiki_draft') {
      const metadata =
        artifact.metadata && typeof artifact.metadata === 'object'
          ? (artifact.metadata as Record<string, unknown>)
          : {}
      const draftType = typeof metadata.draft_type === 'string' ? metadata.draft_type : 'concept'
      const targetDir = draftType === 'synthesis' ? WIKI_SYNTHESIS_DIR : WIKI_CONCEPT_DIR
      mkdirSync(targetDir, { recursive: true })
      const fileName = path.basename(filePath)
      const targetAbsolute = path.join(targetDir, fileName)
      writeFileSync(targetAbsolute, readFileSync(filePath))
      uploadedDraftPages.push(`${draftType === 'synthesis' ? '综合分析' : '概念'}/${fileName}`)
    }
  }

  const sourceLines =
    input.sources.length > 0
      ? input.sources.map((source) => `- ${source.name} (${source.type}) -> ${source.location}`)
      : ['- preset-driven run; inspect KOPS result metadata for exact source expansion']

  const artifactLines = artifacts
    .map((artifact) => {
      const kind = typeof artifact.kind === 'string' ? artifact.kind : 'artifact'
      const filePath = typeof artifact.path === 'string' ? artifact.path : ''
      return filePath ? `- ${kind}: ${filePath}` : ''
    })
    .filter(Boolean)

  mkdirSync(WIKI_SYNTHESIS_DIR, { recursive: true })
  mkdirSync(path.dirname(WIKI_LOG_PATH), { recursive: true })

  const pageTitle = `KOPS任务 ${input.taskId}`
  const pageName = `${sanitizeFileName(pageTitle)}.md`
  const pagePath = path.join(WIKI_SYNTHESIS_DIR, pageName)
  const taskType = typeof input.result.task_type === 'string' ? input.result.task_type : 'knowledge_ops_cycle'

  const pageRaw = buildPageRaw(
    {
      tags: ['kops', 'knowledge-operations', '1052-os'],
      category: 'synthesis',
      source_count: uploadedRawPaths.length,
      last_updated: new Date().toISOString().slice(0, 10),
      sources: uploadedRawPaths,
      summary: `KOPS completed ${input.taskId}, producing ${String(input.result.raw_documents ?? 0)} raw documents, ${String(input.result.knowledge_units ?? 0)} knowledge units, and ${String(input.result.insights ?? 0)} insights.`,
      keywords: ['kops', '1052-os', 'knowledge-operations', taskType],
      subject_terms: ['knowledge-operations', 'kops', 'orchestration'],
      aliases: [input.taskId],
      scene: '1052-OS delegated knowledge operations',
      title_standard: pageTitle,
    },
    [
      `# ${pageTitle}`,
      '',
      '## Summary',
      `- status: ${String(input.result.status ?? 'unknown')}`,
      `- raw_documents: ${String(input.result.raw_documents ?? 0)}`,
      `- knowledge_units: ${String(input.result.knowledge_units ?? 0)}`,
      `- insights: ${String(input.result.insights ?? 0)}`,
      `- requested_by: ${String(input.result.requested_by ?? '1052-os')}`,
      `- task_type: ${taskType}`,
      '',
      '## Sources',
      ...sourceLines,
      '',
      '## KOPS Artifacts',
      ...artifactLines,
      '',
      '## Synced To 1052 Wiki Raw',
      ...uploadedRawPaths.map((item) => `- ${item}`),
      '',
      '## Synced To 1052 Wiki Pages',
      ...uploadedDraftPages.map((item) => `- ${item}`),
      '',
      '## Next Steps',
      '- Continue with wiki_ingest_preview or wiki_ingest_commit if raw materials should be formalized into the main wiki.',
      '- Use 1052-OS to keep dispatching PKM, thematic deepening, distribution, and periodic refresh jobs.',
    ].join('\n'),
  )

  writeFileSync(pagePath, pageRaw, 'utf-8')
  appendFileSync(
    WIKI_LOG_PATH,
    `\n- ${new Date().toISOString()} [query-writeback] KOPS回流 ${input.taskId} -> 综合分析/${pageName}\n`,
    'utf-8',
  )

  return {
    uploadedRawPaths,
    uploadedDraftPages,
    synthesisPagePath: `综合分析/${pageName}`,
  }
}

function sanitizeFileName(value: string) {
  return value.replace(/[\\/:*?"<>|]/g, '_')
}

export const kopsTools: AgentTool[] = [
  {
    name: 'kops_list_presets',
    description:
      'List available KOPS presets. Read-only. Use this before running repeatable knowledge-operations tasks so 1052-OS can dispatch by preset name.',
    parameters: {
      type: 'object',
      properties: {
        kopsRoot: { type: 'string', description: 'Optional KOPS repository root. Defaults to KOPS_ROOT env or the built-in path.' },
      },
      additionalProperties: false,
    },
    execute: async (rawArgs) => {
      const args = (rawArgs ?? {}) as Record<string, unknown>
      return listKopsPresets(typeof args.kopsRoot === 'string' ? args.kopsRoot : undefined)
    },
  },
  {
    name: 'kops_list_benchmarks',
    description:
      'List benchmark open-source projects that KOPS can borrow from. Read-only. Use this when 1052-OS needs a current map of capture, parsing, retrieval, graph, and evaluation capabilities.',
    parameters: {
      type: 'object',
      properties: {
        category: { type: 'string', description: 'Optional benchmark category filter such as capture, parsing, retrieval, graph, evaluation, or orchestration.' },
        kopsRoot: { type: 'string', description: 'Optional KOPS repository root.' },
      },
      additionalProperties: false,
    },
    execute: async (rawArgs) => {
      const args = (rawArgs ?? {}) as Record<string, unknown>
      return listKopsBenchmarks({
        category: typeof args.category === 'string' ? args.category.trim() : undefined,
        kopsRoot: typeof args.kopsRoot === 'string' ? args.kopsRoot : undefined,
      })
    },
  },
  {
    name: 'kops_show_benchmark_stack',
    description:
      'Return the current KOPS benchmark-derived recommended stack. Read-only. Use this when 1052-OS needs the latest architecture baseline for the knowledge-operations subsystem.',
    parameters: {
      type: 'object',
      properties: {
        kopsRoot: { type: 'string', description: 'Optional KOPS repository root.' },
      },
      additionalProperties: false,
    },
    execute: async (rawArgs) => {
      const args = (rawArgs ?? {}) as Record<string, unknown>
      return showKopsBenchmarkStack(typeof args.kopsRoot === 'string' ? args.kopsRoot : undefined)
    },
  },
  {
    name: 'kops_get_orchestration_template',
    description:
      'Build a ready-to-use 1052-OS orchestration shell-node template for a KOPS preset. Read-only. Use this when wiring KOPS into orchestration DAGs under 1052-OS scheduling.',
    parameters: {
      type: 'object',
      properties: {
        presetName: { type: 'string', description: 'KOPS preset name.' },
        taskId: { type: 'string', description: 'Optional stable task id used by the shell template.' },
        kopsRoot: { type: 'string', description: 'Optional KOPS repository root.' },
        workspaceRoot: { type: 'string', description: 'Optional KOPS workspace root.' },
        syncTo1052Wiki: { type: 'boolean', description: 'Whether the returned template should assume wiki writeback is desired.' },
      },
      required: ['presetName'],
      additionalProperties: false,
    },
    execute: async (rawArgs) => {
      const args = (rawArgs ?? {}) as Record<string, unknown>
      const presetName = typeof args.presetName === 'string' ? args.presetName.trim() : ''
      if (!presetName) throw new HttpError(400, 'presetName is required')
      return buildKopsOrchestrationTemplate({
        presetName,
        taskId: typeof args.taskId === 'string' ? args.taskId : undefined,
        kopsRoot: typeof args.kopsRoot === 'string' ? args.kopsRoot : undefined,
        workspaceRoot: typeof args.workspaceRoot === 'string' ? args.workspaceRoot : undefined,
        syncTo1052Wiki: args.syncTo1052Wiki === true,
      })
    },
  },
  {
    name: 'kops_run_preset',
    description:
      'Run a KOPS preset directly. Use this for repeatable knowledge-operations runs that should remain under 1052-OS scheduling while KOPS handles the domain work.',
    parameters: {
      type: 'object',
      properties: {
        taskId: { type: 'string', description: 'Optional external task id. Defaults to a generated id.' },
        presetName: { type: 'string', description: 'KOPS preset name to execute.' },
        kopsRoot: { type: 'string', description: 'Optional KOPS repository root. Defaults to KOPS_ROOT env or built-in path.' },
        workspaceRoot: { type: 'string', description: 'Optional KOPS workspace root. Defaults to <kopsRoot>/data.' },
        options: {
          type: 'object',
          description: 'Optional string map for passing orchestration context into KOPS.',
          additionalProperties: { type: 'string' },
        },
        syncTo1052Wiki: {
          type: 'boolean',
          description: 'If true, copy raw/distilled outputs into 1052 Wiki raw and write back KOPS result pages.',
        },
        confirmed: { type: 'boolean', description: 'Must be true after user confirmation.' },
      },
      required: ['presetName', 'confirmed'],
      additionalProperties: false,
    },
    execute: async (rawArgs) => {
      const args = (rawArgs ?? {}) as Record<string, unknown>
      assertConfirmed(args.confirmed)
      const presetName = typeof args.presetName === 'string' ? args.presetName.trim() : ''
      if (!presetName) throw new HttpError(400, 'presetName is required')
      const runResult = runKopsTask(
        buildPresetTaskArgs({
          taskId: typeof args.taskId === 'string' ? args.taskId : undefined,
          presetName,
          kopsRoot: typeof args.kopsRoot === 'string' ? args.kopsRoot : undefined,
          workspaceRoot: typeof args.workspaceRoot === 'string' ? args.workspaceRoot : undefined,
          options: normalizeOptions(args.options),
          syncTo1052Wiki: args.syncTo1052Wiki === true,
        }),
      )
      if (args.syncTo1052Wiki === true) {
        const syncResult = await syncResultTo1052Wiki({
          taskId:
            typeof args.taskId === 'string' && args.taskId.trim()
              ? args.taskId.trim()
              : String((runResult.result?.task_id as string | undefined) ?? `kops-${Date.now()}`),
          sources: [],
          result: (runResult.result ?? {}) as Record<string, unknown>,
        })
        return {
          ...runResult,
          writeback: syncResult,
        }
      }
      return runResult
    },
  },
  {
    name: 'kops_run_task',
    description:
      'Delegate a knowledge-operations task to the KOPS subsystem. Use this when 1052-OS should hand off knowledge harvesting, distillation, and insight generation while remaining the overall scheduler.',
    parameters: {
      type: 'object',
      properties: {
        taskId: { type: 'string', description: 'Optional external task id. Defaults to a generated id.' },
        presetName: { type: 'string', description: 'Optional KOPS preset name. Use this for repeatable runs without re-sending all sources.' },
        taskType: {
          type: 'string',
          enum: ['knowledge_ops_cycle', 'harvest_only', 'distill_only', 'insight_only'],
          description: 'Task mode for the delegated KOPS run.',
        },
        kopsRoot: { type: 'string', description: 'Optional KOPS repository root. Defaults to KOPS_ROOT env or built-in path.' },
        workspaceRoot: { type: 'string', description: 'Optional KOPS workspace root. Defaults to <kopsRoot>/data.' },
        sources: {
          type: 'array',
          description: 'Knowledge sources to hand over to KOPS.',
          items: {
            type: 'object',
            properties: {
              id: { type: 'string' },
              name: { type: 'string' },
              type: { type: 'string', enum: ['web', 'local_files', 'obsidian', 'ima', 'baidu_wenku', 'zsxq'] },
              location: { type: 'string' },
              tags: { type: 'array', items: { type: 'string' } },
              enabled: { type: 'boolean' },
            },
            required: ['id', 'name', 'type', 'location'],
            additionalProperties: false,
          },
        },
        options: {
          type: 'object',
          description: 'Optional string map for passing orchestration context into KOPS.',
          additionalProperties: { type: 'string' },
        },
        syncTo1052Wiki: {
          type: 'boolean',
          description: 'If true, copy raw/distilled outputs into 1052 Wiki raw and write a synthesis page back into 1052 Wiki.',
        },
        confirmed: { type: 'boolean', description: 'Must be true after user confirmation.' },
      },
      required: ['confirmed'],
      additionalProperties: false,
    },
    execute: async (rawArgs) => {
      const args = (rawArgs ?? {}) as Record<string, unknown>
      assertConfirmed(args.confirmed)
      const normalizedSources = normalizeSources(args.sources)
      const presetName = typeof args.presetName === 'string' ? args.presetName.trim() : ''
      if (!presetName && normalizedSources.length === 0) {
        throw new HttpError(400, 'Either presetName or sources must be provided')
      }
      const runResult = runKopsTask({
        taskId: typeof args.taskId === 'string' ? args.taskId : undefined,
        taskType: typeof args.taskType === 'string' ? (args.taskType as KopsRunArgs['taskType']) : undefined,
        kopsRoot: typeof args.kopsRoot === 'string' ? args.kopsRoot : undefined,
        workspaceRoot: typeof args.workspaceRoot === 'string' ? args.workspaceRoot : undefined,
        presetName: presetName || undefined,
        sources: normalizedSources,
        options: normalizeOptions(args.options),
        syncTo1052Wiki: args.syncTo1052Wiki === true,
      })
      if (args.syncTo1052Wiki === true) {
        const syncResult = await syncResultTo1052Wiki({
          taskId:
            typeof args.taskId === 'string' && args.taskId.trim()
              ? args.taskId.trim()
              : String((runResult.result?.task_id as string | undefined) ?? `kops-${Date.now()}`),
          sources: normalizedSources,
          result: (runResult.result ?? {}) as Record<string, unknown>,
        })
        return {
          ...runResult,
          writeback: syncResult,
        }
      }
      return runResult
    },
  },
]
