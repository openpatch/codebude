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
| `--assets` | `CODEBUDE_ASSETS` | the folder with the costumes, backdrops, sounds and sprites that students choose from in projects with blocks. Without it: `assets/` in the folder of `--data`. They come before the small collection of the app |
| `--assets-only` | `CODEBUDE_ASSETS_ONLY` | without the small collection of the app |
| `--local-addresses` | `CODEBUDE_LOCAL_ADDRESSES` | teachers may also copy asset libraries from addresses in the network of the server. Without it: only from the internet |
| `--app` | `CODEBUDE_APP` | the folder with the app, if it is not beside `src/` |
| `--hour` | `CODEBUDE_HOUR` | 3: when the daily tidying and backup begin, by the server's clock. A server that was off then does it when it starts |
| `--copies` | `CODEBUDE_COPIES` | a second folder for the daily backups, such as another disk or a network drive that is mounted. It has to exist |
| `--proxy` | `CODEBUDE_PROXY` | a web server in front does HTTPS and sets `X-Forwarded-For` and `X-Forwarded-Proto`. Only with one: otherwise anybody could claim any address |

Use HTTPS in production. Docker Compose includes Caddy. For a shared PM2 host with Caddy or nginx, see the [deployment guide](https://github.com/openpatch/codebude/blob/main/platform/server/deploy/README.md). Guide for teachers and admins: https://openpatch.github.io/codebude/server.html

| Source file | What it does |
|---|---|
| `src/server/main.js` | starts it, daily tidying and backup |
| `src/server/server.js` | HTTP: the app's files, cookies, protection against other websites |
| `src/server/api.js`, `src/server/api/` | who may do what, one file for each area; `checks.js` checks everything that comes in |
| `src/server/collection-updates.js` | copies what is new from the address that a collection of assets comes from |
| `src/server/remote.js` | loads asset libraries from other servers, and only from the internet |
| `src/server/assets.js` | the collection of costumes and sounds: a folder becomes a list |
| `src/server/pseudonyms.js` | names for students: the server never gets the real ones, see `#names` in `school.js` |
| `src/server/library.js`, `src/server/hook.js` | the task library: one git repository for each teacher, read and written for the browser, and served to `git` at `/git/library.git` |
| `src/server/copy.js` | makes a backup in a thread of its own, while the server goes on |
| `src/server/data.js` | SQLite, passwords (scrypt), packed contents with their pictures and sounds kept once each, backups |

The browser app lives in `src/web`. Vite builds the React entry point in `main.tsx`. React Router handles navigation in `router.tsx` and keeps the layout mounted while the next page loads. The TypeScript views in `pages/` use `school.js` for school actions and `lib/server-store.js` for project synchronization.
The server never runs a student's program. Tests: `node platform/server/tests/school-api-test.mjs`, `node platform/server/tests/storage-test.mjs`, `node platform/server/tests/school-test.mjs`,
`node platform/server/tests/gallery-test.mjs`, `node platform/server/tests/front-test.mjs`, `node platform/server/tests/library-api-test.mjs`, `node platform/server/tests/library-test.mjs`, `node platform/server/tests/live-test.mjs`. Projects in the gallery are kept as Java and compiled by whoever runs them: JavaScript from students never gets to others.

## Classroom networking

Networking is off by default. To try it with a class, create a Java task from
**Messenger with interface**. Select **Students can see the task** and
**Enable classroom networking** under Libraries, then save. The NRW library
must be selected. In the German interface the setting is **Klassennetzwerk aktivieren**.

1. Open the same task on two devices with different accounts. Each task panel
   shows its own virtual IP. A change to the setting can take up to eight
   seconds to appear in an open editor. Restart the Java program after enabling it.
2. On one device, run the program, enter a nickname and choose **Host chat**.
   Share the virtual IP shown in that task panel.
3. On another device, run the program, enter a nickname and the host's virtual
   IP, then choose **Join chat**. The teacher can also host from the task editor.

Clear the checkbox and save to disconnect everyone. The relay is available
only while the task is published, after its start and before its deadline.
Each assignment has its own network. Copies, gallery programs, test runs and
exports have no classroom access. Nicknames in the example are chosen by users.

The [NRW network classes](../../packages/nrw/README.md#network-classes) exchange
lines through authenticated HTTP requests to this server. Java still runs in
the browser. The relay never opens outbound sockets or stores a chat history.
It keeps pending messages in memory and expires inactive runs after 15 seconds.
Use one server process for a classroom. Each account can have one networked
run per task, with up to 64 sockets. A line can have up to 4096 UTF-16 code
units. The relay limits traffic and disconnects overloaded queues.

## Backups

Every night `backups/` gets one file with everything, `codebude-<date>.sqlite`, and the seven newest stay. With `--copies` they are copied to a
second folder as well, where the seven newest stay, too. If that folder is missing, the server says so in its log, and the backup in `backups/` is still made.
A container has its clock in UTC unless `TZ` is set, and needs the second folder as a volume that its user `node` may write to.

## Restoring a backup

Stop the server, put the file in place of `codebude.sqlite` in the data folder, delete `codebude.sqlite-wal` and `codebude.sqlite-shm` there, start it. The file
holds the libraries as well; one that is still in `libraries/` is not replaced, so move that folder away first to get back the one of the backup.
