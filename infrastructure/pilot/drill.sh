#!/usr/bin/env bash
# Run only disposable, offline containers. Never use a host database URL.
set -euo pipefail
cd "$(dirname "$0")/../.."
pnpm exec tsup
pnpm exec tsup packages/database/src/reminder-worker-cli.ts --no-config --format esm \
  --out-dir infrastructure/pilot/dist --external pg
source_db=''
target_db=''
runner=''
cleanup() {
  for id in "$runner" "$source_db" "$target_db"; do
    if [[ -n "$id" ]]; then docker stop -t 5 "$id" >/dev/null || true; fi
  done
}
trap cleanup EXIT
trap 'exit 1' INT TERM

new_database() {
  docker run --pull=never --rm -d --network none --memory 320m --memory-swap 320m --cpus 1 \
    -e POSTGRES_USER=kompass_owner -e POSTGRES_PASSWORD=local_owner_only -e POSTGRES_DB=pilot \
    postgres:17.7-alpine -c shared_buffers=32MB -c max_connections=35 -c work_mem=1MB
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
  docker exec "$1" sh -ec '
    cd /sys/fs/cgroup
    test "$(cat memory.max)" = "$2"
    echo "$1 peak MiB: $(($(cat memory.peak) / 1048576))"
    grep -qx "oom_kill 0" memory.events
  ' sh "$2" "$(($3 * 1048576))"
}
exercise() {
  local db="$1" phase="$2"
  local mounts=() item
  for item in package.json node_modules apps/api/node_modules apps/api/dist \
    packages/database/node_modules packages/database/migrations packages/database/src \
    infrastructure/pilot/dist infrastructure/pilot/probe.ts; do
    mounts+=(--mount "type=bind,source=$PWD/$item,target=/work/$item,readonly")
  done
  runner=$(docker run --pull=never --rm -d --network "container:$db" --memory 384m --memory-swap 384m --cpus 1 \
    --user node --read-only --tmpfs /tmp:rw,noexec,nosuid,size=32m "${mounts[@]}" -w /work \
    -e NODE_ENV=test -e AUTH_MODE=development -e PUBLIC_ORIGIN=http://127.0.0.1:3001 node:26-alpine sleep infinity)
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
  report_memory "$runner" Node 384
  report_memory "$db" PostgreSQL 320
  docker stop -t 2 "$runner" >/dev/null
  runner=''
}

source_db=$(new_database)
prepare_roles "$source_db"
exercise "$source_db" seed
docker exec "$source_db" pg_dump -Fc -U kompass_owner -d pilot -f /tmp/pilot.dump
docker exec "$source_db" wc -c /tmp/pilot.dump
report_memory "$source_db" PostgreSQL-after-dump 320

target_db=$(new_database)
prepare_roles "$target_db"
docker exec "$source_db" cat /tmp/pilot.dump | docker exec -i "$target_db" pg_restore --exit-on-error -U kompass_owner -d pilot
exercise "$target_db" verify
