# 1052 OS - Project Rules

## TXT-to-CAD Integration

Text-to-CAD skills ([earthtojake/text-to-cad](https://github.com/earthtojake/text-to-cad)) are installed at `.agents/skills/` with 7 sub-skills:
- **cad** — STEP-first build123d/Python CAD generation
- **render** — CAD Explorer WebGL viewer
- **urdf/srdf/sdf** — Robot description formats
- **step-parts** — Off-the-shelf STEP part catalog
- **sendcutsend** — Manufacturing preflight

### Workflow
1. User describes a part/assembly in natural language
2. Agent writes a build123d Python source file
3. Run `python scripts/step` to generate STEP/STL/etc.
4. Validate with `scripts/inspect`
5. Hand off to `$render` for CAD Explorer viewer preview

### Python Env
- CAD generation requires Python **3.10–3.13** (NOT 3.14 — cadquery-ocp 最新版 7.9.3.1 仍未提供 cp314 wheel)
- 云服务器部署时务必安装 Python 3.12 或 3.13 而非 3.14，否则 CAD 功能不可用
- 后续定期检查 cadquery-ocp 发布页，确认 cp314 支持状态
- 本地已安装的 Python 版本: 3.12.10, 3.13.13, 3.14.3
- Venv:
  - `.venv-cad-312/` (Python 3.12) — 初始验证用
  - `.venv-cad-313/` (Python 3.13) — 推荐，最新支持的版本

## Engineering & Safety Tool Rule

ALL tools, especially engineering/management/safety tools, follow this process:
1. Verify locally first
2. Deploy to cloud server after local verification
3. Design with both environments in mind from the start
4. Document environment-specific configuration
5. Cloud deployment must include access control + audit logging

This applies to: CAD tools, engineering management tools, safety hazard inspection/rectification tools, and any compliance-related tooling.
