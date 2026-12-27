# What comes next

**Goal: Codebude replaces the Scratch for Java Studio.** The Studio only gets bug fixes from now on. It is retired after a
class has worked with Codebude for a few weeks on school computers. Scratch for Java stays the main library.

Numbers were measured on 2026-12-25 with `Radeon 780M`, headless Chromium, files from localhost.

## 1. What the Studio can do and Codebude cannot

| | State |
|---|---|
| Editors for pictures, sounds and Tiled maps | done |
| Export a game: one HTML file, or a ZIP for a website or itch.io | done |
| Projects are safe: in a folder (Edge, Chrome), versions, copy of everything, without a connection | done |
| Errors in plain German and English, with corrections | done |
| Completion that knows the types; description of a method; reference beside the code | done |
| Stage designer: place sprites with the mouse, the code follows | done: reads ordinary Java, no marker comments; what the program computes stays untouched |
| Import from Scratch (`.sb3`) | done: classes, costumes, sounds, scripts; "TODO Scratch" where Java has no equivalent |
| Choose from the bundled pictures and sounds with a preview | done |
| Rename a class or method everywhere | done (F2) |
| Windows or Linux program (a prepared player that a ZIP is made of) | later |
| Installers, macOS | not planned here; for those, Scratch for Java's own tools |

Texts and rules of the Studio (MIT, by OpenPatch) can be reused.

## 1b. More than Java

The app is called Codebude. A project has a type: Java, Python, website, SQL or Typst; the element `<codebude-ide>` takes them, too.

- Done: running, errors in plain words, completion, examples, gallery and tasks for all; tests, diagrams and debugger for Python; PDF for Typst.
- Later: tests in tasks for websites and SQL.

## 2. Start games faster

A program with Scratch compiles in 1.2 s the first time and in 0.6 s after a change; one without it in 0.01 s. The
difference is Scratch itself, which is compiled again each time (24,000 lines). School computers are slower than the one measured.

- Compile the libraries ahead of time (step 2 of [compiler-plan.md](compiler-plan.md)): JavaScript and signatures in the package.
- *Done when* a changed game starts in under 0.2 s here, and `check.sh`, the 38 scenes, `sweep.mjs` and the debugger tests still pass.
- Risk: breakpoints in methods that the library calls. The rule for it is in the plan, but has not been tried.

## 3. Smaller download

5.6 MB with Scratch, 1.8 MB without. 3.6 MB of that are Scratch's bundled pictures, sounds and fonts. Load these one by one
when a program names them. *Done when* the game with the bees needs less than 2.5 MB.

## 4. Lessons

- Hyperbook: release Codebude, then the element `codebude` (written, on the branch `feat/jaja` of openpatch/hyperbook).
- Pausing inside lambdas that Java's library calls, such as `list.forEach`: needs the collections in Java (step 3 of the plan).
- `DatabaseConnector` with SQLite in the browser, for the NRW Abitur.

## 5. Tried on real devices

Not checked so far: Windows, Edge (a real folder, too), a real iPad (keyboard, sound, ZIP), a slow school computer, a screen reader.

## 6. A server for schools

A version that a school or a teacher hosts: accounts, classes, tasks, submissions. The IDE without a server stays, free and
without an account; the server only adds to it.

**Who does what**

| | |
|---|---|
| Teacher | makes classes, invites with a code, writes tasks, sees who is how far, opens a submission, comments, gives it back |
| Student | joins with the code, works on a task, sees the visible tests, submits, reads the comments; works on any device |
| Admin | makes teachers, sets how long data is kept, makes backups |

**What a thing is**

- *Task*: a project to start from, with hidden and read-only files, a text (Markdown), a date. All of it exists: `open({ files, assets, hidden, readonly })`.
- *Work*: a student's changes to the task, the same `Changes` as in the browser. So a corrected task reaches everybody who has not changed that file.
- *Submission*: a named version that cannot be changed any more, with the results of the tests. Comments belong to a file and a line.

**How it is built**

- Its own package, `platform/server`: Node, SQLite, one container, no other service. A school can run it on a small machine.
- Programs still run in the student's browser. The server never runs a student's code. Test results from a browser can be
  faked, so a teacher's browser runs the tests again when a submission is opened; it only counts what comes out there.
- The app talks to `platform/server/src/web/lib/store.js`: `projects`, `put`, `delete`, `versions`, `addVersion`. A second store
  speaks to the server, and keeps a copy in the browser for when the connection is lost.
- Privacy: the server never learns who a student is: it invents a pseudonym, and the list of real names stays in the teacher's browser or a file. No tracking, nothing from other servers.
  A class can be exported and deleted as a whole. Logging in through the school's system (OpenID Connect) comes later.

**Done** (`platform/server`): 1. accounts, and own projects on several devices; 2. classes and tasks; 3. submissions, comments, overview.
**Not yet**: 4. school login (OpenID Connect).

**Decided**: if a project was changed on two devices, the later one wins and the other becomes a version. The server has the license of the
rest of Codebude (GPLv2 with Classpath Exception) until somebody decides otherwise.
