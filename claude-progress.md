# Progress Log

Read this file when you start and update it before you finish. Newest session first.

## Current Verified State

- Repository root: this directory
- Standard startup path: `./init.sh` (test copy at http://localhost:8090)
- Standard verification path: `cd backend && pytest`, then `docker compose --profile test run --rm --build e2e`
- Current highest-priority unfinished feature: DevOps pipeline (CI → GHCR → AWS), phase 1 of 4 done
- Current blocker: none

## Session Log

### Session 002

- Date: 2026-12-28
- Goal: portfolio DevOps pipeline. Phase 1, CI: test every pull request; on `main` build only the images that changed.
- Completed: `.github/workflows/ci.yml`, `.github/scripts/detectar-cambios.sh`, `.github/dependabot.yml` and the
  line-by-line guide `docs/devops/01-ci.md` (the user is learning: every phase needs one).
- Verification run: actionlint clean; change detection checked on 10 cases; backend 44 passed; end-to-end 39 passed.
- Commits: branch `ci/pipeline`.
- Known risk or unresolved issue: Trivy reports 78 fixable HIGH/CRITICAL vulnerabilities in the web image (old
  `nginx:1.29-alpine` base) and 5 in the API image. The scan only informs, it does not block.
- Next best step: see `session-handoff.md`.

### Session 001

- Date: 2026-12-13
- Goal: project kinds, so a course is not tracked like a certification.
- Completed: `certificacion` / `curso` kinds; lessons (Contenido) and practices (Prácticas) for courses; course
  dashboard; changing the kind in Ajustes without losing data; backup format v4 (v1 to v3 still import).
- Also completed: finishing the timer opens a modal that asks for the session data before saving it.
- Verification run: backend 44 passed; end-to-end 39 passed; migration 0004 → 0005 → 0004 → 0005 on a throwaway
  PostgreSQL with sample data, `alembic check` clean.
- Evidence captured: screenshots reviewed in light and dark, desktop and 360 px (not stored in the repository).
- Commits: branch `feat/tipos-de-proyecto`.
- Files or artifacts updated: `README.md`, `DESIGN_SYSTEM.md`, this file and `session-handoff.md`.
- Known risk or unresolved issue: migration 0005 has not run on the user's real data yet.
- Next best step: review and merge the pull request, then see `session-handoff.md`.
