// node platform/server/scripts/dev.mjs [--port 8080] [--data folder]: the school server that restarts itself.
// Watches platform/server/src/web, packages/ide/src, packages/ev3/src and platform/server/src. On a change it
// refreshes packages/ide/dist/app the fast way and restarts the server, which reads the app into memory
// once at startup (platform/server/src/server/server.js, readApp). Refresh the browser to see the change.
// Deliberately not done here, still needing the full `pnpm build`: downloads, the compiler, other
// packages, templates.js (platform/server/src/web/examples) and player.js.
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { build } from "esbuild";
import { buildWeb } from "./web.mjs";
import { writeVersion } from "../../../scripts/version.mjs";

const root = fileURLToPath(new URL("../../../", import.meta.url));
const at = (...parts) => path.join(root, ...parts);
const { values } = parseArgs({ options: { port: { type: "string" }, data: { type: "string" } } });
const port = values.port ?? "8080";
const log = what => console.log(`[dev ${new Date().toLocaleTimeString("en-GB")}] ${what}`);

// the standalone bundle, as scripts/build.mjs makes it; @code-bude/* stays external, next to the bundle
const names = { "@code-bude/jaja": "jaja", "@code-bude/jaja-scratch": "scratch", "@code-bude/jaja-nrw": "nrw", "@code-bude/jaja-junit": "junit", "@code-bude/jaja-zeichnen": "zeichnen", "@code-bude/python": "python", "@code-bude/sql": "sql", "@code-bude/typst": "typst", "@code-bude/p5": "p5", "@code-bude/openscad": "openscad", "@code-bude/ev3": "ev3", "@code-bude/calliope": "calliope", "@code-bude/assembler": "assembler", "@code-bude/blockflow": "blockflow" };

const copy = (from, to) => { fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(from, to); };
const copyDir = (from, to) => { fs.mkdirSync(to, { recursive: true }); for (const f of fs.readdirSync(from)) if (fs.statSync(path.join(from, f)).isFile()) copy(path.join(from, f), path.join(to, f)); };

async function refreshApp() {
  const app = at("packages/ide/dist/app");
  await buildWeb(app);
  writeVersion(app, root);
}

function refreshEv3() {
  const dist = at("packages/ev3/dist");
  copyDir(at("packages/ev3/src"), dist);
  for (const page of ["standalone", "app/standalone"]) fs.cpSync(dist, at("packages/ide/dist", page, "ev3"), { recursive: true });
}

async function refreshIde() {
  const dist = at("packages/ide/dist");
  fs.mkdirSync(dist, { recursive: true });
  for (const f of fs.readdirSync(at("packages/ide/src"))) if (f !== "player.js") copy(at("packages/ide/src", f), path.join(dist, f)); // player.js is a bundle in dist
  await build({
    entryPoints: { "codebude-ide": path.join(dist, "index.js"), "codebude-files": path.join(dist, "files.js"), "codebude-editors": path.join(dist, "editors.js"), "codebude-explain": path.join(dist, "explain.js"), "codebude-designer": path.join(dist, "designer.js"), "codebude-edit-blocks": path.join(dist, "edit-blocks.js"), "codebude-edit-calliope": path.join(dist, "edit-calliope.js") },
    outdir: path.join(dist, "standalone"), bundle: true, format: "esm", minify: true, target: "es2023", legalComments: "none",
    plugins: [{
      name: "packages next to the IDE",
      setup(b) {
        b.onResolve({ filter: /^@code-bude\// }, ({ path: p }) => {
          const [scope, name, part = "index"] = p.split("/");
          return { path: `./${names[`${scope}/${name}`]}/${part}.js`, external: true };
        });
        b.onResolve({ filter: /^\.\/(editors|explain|designer|edit-blocks|edit-calliope)\.js$/ }, ({ kind, path: p }) => kind === "dynamic-import" ? { path: "./codebude-" + p.slice(2), external: true } : undefined);
      },
    }],
  });
  fs.cpSync(path.join(dist, "standalone"), at("packages/ide/dist/app/standalone"), { recursive: true });
}

// the server: started once, restarted on every change, because it keeps the app in memory
let child = null, stopping = false, intentional = false;
function start() {
  const args = [at("platform/server/src/main.js"), "--port", port, ...(values.data ? ["--data", values.data] : [])];
  child = spawn(process.execPath, args, { cwd: root, stdio: ["ignore", "pipe", "pipe"] });
  child.stdout.on("data", d => process.stdout.write("[server] " + d));
  child.stderr.on("data", d => process.stderr.write("[server] " + d));
  child.on("exit", (code, signal) => {
    child = null;
    if (!stopping && !intentional) log(`server exited (${signal ?? code}) — it restarts on the next change`);
  });
}
async function restart() {
  if (child) {
    const exited = new Promise(r => child.once("exit", r));
    intentional = true;
    child.kill("SIGTERM");
    await Promise.race([exited, new Promise(r => setTimeout(r, 6000))]); // main.js falls back to exit after 5 s
    if (child) { child.kill("SIGKILL"); await exited; } // a keep-alive connection can hold server.close()
    intentional = false;
  }
  start();
}

// changes are debounced and worked off one at a time
const queue = new Set();
let timer = 0, draining = false, examples = false;
function changed(kind, file) {
  queue.add(kind);
  if (kind === "app" && file.startsWith("examples/")) examples = true;
  if (kind === "ide" && file === "player.js") log("player.js changed: run `pnpm build` for it");
  clearTimeout(timer);
  timer = setTimeout(drain, 250);
}
async function drain() {
  if (draining) return;
  draining = true;
  while (queue.size) {
    const kinds = [...queue];
    queue.clear();
    const t0 = Date.now();
    try {
      if (kinds.includes("ev3")) { refreshEv3(); log("ev3 copied"); }
      if (kinds.includes("ide")) { await refreshIde(); log("IDE rebundled"); }
      if (kinds.includes("app")) { await refreshApp(); log("app built with Vite"); }
      if (examples) { log("examples changed: run `pnpm build` to regenerate templates.js"); examples = false; }
      await restart();
      log(`restarted after ${Date.now() - t0} ms — refresh the browser`);
    } catch (e) {
      log(`refresh failed: ${e.message} — the server keeps running with what it has`);
    }
  }
  draining = false;
}

for (const [dir, kind] of [["platform/server/src/web", "app"], ["packages/ide/src", "ide"], ["packages/ev3/src", "ev3"], ["platform/server/src/server", "server"], ["platform/server/src/shared", "server"]])
  fs.watch(at(dir), { recursive: true }, (event, file) => { if (file && !/(~|\.swp)$/.test(file.toString())) changed(kind, file.toString()); });

log(`watching app, IDE, ev3 and server sources — port ${port}${values.data ? `, data ${values.data}` : ""}`);
refreshEv3();
await refreshIde();
await refreshApp();
start();
log("ready — edit a file, then refresh the browser");

for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, async () => {
  stopping = true;
  if (child) {
    const exited = new Promise(r => child.once("exit", r));
    child.kill("SIGTERM");
    await Promise.race([exited, new Promise(r => setTimeout(r, 6000))]);
    if (child) child.kill("SIGKILL");
  }
  process.exit(0);
});
