<img src="platform/server/src/web/public/logo.svg" alt="" width="96">

# Codebude

The programming environment for schools that runs in the browser. Nothing to install and no account needed; programs run on the computer in front of you.

**[Start programming](https://codebude.openpatch.org/)** · [Documentation](https://openpatch.github.io/codebude/) · [Releases](https://github.com/openpatch/codebude/releases)

![The full-page IDE with a Scratch for Java project](site/app.png)

## What you can make

| | |
|---|---|
| **Java** | Standard Java, checked by javac itself, with debugger, class diagram, live objects and JUnit tests. With [Scratch for Java](https://scratch4j.openpatch.org/) for games and the classes of the NRW Abitur. |
| **Python** | Python with input, turtle, pygame, matplotlib, numpy, pandas, sympy, tests and a debugger. |
| **Websites** | HTML, CSS and JavaScript in a small browser window, with address, history and a console. |
| **SQL** | SQLite databases, results as tables, a diagram of the tables, a console. Opens database and CSV files. |
| **Typst** | Documents that follow what you type, with PDF. |
| **p5.js** | Drawings, animations and games with JavaScript. |
| **OpenSCAD, PythonSCAD** | 3D models from code or Python, with sliders for their measures, and files for the 3D printer. |

Also: editors for pictures, sounds, Tiled maps and shaders, import of Scratch projects (`.sb3`), finished programs as one HTML file. In German and English.

It runs in current versions of Firefox, Edge and Chrome, and in Safari's engine; iPads have not been tested thoroughly yet.

## Three ways to use it

### 1. The app

Open **https://codebude.openpatch.org/**. Without an account, projects stay in the browser and can be saved as ZIP files.

### 2. In your own web page

Load a pinned version from the OpenPatch CDN. To self-host, unpack `dist-embedded.zip` from the [releases](https://github.com/openpatch/codebude/releases) on your web server and point `src` at the unpacked `codebude-ide.js`. Keep the other files alongside it.

```html
<script type="module" src="https://cdn.openpatch.org/codebude/v0.2.0/include/codebude-ide.js"></script>

<codebude-ide lang="en" storage-key="lesson-3" style="height: 600px">
  <script type="text/x-java" data-file="Main.java">
    public class Main {
      public static void main(String[] args) {
        System.out.println("Hello");
      }
    }
  </script>
</codebude-ide>
```

`libraries="python"`, `"web"`, `"sql"`, `"typst"`, `"p5"`, `"openscad"`, `"pythonscad"`, `"ev3"`, `"calliope"`, `"blockflow"` or `"assembler"` makes it another type of project. A language is loaded only when a page uses it.
[All attributes, methods and events, with live examples](https://openpatch.github.io/codebude/embed.html).

### 3. For a school

The server adds classes, tasks with starting and ending time, submissions with comments in the code, and a gallery: first for the class, and for everybody if the teacher decides so. Students sign in with a code; the server never gets their real names.
It needs Node 24 and nothing else. Download `codebude-server.tar.gz` from the [releases](https://github.com/openpatch/codebude/releases):

```sh
tar -xzf codebude-server.tar.gz
node codebude-server/src/main.js --port 8080 --data ./data   # prints the code for the first account
```

There is also a container, `ghcr.io/openpatch/codebude-server`. [Guide for teachers and admins](https://openpatch.github.io/codebude/server.html), [settings](platform/server/README.md).

## Jaja, the Java runtime

**Ja**va in **Ja**vaScript is the part that compiles and runs Java, and it works without the IDE. javac, as WebAssembly, checks the program,
so errors are Java's own messages; a generator of our own writes the JavaScript. Libraries such as Scratch for Java are compiled from their own Java source.
[How to use it](packages/jaja/README.md).

## Packages

| Package | |
|---|---|
| [`@code-bude/ide`](packages/ide) | the embeddable `<codebude-ide>` element |
| [`@code-bude/python`](packages/python), [`sql`](packages/sql), [`typst`](packages/typst), [`p5`](packages/p5), [`openscad`](packages/openscad) | the languages of the IDE, with [Pyodide](https://pyodide.org), [sql.js](https://sql.js.org), [typst.ts](https://github.com/Myriad-Dreamin/typst.ts), [p5.js](https://p5js.org), [OpenSCAD](https://openscad.org) and [PythonSCAD](https://pythonscad.org) |
| [`@code-bude/assembler`](packages/assembler) | a mini PC: an assembler, and a simulated computer with registers, memory and a screen |
| [`@code-bude/ev3`](packages/ev3) | robots: blocks to programs for the original firmware of LEGO MINDSTORMS EV3, a simulated robot, the connection to a real one |
| [`@code-bude/calliope`](packages/calliope) | the Calliope mini: blocks, compiler and simulator of [Microsoft MakeCode](https://github.com/microsoft/pxt-calliope) |
| [`@code-bude/blockflow`](packages/blockflow) | sprites and blocks with Scratch's engine, `.sb3` files; **AGPL**, therefore not installed with the IDE |
| [`@code-bude/cli`](packages/cli) | the command line: keeps the list of an asset library on a website up to date |
| [`@code-bude/server`](platform/server) | the [full-page app](platform/server/src/web) and the server for schools |
| [`@code-bude/jaja`](packages/jaja) | the Java runtime |
| [`@code-bude/jaja-scratch`](packages/scratch), [`jaja-nrw`](packages/nrw), [`jaja-junit`](packages/junit), [`jaja-zeichnen`](packages/zeichnen) | its libraries: Scratch for Java, the NRW classes, a subset of JUnit 5, and Zeichnen mit Java |

`npm install @code-bude/ide` brings everything the published element needs, see [its README](packages/ide/README.md). The server is distributed separately.

## What does not work yet

- Scratch is compiled with every run: that takes about 1.4 s.
- Learner code called from Java's own library, e.g. a lambda in `list.forEach`, cannot be paused.
- `Thread` works by taking turns; only the common classes of `java.util`, `java.io`, `java.nio.file` and `java.time` are there.
  The IDE names missing ones before the program starts.
- Not working: the recorder extension, `Window.useFullScreen()` (the button, Alt+Enter and `setFullScreen` do work), `DatabaseConnector`.

## Development

    pnpm install
    pnpm start        # builds everything, then http://127.0.0.1:4180/

This needs [scratch-for-java](https://github.com/openpatch/scratch-for-java) in a folder next to this one, and JDK 25 for the compiler (`compiler/setup.sh`, once).
[Parts of the repository and all tests](docs/development.md) · [Roadmap](docs/roadmap.md)

## Checks

After building, run `node playground/site-test.mjs` for the website and
`node platform/server/tests/school-api-test.mjs` for school accounts and permissions.
`bash playground/deploy-test.sh` exercises the deployment and rollback locally.
See [development](docs/development.md#checks) for the full suite.

## Deploying

[Deploy](.github/workflows/deploy.yml) runs on pushes to `main` and manual runs on
`main`. It builds and tests the app once, publishes the website and uploads the
server over SSH when `DEPLOY_PATH` is configured. The server runs as one Node 24+
process under PM2. Caddy proxies the whole site to `127.0.0.1:3200`.

### Running the process

Add `codebude` to the [shared PM2 ecosystem](platform/server/deploy/README.md#running-the-process).
The deployment starts `codebude/current/src/main.js` and keeps the database, libraries
and backups in `codebude/data/`. See the [Caddyfile](platform/server/deploy/Caddyfile)
for the reverse proxy and old links.

### Continuous deployment

| GitHub Actions setting | Purpose |
| --- | --- |
| Secrets `DEPLOY_SSH_HOST`, `DEPLOY_SSH_USER`, `DEPLOY_SSH_KEY` | SSH access for the PM2 account |
| Variable `DEPLOY_PATH` | Absolute server directory. Leave unset to skip the server job. |
| Variable `DEPLOY_HOST` | Public hostname for the HTTPS check at `/api/me` |

A failed health check restores the previous version when available.
The [deployment guide](platform/server/deploy/README.md) covers setup, the first account
and backups. [Tagged releases](docs/development.md#releasing) publish downloads, a
container and optionally npm packages separately from the live deployment.

## License

Codebude’s original code is available under the [MIT License](LICENSE). You can choose your own license for programs you write and pages that embed Codebude.
Bundled components retain their [third-party licenses](THIRD-PARTY.md), including OpenJDK’s GPLv2 with the Classpath Exception.
