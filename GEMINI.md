# Project Context: Starfields Online (`webApp_RPG_OnlineProject`)

## Core Objective & Strict Scope
3D isometric Ragnarok Online-inspired browser RPG (`shared`, `ghost`, `server`, `client` monorepo) deployed to Cloud Run with Firebase/Firestore persistence, Ghost-Idle lifecycle, and mobile-first UI.
- **Folder Boundary:** Confine all reads and edits strictly to this repository root. Never modify external host project files outside authorized targets.
- **Inherited Standards:** Local desktop auto-loads `aliengraphs-studio`; Mobile Cloud auto-loads `~/.gemini/skills/litoid-dev-preferences/SKILL.md` (modularity `<= 400L`, `// made by alienGraphs | ...` file header + `// =====` section banners, `gemini-helium-medium` workers, branch + PR gates).

## Project-Specific Overrides & Guardrails
- Always work on a scoped feature branch (`feat/...`, `fix/...`, `chore/...`) and open a PR; never push unverified commits directly to `main`.
- Keep all files `<= 400` lines, `0 CRLF`, and mobile-first (`390×844` portrait + `1280×720` desktop).

## Verification Harness
- **Build / Compile:** `npm run build`
- **Typecheck:** `npm run typecheck`
- **Tests:** `npm test`
- **Static Hot-Loop Audit:** `npm run audit:static`

## Cloud & Local Skill Sync
- **Local Desktop:** Auto-loads `D:\alienGraphs\Labs\plugins\aliengraphs-studio` (zero parent-folder rule imports in this file).
- **Mobile Cloud (Remote Agents):** Auto-loads account-wide Personal Skill `~/.gemini/skills/litoid-dev-preferences/SKILL.md` plus this repo's `GEMINI.md` and `.agents/skills/repo-cloud-context/SKILL.md`.
