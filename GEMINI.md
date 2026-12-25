# Project Context: <Project Name>

## Core Objective & Strict Scope
<1–2 sentences describing what this tool/package does and its current phase.>
- **Folder Boundary:** Confine all reads and edits strictly to this repository root. Never modify external host project files outside authorized targets.
- **Inherited Standards:** Auto-loaded via the registered `aliengraphs-studio` local plugin (`rules/AGENTS.md`, glob-scoped `rules/stack-*.md`, and `skills/visual-qa`) with canonical `--ag-*` tokens compiled from HQ `brand/tokens.json`.

## Project-Specific Overrides & Guardrails
- <e.g., Branch isolation rules, MCP enabled/disabled, or runtime constraints.>

## Verification Harness
- **Build / Compile:** `<exact command>`
- **Tests:** `<exact command>`
- **Performance (if applicable):** `<exact benchmark command>`

## Cloud & Local Skill Sync
- **Local Desktop:** Auto-loads `D:\alienGraphs\Labs\plugins\aliengraphs-studio` (zero `../../` rule imports in this file).
- **Mobile Cloud (Remote Agents):** Auto-loads account-wide Personal Skill `~/.gemini/skills/litoid-dev-preferences/SKILL.md` plus this repo's `GEMINI.md` and optional `.agents/skills/*/SKILL.md` overrides. Keep all repo-specific overrides self-contained inside this repository.
