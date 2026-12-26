# The server on a computer of your own, for example at Hetzner

With pm2 and nginx, as other apps there. (With Docker instead: `compose.yaml`.) `scripts/deploy-server.sh` uploads a version, restarts it,
and goes back to the version before if the new one does not answer. GitHub does the same after every push to `main`, once it is configured.

## Once on the computer

1. Node 24 or newer, `npm install -g pm2`, `rsync`, and `git` for the task library of teachers. The user of the deployment needs `node` and `pm2` in a login shell.
2. A folder, for example `/home/openpatch/projects/codebude`. In it, `current/` runs, `previous/` was before, `data/` holds everything that is kept.
3. `ecosystem.config.cjs` from here goes into that folder: set the folder and a free port in it. The first deployment starts the app with it.
   (Its entry can also be in the file of your other apps, once pm2 knows `codebude`.)
4. `nginx.conf` from here with your address and the same port, a DNS entry, and a certificate from certbot.

After the first deployment, `pm2 logs codebude --nostream` shows the code for the first account.

## GitHub

Settings → Secrets and variables → Actions. Without `DEPLOY_PATH` nothing is deployed.

| Secret | |
|---|---|
| `DEPLOY_SSH_HOST` | the computer |
| `DEPLOY_SSH_USER` | the user that owns the folder and runs pm2 |
| `DEPLOY_SSH_KEY` | a private key without a passphrase, made only for this: `ssh-keygen -t ed25519 -N '' -C 'codebude deploy' -f codebude_deploy`. The `.pub` half goes into `~/.ssh/authorized_keys` there |
| `DEPLOY_KNOWN_HOSTS` | optional: the line of `ssh-keyscan <computer>`, checked by you. Without it the key of the computer is asked for each time |

| Variable (of the repository) | |
|---|---|
| `DEPLOY_PATH` | the folder |
| `DEPLOY_HOST` | the public address without `https://` |

## codebude.openpatch.org: from GitHub Pages to the server

Until now the website, with the app in `/app/`, is at this address. Afterwards the server is, and the documentation is at
`openpatch.github.io/codebude`. In this order, so that the app is never away for long:

1. Set up the computer as above for `codebude.openpatch.org`, but with `DEPLOY_HOST` as a second name for now, for example `next.codebude.openpatch.org`
   (DNS entry, certificate and `server_name` for it). Make the first account and try it.
2. In `nginx.conf` also `include` [`old-addresses.conf`](old-addresses.conf).
3. GitHub → Settings → Pages: remove the custom domain. Then change the DNS entry of `codebude.openpatch.org` to the computer, get its certificate,
   add it to `server_name`, and set `DEPLOY_HOST` to it.
4. Set the variable `APP_URL` to `https://codebude.openpatch.org/` and run the workflow again: the documentation then links to the server and no longer contains the app.

Projects that people have in their browser belong to the address and are still there.

## By hand

```sh
npm run build
DEPLOY_TARGET=openpatch@computer DEPLOY_PATH=/home/openpatch/projects/codebude DEPLOY_HOST=school.example.org scripts/deploy-server.sh
```

A restart takes a moment; the app keeps what students write meanwhile and sends it afterwards. Backups lie in `data/backups`, one a day for
seven days: copy them to another computer too.
