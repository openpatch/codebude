// node platform/server/tests/library-api-test.mjs: the task library of teachers, in the browser's requests and with the real git: clone, push, pull, keys, backup. Needs no browser.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Data } from "../src/server/data.js";
import { isText, readAbout, slug } from "../src/server/library.js";
import { createServer } from "../src/server/server.js";
import { isText as isTextInApp } from "../../../packages/ide/src/files.js";

const folder = fs.mkdtempSync(path.join(os.tmpdir(), "codebude-library-")), app = path.join(folder, "app");
fs.mkdirSync(path.join(app, "examples"), { recursive: true });
fs.writeFileSync(path.join(app, "index.html"), "<html><head></head></html>");
fs.writeFileSync(path.join(app, "examples/a bee.png"), Buffer.from([137, 80, 78, 71, 0, 255]));
const errors = [], start = async where => {
  const data = new Data(where), server = createServer({ data, app, setupCode: "letmein", log: { error: e => errors.push(e) } });
  await new Promise(done => server.listen(0, "127.0.0.1", done));
  return { data, server, base: `http://127.0.0.1:${server.address().port}/` };
};
const { data, server, base } = await start(path.join(folder, "data"));
let failed = 0;
async function check(name, job) {
  try {
    await job();
    console.log("ok      " + name);
  } catch (e) {
    failed++;
    console.log("FAILED  " + name + "\n" + String(e.stack ?? e).split("\n").slice(0, 12).join("\n"));
  }
}
const person = (at = base) => {
  let cookie = "";
  const ask = async (method, address, body) => {
    const answer = await fetch(at + "api/" + address, { method, headers: { cookie, ...method === "GET" ? {} : { "content-type": "application/json" } }, body: method === "GET" ? undefined : JSON.stringify(body ?? {}) }), set = answer.headers.get("set-cookie");
    if (set) cookie = set.split(";")[0];
    return { status: answer.status, value: await answer.json() };
  };
  ask.ok = async (...what) => {
    const { status, value } = await ask(...what);
    assert.equal(status, 200, `${what[0]} ${what[1]}: ${status} ${JSON.stringify(value)}`);
    return value;
  };
  ask.no = async (code, ...what) => {
    const { value } = await ask(...what);
    assert.equal(value.error, code, `${what[0]} ${what[1]}: ${JSON.stringify(value).slice(0, 200)}`);
  };
  return ask;
};
/** git as on a teacher's computer: { code, text }. */
const git = (where, ...args) => new Promise(done => execFile("git", args, {
  cwd: where, env: { PATH: process.env.PATH, HOME: folder, GIT_CONFIG_NOSYSTEM: "1", GIT_TERMINAL_PROMPT: "0", GIT_AUTHOR_NAME: "L", GIT_AUTHOR_EMAIL: "l@example.org", GIT_COMMITTER_NAME: "L", GIT_COMMITTER_EMAIL: "l@example.org", LANGUAGE: "de" },
}, (e, out, problems) => done({ code: e?.code ?? 0, text: out + problems })));
const gitOk = async (...what) => {
  const { code, text } = await git(...what);
  assert.equal(code, 0, `git ${what.slice(1).join(" ")}: ${text}`);
  return text;
};
const put = (where, files) => { for (const [p, text] of Object.entries(files)) {
  fs.mkdirSync(path.dirname(path.join(where, p)), { recursive: true });
  fs.writeFileSync(path.join(where, p), text);
} };
const withKey = (key, at = base) => at.replace("//", `//git:${key}@`) + "git/library.git";

const teacher = person(), other = person(), student = person(), here = path.join(folder, "here"), there = path.join(folder, "there");
let room, room2, key;
const project = { title: "Bienen jagen!", text: "Schreibe **los**.", files: { "Bee.java": "class Bee { }\n", "BeeTest.java": "@Test\n", "Solution.java": "SECRET\n", "sprites/über.txt": "ä\n" }, assets: { "bee.png": { data: Buffer.from([1, 2, 0, 255]).toString("base64") }, "example.png": "examples/a%20bee.png" }, roles: { "BeeTest.java": "hidden", "Solution.java": "teacher" }, libraries: ["scratch", "junit"] };
const own = async at => teacher.ok("GET", "library/task?path=" + encodeURIComponent(at)), list = async () => (await teacher.ok("GET", "library")).tasks;

