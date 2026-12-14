# Certi-Tracker

Personal study tracker: React (Vite) + FastAPI + PostgreSQL, run with Docker Compose.

## First step, always

Before any change, run the init script from the project root:

```bash
./init.sh
```

It makes sure it is in the project root, pulls the latest changes, starts the containers with the `test`
profile and checks that they work (http://localhost:8090). If it fails, stop: fix that first, and
report it at the beginning of your response.

## Rules

@CONSTRAINTS.md

These rules are mandatory.

## Where to look

- `README.md`: features, architecture, and how to run and test the app (in Spanish).
- `DESIGN_SYSTEM.md`: read it before changing the interface (in Spanish).
- `claude-progress.md`: progress log. Read it when you start and update it before you finish.
- `session-handoff.md`: what the previous session left working, broken or pending. Same routine.

## Conventions

- The interface, code comments and commit messages are in Spanish.
- If you change `backend/app/models.py`, add an Alembic migration.
