# Deploying Codebude with PM2 and Caddy

The [Deploy workflow](../../../.github/workflows/deploy.yml) runs on pushes to `main`
and from **Actions → Deploy → Run workflow** on `main`. It builds the website and server
once, runs the checks, publishes GitHub Pages and deploys the tested server archive over SSH.
Tag releases follow the [release guide](../../../docs/development.md#releasing).

## Environment

Use the same account that runs the other PM2 applications. The login shell needs Node 24
or newer, PM2, rsync and Git. The archive contains the complete app and server. No package
installation or environment file is required on the host.

| Path | Purpose |
| --- | --- |
| `/home/openpatch/projects/ecosystem.config.js` | Shared PM2 configuration, managed on the host |
| `codebude/current/` | Running version with `src/main.js` and `app/` |
| `codebude/next/` | Incoming files. Only this directory is synchronized with `rsync --delete`. |
| `codebude/previous/` | Previous version for rollback |
| `codebude/data/` | SQLite database, teacher libraries and backups, kept between versions |

The relative paths above start in `/home/openpatch/projects/`.

## Running the process

Add this entry to the existing `apps` array in the shared ecosystem file. Keep one
process for SQLite and the in-memory live classroom state. Give Node time to close
connections and the database on shutdown.

```js
{
  name: "codebude",
  cwd: "codebude/current",
  script: "src/main.js",
  instances: 1,
  exec_mode: "fork",
  kill_timeout: 8000,
  time: true,
  env: {
    NODE_ENV: "production",
    CODEBUDE_HOST: "127.0.0.1",
    CODEBUDE_PORT: "3200",
    CODEBUDE_DATA: "/home/openpatch/projects/codebude/data",
    CODEBUDE_PROXY: "true",
  },
},
```

The first deployment creates `current/`, starts only `codebude` from the projects
directory and saves the PM2 process list. It looks for `ecosystem.config.js` or
`ecosystem.config.cjs` there. A standalone [ecosystem.config.cjs](ecosystem.config.cjs)
inside `DEPLOY_PATH` is supported as a fallback.

Later deployments use `pm2 restart codebude --update-env`. If you change the shared
configuration itself, reload that entry from its directory after the first deployment.

```sh
cd /home/openpatch/projects
pm2 restart ecosystem.config.js --only codebude --update-env
pm2 save
curl -fsS http://127.0.0.1:3200/api/me
```

## Reverse proxy

Caddy terminates HTTPS and forwards every route to Node. Node serves the editor with
its security headers, the API and the teacher Git repositories. Keep port 3200 private.
`CODEBUDE_PROXY=true` lets the server detect HTTPS and set secure session cookies.

```caddyfile
codebude.openpatch.org {
    encode zstd gzip
    reverse_proxy 127.0.0.1:3200
}
```

The [full Caddyfile](Caddyfile) also handles old project links and the old offline worker.
Replace only the Codebude site block. If Caddy runs in PM2, find the active file with
`pm2 describe caddy`. Use that path when validating and reloading Caddy.

```sh
caddy validate --config /etc/caddy/Caddyfile &&
caddy reload --config /etc/caddy/Caddyfile
curl -fsS https://codebude.openpatch.org/api/me
```

Both API checks should return JSON. For a 502, compare the loopback check with the
public one and check `pm2 describe codebude`. An nginx [configuration](nginx.conf)
and [old address rules](old-addresses.conf) are also available.

## Continuous deployment

Use the same GitHub Actions settings as LMS. Organization secrets can be shared with
this repository. Keep the private key out of the repository and logs.

| Secret | Purpose |
| --- | --- |
| `DEPLOY_SSH_HOST` | SSH hostname or IPv4 address |
| `DEPLOY_SSH_USER` | Account that owns the project and runs PM2 |
| `DEPLOY_SSH_KEY` | Complete private deployment key without a passphrase |
| `DEPLOY_KNOWN_HOSTS` | Optional verified SSH host key entry. Otherwise the runner uses ssh-keyscan on each run. |

| Repository variable | Value |
| --- | --- |
| `DEPLOY_PATH` | `/home/openpatch/projects/codebude` including neither `current` nor a trailing slash. Leave unset for Pages only. |
| `DEPLOY_HOST` | `codebude.openpatch.org` for the public HTTPS check |

The server job checks configuration and SSH access, then runs
[`scripts/deploy-server.sh`](../../../scripts/deploy-server.sh). It stages the build,
switches directories and restarts Codebude. It checks `/api/me` up to 30 times.
Redirects and HTML fallbacks fail the check. A failed health check restores the
previous version if one exists and leaves the workflow red. The first deployment
has no previous version.

If a new version changes the database tables, it first writes
`data/backups/before-update.sqlite`. Rollback puts this copy back, because the previous
version cannot read newer tables. The database of the failed version stays in
`data/backups/failed-update.sqlite`. Both are deleted by the daily tidying after seven
days. Without a change of the tables, rollback leaves the database alone.

For a manual deployment from a local build, run this from the repository root.

```sh
pnpm build
DEPLOY_TARGET=openpatch@server DEPLOY_PATH=/home/openpatch/projects/codebude \
  DEPLOY_HOST=codebude.openpatch.org scripts/deploy-server.sh
```

## Accounts and backups

Read the initial administrator code privately with `pm2 logs codebude --nostream`
and create the first account immediately. Teachers create student access codes.
Never enter students' real names. Daily backups are made at 3 o'clock in `data/backups/`.
Set `CODEBUDE_COPIES` to a mounted folder of another machine, or copy them there yourself, and test the [restore procedure](../README.md#restoring-a-backup).

## Moving the app off GitHub Pages

Verify the app on the host before switching the public address. Remove the Pages
custom domain so the documentation can load at `https://openpatch.github.io/codebude/`.
Point the app hostname at Caddy and check HTTPS. Enable the commented documentation
redirects in the full Caddyfile only after Pages stops redirecting to the app.
Run Deploy again and check an old project link and the embedding guide. The documentation links to the public app and does not include `/app/`.
