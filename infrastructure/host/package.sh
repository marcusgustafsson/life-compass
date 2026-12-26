#!/usr/bin/env bash
set -euo pipefail
export COPYFILE_DISABLE=1 LC_ALL=C
output=${1:?pass a new output archive path}
test ! -e "$output"
work=$(mktemp -d)
release="$work/release"
mkdir "$release"
pnpm build
pnpm --filter @kompass/api deploy --legacy --prod --ignore-scripts "$work/deps"
cp -R apps/web/dist "$release/web"
cp -R packages/database/migrations "$release/"
mkdir "$release/dist"
cp apps/api/dist/{server,migrate-cli,verify-upgrade,reminders}.js "$release/dist/"
cp infrastructure/host/{init.sh,compose.yaml,Caddyfile,snapshot.sh,activate.sh,samtid-backup.service,samtid-backup.timer} "$release/"
echo '{"type":"module","private":true}' > "$release/package.json"
# Internal code is bundled. Only the locked third-party runtime graph is required.
tar -C "$work/deps" --exclude='@kompass' --exclude='@kompass+*' --exclude='.modules.yaml' --exclude='lock.yaml' -cf - node_modules | tar -C "$release" -xf -
tar -C "$release" -czf "$output" .
