# Constraints

Rules for every coding agent working in this repository. Read this file before making any change.
They apply to every task; only an explicit instruction from the user overrides one, and only for
that request.

## Git

1. **Never push to `main`.** Push a working branch and open a pull request.
2. **No bulk commits; always make atomic commits.** Each commit holds one logical change that makes
   sense, and can be reverted, on its own. Do not mix unrelated changes.
3. **Never create a branch without pulling `main` first.**

   ```bash
   git switch main && git pull --ff-only
   git switch -c <type>/<short-description>
   ```

## Verification

4. **Never push changes without first reviewing them with Playwright.** Check the affected flows in
   a real browser, against the test copy, and run the end-to-end suite (rule 5 has the only exception):

   ```bash
   docker compose --profile test run --rm --build e2e
   ```

5. **Playwright may be skipped when the change does not affect the code**, such as
   documentation-only changes. What is never negotiable, whatever the change, is starting the
   containers and checking that they come up: run `./init.sh`.

## Docker

6. **Never use the main containers or volumes; always use the `test` profile.** The main services
   (`db`, `api`, `web`, port 8080) and the `db-data` volume hold the user's real data. Work only
   with `db-test`, `api-test`, `web-test` (port 8090) and `e2e`.

   ```bash
   # Start the test copy
   docker compose --profile test up -d --build web-test
   # Stop it. Always name the services: without them, this also stops the main app
   docker compose --profile test down db-test api-test web-test
   ```

   Never run `docker compose down -v`: it deletes the user's data.
7. **Never continue with a feature while the containers fail to start.** Fix that problem first,
   confirm the containers start and work, and only then resume the request. If there was a
   problem, report it at the beginning of your response: what failed, why, and how you fixed it.
