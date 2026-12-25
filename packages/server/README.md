# Jaja for schools

Accounts, classes, tasks and submissions for the full-page IDE, on a computer of your own. Needs Node 24 or newer and nothing
else: no database server, no packages.

```sh
node src/main.js --port 8080 --data ./data    # then open http://127.0.0.1:8080/ ; the code for the first account is printed
node src/main.js --data ./data reset "Name"   # a new first password, if an admin has forgotten the own one
```

| Setting | Variable | |
|---|---|---|
| `--port` | `JAJA_PORT` | 8080 |
| `--host` | `JAJA_HOST` | 127.0.0.1: only this computer. 0.0.0.0 for a network |
| `--data` | `JAJA_DATA` | the folder for everything that is kept: `jaja.sqlite` and `backups/` |
| `--app` | `JAJA_APP` | the folder with the app, if it is not beside `src/` |
| `--proxy` | `JAJA_PROXY` | a web server in front does HTTPS and sets `X-Forwarded-For` and `X-Forwarded-Proto`. Only with one: otherwise anybody could claim any address |

On the internet it needs HTTPS: `compose.yaml` does it with Caddy. Guide for teachers and admins: https://openpatch.github.io/jaja/server.html

| File | What it does |
|---|---|
| `src/main.js` | starts it, daily tidying and backup |
| `src/server.js` | HTTP: the app's files, cookies, protection against other websites |
| `src/api.js` | who may do what; checks everything that comes in |
| `src/pseudonyms.js` | names for students: the server never gets the real ones, see `#names` in `school.js` |
| `src/data.js` | SQLite, passwords (scrypt), packed contents, backups |

The other half is in `packages/ide/app`: `school.js` (pages and panels), `server-store.js` (keeps projects here and there).
The server never runs a student's program. Tests: `node playground/school-api-test.mjs`, `node playground/school-test.mjs`.

**Restoring a backup:** stop the server, put the file in place of `jaja.sqlite` in the data folder, delete `jaja.sqlite-wal` and `jaja.sqlite-shm` there, start it.
