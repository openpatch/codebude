#!/usr/bin/env bash
# Puts the server for schools on a computer that is reached by ssh, starts it with pm2 and goes back to the version before if it does not answer.
#   DEPLOY_TARGET=user@computer DEPLOY_PATH=/absolute/folder DEPLOY_HOST=school.example.org scripts/deploy-server.sh [folder]
# folder: packages/server/dist (npm run build), or codebude-server.tar.gz of a release, unpacked. DEPLOY_SSH: the ssh command, if it needs options.
# On the computer: current/ runs, previous/ was before, next/ is being uploaded. data/ is never touched. Guide: packages/server/deploy/README.md
set -euo pipefail

from=${1:-$(dirname "$0")/../packages/server/dist}
ssh=${DEPLOY_SSH:-ssh}
say() { if [ -n "${GITHUB_ACTIONS:-}" ]; then echo "::error::$*"; else echo "$*" >&2; fi; }

missing=""
for name in DEPLOY_TARGET DEPLOY_PATH DEPLOY_HOST; do [ -n "${!name:-}" ] || missing="$missing $name"; done
[ -z "$missing" ] || { say "Not configured. Missing:$missing"; exit 1; }
# it becomes part of commands on the server, and rsync --delete must not empty a wrong folder
[[ $DEPLOY_PATH =~ ^/[A-Za-z0-9._-]+(/[A-Za-z0-9._-]+)+$ && $DEPLOY_PATH != *..* ]] || { say "DEPLOY_PATH must be an absolute path of at least two folders, without spaces: '$DEPLOY_PATH'"; exit 1; }
[ -f "$from/src/main.js" ] && [ -f "$from/app/index.html" ] || { say "$from does not hold the server. Run: npm run build"; exit 1; }

echo "Upload to $DEPLOY_PATH/next"
$ssh "$DEPLOY_TARGET" "mkdir -p $DEPLOY_PATH/next $DEPLOY_PATH/data && chmod 700 $DEPLOY_PATH/data"
# files that are there already are not sent again
rsync -az --checksum --delete --link-dest="$DEPLOY_PATH/current/" -e "$ssh" "$from/" "$DEPLOY_TARGET:$DEPLOY_PATH/next/"

echo "Restart"
$ssh "$DEPLOY_TARGET" "bash -l -s" <<REMOTE
set -eu
cd $DEPLOY_PATH
command -v pm2 >/dev/null || { echo "pm2 was not found on the server" >&2; exit 1; }
isKnown=yes
pm2 describe codebude >/dev/null 2>&1 || isKnown=
[ -n "\$isKnown" ] || [ -f ecosystem.config.cjs ] || { echo "pm2 does not know 'codebude', and $DEPLOY_PATH/ecosystem.config.cjs is not there. See packages/server/deploy/README.md" >&2; exit 1; }
rm -rf previous
if [ -e current ]; then mv current previous; fi
mv next current
if [ -n "\$isKnown" ]; then pm2 restart codebude --update-env; else pm2 start ecosystem.config.cjs --only codebude && pm2 save; fi
REMOTE

answers() {
  for _ in $(seq 1 "${DEPLOY_TRIES:-30}"); do
    if curl -fsS --max-time 5 "${DEPLOY_SCHEME:-https}://$DEPLOY_HOST/api/me" >/dev/null 2>&1; then return 0; fi
    sleep 2
  done
  return 1
}
if answers; then
  echo "Codebude is running: https://$DEPLOY_HOST/"
  exit 0
fi

say "The new version does not answer at https://$DEPLOY_HOST/api/me"
$ssh "$DEPLOY_TARGET" "bash -l -s" <<REMOTE
cd $DEPLOY_PATH
echo "Check the Codebude logs on the host. They can contain the first account code." >&2
if [ -e previous ]; then
  mv current failed-new && mv previous current && rm -rf failed-new
  pm2 restart codebude --update-env
fi
REMOTE
if answers; then say "The version before runs again."; else say "The version before does not answer either."; fi
exit 1
