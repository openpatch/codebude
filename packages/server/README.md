# Codebude for schools

The full-page IDE for everybody, with a gallery; and accounts, classes, tasks and submissions for schools. On a computer of your own. Needs Node 24 or newer, and `git` for
the task library of teachers. Nothing else: no database server, no packages.

```sh
node src/main.js --port 8080 --data ./data    # then open http://127.0.0.1:8080/ ; the code for the first account is printed
node src/main.js --data ./data reset "Name"   # a new first password, if an admin has forgotten the own one
```

| Setting | Variable | |
|---|---|---|
| `--port` | `CODEBUDE_PORT` | 8080 |
| `--host` | `CODEBUDE_HOST` | 127.0.0.1: only this computer. 0.0.0.0 for a network |
| `--data` | `CODEBUDE_DATA` | the folder for everything that is kept: `codebude.sqlite`, `libraries/` and `backups/` |
| `--app` | `CODEBUDE_APP` | the folder with the app, if it is not beside `src/` |
| `--proxy` | `CODEBUDE_PROXY` | a web server in front does HTTPS and sets `X-Forwarded-For` and `X-Forwarded-Proto`. Only with one: otherwise anybody could claim any address |

Use HTTPS in production. Docker Compose includes Caddy. For a shared PM2 host with Caddy or nginx, see the [deployment guide](https://github.com/openpatch/codebude/blob/main/packages/server/deploy/README.md). Guide for teachers and admins: https://openpatch.github.io/codebude/server.html

| File | What it does |
|---|---|
| `src/main.js` | starts it, daily tidying and backup |
| `src/server.js` | HTTP: the app's files, cookies, protection against other websites |
| `src/api.js` | who may do what; checks everything that comes in |
| `src/pseudonyms.js` | names for students: the server never gets the real ones, see `#names` in `school.js` |
| `src/library.js`, `src/hook.js` | the task library: one git repository for each teacher, read and written for the browser, and served to `git` at `/git/library.git` |
| `src/data.js` | SQLite, passwords (scrypt), packed contents, backups |

The other half is in `packages/ide/app`: `school.js` (pages and panels), `server-store.js` (keeps projects here and there).
The server never runs a student's program. Tests: `node playground/school-api-test.mjs`, `node playground/school-test.mjs`,
`node playground/gallery-test.mjs`, `node playground/front-test.mjs`, `node playground/library-api-test.mjs`, `node playground/library-test.mjs`, `node playground/live-test.mjs`. Projects in the gallery are kept as Java and compiled by whoever runs them: JavaScript from students never gets to others.

## Restoring a backup

Stop the server, put the file in place of `codebude.sqlite` in the data folder, delete `codebude.sqlite-wal` and `codebude.sqlite-shm` there, start it. The file
holds the libraries as well; one that is still in `libraries/` is not replaced, so move that folder away first to get back the one of the backup.
