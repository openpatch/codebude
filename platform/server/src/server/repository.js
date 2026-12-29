// Repositories of git, one for each teacher: git over HTTP, commits by the server, backups. What is in them: library.js (tasks) and asset-repository.js (collections of assets).
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";
import { createGunzip } from "node:zlib";

export const BRANCH = "refs/heads/main", MB = 2 ** 20;

const CONFIG = { "safe.directory": "*", "receive.denyNonFastForwards": "true", "receive.shallowUpdate": "false", "core.quotePath": "false", "transfer.hideRefs": "refs/codebude" };
/** In a hook that runs before a push is accepted, what has arrived is still in a folder of its own. */
const INHERITED = Object.fromEntries(["GIT_OBJECT_DIRECTORY", "GIT_ALTERNATE_OBJECT_DIRECTORIES", "GIT_QUARANTINE_PATH"].filter(n => process.env.CODEBUDE_HOOK && process.env[n]).map(n => [n, process.env[n]]));
/** Nothing of the computer's own settings, and nobody is asked for anything. */
const environment = (more = {}, config = {}) => {
  const all = Object.entries({ ...CONFIG, ...config });
  return {
  PATH: process.env.PATH, ...process.env.SystemRoot ? { SystemRoot: process.env.SystemRoot } : {}, LC_ALL: "C", ...INHERITED, GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: process.platform === "win32" ? "NUL" : "/dev/null", GIT_TERMINAL_PROMPT: "0",
  GIT_CONFIG_COUNT: String(all.length), ...Object.fromEntries(all.flatMap(([k, v], i) => [[`GIT_CONFIG_KEY_${i}`, k], [`GIT_CONFIG_VALUE_${i}`, v]])), ...more,
  };
};
/** `input`: text, bytes, or parts one after the other, which are only made when git takes them. */
export function git(folder, args, input = null, { signal = undefined } = {}) {
  return new Promise((done, failed) => {
    const child = spawn("git", [`--git-dir=${folder}`, ...args], { env: environment(), stdio: ["pipe", "pipe", "pipe"], windowsHide: true, signal }), out = [], problems = [];
    child.stdout.on("data", d => out.push(d));
    child.stderr.on("data", d => problems.push(d));
    child.stdin.on("error", () => { });
    child.on("error", failed);
    let problem = null;
    child.on("close", code => code === 0 && !problem ? done(Buffer.concat(out)) : failed(problem ?? new Error(`git ${args[0]}: ${Buffer.concat(problems).toString().trim() || code}`)));
    if (input === null || typeof input === "string" || Buffer.isBuffer(input)) child.stdin.end(input);
    else pipeline(Readable.from(input), child.stdin).catch(e => {
      if (e.code === "EPIPE" || e.code === "ERR_STREAM_PREMATURE_CLOSE") return; // git has stopped, and says why
      problem = e;
      child.kill();
    });
  });
}
/** The contents of blobs: Map of their names. */
export async function blobs(folder, names) {
  const found = new Map(), wanted = [...new Set(names)];
  if (!wanted.length) return found;
  const out = await git(folder, ["cat-file", "--batch"], wanted.join("\n") + "\n");
  for (let at = 0, i = 0; i < wanted.length; i++) {
    const end = out.indexOf(10, at), size = Number(out.toString("latin1", at, end).split(" ")[2]);
    found.set(wanted[i], out.subarray(end + 1, end + 1 + size));
    at = end + 2 + size;
  }
  return found;
}
/** The name that git gives to a content. */
export const blobName = (bytes, length = 40) => createHash(length === 64 ? "sha256" : "sha1").update(`blob ${bytes.length}\0`).update(bytes).digest("hex");
/** A path as fast-import reads it. */
export const quote = p => `"${p.replaceAll("\\", "\\\\").replaceAll('"', '\\"').replaceAll("\n", "\\n")}"`;
export const newest = async folder => (await git(folder, ["for-each-ref", "--format=%(objectname)", BRANCH])).toString().trim() || null;


/** Somebody else has changed it in the meantime. */
export class Changed extends Error { }

