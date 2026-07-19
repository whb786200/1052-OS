# KOPS Orchestration Template

## Goal

Make `KOPS` a standard delegated knowledge-operations node inside `1052-OS`, while keeping `1052-OS` as the master scheduler and orchestration layer.

## Available Tools

- `kops_list_presets`
  - Read the currently available KOPS presets before dispatching repeatable work
- `kops_list_benchmarks`
  - Read the global/domestic open-source benchmark map that KOPS uses as its architecture baseline
- `kops_show_benchmark_stack`
  - Read the current recommended stack for capture, parsing, retrieval, graph reasoning, evaluation, and knowledge frontends
- `kops_run_preset`
  - Dispatch a preset knowledge-operations run to KOPS
- `kops_get_orchestration_template`
  - Generate a reusable shell-node template for orchestration DAGs
- `kops_run_task`
  - Generic entry point for explicit source lists when 1052-OS needs to hand off a specific knowledge task

## Recommended Usage

For repeatable knowledge operations:

- Prefer `kops_run_preset`

For architecture awareness before deciding the next integration move:

- Use `kops_list_benchmarks` or `kops_show_benchmark_stack`

For orchestration-canvas shell nodes:

- Use `kops_get_orchestration_template`

## Examples

### 1. Read presets

```json
{
  "tool": "kops_list_presets"
}
```

### 2. Read capture-layer benchmark projects

```json
{
  "tool": "kops_list_benchmarks",
  "args": {
    "category": "capture"
  }
}
```

### 3. Read the current KOPS recommended stack

```json
{
  "tool": "kops_show_benchmark_stack"
}
```

### 4. Run a preset directly

```json
{
  "tool": "kops_run_preset",
  "args": {
    "presetName": "knowledge_multisource_demo",
    "taskId": "kops-preset-demo",
    "syncTo1052Wiki": true,
    "confirmed": true
  }
}
```

### 5. Generate an orchestration shell-node template

```json
{
  "tool": "kops_get_orchestration_template",
  "args": {
    "presetName": "knowledge_multisource_demo",
    "taskId": "kops-preset-demo"
  }
}
```

The returned `shellContent` can be pasted directly into a `type: shell` orchestration node so `1052-OS` can continue owning the schedule while `KOPS` performs the knowledge work.
