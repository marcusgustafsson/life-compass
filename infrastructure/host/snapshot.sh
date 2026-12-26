#!/usr/bin/env bash
# Run from the release directory with a fixed Compose project and a private environment.
set -euo pipefail
umask 077
: "${COMPOSE_PROJECT_NAME:?}" "${BACKUP_BUCKET:?}"
case "${1:-}" in daily|verify) ;; *) exit 2 ;; esac
dump=$(mktemp)
suffix=$(openssl rand -hex 12)
candidate=
dbexec() { docker compose exec -T db "$@"; }
cleanup() {
  if [[ -n $candidate ]]; then dbexec dropdb -U kompass_owner "$candidate"; fi
  unlink "$dump"
}
trap cleanup EXIT
dbexec pg_dump -U kompass_owner -d samtid -Fc --exclude-table-data=kompass.auth_sessions > "$dump"
dbexec pg_restore --list < "$dump" >/dev/null
key="backups/$(date -u +%Y-%m-%dT%H-%M-%SZ)-$suffix.dump"
aws s3api put-object --region eu-north-1 --bucket "$BACKUP_BUCKET" --key "$key" \
  --server-side-encryption AES256 --body "$dump" --no-cli-pager >/dev/null
printf 'Uploaded %s\n' "$key"
if [[ $1 == verify ]]; then
  dbexec createdb -U kompass_owner "rehearsal_$suffix"
  candidate="rehearsal_$suffix"
  dbexec pg_restore -U kompass_owner --exit-on-error -d "$candidate" < "$dump"
  docker compose run --rm --no-deps -T -e REHEARSAL_DB="$candidate" migrate node dist/verify-upgrade.js
fi