export class Repositories {
  #root; #made = new Map(); #writing = new Map(); #version;
  /** [name of the hook, its file here] */
  hook = [];
  largestPush = 60 * MB;
  largest = 500 * MB;
  constructor(root) {
    this.#root = root;
    try { this.#version = execFileSync("git", ["--version"], { env: environment(), stdio: ["ignore", "pipe", "ignore"] }).toString().trim(); } catch { this.#version = null; }
  }
  /** Something else is in somebody's repository now. */
  /** @param {string} _user */
  changed(_user) { }
  /** Whether the computer has git. */
  get isAvailable() { return this.#version !== null; }
  #folder(user) { return path.join(this.#root, `${user}.git`); }
  /** The folder of somebody's repository, which is made when it is needed for the first time. */
  open(user) {
    const folder = this.#folder(user);
    if (!this.#made.has(user)) this.#made.set(user, (async () => {
      if (!fs.existsSync(path.join(folder, "HEAD"))) {
        fs.mkdirSync(folder, { recursive: true, mode: 0o700 });
        await git(folder, ["init", "--quiet", "--bare", "--template=", "--initial-branch=main", "--object-format=sha1"]);
      }
      // says in the terminal what has arrived, or what is wrong with it
      fs.mkdirSync(path.join(folder, "hooks"), { recursive: true });
      fs.writeFileSync(path.join(folder, "hooks", this.hook[0]), '#!/bin/sh\nexec "$CODEBUDE_NODE" "$CODEBUDE_HOOK"\n', { mode: 0o755 });
      return folder;
    })().catch(e => {
      this.#made.delete(user);
      throw e;
    }));
    return this.#made.get(user);
  }

