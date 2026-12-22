#!/usr/bin/env bash
# Run only disposable, offline containers. Never use a host database URL.
set -euo pipefail
cd "$(dirname "$0")/../.."
case "${1:-1024}" in
  512) node_mib=152; pg_mib=104; buffers=16MB; connections=20 ;;
  1024) node_mib=384; pg_mib=320; buffers=32MB; connections=35 ;;
  *) echo 'Usage: pnpm pilot:check [512|1024]' >&2; exit 2 ;;
esac
echo "Limits: Node $node_mib MiB, PostgreSQL $pg_mib MiB"
margin_ok=true
pnpm pilot:site
pnpm exec tsup
pnpm exec tsup packages/database/src/reminder-worker-cli.ts --no-config --format esm \
  --out-dir infrastructure/pilot/dist --external pg
source_db=''
target_db=''
runner=''
proxy=''
cleanup() {
  for id in "$proxy" "$runner" "$source_db" "$target_db"; do
    if [[ -n "$id" ]]; then docker stop -t 5 "$id" >/dev/null || true; fi
  done
}
trap cleanup EXIT
trap 'exit 1' INT TERM

new_database() {
  docker run --pull=never --rm -d --network none --memory "${pg_mib}m" --memory-swap "${pg_mib}m" --cpus 1 \
    -e POSTGRES_USER=kompass_owner -e POSTGRES_PASSWORD=local_owner_only -e POSTGRES_DB=pilot \
    postgres:17.7-alpine -c shared_buffers="$buffers" -c max_connections="$connections" -c work_mem=1MB
}
prepare_roles() {
  for ((i=0;i<60;i++)); do
    if docker exec "$1" pg_isready -q -h 127.0.0.1 -U kompass_owner -d pilot; then
      docker exec -i "$1" psql -U kompass_owner -d pilot -v ON_ERROR_STOP=1 < packages/database/local-init.sql
      return
    fi
    sleep 0.5
  done
  echo 'PostgreSQL did not become ready' >&2
  exit 1
}
report_memory() {
  local peak
  peak=$(docker exec "$1" sh -ec '
    cd /sys/fs/cgroup
    test "$(cat memory.max)" = "$1"
    grep -qx "oom_kill 0" memory.events
    cat memory.peak
  ' sh "$(($3 * 1048576))")
  echo "$2 peak MiB: $((peak / 1048576))"
  if ((peak * 5 > $3 * 1048576 * 4)); then
    echo "$2 has less than 20% headroom" >&2
    margin_ok=false
  fi
}
exercise() {
  local db="$1" phase="$2"
  local origin=http://127.0.0.1:3001
  if [[ "$phase" == load ]]; then
    origin=http://127.0.0.1:8080
    proxy=$(docker run --pull=never --rm -d --network "container:$db" \
      --memory 64m --memory-swap 64m --cpus 0.25 --read-only --tmpfs /config --tmpfs /data \
      --mount "type=bind,source=$PWD/infrastructure/pilot/dist/site,target=/srv/kompass,readonly" \
      --mount "type=bind,source=$PWD/infrastructure/pilot/Caddyfile,target=/etc/caddy/Caddyfile,readonly" \
      caddy:2-alpine)
  fi
  local mounts=() item
  for item in package.json node_modules apps/api/node_modules apps/api/dist \
    packages/database/node_modules packages/database/migrations packages/database/src \
    infrastructure/pilot/dist infrastructure/pilot/probe.ts; do
    mounts+=(--mount "type=bind,source=$PWD/$item,target=/work/$item,readonly")
  done
  runner=$(docker run --pull=never --rm -d --network "container:$db" --memory "${node_mib}m" --memory-swap "${node_mib}m" --cpus 1 \
    --user node --read-only --tmpfs /tmp:rw,noexec,nosuid,size=32m "${mounts[@]}" -w /work \
    -e NODE_ENV=test -e AUTH_MODE=development -e PUBLIC_ORIGIN="$origin" node:26-alpine sleep infinity)
  docker exec "$runner" node --input-type=module -e "
    import {migrateDatabase} from './packages/database/src/migrate.ts';
    await migrateDatabase('postgres://kompass_owner:local_owner_only@127.0.0.1:5432/pilot');
  "
  docker exec "$runner" sh -ec '
    DATABASE_URL=postgres://kompass_app:local_app_only@127.0.0.1:5432/pilot node --max-old-space-size=192 apps/api/dist/server.js &
    server=$!
    trap "kill $server" EXIT
    node infrastructure/pilot/probe.ts "$1" &
    probe=$!
    WORKER_DATABASE_URL=postgres://kompass_worker:local_worker_only@127.0.0.1:5432/pilot node infrastructure/pilot/dist/reminder-worker-cli.js
    wait "$probe"
  ' sh "$phase"
  report_memory "$runner" Node "$node_mib"
  report_memory "$db" PostgreSQL "$pg_mib"
  if [[ -n "$proxy" ]]; then report_memory "$proxy" Caddy 64; fi
  docker stop -t 2 "$runner" >/dev/null
  runner=''
}

source_db=$(new_database)
prepare_roles "$source_db"
exercise "$source_db" seed
docker exec "$source_db" pg_dump -Fc -U kompass_owner -d pilot -f /tmp/pilot.dump
docker exec "$source_db" wc -c /tmp/pilot.dump
report_memory "$source_db" PostgreSQL-after-dump "$pg_mib"

target_db=$(new_database)
prepare_roles "$target_db"
docker exec "$source_db" cat /tmp/pilot.dump | docker exec -i "$target_db" pg_restore --exit-on-error -U kompass_owner -d pilot
exercise "$target_db" verify
docker exec -i "$target_db" psql -U kompass_owner -d pilot -v ON_ERROR_STOP=1 < infrastructure/pilot/history.sql
exercise "$target_db" load
if [[ "$margin_ok" != true ]]; then
  echo 'Memory margin check failed' >&2
  exit 1
fi
