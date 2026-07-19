# Current Environment Reference

Use this file only when exact local paths or recovery sources are needed.

## Primary Paths

- Vault: `F:\Civil Engineering Knowledge-base`
- Home Console package: `D:\WeChat Files\xwechat_files\wxid_2lbp9qngaxcv22_b728\msg\file\2026-06\obsidian-home-console.rar`
- Temporary extraction: `D:\tmp\obsidian-home-console-work\obsidian-home-console`
- Safe UTF-8 runner: `D:\1052-OS\tools\run_utf8_script.ps1`
- Fast non-destructive nightly script: `D:\1052-OS\tools\civil_kb_nightly_fast.ps1`
- Scheduled task wrapper: `D:\1052-OS\tools\run_civil_kb_nightly_fast.cmd`
- Legacy full maintenance script: `D:\1052-OS\tools\civil_kb_auto_maintenance.ps1` (slower; avoid for unattended runs)
- Setup script from 2026-06-08: `D:\1052-OS\tools\setup_civil_obsidian_vault.ps1`

## Scheduled Task

- Task name: `Civil KB Nightly Maintenance`
- Schedule: daily at 02:30
- Behavior: fast non-destructive dead-link scan and health status write. It does not delete, move, or overwrite source materials.
- Current task action: `D:\1052-OS\tools\run_civil_kb_nightly_fast.cmd`
- Outputs:
  - `F:\Civil Engineering Knowledge-base\3.outputs\automation\自动维护报告_YYYY-MM-DD.md`
  - `F:\Civil Engineering Knowledge-base\3.outputs\automation\latest-health.json`
  - `F:\Civil Engineering Knowledge-base\logs\automation\civil_kb_auto_YYYY-MM-DD.log`
  - `F:\Civil Engineering Knowledge-base\logs\automation\civil_kb_fast_YYYY-MM-DD.log`

## Known Recovery Sources

- `F:\Obsidian\7529工程知识库` was the strongest local backup and was moved back to `F:\Civil Engineering Knowledge-base` during recovery.
- `F:\Civil Engineering Knowledge-base.partial_after_failed_setup_20260607` stores the failed partial setup directory.
- `F:\IMA知识库上传` contains the large original upload/source corpus.
- `F:\IMA知识库` contains generated lists and extracted engineering assets.
- `F:\知识库2.1版` contains lightweight Markdown exports and archived v2.1 packages.
- `F:\知识库3.0版` appeared empty during the 2026-06-08 inspection.

## Last Known Good State After Recovery

Manual maintenance run on 2026-06-08 reported:

- Fast run after dead-link repair reported missing wikilinks: `0`
- Unique missing links: `0`
- Markdown files after placeholder repair: `332`
- Home Console plugin directory: `.obsidian\plugins\home-console`
- Report generated: `F:\Civil Engineering Knowledge-base\3.outputs\automation\自动维护报告_2026-06-08.md`

## Home Console Install Notes

The `.rar` is an Obsidian plugin project. Install only runtime files into:

`F:\Civil Engineering Knowledge-base\.obsidian\plugins\home-console`

Required runtime files:

- `manifest.json`
- `main.js`
- `styles.css`
- optional `assets\`
- `data.json`

Do not copy `node_modules` into the vault. The plugin ID is `home-console`; enable that ID in `.obsidian\community-plugins.json`.

## Recovery Discipline

If the live vault is damaged again:

1. Stop writes to `F:`.
2. Inventory `F:\$RECYCLE.BIN`, `F:\Obsidian`, `F:\IMA知识库上传`, `F:\IMA知识库`, and `F:\知识库2.1版`.
3. If restoring from a complete local backup, park the damaged target by renaming it first.
4. Avoid copying huge corpora if same-volume rename/move is sufficient and verified.
5. Run `civil_kb_auto_maintenance.ps1` after recovery to regenerate reports.
