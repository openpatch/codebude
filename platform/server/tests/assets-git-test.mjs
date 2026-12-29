// node platform/server/tests/assets-git-test.mjs: the collections of assets with the real git: clone, push, pull, what is refused, new names, a server that stopped in the middle, backups. Needs no browser.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Data } from "../src/server/data.js";
import { createServer } from "../src/server/server.js";

const folder = fs.mkdtempSync(path.join(os.tmpdir(), "codebude-assets-git-")), app = path.join(folder, "app"), errors = [];
fs.mkdirSync(app);
fs.writeFileSync(path.join(app, "index.html"), "<html><head></head></html>");
const data = new Data(path.join(folder, "data")), server = createServer({ data, app, setupCode: "letmein", log: { error: e => errors.push(e) } });
await new Promise(done => server.listen(0, "127.0.0.1", done));
const base = `http://127.0.0.1:${server.address().port}/`;
let failed = 0;
async function check(name, job) {
  try {
    await job();
    console.log("ok      " + name);
  } catch (e) {
    failed++;
    console.log("FAILED  " + name + "\n" + String(e.stack ?? e).split("\n").slice(0, 14).join("\n"));
  }
}
const person = () => {
  let cookie = "";
  return async (method, address, body) => {
    const answer = await fetch(base + "api/" + address, { method, headers: { cookie, ...method === "GET" ? {} : { "content-type": "application/json" } }, body: method === "GET" ? undefined : JSON.stringify(body ?? {}) }), set = answer.headers.get("set-cookie");
    if (set) cookie = set.split(";")[0];
    const value = await answer.json();
    assert.equal(answer.status, 200, `${method} ${address}: ${JSON.stringify(value)}`);
    return value;
  };
};
/** git as on a teacher's computer: { code, text }. */
const git = (where, ...args) => new Promise(done => execFile("git", args, { cwd: where, env: { PATH: process.env.PATH, HOME: folder, LC_ALL: "C", GIT_CONFIG_NOSYSTEM: "1", GIT_TERMINAL_PROMPT: "0", GIT_AUTHOR_NAME: "x", GIT_AUTHOR_EMAIL: "x@x.invalid", GIT_COMMITTER_NAME: "x", GIT_COMMITTER_EMAIL: "x@x.invalid" } }, (e, out, err) => done({ code: e ? e.code ?? 1 : 0, text: out + err })));
const gitOk = async (...what) => {
  const { code, text } = await git(...what);
  assert.equal(code, 0, `git ${what.slice(1).join(" ")}: ${text}`);
  return text;
};
const put = (where, files) => { for (const [p, content] of Object.entries(files)) {
  fs.mkdirSync(path.dirname(path.join(where, p)), { recursive: true });
  fs.writeFileSync(path.join(where, p), content);
} };
const push = async (message = "x") => {
  await gitOk(here, "add", "-A");
  await gitOk(here, "commit", "-m", message);
  return git(here, "push", "origin", "main");
};
const pushOk = async () => {
  const { code, text } = await push();
  assert.equal(code, 0, text);
  return text;
};
const refused = async pattern => {
  const { code, text } = await push();
  assert.notEqual(code, 0, text);
  assert.match(text, pattern);
  await gitOk(here, "reset", "--hard", "origin/main");
};
const b64 = text => Buffer.from(text).toString("base64"), here = path.join(folder, "here"), withKey = (key, which = "assets") => base.replace("//", `//git:${key}@`) + `git/${which}.git`;
const admin = person(), anna = person();
await admin("POST", "setup", { code: "letmein", name: "Admin", password: "admin-password" });
const { password } = await admin("POST", "admin/teachers", { name: "Anna" });
await anna("POST", "login", { name: "Anna", password });
await anna("POST", "password", { old: password, password: "anna-password" });
const { id: room } = await anna("POST", "classes", { name: "9a" }), { key } = await anna("POST", "keys", { name: "laptop" }), { key: adminKey } = await admin("POST", "keys", { name: "pc" });
const { id: sea } = await anna("POST", "collections", { name: "Sea" });
await anna("POST", `collections/${sea}/files`, { files: { "costumes/Fish/Dorsch ä.svg": b64("<svg/>"), "files/tides.csv": b64("a,b") } });
const { id: task } = await anna("POST", `classes/${room}/tasks`, { files: { "main.py": "1" }, assets: {}, libraries: ["python"], title: "T", text: "", published: true, offer: { server: false, collections: [sea] } });
const collections = async () => Object.fromEntries((await anna("GET", "collections")).map(c => [c.name, c])), pathsOf = async id => (await anna("GET", "collections/" + id)).files.map(f => f.path);
const user = data.get("SELECT id FROM users WHERE name = 'Anna'").id, repository = path.join(folder, "data/asset-repositories", user + ".git"), files = path.join(folder, "data/collections", user);

