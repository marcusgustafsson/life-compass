#!/usr/bin/env bash
# Run from the proposed release, using the existing host environment and project.
set -euo pipefail
: "${COMPOSE_PROJECT_NAME:?}" "${BACKUP_BUCKET:?}"
if [[ $COMPOSE_PROJECT_NAME != samtid && ! ( $COMPOSE_PROJECT_NAME == samtidtest* && ${SAMTID_SITE:-} == localhost ) ]]; then
  echo 'Unexpected Compose project' >&2
  exit 2
fi
docker compose config -q
case "${1:-}" in
  first)
    volumes=$(docker volume ls --format '{{.Name}}')
    if grep -Fxq "${COMPOSE_PROJECT_NAME}_pg17" <<< "$volumes"; then
      echo 'Database already exists. Use update.' >&2
      exit 1
    fi
    docker compose up -d --wait --wait-timeout 80 db
    docker compose run --rm --no-deps -T migrate
    bash snapshot.sh verify
    ;;
  update)
    # Check the live mount before stopping writers. Never auto-initialize on update.
    db=$(docker compose ps -q db)
    test -n "$db"
    test "$(docker inspect --format '{{range .Mounts}}{{if eq .Destination "/var/lib/postgresql/data"}}{{.Name}}{{end}}{{end}}' "$db")" = "${COMPOSE_PROJECT_NAME}_pg17"
    running=$(docker compose ps -q api reminders web)
    docker compose stop web api reminders
    if ! bash snapshot.sh verify; then
      echo 'Preflight failed. Restarting existing containers before any live migration.' >&2
      # Starting via Compose can also restart dependencies, including migrate.
      while IFS= read -r container; do
        if [[ -n $container ]]; then docker start "$container"; fi
      done <<< "$running"
      exit 1
    fi
    ;;
  *) exit 2 ;;
esac
docker compose up -d --wait --wait-timeout 120
