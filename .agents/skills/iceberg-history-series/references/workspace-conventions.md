# Workspace Conventions

## Scope

Use these rules for history iceberg series workspaces that store output by category and人物.

## Folder pattern

- Workspace root contains one or more category folders.
- Category folders are typically named like `01_帝王`, `02_汉初人物`.
- Each category contains per-person folders such as `秦始皇`, `刘邦`, `韩信`.

## Image slots

Treat a full grouped deliverable as five slots:

1. `01-main`
2. `02-iceberg`
3. `03-game`
4. `04-event`
5. `05-fate`

## Version rules

- Base set files are named like `01-main.png`.
- Versioned sets are named like `v2-01-main.png` and `v3-05-fate.png`.
- Count a version as complete only when all five slots exist.

## Completion model

Track these states per person:

- `HasBase`
- `HasV2`
- `HasV3`

This is more useful than a raw image count because mixed partial sets are common.

## Non-destructive notes

When leaving state for later continuation:

- add a new progress note file
- do not overwrite existing planning notes unless the user explicitly asks
- prefer dated filenames for durable handoff

## Priority heuristic

When the user does not specify order, prefer:

1. flagship figures already used as style anchors
2. figures with old base or `v2` sets but missing `v3`
3. remaining figures by narrative importance
