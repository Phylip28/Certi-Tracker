#!/usr/bin/env bash
# First step of every session: update the repo, start the test copy and check that it works.
# It only touches the `test` profile, never the main containers or their data.
set -euo pipefail

SERVICES=(db-test api-test web-test)

fail() {
  echo "ERROR: $1" >&2
  exit 1
}

containers_failed() {
  echo >&2
  docker compose --profile test ps --all "${SERVICES[@]}" >&2 || true
  docker compose --profile test logs --tail 40 "${SERVICES[@]}" >&2 || true
  fail "$1 Fix this before any other change (see CONSTRAINTS.md)."
}

# Inside a function so bash reads it whole: `git pull` may rewrite this very file.
main() {
  cd "$(dirname "${BASH_SOURCE[0]}")"
  echo "==> Project root: $PWD"

  echo "==> Pulling the latest changes ($(git branch --show-current))"
  git fetch origin || fail "Could not reach the remote."
  if git rev-parse --verify --quiet '@{upstream}' >/dev/null; then
    git pull --ff-only || fail "Could not fast-forward. Resolve it by hand; nothing was overwritten."
  else
    echo "    This branch has no upstream yet: nothing to pull."
  fi
  local behind
  behind=$(git rev-list --count HEAD..origin/main)
  if [ "$behind" -gt 0 ]; then
    echo "    WARNING: this branch is $behind commit(s) behind origin/main."
  fi

  echo "==> Starting the containers (test profile)"
  # web-test is recreated so nginx always resolves the current address of api-test.
  docker compose --profile test up -d --build --force-recreate --wait --wait-timeout 180 web-test ||
    containers_failed "The test containers did not start."

  echo "==> Checking the containers"
  local running service url
  running=$(docker compose --profile test ps --status running --services)
  for service in "${SERVICES[@]}"; do
    grep -qx "$service" <<<"$running" || containers_failed "$service is not running."
  done
  # Through nginx, so one request proves that web, api and db all work together.
  url="http://localhost:$(docker compose --profile test port web-test 80 | head -n 1 | sed 's/.*://')"
  curl --fail --silent --show-error --output /dev/null --max-time 5 \
    --retry 10 --retry-delay 1 --retry-all-errors "$url/api/health" ||
    containers_failed "The app does not respond at $url."

  docker compose --profile test ps "${SERVICES[@]}"
  echo "==> Ready: $url"
}

main "$@"
exit
