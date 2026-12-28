#!/usr/bin/env bash
# Deploy platform/server/dist or an unpacked release. See platform/server/deploy/README.md.
set -euo pipefail

from=${1:-$(dirname "$0")/../platform/server/dist}
read -ra ssh_command <<< "${DEPLOY_SSH:-ssh}"
say() { if [ -n "${GITHUB_ACTIONS:-}" ]; then echo "::error::$*"; else echo "$*" >&2; fi; }

missing=""
for name in DEPLOY_TARGET DEPLOY_PATH DEPLOY_HOST; do [ -n "${!name:-}" ] || missing="$missing $name"; done
[ -z "$missing" ] || { say "Not configured. Missing:$missing"; exit 1; }
# The path is also used in remote shell commands and as the rsync --delete destination.
[[ $DEPLOY_PATH =~ ^/[A-Za-z0-9._-]+(/[A-Za-z0-9._-]+)+$ && ! $DEPLOY_PATH =~ /[.]{1,2}(/|$) ]] ||
  { say "DEPLOY_PATH must be an absolute path of at least two folders without spaces or dot segments"; exit 1; }
[[ $DEPLOY_TARGET =~ ^[a-zA-Z0-9_][a-zA-Z0-9_.-]*@[a-zA-Z0-9][a-zA-Z0-9.-]*$ ]] ||
  { say "DEPLOY_TARGET must be user@hostname"; exit 1; }
[[ $DEPLOY_HOST =~ ^[a-zA-Z0-9][a-zA-Z0-9.-]*(:[0-9]+)?$ ]] ||
  { say "DEPLOY_HOST must be a hostname without a scheme or path"; exit 1; }
[ -f "$from/src/main.js" ] && [ -f "$from/app/index.html" ] || { say "$from does not hold the server. Run pnpm build"; exit 1; }

remote() { "${ssh_command[@]}" "$DEPLOY_TARGET" "bash -l -s -- $DEPLOY_PATH"; }
echo "Upload to $DEPLOY_PATH/next"
layout=$(remote <<'REMOTE'
set -eu
mkdir -p "$1"
cd "$1"
for folder in current next previous data; do
  [ ! -L "$folder" ] || { echo "Refusing to deploy through symlink $folder" >&2; exit 1; }
done
mkdir -p next data
chmod 700 data
if [ -d current ]; then echo existing; fi
REMOTE
)
reuse=()
if [ "$layout" = existing ]; then reuse=("--link-dest=$DEPLOY_PATH/current/"); fi
rsync -az --checksum --delete "${reuse[@]}" -e "${DEPLOY_SSH:-ssh}" "$from/" "$DEPLOY_TARGET:$DEPLOY_PATH/next/"

echo "Restart Codebude"
remote <<'REMOTE'
set -eu
cd "$1"
command -v pm2 >/dev/null || { echo "pm2 was not found in the login shell" >&2; exit 1; }
node -e 'if (parseInt(process.versions.node) < 24) process.exit(1)' || { echo "Node 24 or newer is required" >&2; exit 1; }
config=""
if ! pm2 describe codebude >/dev/null 2>&1; then
  for candidate in ../ecosystem.config.js ../ecosystem.config.cjs ecosystem.config.cjs; do
    if [ -f "$candidate" ]; then config=$candidate; break; fi
  done
  [ -n "$config" ] || { echo "Add codebude to the shared PM2 ecosystem or provide $1/ecosystem.config.cjs" >&2; exit 1; }
fi

restore_data() {
  # Only a copy made since this deployment began: the new version had updated the tables.
  [ data/backups/before-update.sqlite -nt data/.deploying ] || return 0
  echo "Restore the database from before the update"
  pm2 stop codebude
  cp data/backups/before-update.sqlite data/codebude.sqlite.restored
  chmod 600 data/codebude.sqlite.restored
  for end in "" -wal -shm; do
    rm -f "data/backups/failed-update.sqlite$end"
    if [ -e "data/codebude.sqlite$end" ]; then mv "data/codebude.sqlite$end" "data/backups/failed-update.sqlite$end"; fi
  done
  mv data/codebude.sqlite.restored data/codebude.sqlite
}

touch data/.deploying
rm -rf previous
if [ -d current ]; then mv current previous; fi
mv next current
if [ -n "$config" ]; then
  # The shared ecosystem resolves relative cwd entries from the projects folder.
  (cd "$(dirname "$config")" && pm2 start "$(basename "$config")" --only codebude)
  pm2 save
elif ! pm2 restart codebude --update-env; then
  if [ -d previous ]; then
    mv current next
    mv previous current
    restore_data
    pm2 restart codebude --update-env
  fi
  exit 1
fi
REMOTE

url="${DEPLOY_SCHEME:-https}://$DEPLOY_HOST/api/me"
answers() {
  local attempt
  for ((attempt=1; attempt<=${DEPLOY_TRIES:-30}; attempt++)); do
    # A redirect or a static HTML fallback must never count as a working API.
    if node --input-type=module - "$url" <<'JS'
try {
  const response = await fetch(process.argv[2], { redirect: "error", signal: AbortSignal.timeout(5000) });
  const body = await response.json();
  if (response.status === 200 && typeof body.setup === "boolean" && typeof body.server?.name === "string") process.exit(0);
} catch {}
process.exit(1);
JS
    then return 0; fi
    if (( attempt < ${DEPLOY_TRIES:-30} )); then sleep 2; fi
  done
  return 1
}
if answers; then
  echo "Codebude is healthy at $url"
  exit 0
fi

say "Health check failed at $url. Check the PM2 logs privately for the first account code."
remote <<'REMOTE'
set -eu
cd "$1"
[ -d previous ] || { echo "No previous deployment to restore" >&2; exit 1; }
restore_data() {
  # Only a copy made since this deployment began: the new version had updated the tables.
  [ data/backups/before-update.sqlite -nt data/.deploying ] || return 0
  echo "Restore the database from before the update"
  pm2 stop codebude
  cp data/backups/before-update.sqlite data/codebude.sqlite.restored
  chmod 600 data/codebude.sqlite.restored
  for end in "" -wal -shm; do
    rm -f "data/backups/failed-update.sqlite$end"
    if [ -e "data/codebude.sqlite$end" ]; then mv "data/codebude.sqlite$end" "data/backups/failed-update.sqlite$end"; fi
  done
  mv data/codebude.sqlite.restored data/codebude.sqlite
}
mv current next
mv previous current
restore_data
pm2 restart codebude --update-env
REMOTE
if answers; then echo "Restored the previous version"; else say "The previous version also failed its health check"; fi
exit 1
