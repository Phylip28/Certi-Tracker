# Session Handoff

## Verified Now

- What is currently working: certifications as before; courses with syllabus, practices and their own dashboard.
- What verification actually ran: backend tests (44), end-to-end suite (39), migration 0005 up, down and up.

## Changed This Session

- Code or behavior added: none in the app.
- Infrastructure or harness changes: CI in GitHub Actions, Dependabot, guide in `docs/devops/01-ci.md`.

## Broken Or Unverified

- Known defect: none known.
- Unverified path: migration 0005 on the user's real database; the `imagen` job, which only runs on `main`.
- Risk for the next session: a course module is a `Domain`. Deleting a domain also deletes its lessons, even when the
  project is currently a certification and the lessons are hidden.

## Next Best Step

- Highest-priority unfinished feature: phase 2, publish the images to GHCR with `sha-<commit>` and `latest` tags.
- Before it: merge the phase 1 pull request, see `imagen` pass on `main`, then require the check "CI aprobado" on `main`.
- Later phases: 3, one EC2 with Docker Compose, Terraform and Caddy (HTTPS and password: the API has no login);
  4, automatic deploy with OIDC and SSM. Open questions for the user: age of the AWS account, sample or real data, domain.
- What counts as passing: a documentation change publishes nothing; a backend change publishes only the API image.
- What must not change during that step: the main containers and `db-data`.

## Commands

- Startup: `./init.sh`
- Verification: `docker compose --profile test run --rm --build e2e`
- Focused debug command: `docker compose --profile test logs --tail 50 api-test`
