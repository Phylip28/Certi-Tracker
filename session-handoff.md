# Session Handoff

## Verified Now

- What is currently working: certifications as before; courses with syllabus, practices and their own dashboard.
- What verification actually ran: backend tests (44), end-to-end suite (39), migration 0005 up, down and up.

## Changed This Session

- Code or behavior added: `Certification.kind`, `Lesson`, `Practice`, routers `lessons` and `practices`,
  `frontend/src/projectKinds.ts` (the only place that says what each kind shows), pages `Content` and `Practices`.
- Finishing the timer pauses it and opens `FinishSessionDialog`; `POST /sessions/{id}/stop` accepts all session data.
- Infrastructure or harness changes: none.

## Broken Or Unverified

- Known defect: none known.
- Unverified path: migration 0005 on the user's real database.
- Risk for the next session: a course module is a `Domain`. Deleting a domain also deletes its lessons, even when the
  project is currently a certification and the lessons are hidden.

## Next Best Step

- Highest-priority unfinished feature: none agreed. Notes per module (Apuntes) was offered and the user left it out.
- Why it is next: n/a
- What counts as passing: n/a
- What must not change during that step: changing the kind of a project must never delete data.

## Commands

- Startup: `./init.sh`
- Verification: `docker compose --profile test run --rm --build e2e`
- Focused debug command: `docker compose --profile test logs --tail 50 api-test`
