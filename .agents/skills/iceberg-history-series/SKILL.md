---
name: iceberg-history-series
description: Continue, audit, and standardize historical iceberg-style visual series workspaces. Use when Codex needs to resume an unfinished history iceberg image project, inventory which people and versions are complete, identify missing v2 or v3 grouped images, maintain workspace conventions, write continuation notes, or prepare repeatable prompt and layout workflows for history-content image series.
---

# Iceberg History Series

Continue and maintain project workspaces that produce history-themed iceberg visual series, especially when the user asks to continue unfinished work inside a folder of per-person subdirectories and versioned image batches.

## Use this skill for

Use this skill when the workspace contains:

- history-series image folders such as `01_category-a`, `02_category-b`
- per-person subfolders with grouped images like `01-main`, `02-iceberg`, `03-game`, `04-event`, `05-fate`
- versioned batches like `v2-01-main.png` or `v3-05-fate.png`
- a need to determine what is done, what is missing, and what should be continued next

Typical user requests:

- `continue the unfinished work`
- `organize this series into a reusable workflow`
- `list which people are still missing v3`
- `turn this history iceberg project into a manageable process`

## Default workflow

1. Inspect the target workspace root first.
2. Read any top-level structure or briefing files before making assumptions.
3. Inventory category folders and per-person image completeness.
4. Detect which people have base, `v2`, and `v3` five-image sets.
5. Write a short continuation record into the workspace if the user wants durable handoff state.
6. Only after the inventory is clear, continue prompt prep, image generation, or secondary layout work.

If the request is ambiguous, prefer inventorying first rather than generating new assets blindly.

## Required checks

- Verify the workspace root exists.
- Treat grouped deliverables as five slots:
  - `01-main`
  - `02-iceberg`
  - `03-game`
  - `04-event`
  - `05-fate`
- Detect completion separately for:
  - base set
  - `v2` set
  - `v3` set
- Report missing sets by person, not only by file count.
- Preserve existing user files; add new notes non-destructively.

## Project conventions

Load [references/workspace-conventions.md](references/workspace-conventions.md) when you need naming and completeness rules.

Load [references/continuation-checklist.md](references/continuation-checklist.md) when you need the standard resume sequence and output format.

## Script

Use `scripts/inventory_series.py` when the workspace follows the standard folder pattern and you need a repeatable inventory.

Example:

```bash
python .agents/skills/iceberg-history-series/scripts/inventory_series.py \
  "D:\workspace\history-iceberg-series" \
  --write-markdown
```

The script:

- scans category folders and person folders
- detects base / `v2` / `v3` completeness
- prints a summary
- optionally writes a dated progress note into the workspace

## Continuation output

When resuming a project, produce:

- current completion summary
- exact pending people or sets
- recommended next batch order
- any blockers such as missing prompts, missing generation tools, or missing layout templates

If no generation tool is available in the current session, still complete the inventory and handoff preparation work.
