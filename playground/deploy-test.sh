#!/usr/bin/env bash
# Exercise real rsync and HTTP on loopback. Keep SSH, PM2 and data in a disposable tree.
set -euo pipefail
cd "$(dirname "$0")/.."
work=$(mktemp -d)
trap 'if [ -n "${server:-}" ]; then kill "$server" 2>/dev/null || true; fi; rm -rf "$work"' EXIT
export DEPLOY_TARGET=test@sandbox DEPLOY_PATH="$work/projects/codebude" DEPLOY_SCHEME=http DEPLOY_TRIES=1
export DEPLOY_SSH="$work/ssh" PATH="$work:$PATH" work
mkdir -p "$work/build/src" "$work/build/app" "$DEPLOY_PATH/data/backups"
echo older > "$DEPLOY_PATH/data/codebude.sqlite"
echo stale > "$DEPLOY_PATH/data/backups/before-update.sqlite"
echo index > "$work/build/app/index.html"
echo original > "$work/build/src/main.js"
echo keep > "$DEPLOY_PATH/data/marker"
touch "$work/projects/ecosystem.config.js"
cat > "$work/ssh" <<'STUB'
#!/usr/bin/env bash
set -eu
if [ "$1" = -l ]; then shift 2; fi
[[ $1 == sandbox || $1 == test@sandbox ]] || exit 1
shift
if [ "$1" = rsync ]; then exec "$@"; fi
[[ $1 == "bash -l -s -- $work/projects/codebude" ]] || exit 1
exec bash -s -- "$work/projects/codebude"
STUB
cat > "$work/pm2" <<'STUB'
#!/usr/bin/env bash
set -eu
echo "$PWD $*" >> "$work/calls"
case "$*" in
  'describe codebude') test -e "$work/started" ;;
  'start ecosystem.config.js --only codebude') test "$PWD" = "$work/projects"; touch "$work/started" ;;
  'stop codebude') ;;
  'restart codebude --update-env')
    if grep -q migrate "$DEPLOY_PATH/current/src/main.js"; then
      cp "$DEPLOY_PATH/data/codebude.sqlite" "$DEPLOY_PATH/data/backups/before-update.sqlite"
      echo newer > "$DEPLOY_PATH/data/codebude.sqlite"
      echo newer > "$DEPLOY_PATH/data/codebude.sqlite-wal"
    fi
    ! grep -q fail-restart "$DEPLOY_PATH/current/src/main.js" ;;
  save) ;;
  *) exit 1 ;;
esac
STUB
chmod +x "$work/ssh" "$work/pm2"

node --input-type=module > "$work/port" <<'JS' &
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
const server = createServer((req, res) => {
  const version = readFileSync(process.env.DEPLOY_PATH + "/current/src/main.js", "utf8").trim();
  if (req.url !== "/api/me") return res.writeHead(404).end();
  if (version === "redirect") return res.writeHead(302, { location: "/" }).end();
  if (version.includes("fallback")) return res.end("<html>wrong app</html>");
  res.end(JSON.stringify({ setup: false, server: { name: "" } }));
});
server.listen(0, "127.0.0.1", () => console.log(server.address().port));
JS
server=$!
for _ in {1..100}; do if [ -s "$work/port" ]; then break; fi; sleep .05; done
export DEPLOY_HOST="127.0.0.1:$(cat "$work/port")"
deploy() { scripts/deploy-server.sh "$work/build"; }
for invalid in '' /tmp ../codebude /tmp/../other /tmp/.; do
  if DEPLOY_PATH="$invalid" deploy > "$work/error" 2>&1; then exit 1; fi
  grep -q DEPLOY_PATH "$work/error"
done
deploy
grep -qx "$work/projects start ecosystem.config.js --only codebude" "$work/calls"
echo good > "$work/build/src/main.js"
deploy
grep -qx original "$DEPLOY_PATH/previous/src/main.js"
grep -qx good "$DEPLOY_PATH/current/src/main.js"
# The last two update the tables first. The stale copy of an earlier update must never be used.
for bad in fallback redirect fail-restart migrate-fallback migrate-fail-restart; do
  echo "$bad" > "$work/build/src/main.js"
  if deploy > "$work/error" 2>&1; then echo "Accepted $bad"; exit 1; fi
  grep -qx good "$DEPLOY_PATH/current/src/main.js"
  grep -qx "$bad" "$DEPLOY_PATH/next/src/main.js"
  grep -qx keep "$DEPLOY_PATH/data/marker"
  grep -qx older "$DEPLOY_PATH/data/codebude.sqlite"
  test ! -e "$DEPLOY_PATH/data/codebude.sqlite-wal"
  case "$bad" in migrate*) grep -qx newer "$DEPLOY_PATH/data/backups/failed-update.sqlite" ;; *) test ! -e "$DEPLOY_PATH/data/backups/failed-update.sqlite" ;; esac
done
test "$(grep -c ' restart codebude --update-env$' "$work/calls")" = 11
test "$(grep -c ' stop codebude$' "$work/calls")" = 2
echo "Deployment, restart, rollback and data preservation passed"