await check("task.md: with and without its first lines, as people write it", async () => {
  assert.deepEqual(readAbout("---\ntitle: \"A: b\"\r\ntype: python\r\nauthor: me\r\n---\r\n\r\nText\r\n---\r\nmore\r\n"), { title: "A: b", type: "python", libraries: undefined, offer: null, more: ["author: me"], text: "Text\n---\nmore" });
  assert.deepEqual(readAbout("# Bees\n\nCatch them"), { title: "Bees", type: "", libraries: undefined, offer: null, more: [], text: "Catch them" });
  assert.deepEqual(readAbout("---\nlibraries: [scratch, 'nrw']\n---"), { title: "", type: "", libraries: ["scratch", "nrw"], offer: null, more: [], text: "" });
  assert.deepEqual(readAbout("---\ntitle: x\nlibraries: none\n---\n").libraries, []);
  assert.deepEqual(["server, Tiere im Meer", "Tiere", "none"].map(x => readAbout(`---\nassets: ${x}\n---\n`).offer), [{ server: true, names: ["Tiere im Meer"] }, { server: false, names: ["Tiere"] }, { server: false, names: [] }]);
  assert.equal(slug("Über-Größe: Teil 2!"), "ueber-groesse-teil-2");
  // every ending the app knows
  const known = [...fs.readFileSync(new URL("../../../packages/ide/src/files.js", import.meta.url), "utf8").matchAll(/\/\\\.\(?([\w|?]+)\)?\$\/i/g)].flatMap(m => m[1].split("|")).flatMap(e => e.includes("?") ? [e.replace("?", ""), e.replace(/.\?/, "")] : [e]);
  assert.ok(known.length > 40 && known.includes("scad"), known.join());
  for (const e of known) assert.equal(isText("a." + e), isTextInApp("a." + e), e);
  for (const p of ["a.java", "b.svg", "c.png", "Makefile", "x.gpl", "a.frag", "a.py", "a.ttf", "a.JSON", "map.tmx", "s.wav", ".gitignore", "a.blocks", "a.toml"]) assert.equal(isText(p), isTextInApp(p), p);
});
await check("a library of one's own: only for teachers; a task made in the browser", async () => {
  await teacher.ok("POST", "setup", { code: "letmein", name: "Ada", password: "password-a", school: "S" });
  const { password } = await teacher.ok("POST", "admin/teachers", { name: "Ben" });
  await other.ok("POST", "login", { name: "Ben", password });
  await other.no("fresh", "GET", "library");
  await other.ok("POST", "password", { old: password, password: "password-b" });
  room = (await teacher.ok("POST", "classes", { name: "10a" })).id;
  room2 = (await teacher.ok("POST", "classes", { name: "10b" })).id;
  await student.ok("POST", "join", { code: (await teacher.ok("GET", `classes/${room}`)).code });
  await student.no("missing", "GET", "library");
  assert.deepEqual(await teacher.ok("GET", "library"), { isAvailable: true, tasks: [], keys: [] });
  const made = await teacher.ok("PUT", "library/task", project);
  assert.equal(made.path, "java/bienen-jagen");
  const { version, ...found } = await own("java/bienen-jagen");
  assert.equal(version, made.version);
  assert.deepEqual(found, { path: "java/bienen-jagen", title: project.title, text: project.text, type: "java", libraries: project.libraries, offer: null, problems: [], roles: project.roles, files: project.files, assets: { "bee.png": project.assets["bee.png"], "example.png": { data: Buffer.from([137, 80, 78, 71, 0, 255]).toString("base64") } } });
  assert.deepEqual((await other.ok("GET", "library")).tasks, []);
  await other.no("missing", "GET", "library/task?path=java/bienen-jagen");
  assert.equal((await teacher.ok("PUT", "library/task", project)).path, "java/bienen-jagen-2");
  await teacher.ok("DELETE", "library/task?path=java/bienen-jagen-2");
  assert.equal((await list()).length, 1);
});
await check("git: only with a key; what was made in the browser is there", async () => {
  assert.notEqual((await git(folder, "clone", base + "git/library.git", "no")).code, 0);
  assert.notEqual((await git(folder, "clone", withKey("cb-" + "a".repeat(32)), "no")).code, 0);
  assert.notEqual((await git(folder, "clone", withKey("password-a"), "no")).code, 0, "not the password");
  ({ key } = await teacher.ok("POST", "keys", { name: "Laptop" }));
  await gitOk(folder, "clone", withKey(key), "here");
  assert.deepEqual(fs.readdirSync(path.join(here, "java/bienen-jagen")).sort(), ["solution", "start", "task.md", "tests"]);
  assert.equal(fs.readFileSync(path.join(here, "java/bienen-jagen/task.md"), "utf8"), "---\ntitle: Bienen jagen!\ntype: java\nlibraries: scratch, junit\n---\n\nSchreibe **los**.\n");
  assert.equal(fs.readFileSync(path.join(here, "java/bienen-jagen/solution/Solution.java"), "utf8"), "SECRET\n");
  assert.match(await gitOk(here, "log", "--format=%an %s"), /Ada Bienen jagen! \(made in the browser\)/);
  const { keys } = await teacher.ok("GET", "library");
  assert.equal(keys.length, 1);
  assert.ok(keys[0].used && !JSON.stringify(keys).includes(key));
});
await check("a push: new and changed tasks, and git says what is wrong", async () => {
  put(here, { "README.md": "my tasks", "python/würfel/task.md": "# Würfeln\n\nWirf.\n", "python/würfel/start/main.py": "print(1)\n", "python/würfel/solution/main.py": "print(6)\n", "python/würfel/notes.txt": "for me", "python/würfel/start/.gitkeep": "", "leer/task.md": "x", "java/bienen-jagen/start/Bee.java": "class Bee { int x; }\n" });
  await gitOk(here, "add", "-A");
  await gitOk(here, "commit", "-m", "mehr");
  const text = await gitOk(here, "push", "origin", "main");
  assert.match(text, /3 Aufgaben in deiner Bibliothek/);
  assert.match(text, /leer: nichts in start/);
  const all = await list();
  assert.deepEqual(all.map(t => [t.path, t.title, t.type, t.problems.map(x => x.code)]), [["leer", "leer", "java", ["empty"]], ["java/bienen-jagen", "Bienen jagen!", "java", []], ["python/würfel", "Würfeln", "python", []]]);
  assert.equal((await own("java/bienen-jagen")).files["Bee.java"], "class Bee { int x; }\n");
  // the same name in solution/: what it should become
  const { files, solution, roles } = await own("python/würfel");
  assert.deepEqual([files, solution, roles], [{ "main.py": "print(1)\n" }, { files: { "main.py": "print(6)\n" }, assets: {} }, {}]);
});
await check("sprites with blocks, collections and a tutorial: blocks are text", async () => {
  put(here, { "bloecke/meer/task.md": "---\ntitle: Meer\ntype: blockflow\nassets: server, Meerestiere, Fehlt\n---\n", "bloecke/meer/start/Fisch/code.scratch": "{}", "bloecke/meer/given/tutorial.md": "# Los\n" });
  await gitOk(here, "add", "-A");
  await gitOk(here, "commit", "-m", "meer");
  await gitOk(here, "push", "origin", "main");
  const { files, roles, offer, problems, ...rest } = await own("bloecke/meer"), { id } = await teacher.ok("POST", "collections", { name: "Meerestiere" });
  assert.deepEqual([Object.keys(files).sort(), roles["tutorial.md"]], [["Fisch/code.scratch", "tutorial.md"], "readonly"]);
  // a collection is named in task.md; one that is not there is told
  assert.deepEqual([offer, problems.map(x => [x.code, x.file])], [{ server: true, collections: [] }, [["collection", "Meerestiere"], ["collection", "Fehlt"]]]);
  assert.deepEqual((await own("bloecke/meer")).offer, { server: true, collections: [id] });
  await teacher.ok("PUT", "library/task", { ...rest, files, roles, from: "bloecke/meer", path: "bloecke/meer", offer: { server: false, collections: [id] } });
  await gitOk(here, "pull");
  assert.match(fs.readFileSync(path.join(here, "bloecke/meer/task.md"), "utf8"), /^assets: Meerestiere$/m);
  await gitOk(here, "rm", "-rq", "bloecke");
  await gitOk(here, "commit", "-m", "ohne meer");
  await gitOk(here, "push", "origin", "main");
});
await check("a picture in template/: the template for a drawing, through git and back", async () => {
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
  put(here, { "modelle/rad/task.md": "---\ntitle: Rad\ntype: openscad\n---\n\nBaue es nach.\n", "modelle/rad/start/main.scad": "cube(1);\n", "modelle/rad/template/rad.png": png });
  await gitOk(here, "add", "-A");
  await gitOk(here, "commit", "-m", "Rad");
  await gitOk(here, "push", "origin", "main");
  const found = await own("modelle/rad");
  assert.deepEqual([found.libraries, found.roles, Object.keys(found.assets)], [["openscad"], { "rad.png": "target" }, ["rad.png"]]);
  await teacher.ok("PUT", "library/task", { ...found, from: found.path, text: "Baue es genau nach." });
  await gitOk(here, "pull", "--rebase", "origin", "main");
  assert.deepEqual(fs.readFileSync(path.join(here, "modelle/rad/template/rad.png")), png);
  // out of the way of what follows
  await gitOk(here, "rm", "-r", "--quiet", "modelle");
  await gitOk(here, "commit", "-m", "ohne Rad");
  await gitOk(here, "push", "origin", "main");
});
await check("both at once: git asks for a pull, the browser does not overwrite unasked", async () => {
  const before = await own("python/würfel");
  await teacher.ok("PUT", "library/task", { ...before, from: before.path, files: { "main.py": "print(2)\n" }, text: "Wirf zweimal." });
  put(here, { "leer/start/A.java": "class A { }\n" });
  await gitOk(here, "add", "-A");
  await gitOk(here, "commit", "-m", "A");
  assert.match((await git(here, "push", "origin", "main")).text, /rejected/);
  assert.notEqual((await git(here, "push", "--force", "origin", "main")).code, 0, "nothing gets lost by force");
  await gitOk(here, "pull", "--rebase", "origin", "main");
  assert.equal(fs.readFileSync(path.join(here, "python/würfel/start/main.py"), "utf8"), "print(2)\n");
  assert.equal(fs.readFileSync(path.join(here, "python/würfel/solution/main.py"), "utf8"), "print(6)\n", "the solution stays");
  assert.equal(fs.readFileSync(path.join(here, "python/würfel/notes.txt"), "utf8"), "for me");
  await gitOk(here, "push", "origin", "main");
  await teacher.no("changed", "PUT", "library/task", { ...before, from: before.path });
  await teacher.ok("PUT", "library/task", { ...before, version: null, from: before.path });
  assert.equal((await own("python/würfel")).text, "Wirf.");
  const now = await own("python/würfel"), count = async () => (await gitOk(path.join(folder, "data/libraries", data.get("SELECT id FROM users WHERE name = 'Ada'").id + ".git"), "rev-list", "--count", "main")).trim(), commits = await count();
  await teacher.ok("PUT", "library/task", { ...now, from: now.path });
  assert.equal(await count(), commits, "nothing has changed, so there is no commit");
  await teacher.ok("PUT", "library/task", { ...now, from: now.path, solution: { files: { "main.py": "print(66)\n", "no.py": "x" } } });
  assert.deepEqual((await own("python/würfel")).solution.files, { "main.py": "print(66)\n" });
  await teacher.ok("PUT", "library/task", { ...now, version: null, from: now.path, solution: undefined });
  assert.equal((await own("python/würfel")).solution, undefined);
  await teacher.ok("PUT", "library/task", { ...now, version: null, from: now.path });
});
await check("another folder: with everything in it; not into another task, not over one", async () => {
  const t = await own("python/würfel");
  for (const to of ["leer", "leer/x", "java/bienen-jagen/start/y"]) await teacher.no("folderTaken", "PUT", "library/task", { ...t, from: t.path, path: to });
  for (const to of ["../x", "a/.git/b", "a//b", ".x", "x.", "con/a", "a\nb"]) await teacher.no("folder", "PUT", "library/task", { ...t, from: t.path, path: to });
  assert.equal((await teacher.ok("PUT", "library/task", { ...t, from: t.path, path: "10/zufall/würfel 1" })).path, "10/zufall/würfel 1");
  await gitOk(here, "pull", "origin", "main");
  assert.equal(fs.readFileSync(path.join(here, "10/zufall/würfel 1/notes.txt"), "utf8"), "for me");
  assert.ok(!fs.existsSync(path.join(here, "python/würfel/task.md")));
});
await check("into classes; a newer version is told and taken over, and what students wrote stays", async () => {
  await teacher.no("noClass", "POST", "library/assign", { path: "java/bienen-jagen", classes: [] });
  await other.no("missing", "POST", "library/assign", { path: "java/bienen-jagen", classes: [room] });
  const [a, b] = await teacher.ok("POST", "library/assign", { path: "java/bienen-jagen", classes: [room, room2], published: true, due: Date.now() + 1e6 });
  const seen = await student.ok("GET", `tasks/${a.id}`);
  assert.equal(seen.files["Solution.java"], undefined);
  assert.equal(seen.library, undefined);
  // the solution of a file reaches the teacher, never a student: not in the task, the project, or when the task is gone
  const [c] = await teacher.ok("POST", "library/assign", { path: "10/zufall/würfel 1", classes: [room], published: true }), secret = JSON.stringify("print(6)\n");
  assert.equal((await teacher.ok("GET", `tasks/${c.id}`)).solution.files["main.py"], "print(6)\n");
  await student.ok("PUT", "projects/q", { name: "x", task: c.id, changes: null });
  for (const address of [`tasks/${c.id}`, "projects/q", "projects", "classes"]) assert.ok(!JSON.stringify(await student.ok("GET", address)).includes(secret), address);
  await teacher.ok("DELETE", `tasks/${c.id}`);
  const free = await student.ok("GET", "projects/q");
  assert.deepEqual([free.files, free.solution], [{ "main.py": "print(1)\n" }, undefined]);
  assert.equal(seen.title, "Bienen jagen!");
  await student.ok("PUT", "projects/p", { name: "x", task: a.id, changes: { version: 1, files: { "Bee.java": "mine" }, assets: {}, removed: [], written: {}, places: [] } });
  const isNewer = async () => (await teacher.ok("GET", `classes/${room}`)).tasks.find(t => t.id === a.id).isNewer;
  assert.equal(await isNewer(), false);
  // a folder that was moved is still the same task
  await gitOk(here, "mv", "java/bienen-jagen", "java/bienen");
  await gitOk(here, "commit", "-m", "Ordner");
  await gitOk(here, "push", "origin", "main");
  assert.equal(await isNewer(), false);
  assert.deepEqual((await list()).find(t => t.path === "java/bienen").uses.map(u => u.className).sort(), ["10a", "10b"]);
  await teacher.ok("POST", `tasks/${a.id}/update`);
  put(here, { "java/bienen/task.md": "---\ntitle: Bienen 2\nlevel: 3\ntype: java\n---\nNeu.\n" });
  await gitOk(here, "commit", "-am", "neu");
  await gitOk(here, "push", "origin", "main");
  assert.equal(await isNewer(), true);
  await other.no("missing", "POST", `tasks/${a.id}/update`);
  await student.no("missing", "POST", `tasks/${a.id}/update`);
  await teacher.ok("POST", `tasks/${a.id}/update`);
  assert.equal(await isNewer(), false);
  const now = await teacher.ok("GET", `tasks/${a.id}`), work = await student.ok("GET", "projects/p");
  assert.deepEqual([now.title, now.text, now.libraries, now.library.path], ["Bienen 2", "Neu.", undefined, "java/bienen"]);
  assert.ok(now.due);
  assert.deepEqual([work.name, work.changes.files["Bee.java"]], ["Bienen 2", "mine"]);
  assert.equal((await teacher.ok("GET", `tasks/${b.id}`)).title, "Bienen jagen!");
});
await check("a task of a class goes into the library, and back again after changes", async () => {
  const { id } = await teacher.ok("POST", `classes/${room}/tasks`, { ...project, title: "Neu hier", published: false });
  assert.equal((await teacher.ok("GET", `tasks/${id}`)).library, null);
  assert.equal((await teacher.ok("POST", `tasks/${id}/library`)).path, "java/neu-hier");
  const task = await teacher.ok("GET", `tasks/${id}`);
  await teacher.ok("PUT", `tasks/${id}`, { ...task, text: "besser" });
  await teacher.ok("POST", `tasks/${id}/library`);
  const item = await own("java/neu-hier");
  assert.equal(item.text, "besser");
  await teacher.ok("PUT", "library/task", { ...item, from: item.path, text: "ganz anders" });
  await teacher.no("changed", "POST", `tasks/${id}/library`);
  await teacher.ok("POST", `tasks/${id}/library`, { isForced: true });
  assert.equal((await own("java/neu-hier")).text, "besser");
  // lines of task.md that the browser does not know stay
  const bees = await own("java/bienen");
  await teacher.ok("PUT", "library/task", { ...bees, from: bees.path, text: "Los." });
  await gitOk(here, "pull", "origin", "main");
  assert.match(fs.readFileSync(path.join(here, "java/bienen/task.md"), "utf8"), /^level: 3$/m);
});
await check("the backup has the libraries; put in place, they are there again", async () => {
  const file = path.join(folder, "backup.sqlite"), next = path.join(folder, "next");
  await data.backup(file);
  assert.equal(data.get("SELECT count(*) AS n FROM bundles").n, 0);
  fs.mkdirSync(next);
  fs.copyFileSync(file, path.join(next, "codebude.sqlite"));
  const again = await start(next), me = person(again.base);
  await me.ok("POST", "login", { name: "Ada", password: "password-a" });
  assert.deepEqual(await me.ok("GET", "library"), await teacher.ok("GET", "library"));
  await gitOk(folder, "clone", withKey(key, again.base), "there");
  assert.equal(await gitOk(there, "rev-parse", "HEAD"), await gitOk(here, "rev-parse", "HEAD"));
  await again.server.close();
  again.server.closeAllConnections();
  again.data.close();
  await data.tidy();
  assert.equal((await list()).length, 4);
});
await check("a key that was taken back, a new password by the admin, an account that goes", async () => {
  const { keys } = await teacher.ok("GET", "library");
  await other.no("missing", "DELETE", `keys/${keys[0].id}`);
  await teacher.ok("DELETE", `keys/${keys[0].id}`);
  assert.notEqual((await git(here, "fetch", "origin")).code, 0);
  const theirs = await other.ok("POST", "keys", { name: "PC" }), ben = (await teacher.ok("GET", "admin")).teachers.find(t => t.name === "Ben");
  await gitOk(folder, "clone", withKey(theirs.key), "empty");
  put(path.join(folder, "empty"), { "a/task.md": "# A", "a/start/A.java": "class A { }" });
  await gitOk(path.join(folder, "empty"), "add", "-A");
  await gitOk(path.join(folder, "empty"), "commit", "-m", "A");
  assert.match(await gitOk(path.join(folder, "empty"), "push", "origin", "HEAD:refs/heads/master"), /nur den Zweig main/);
  await gitOk(path.join(folder, "empty"), "push", "origin", "HEAD:main");
  assert.equal((await other.ok("GET", "library")).tasks.length, 1);
  await teacher.ok("POST", `admin/teachers/${ben.id}/password`);
  assert.notEqual((await git(path.join(folder, "empty"), "fetch", "origin")).code, 0);
  assert.equal(fs.readdirSync(path.join(folder, "data/libraries")).length, 2);
  await teacher.ok("DELETE", `admin/teachers/${ben.id}`);
  assert.equal(fs.readdirSync(path.join(folder, "data/libraries")).length, 1);
});
await check("strange addresses and requests", async () => {
  const { key: k } = await teacher.ok("POST", "keys", { name: "x" }), auth = { authorization: "Basic " + Buffer.from("git:" + k).toString("base64") };
  for (const p of ["git/library.git/HEAD", "git/library.git/objects/info/packs", "git/../api/me/info/refs", "git/x.git/info/refs?service=git-upload-pack", "git/library.git/info/refs?service=git-upload-archive", "git/library.git/info/refs"]) assert.equal((await fetch(base + p, { headers: auth })).status, 404, p);
  assert.equal((await fetch(base + "git/library.git/git-receive-pack", { method: "POST", headers: auth, body: "0000" })).status, 415);
  for (const p of ["../x", "__proto__", "java", ""]) await teacher.no("missing", "GET", "library/task?path=" + encodeURIComponent(p));
  assert.deepEqual(errors, []);
});
server.close();
server.closeAllConnections();
data.close();
fs.rmSync(folder, { recursive: true, force: true });
console.log(failed ? `${failed} failed` : "all fine");
process.exit(failed ? 1 : 0);
