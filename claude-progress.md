# Progress Log

Read this file when you start and update it before you finish. Newest session first.

## Current Verified State

- Repository root: this directory
- Standard startup path: `./init.sh` (test copy at http://localhost:8090)
- Standard verification path: `cd backend && pytest`, then `docker compose --profile test run --rm --build e2e`
- Current highest-priority unfinished feature: none agreed with the user
- Current blocker: none

## Session Log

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