  /** One after the other for each repository. */
  write(user, job) {
    const work = (this.#writing.get(user) ?? Promise.resolve()).catch(() => { }).then(job);
    this.#writing.set(user, work);
    return work;
  }
  /** `lines`: what fast-import does with the newest commit, also one after the other. */
  async commit(user, commit, author, message, lines) {
    const folder = await this.open(user), who = `${author.name.replace(/[<>\n]/g, "")} <${author.id}@codebude.invalid> ${Math.floor(Date.now() / 1000)} +0000`, words = Buffer.from(message + "\n");
    const parts = async function* () {
      yield `commit ${BRANCH}\nauthor ${who}\ncommitter ${who}\ndata ${words.length}\n`;
      yield words;
      if (commit) yield `from ${commit}\n`;
      yield* lines;
      yield "\n";
    };
    // git itself refuses this if something has been pushed since
    try { await git(folder, ["fast-import", "--quiet", "--date-format=raw"], parts()); } catch (e) {
      if (await newest(folder) !== commit) throw new Changed();
      throw e;
    } finally { this.changed(user); }
  }

  /** With everything in it, when somebody's account goes. */
  forget(user) {
    this.changed(user);
    this.#made.delete(user);
    if (/^[\w-]+$/.test(user)) fs.rmSync(this.#folder(user), { recursive: true, force: true });
  }

  // ---- git over HTTP
  /** Answers `git clone`, `pull` and `push`. `rest`: the address below the repository. `more`: for the hook. `received`: runs after a push, before git hears that it is done. */
  async serve(request, response, user, rest, query, headers, more = {}, received = async () => { }) {
    const refuse = (status, text) => response.writeHead(status, { ...headers, "content-type": "text/plain; charset=utf-8" }).end(text + "\n");
    const isAsking = rest === "info/refs" && request.method === "GET", service = isAsking ? query.get("service") : request.method === "POST" ? rest : null;
    if (service !== "git-upload-pack" && service !== "git-receive-pack") return refuse(404, "not found");
    if (!isAsking && request.headers["content-type"] !== `application/x-${service}-request`) return refuse(415, "not a request of git");
    const folder = await this.open(user), isPush = service === "git-receive-pack", protocol = /^version=[012]$/.test(request.headers["git-protocol"] ?? "") ? { GIT_PROTOCOL: request.headers["git-protocol"] } : {};
    if (isPush) {
      const [, kilobytes] = /^size-pack: (\d+)$/m.exec((await git(folder, ["count-objects", "-v"])).toString()) ?? [];
      if (Number(kilobytes) * 1024 > this.largest) return refuse(413, "The library is full");
    }
    const child = spawn("git", [service.slice(4), "--stateless-rpc", ...isAsking ? ["--advertise-refs"] : [], folder], {
      env: environment({ ...protocol, ...more, CODEBUDE_NODE: process.execPath, CODEBUDE_HOOK: fileURLToPath(new URL(`./${this.hook[1]}`, import.meta.url)), CODEBUDE_LANGUAGE: /^de\b/i.test(request.headers["accept-language"] ?? "") ? "de" : "en", NODE_NO_WARNINGS: "1" }, { "receive.maxInputSize": String(this.largestPush) }),
      stdio: ["pipe", "pipe", "ignore"], windowsHide: true,
    });
    child.stdin.on("error", () => { });
    const ended = new Promise(done => {
      child.on("error", done);
      child.on("close", done);
    });
    response.on("close", () => { if (!isPush) child.kill(); });
    response.writeHead(200, { ...headers, "content-type": `application/x-${service}-${isAsking ? "advertisement" : "result"}`, "cache-control": "no-cache, max-age=0, must-revalidate" });
    if (isAsking) {
      const line = `# service=${service}\n`;
      response.write(`${(line.length + 4).toString(16).padStart(4, "0")}${line}0000`);
      child.stdin.end();
    } else {
      const body = request.headers["content-encoding"] === "gzip" ? request.pipe(createGunzip()) : request, stop = () => {
        child.kill();
        response.destroy();
      };
      let size = 0;
      body.on("data", d => { if ((size += d.length) > this.largestPush + MB) stop(); });
      body.on("error", stop);
      request.on("aborted", stop);
      body.pipe(child.stdin);
    }
    child.stdout.pipe(response, { end: false });
    await ended;
    if (isPush && !isAsking) {
      this.changed(user);
      await received();
    }
    response.end();
  }

  // ---- backups: one file has everything, so a library goes into it as a bundle
  /** [user, bundle] of everybody who has something in the library. */
  async bundles() {
    const found = [];
    if (!this.isAvailable || !fs.existsSync(this.#root)) return found;
    for (const name of fs.readdirSync(this.#root)) {
      const folder = path.join(this.#root, name);
      if (name.endsWith(".git") && (await git(folder, ["for-each-ref", "--count=1"])).length) found.push([name.slice(0, -4), await git(folder, ["bundle", "create", "--quiet", "-", "--all"])]);
    }
    return found;
  }
  /** Makes a library from a bundle, unless there is one. */
  restore(user, bundle) {
    const folder = this.#folder(user), file = `${folder}.bundle`, run = (...args) => execFileSync("git", [`--git-dir=${folder}`, ...args], { env: environment(), stdio: ["ignore", "ignore", "pipe"] });
    if (fs.existsSync(path.join(folder, "HEAD"))) return;
    fs.mkdirSync(folder, { recursive: true, mode: 0o700 });
    fs.writeFileSync(file, bundle, { mode: 0o600 });
    try {
      run("init", "--quiet", "--bare", "--template=", "--initial-branch=main");
      run("fetch", "--quiet", file, "+refs/*:refs/*");
    } catch (e) {
      fs.rmSync(folder, { recursive: true, force: true });
      throw e;
    } finally { fs.rmSync(file, { force: true }); }
  }
  /** Once a day. `isKnown(user)`: there still is such an account. */
  async tidy(isKnown) {
    if (!this.isAvailable || !fs.existsSync(this.#root)) return;
    for (const name of fs.readdirSync(this.#root).filter(n => n.endsWith(".git"))) {
      if (!isKnown(name.slice(0, -4))) this.forget(name.slice(0, -4));
      else await git(path.join(this.#root, name), ["gc", "--auto", "--quiet"]);
    }
  }
}
