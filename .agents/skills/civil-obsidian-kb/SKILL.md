---
name: civil-obsidian-kb
description: Safely maintain, restore, digitalize, and automate the civil engineering Obsidian knowledge base. Use when working on `F:\Civil Engineering Knowledge-base`, Obsidian vault setup, Home Console plugin installation from `obsidian-home-console.rar`, nightly knowledge-base health reports, Windows Scheduled Tasks for the vault, or recovery after accidental cleanup/move/delete operations.
---

# Civil Obsidian KB

## Core Rule

Treat the vault as production data. Default to read-only inspection and non-destructive reports. Do not delete, recursively move, or overwrite live vault content unless the user explicitly asks and a verified backup or parking path exists.

## Safety Invariants

- Verify locally first, then document any cloud/server deployment separately with access control and audit logging.
- Before any recursive delete or move, resolve absolute source/target paths and prove they are inside the intended directory.
- Do not use broad cleanup pipelines such as `Get-ChildItem -Recurse -Include ... | Remove-Item` on a live vault. Use exact `-Filter` inventory first, report candidates, and only delete with explicit approval.
- Automatic/nightly tasks must be non-destructive: generate reports, check configuration, create missing safe directories, and never delete or move files.
- For Chinese filenames/content in PowerShell 5.1, execute UTF-8 scripts through `D:\1052-OS\tools\run_utf8_script.ps1`.
- If data loss is suspected, stop writing to that volume immediately. Inventory recovery sources before attempting rebuild.

## Standard Workflow

1. Inventory
   - Confirm the vault root and `.obsidian` state.
   - Count files by extension and inspect key pages/reports.
   - Confirm `home-console` plugin and `community-plugins.json`.

2. Restore or recover if needed
   - Read `references/current-environment.md` for known local recovery sources.
   - Check Recycle Bin and local backups before writing to `F:`.
   - Prefer parking damaged partial directories by rename before restoring a known-good source.

3. Obsidian setup
   - Install only plugin runtime files: `manifest.json`, `main.js`, `styles.css`, optional `assets/`, and `data.json`.
   - Do not copy `node_modules` into the vault.
   - Enable the plugin in `.obsidian/community-plugins.json`.
   - Configure attachments, daily notes, templates, and a `00-Home.md` entry page.

4. Automation
   - Use the fast non-destructive nightly script, not the setup script, for unattended runs.
   - Register or verify the Windows task `Civil KB Nightly Maintenance`.
   - Check `3.outputs/automation/latest-health.json` and the daily Markdown report after runs.

5. Verification
   - Verify generated reports exist and have nonzero size.
   - Verify file counts are plausible.
   - Verify Home Console is installed and enabled.
   - Summarize any unresolved risk, especially missing backups or sampled dead links.

## Useful Commands

Run safe maintenance once:

```powershell
C:\Windows\System32\WindowsPowerShell\v1.0\powershell.exe -NoProfile -ExecutionPolicy Bypass -File "D:\1052-OS\tools\run_utf8_script.ps1" -Path "D:\1052-OS\tools\civil_kb_nightly_fast.ps1"
```

Check scheduled task:

```powershell
Get-ScheduledTask -TaskName "Civil KB Nightly Maintenance"
Get-ScheduledTaskInfo -TaskName "Civil KB Nightly Maintenance"
```

Inspect latest outputs:

```powershell
Get-Item "F:\Civil Engineering Knowledge-base\3.outputs\automation\latest-health.json"
Get-ChildItem "F:\Civil Engineering Knowledge-base\logs\automation"
```

## References

- Read `references/current-environment.md` when you need exact local paths, known recovery sources, scripts, and the latest known vault state from the 2026-06-08 recovery.
