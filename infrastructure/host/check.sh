#!/usr/bin/env bash
# Exercise the packaged release on loopback with an isolated Compose project.
set -euo pipefail
export LC_ALL=C
artifact=${1:?pass the release tarball}
work=$(mktemp -d)
project=samtidtest$(openssl rand -hex 6)
tar -xzf "$artifact" -C "$work"
cd "$work"
test -f dist/server.js
test -f dist/migrate-cli.js
test ! -e src
test ! -e .env
test ! -e node_modules/@kompass
test ! -e web/beta
test -f web/index.html
test -f compose.yaml
test -f Caddyfile
test -f snapshot.sh
test -f activate.sh
test -f dist/verify-upgrade.js
export COMPOSE_PROJECT_NAME=$project
export SAMTID_HTTP=127.0.0.1::80 SAMTID_HTTPS=127.0.0.1::443
export SAMTID_SITE=localhost
export COGNITO_ISSUER=https://cognito-idp.eu-north-1.amazonaws.com/eu-north-1_fixture
export COGNITO_DOMAIN=https://fixture.auth.eu-north-1.amazoncognito.com
export COGNITO_CLIENT_ID=fixture
for var in OWNER_PASSWORD APP_PASSWORD WORKER_PASSWORD SESSION_SECRET; do
  export "$var=$(openssl rand -hex 36)"
done
cleanup() {
  docker compose -p "$project" down -v --timeout 5
}
trap cleanup EXIT
export BACKUP_BUCKET=isolated-test-bucket
mkdir bin
export PATH="$work/bin:$PATH"
cat > bin/aws <<'MOCK'
#!/bin/bash
set -eu
test "$1 $2" = 's3api put-object'
[[ "$*" == *'--bucket isolated-test-bucket --key backups/'* ]]
[[ "$*" == *'--server-side-encryption AES256'* ]]
if [[ ${FAIL_UPLOAD:-} == yes ]]; then exit 17; fi
while test "$1" != --body; do shift; done
cp "$2" restore.dump
MOCK
chmod +x bin/aws
bash activate.sh first
test -s restore.dump
unlink restore.dump
if bash activate.sh first; then exit 1; fi
base=https://localhost:$(docker compose port db 443 | cut -d: -f2)
request() { curl --noproxy '*' -ksS --max-time 10 --resolve "localhost:${base##*:}:127.0.0.1" "$@"; }
status() { request -o /dev/null -w '%{http_code}' "$base$1"; }
test "$(status /)" = 302
test "$(status /overview)" = 200
test "$(status /health/ready)" = 404
test "$(status /openapi.json)" = 404
test "$(status '/auth/start?intent=signup')" = 403
test "$(request -X POST -o /dev/null -w '%{http_code}' "$base/api/development/accounts")" = 404
request -D headers "$base/api/session" | node --input-type=module -e '
  const s=await new Response(process.stdin).json();
  if(s.mode!=="cognito"||s.user!==null||s.inviteOnly!==true||!s.csrfToken)process.exit(1)'
grep -iq '^set-cookie: .*secure' headers
grep -iq '^cache-control: .*no-store' headers
migration_start() {
  docker inspect --format '{{.State.StartedAt}}' "$(docker compose ps -aq migrate)"
}
last_migration=$(migration_start)
if FAIL_UPLOAD=yes bash activate.sh update; then exit 1; fi
test "$(migration_start)" = "$last_migration"
test ! -e restore.dump
docker compose up -d --wait --wait-timeout 80 --no-deps api reminders web
test "$(status /api/session)" = 200
bash activate.sh update
docker compose exec -T db pg_restore --list <restore.dump >/dev/null
test "$(status /api/session)" = 200
echo 'HTTPS, closed registration, secure sessions, restore and repeat migration passed.'