try {
  await check("only with a key; what was made in the browser is there", async () => {
    for (const address of [base + "git/assets.git", withKey("cb-" + "a".repeat(32)), withKey("anna-password")]) assert.notEqual((await git(folder, "clone", address, "no")).code, 0);
    await gitOk(folder, "clone", withKey(key), "here");
    assert.equal(fs.readFileSync(path.join(here, "Sea/costumes/Fish/Dorsch ä.svg"), "utf8"), "<svg/>");
    assert.ok(fs.existsSync(path.join(here, "README.md")));
    assert.match(await gitOk(here, "log", "--format=%an %s"), /^Anna Sea \(changed in the browser\)$/m);
    // everybody has their own
    await gitOk(folder, "clone", withKey(adminKey), "admin");
    assert.ok(!fs.existsSync(path.join(folder, "admin/Sea")));
    // looking again changes nothing
    const commit = await gitOk(here, "rev-parse", "HEAD");
    await gitOk(here, "pull");
    assert.equal(await gitOk(here, "rev-parse", "HEAD"), commit);
  });
  await check("a push: new collections, new and changed files; git says what is left out", async () => {
    const picture = randomBytes(5000);
    put(here, { "Sky/costumes/Birds/owl.png": picture, "Sky/sprites/Star/star.svg": "<svg/>", "Sky/sprites/Star/code.scratch": "{}", "Sky/notes.txt": "x", "Sea/files/tides.csv": "c,d", "docs/README.md": "mine", ".gitignore": "*.tmp", "a,b/files/x.txt": "x" });
    const text = await pushOk();
    assert.match(text, /3 collections with 6 files/);
    assert.match(text, /2 files are only in git/);
    assert.match(text, /Sky\/notes\.txt: in a collection for blocks/);
    assert.match(text, /a,b\/files\/x\.txt: this name/);
    const all = await collections();
    assert.deepEqual(Object.keys(all).sort(), ["Sea", "Sky", "docs"]);
    assert.equal(all.Sea.id, sea);
    assert.deepEqual(await pathsOf(all.Sky.id), ["costumes/Birds/owl.png", "sprites/Star/code.scratch", "sprites/Star/star.svg"]);
    assert.ok(fs.readFileSync(path.join(files, "Sky/costumes/Birds/owl.png")).equals(picture));
    assert.equal(fs.readFileSync(path.join(files, "Sea/files/tides.csv"), "utf8"), "c,d");
    // the new collection has got an id on the disk; this is no reason to have to pull
    put(here, { "Sky/files/more.txt": "more", ".gitattributes": "* text eol=crlf\n", "Sky/files/lines.txt": "a\nb\n" });
    await pushOk();
    assert.equal(fs.readFileSync(path.join(files, "Sky/files/lines.txt"), "utf8"), "a\nb\n");
    assert.equal((await collections()).Sky.id, all.Sky.id);
    await gitOk(here, "rm", "-q", ".gitattributes", "Sky/files/lines.txt", "Sky/files/more.txt");
    await pushOk();
    // what is only in git stays there
    await gitOk(here, "pull");
    assert.ok(fs.existsSync(path.join(here, "Sky/notes.txt")));
  });
  await check("both at once: git asks for a pull, and nothing is lost", async () => {
    await anna("POST", `collections/${sea}/change`, { move: [{ from: "costumes/Fish/Dorsch ä.svg", to: "costumes/Cod.svg" }] });
    await anna("POST", `collections/${sea}/files`, { files: { "sounds/splash.wav": b64("RIFF"), "files/ignored.tmp": b64("x") } }); // .gitignore is for the computer, not for what is here
    put(here, { "Sea/files/new.csv": "1" });
    const { code, text } = await push();
    assert.notEqual(code, 0);
    assert.match(text, /rejected/);
    assert.notEqual((await git(here, "push", "--force", "origin", "main")).code, 0);
    await gitOk(here, "pull", "--rebase", "origin", "main");
    await gitOk(here, "push", "origin", "main");
    assert.deepEqual(await pathsOf(sea), ["costumes/Cod.svg", "files/ignored.tmp", "files/new.csv", "files/tides.csv", "sounds/splash.wav"]);
    assert.ok(!fs.existsSync(path.join(here, "Sea/costumes/Fish")) && fs.existsSync(path.join(here, "Sea/costumes/Cod.svg")));
  });
  await check("a folder with a new name is the same collection for the tasks", async () => {
    await anna("POST", `collections/${sea}/change`, { remove: ["files/ignored.tmp"] });
    await gitOk(here, "pull");
    fs.renameSync(path.join(here, "Sea"), path.join(here, "Ocean"));
    put(here, { "Ocean/files/extra.csv": "2" });
    await pushOk();
    const { Ocean, Sea } = await collections();
    assert.deepEqual([Ocean.id, Ocean.tasks, Sea], [sea, 1, undefined]);
    assert.ok((await pathsOf(sea)).includes("files/extra.csv"));
    await anna("PATCH", "collections/" + sea, { name: "Sea" });
    await gitOk(here, "pull");
    assert.ok(fs.existsSync(path.join(here, "Sea/files/extra.csv")) && !fs.existsSync(path.join(here, "Ocean")));
  });
  await check("what cannot be is refused as a whole", async () => {
    const before = await collections(), { id: all } = await admin("POST", "collections", { name: "School" });
    await admin("PATCH", "collections/" + all, { everybody: true });
    put(here, { "School/files/a.txt": "a", "Sea/files/b.txt": "b" });
    await refused(/already a collection for everybody with the name School/);
    fs.symlinkSync("/etc/passwd", path.join(here, "Sea/files/link.txt"));
    await refused(/link\.txt is a link/);
    put(here, { "Sea/files/large.bin": randomBytes(20 * 2 ** 20 + 1) });
    await refused(/large\.bin is larger than 20 MB/);
    put(here, Object.fromEntries(Array.from({ length: 2001 }, (_, i) => [`Many/files/${i}.txt`, "x"])));
    await refused(/Many has more than 2000 files/);
    assert.match((await git(here, "push", "origin", "main:other")).text, /only the branch main/);
    assert.notEqual((await git(here, "push", "origin", ":main")).code, 0);
    const { School, ...after } = await collections();
    assert.deepEqual([after, School.canFill], [before, false]);
  });
  await check("not more than there is space for", async () => {
    const real = data.spaceOf;
    data.spaceOf = () => 300 * 2 ** 20 - 1000;
    try {
      put(here, { "Sea/files/noise.bin": randomBytes(5000) });
      await refused(/you have 0\.0 MB left/);
    } finally { data.spaceOf = real; }
  });
  await check("a server that stopped after a push does the rest later; what cannot be done has not been pushed", async () => {
    const commit = await gitOk(here, "rev-parse", "HEAD");
    put(here, { "Sea/files/late.txt": "late" });
    // git cannot write into this folder
    fs.writeFileSync(path.join(repository, "index.lock"), "");
    await push();
    fs.rmSync(path.join(repository, "index.lock"));
    assert.match(errors.splice(0).map(String).join(), /index\.lock/);
    assert.equal((await gitOk(folder, "--git-dir=" + repository, "rev-parse", "main")).trim(), commit.trim());
    // as if it had stopped before it could do anything
    await gitOk(here, "push", "origin", "main");
    await gitOk(folder, "--git-dir=" + repository, "update-ref", "refs/codebude/applied", commit.trim());
    fs.rmSync(path.join(files, "Sea/files/late.txt"));
    await gitOk(folder, "--git-dir=" + repository, "read-tree", commit.trim());
    await gitOk(here, "pull");
    assert.ok((await pathsOf(sea)).includes("files/late.txt"));
    assert.ok(fs.existsSync(path.join(here, "Sea/files/late.txt")));
    assert.ok(!(await gitOk(here, "ls-remote", "origin")).includes("applied"));
  });
  await check("a folder that is gone: the collection too, unless a task offers it", async () => {
    await gitOk(here, "rm", "-rq", "Sea", "Sky");
    await pushOk();
    const { Sea, Sky } = await collections();
    assert.deepEqual([Sky, Sea.size, Sea.tasks], [undefined, 0, 1]);
    assert.deepEqual((await anna("GET", "tasks/" + task)).offer, { server: false, collections: [sea] });
    put(here, { "Sea/costumes/again.svg": "<svg/>" });
    await pushOk();
    assert.deepEqual(await pathsOf(sea), ["costumes/again.svg"]);
  });
  await check("a backup has the repository, too; it goes with its teacher", async () => {
    fs.mkdirSync(path.join(folder, "again"));
    await data.backup(path.join(folder, "again/codebude.sqlite"));
    const again = new Data(path.join(folder, "again"));
    assert.equal(again.get("SELECT count(*) AS n FROM bundles").n, 0);
    assert.equal((await gitOk(folder, "--git-dir=" + path.join(folder, "again/asset-repositories", user + ".git"), "rev-parse", "main")).trim(), (await gitOk(here, "rev-parse", "HEAD")).trim());
    again.close();
    // the library of tasks is another one
    await gitOk(folder, "clone", withKey(key, "library"), "library");
    assert.ok(!fs.existsSync(path.join(folder, "library/Sea")));
    await anna("DELETE", "classes/" + room);
    await admin("DELETE", "admin/teachers/" + user);
    assert.ok(!fs.existsSync(repository));
  });
  assert.deepEqual(errors, []);
} finally {
  server.close();
  server.closeAllConnections();
  data.close();
  fs.rmSync(folder, { recursive: true, force: true });
}
console.log(failed ? `${failed} failed` : "all fine");
process.exit(failed ? 1 : 0);
