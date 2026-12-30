# Session Handoff

## Verified Now

- What is currently working: certifications as before; courses with syllabus, practices and their own dashboard.
- What verification actually ran: backend tests (44), end-to-end suite (39), migration 0005 up, down and up.

## Changed This Session

- Code or behavior added: none in the app.
- Infrastructure or harness changes: three GitHub Actions workflows (tests, API image, web image).

## Broken Or Unverified

- Known defect: none known.
- Unverified path: migration 0005 on the user's real database; the workflows have not run on GitHub yet.
- Risk for the next session: a course module is a `Domain`. Deleting a domain also deletes its lessons, even when the
  project is currently a certification and the lessons are hidden.

## Next Best Step

- Highest-priority unfinished feature: finish phase 1. Open the pull request of `ci/pipeline` when the user asks,
  then require the three jobs of `ci.yml` in the `Protect Main` ruleset (it already requires a pull request).
- Why it is next: the image workflows do not wait for the tests; the required checks are what keeps broken code out.
- What counts as passing: a failing test blocks the merge; a backend change builds only the API image.
- What must not change during that step: the main containers and `db-data`.
- Later: caching, Trivy, Dependabot, weekly rebuild, actions pinned by SHA; then GHCR and AWS.

## Commands

- Startup: `./init.sh`
- Verification: `docker compose --profile test run --rm --build e2e`
- Focused debug command: `docker compose --profile test logs --tail 50 api-test`
