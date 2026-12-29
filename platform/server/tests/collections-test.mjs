// node platform/server/tests/collections-test.mjs: collections of assets: who may see, fill and offer them, what a project can choose from, space, tidying and backups. Needs no browser.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { Data } from "../src/server/data.js";
import { createServer } from "../src/server/server.js";
import { addressOfList, collectionsIn, isLocal, load } from "../src/server/remote.js";
import { assets as listAssets } from "../../../packages/cli/src/assets.js";
import { contentsOf, openSources, placesOf, aroundOf, planImport, portions } from "../src/web/lib/collections.js";

const folder = fs.mkdtempSync(path.join(os.tmpdir(), "codebude-collections-")), app = path.join(folder, "app"), errors = [];
fs.mkdirSync(path.join(app, "asset-library"), { recursive: true });
fs.writeFileSync(path.join(app, "index.html"), "<html><head></head></html>");
fs.writeFileSync(path.join(app, "asset-library/library.json"), JSON.stringify({ costumes: { tags: [{ key: "animals", label: { en: "Animals", de: "Tiere" } }], library: [{ name: "cat", url: "costumes/cat.svg", tags: ["animals"] }] } }));
const github = { git: `file://${folder}/hub/`, files: "" };
const data = new Data(path.join(folder, "data")), server = createServer({ data, app, setupCode: "letmein", isLocalFine: true, github, log: { error: e => errors.push(e) } });
await new Promise(done => server.listen(0, "127.0.0.1", done));
const base = `http://127.0.0.1:${server.address().port}/`;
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
const person = () => {
  let cookie = "";
  const raw = (method, address, body, headers = {}) => fetch(base + "api/" + address, { method, headers: { cookie, ...headers, ...method === "GET" ? {} : { "content-type": "application/json" } }, body: method === "GET" ? undefined : JSON.stringify(body ?? {}) });
  const ask = async (...what) => {
    const answer = await raw(...what), set = answer.headers.get("set-cookie");
    if (set) cookie = set.split(";")[0];
    return { status: answer.status, value: await answer.json() };
  };
  return Object.assign(ask, { raw, async ok(...what) {
    const { status, value } = await ask(...what);
    assert.equal(status, 200, `${what.slice(0, 2).join(" ")}: ${JSON.stringify(value)}`);
    return value;
  } });
};
const status = async (who, ...what) => (await who.raw(...what)).status, b64 = text => Buffer.from(text).toString("base64"), at = (c, p) => `assets/${c}/${encodeURIComponent(p)}`;
const names = library => Object.fromEntries(Object.entries(library).map(([k, v]) => [k, (v.library ?? v).map(e => e.name).sort()]).filter(([, v]) => v.length));
const admin = person(), anna = person(), ben = person(), student = person(), stranger = person(), nobody = person();
await admin.ok("POST", "setup", { code: "letmein", name: "Admin", password: "admin-password" });
for (const [who, name] of [[anna, "Anna"], [ben, "Ben"]]) {
  const { password } = await admin.ok("POST", "admin/teachers", { name });
  await who.ok("POST", "login", { name, password });
  await who.ok("POST", "password", { old: password, password: name + "-password" });
}
const classes = {};
for (const [who, pupil, name] of [[anna, student, "9a"], [ben, stranger, "9b"]]) {
  const { id } = await who.ok("POST", "classes", { name }), { code } = await who.ok("GET", "classes/" + id);
  classes[name] = id;
  await pupil.ok("POST", "join", { code });
}
const project = { files: { "main.py": "print(1)\n" }, assets: {}, libraries: ["python"], text: "", published: true }, give = (who, room, more) => who.ok("POST", `classes/${room}/tasks`, { ...project, title: "T", ...more });
const { id: sea } = await anna.ok("POST", "collections", { name: "Sea", type: "blocks" });

/** Another server, with an asset library in a folder. */
const far = path.join(folder, "far"), farHits = [], farServer = http.createServer((request, response) => {
  farHits.push(request);
  const name = decodeURIComponent(request.url.slice(1)), file = path.join(far, name);
  if (name === "moved.json") return response.writeHead(302, { location: "/library.json" }).end();
  if (name === "round") return response.writeHead(302, { location: "/round" }).end();
  if (!fs.existsSync(file)) return response.writeHead(404).end();
  const bytes = fs.readFileSync(file), tag = `"${bytes.length}-${fs.statSync(file).mtimeMs}"`;
  if (request.headers["if-none-match"] === tag) return response.writeHead(304).end();
  response.writeHead(200, { etag: tag }).end(bytes);
});
await new Promise(done => farServer.listen(0, "127.0.0.1", done));
const farAt = github.files = `http://127.0.0.1:${farServer.address().port}/`, farFile = (name, text) => {
  fs.mkdirSync(path.dirname(path.join(far, name)), { recursive: true });
  fs.writeFileSync(path.join(far, name), text);
}, listFar = () => {
  const { log } = console;
  console.log = () => { };
  try { assert.equal(listAssets([far], "assets"), 0); } finally { console.log = log; }
}, refresh = async (who, id) => {
  let r = await who.ok("POST", `collections/${id}/update`, { isStart: true });
  while (!r.isDone) r = await who.ok("POST", `collections/${id}/update`, {});
  return [r.added, r.changed, r.removed, r.failed];
};

try {
  await check("what goes in, and where", async () => {
    await anna.ok("POST", `collections/${sea}/files`, { files: { "costumes/Fish/Cod.svg": b64("<svg/>"), "costumes/Kelp.png": b64("kelp"), "sounds/Splash.wav": b64("RIFF"), "files/Tides/2025.csv": b64("a,b"), "sprites/Crab/crab.svg": b64("<svg/>"), "sprites/Crab/code.scratch": b64("{}") } });
    for (const p of ["Cod.svg", "costumes/Cod.exe", "costumes/../x.svg", "/costumes/x.svg", "sprites/crab.svg", "costumes/.x.svg", "sounds/a.svg", "other/a.svg", "constructor/a.svg"]) assert.equal(await status(anna, "POST", `collections/${sea}/files`, { files: { [p]: b64("x") } }), 400, p);
    assert.equal(await status(anna, "POST", `collections/${sea}/files`, { files: { "files/big.bin": Buffer.alloc(20 * 2 ** 20 + 1).toString("base64") } }), 413);
    const [c] = await anna.ok("GET", "collections");
    assert.equal(c.type, "blocks");
    assert.deepEqual([c.name, c.counts, c.everybody, c.canFill, c.tasks], ["Sea", { pictures: 0, costumes: 2, backdrops: 0, sounds: 1, sprites: 1, files: 1 }, false, true, 0]);
    for (const name of ["", "a, b", "Server", "none", "a/b", ".x", "x.", "con", "a?"]) assert.equal(await status(anna, "POST", "collections", { name }), 400, name);
    assert.equal(await status(anna, "POST", "collections", { name: "Sea" }), 409);
  });
  await check("addresses that are not in the internet", async () => {
    for (const a of ["127.0.0.1", "10.1.2.3", "172.20.0.1", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "::1", "::", "fe80::1", "fd00::1", "::ffff:127.0.0.1", "::ffff:8.8.8.8", "64:ff9b::7f00:1", "2002:7f00:1::", "2001:0:1::"]) assert.equal(isLocal(a), true, a);
    for (const a of ["8.8.8.8", "140.82.121.4", "172.32.0.1", "2606:50c0:8000::153", "2a01:4f8::1"]) assert.equal(isLocal(a), false, a);
    const code = async (address, more) => load(address, more).then(() => "ok", e => e.code);
    for (const a of [farAt, farAt.replace("127.0.0.1", "localhost"), farAt.replace("127.0.0.1", "2130706433"), farAt.replace("127.0.0.1", "0x7f.1"), "http://[::1]/", "http://[::ffff:127.0.0.1]/"]) assert.equal(await code(a), "remoteLocal", a);
    assert.equal(farHits.length, 0);
    for (const a of ["file:///etc/passwd", "ftp://example.org/x", "http://me:secret@example.org/", "nothing"]) assert.equal(await code(a), "remote", a);
    assert.equal(await code(farAt + "round", { isLocalFine: true }), "remote");
  });
  await check("what somebody types as an address", async () => {
    for (const [typed, address] of [["example.org/assets", "https://example.org/assets/library.json"], [" http://example.org/a/list.json#x ", "http://example.org/a/list.json"], ["https://example.org", "https://example.org/library.json"],
      ["https://github.com/some/assets", "https://raw.githubusercontent.com/some/assets/HEAD/library.json"], ["https://github.com/some/assets.git", "https://raw.githubusercontent.com/some/assets/HEAD/library.json"], ["https://github.com/some/assets/tree/main/de", "https://raw.githubusercontent.com/some/assets/main/de/library.json"], ["https://github.com/some/assets/blob/main/de/library.json", "https://raw.githubusercontent.com/some/assets/main/de/library.json"]]) assert.equal(addressOfList(typed), address);
    assert.throws(() => addressOfList("javascript://x"));
    assert.throws(() => addressOfList(""));
  });
  await check("a library that was not made by us", async () => {
    const [c] = collectionsIn({ costumes: [{ name: { en: "Cat", de: "Katze" }, url: "https://other.example/x/1.svg", tags: ["a"] }, { name: "Cat", url: "https://other.example/x/2.svg", tags: ["a"] }, { name: "up", url: "../../up.svg" }], sprites: { library: [{ name: "../Dog", costumes: [{ name: "a", url: "https://other.example/d/a.svg" }], sounds: [], code: "https://other.example/d/code" }] }, files: [{ name: "x", url: "javascript:alert(1)" }] }, "https://example.org/lib/library.json", "de");
    assert.equal(c.type, "blocks");
    assert.deepEqual(c.files.map(f => f.path), ["costumes/Katze.svg", "costumes/Cat.svg", "costumes/up.svg", "sprites/-Dog/a.svg", "sprites/-Dog/code.scratch"]);
    assert.equal(c.left, 1);
    assert.throws(() => collectionsIn({ hello: 1 }, "https://example.org/library.json"), { code: "remoteList" });
  });
  await check("a copy from an address, and what is new there later", async () => {
    farFile("Heroes/collection.json", '{ "type": "general" }');
    for (const who of ["Knight", "Boy"]) for (const what of ["walk", "idle"]) farFile(`Heroes/${who}/${what}.png`, `${who} ${what}`);
    farFile("Heroes/100% #1?.txt", "odd name");
    farFile("Pets/collection.json", '{ "type": "blocks" }');
    farFile("Pets/sprites/Cats/Tom/tom.svg", "<svg/>");
    farFile("Pets/sprites/Cats/Tom/code.scratch", "{}");
    listFar();
    assert.equal((await anna("POST", "remote", { address: farAt + "nothing" })).value.error, "remote");
    assert.equal((await anna("POST", "remote", { address: farAt + "Heroes/collection.json" })).value.error, "remoteList");
    assert.notEqual(await status(student, "POST", "remote", { address: farAt }), 200);
    assert.deepEqual((await anna.ok("POST", "remote", { address: farAt + "moved.json" })).collections.length, 2);
    const { address, collections } = await anna.ok("POST", "remote", { address: farAt });
    assert.deepEqual(collections, [{ part: "Heroes", name: "Heroes", type: "general", left: 0, count: 5 }, { part: "Pets", name: "Pets", type: "blocks", left: 0, count: 2 }]);
    const made = async c => (await anna.ok("POST", "collections", { name: c.name, type: c.type, source: address, part: c.part })).id, heroes = await made(collections[0]), pets = await made(collections[1]);
    const paths = async id => (await anna.ok("GET", "collections/" + id)).files.map(f => f.path), text = async p => (await anna.raw("GET", at(heroes, p))).text();
    assert.deepEqual(await refresh(anna, heroes), [5, 0, 0, []]);
    assert.deepEqual(await refresh(anna, pets), [2, 0, 0, []]);
    assert.deepEqual(await paths(heroes), ["100% #1?.txt", "Boy/idle.png", "Boy/walk.png", "Knight/idle.png", "Knight/walk.png"]);
    assert.deepEqual(await paths(pets), ["sprites/Cats/Tom/code.scratch", "sprites/Cats/Tom/tom.svg"]);
    assert.equal(await text("Knight/walk.png"), "Knight walk");
    assert.deepEqual(await refresh(anna, heroes), [0, 0, 0, []]);
    // here: one changed, one removed, one moved, an own one; there: all changed, one gone, new ones
    await anna.ok("POST", `collections/${heroes}/files`, { files: { "Boy/idle.png": b64("mine"), "Girl/idle.png": b64("mine too") } });
    await anna.ok("POST", `collections/${heroes}/change`, { remove: ["Boy/walk.png"], move: [{ from: "100% #1?.txt", to: "Odd.txt" }] });
    for (const p of ["Boy/idle.png", "Boy/walk.png", "Knight/idle.png"]) farFile("Heroes/" + p, "new " + p);
    fs.rmSync(path.join(far, "Heroes/Knight/walk.png"));
    farFile("Heroes/Girl/idle.png", "theirs");
    farFile("Heroes/Girl/walk.png", "Girl walk");
    listFar();
    fs.rmSync(path.join(far, "Pets/sprites/Cats/Tom/tom.svg"));
    assert.deepEqual(await refresh(anna, heroes), [1, 1, 1, []]);
    assert.deepEqual(await paths(heroes), ["Boy/idle.png", "Girl/idle.png", "Girl/walk.png", "Knight/idle.png", "Odd.txt"]);
    assert.deepEqual([await text("Boy/idle.png"), await text("Girl/idle.png"), await text("Knight/idle.png")], ["mine", "mine too", "new Knight/idle.png"]);
    assert.deepEqual(await refresh(anna, pets), [0, 0, 0, ["sprites/Cats/Tom/tom.svg"]], "listed, but not there: the copy stays");
    assert.equal((await paths(pets)).length, 2);
    assert.equal(await status(ben, "POST", `collections/${heroes}/update`, { isStart: true }), 404);
    assert.equal(await status(anna, "POST", `collections/${sea}/update`, { isStart: true }), 404, "it comes from nowhere");
    assert.ok(farHits.every(r => !r.headers.cookie && !r.headers.referer));
    for (const c of [heroes, pets]) await anna.ok("DELETE", "collections/" + c);
    assert.equal(data.get("SELECT count(*) AS n FROM fetched").n, 0);
  });
  await check("a repository on GitHub: one address, the language that fits, and git for all files", async () => {
    const repository = path.join(folder, "hub/some/assets.git"), work = path.join(far, "some/assets/HEAD"), git = (...args) => execFileSync("git", ["-c", "user.name=x", "-c", "user.email=x@example.org", ...args], { cwd: work, stdio: "pipe" });
    const put = (name, text) => farFile("some/assets/HEAD/" + name, text), publish = () => {
      const { log } = console;
      console.log = () => { };
      try { assert.equal(listAssets([path.join(work, "de"), path.join(work, "de/Tiere"), path.join(work, "en")], "assets"), 0); } finally { console.log = log; }
      git("add", "-A");
      git("commit", "-qm", "x");
      git("push", "-q", repository, "HEAD:main");
    };
    fs.mkdirSync(repository, { recursive: true });
    execFileSync("git", ["init", "-q", "--bare", "-b", "main", repository]);
    for (const k of ["allowFilter", "allowAnySHA1InWant"]) execFileSync("git", [`--git-dir=${repository}`, "config", `uploadpack.${k}`, "true"]);
    put("library.json", '{ "languages": { "de": "de/library.json", "en": "en/library.json" } }');
    put("de/Tiere/collection.json", '{ "type": "general" }');
    put("de/Tiere/Kühe/Kuh 1 #2.svg", "Kuh");
    put("de/Tiere/Hund.svg", "Hund");
    put("en/Animals/collection.json", '{ "type": "general" }');
    put("en/Animals/Dog.svg", "Dog");
    git("init", "-q");
    publish();
    const found = await anna.ok("POST", "remote", { address: "https://github.com/some/assets", language: "de" });
    assert.deepEqual(found, { address: farAt + "some/assets/HEAD/de/library.json", collections: [{ part: "Tiere", name: "Tiere", type: "general", left: 0, count: 2 }] });
    assert.equal((await anna.ok("POST", "remote", { address: "github.com/some/assets", language: "fr" })).collections[0].name, "Animals");
    // a single collection has a list, too
    const single = await anna.ok("POST", "remote", { address: "https://github.com/some/assets/tree/HEAD/de/Tiere", language: "de" });
    assert.deepEqual(single.collections, [{ part: "", name: "Tiere", type: "general", left: 0, count: 2 }]);
    for (const [name, { address, collections: [c] }] of Object.entries({ Tiere: found, Einzeln: single })) {
      const { id } = await anna.ok("POST", "collections", { name, type: c.type, source: address, part: c.part }), text = async p => (await anna.raw("GET", at(id, p))).text();
      farHits.length = 0;
      assert.deepEqual(await refresh(anna, id), [2, 0, 0, []]);
      assert.deepEqual(farHits.map(r => path.basename(r.url)), ["library.json"], "all others come with git");
      assert.deepEqual([await text("Hund.svg"), await text("Kühe/Kuh 1 #2.svg")], [name === "Tiere" ? "Hund" : "Hund 2", "Kuh"]);
      assert.deepEqual(await refresh(anna, id), [0, 0, 0, []]);
      put("de/Tiere/Hund.svg", "Hund 2" + (name === "Tiere" ? "" : "!"));
      put(`de/Tiere/Neu ${name}.svg`, "neu");
      publish();
      assert.deepEqual(await refresh(anna, id), [1, 1, 0, []]);
      assert.equal(await text("Hund.svg"), name === "Tiere" ? "Hund 2" : "Hund 2!");
      await anna.ok("DELETE", "collections/" + id);
      // the file of the first round is not there in the second one
      fs.rmSync(path.join(work, `de/Tiere/Neu ${name}.svg`));
      publish();
    }
    // without git, one file after the other
    fs.renameSync(repository, repository + "-away");
    const { id } = await anna.ok("POST", "collections", { name: "Tiere", type: "general", source: found.address, part: "Tiere" });
    assert.deepEqual(await refresh(anna, id), [2, 0, 0, []]);
    await anna.ok("DELETE", "collections/" + id);
  });
  await check("other names and topics", async () => {
    const move = (from, to) => status(anna, "POST", `collections/${sea}/change`, { move: [{ from, to }] }), paths = async () => (await anna.ok("GET", "collections/" + sea)).files.map(f => f.path);
    assert.equal(await move("sprites/Crab/", "sprites/Beach/Crab/"), 200);
    assert.equal(await move("costumes/Kelp.png", "costumes/Plants/Kelp.png"), 200);
    assert.deepEqual(await paths(), ["costumes/Fish/Cod.svg", "costumes/Plants/Kelp.png", "files/Tides/2025.csv", "sounds/Splash.wav", "sprites/Beach/Crab/code.scratch", "sprites/Beach/Crab/crab.svg"]);
    assert.equal(await move("costumes/Fish/Cod.svg", "costumes/Plants/Kelp.png"), 409);
    assert.equal(await move("costumes/Fish/Cod.svg", "costumes/Fish/Cod.txt"), 400);
    assert.equal(await move("costumes/Fish/Cod.svg", "costumes/Fish/"), 400);
    assert.equal(await move("sprites/Beach/Crab/", "costumes/Crab/"), 400); // blocks are no picture
    assert.equal(await move("nothing", "costumes/a.svg"), 404);
    // many at once: all of it or nothing, also when two change places
    const change = body => status(anna, "POST", `collections/${sea}/change`, body), before = await paths();
    assert.equal(await change({ remove: ["sounds/Splash.wav"], move: [{ from: "costumes/Fish/Cod.svg", to: "costumes/x.txt" }] }), 400);
    assert.equal(await change({ move: [{ from: "costumes/Fish/Cod.svg", to: "costumes/a.svg" }, { from: "costumes/Plants/Kelp.png", to: "costumes/a.svg" }] }), 409);
    assert.equal(await change({ remove: "sounds/Splash.wav" }), 400);
    assert.deepEqual(await paths(), before);
    assert.equal(await change({ move: [{ from: "costumes/Fish/Cod.svg", to: "costumes/Fish/Kelp.svg" }, { from: "costumes/Plants/Kelp.png", to: "costumes/Fish/Cod.png" }] }), 200);
    assert.equal(await change({ move: [{ from: "costumes/Fish/Kelp.svg", to: "costumes/Fish/Cod.svg" }, { from: "costumes/Fish/Cod.png", to: "costumes/Plants/Kelp.png" }] }), 200);
    assert.deepEqual(await paths(), before);
    // git and disks cannot have a file and a folder with the same name
    assert.equal(await status(anna, "POST", `collections/${sea}/files`, { files: { "files/Tides/2025.csv/a.csv": b64("a") } }), 409);
  });
  await check("a collection is only for its teacher, until a task offers it", async () => {
    for (const who of [ben, admin]) {
      for (const what of [["GET", "collections/" + sea], ["PATCH", "collections/" + sea, { name: "x" }], ["DELETE", "collections/" + sea], ["POST", `collections/${sea}/files`, { files: {} }], ["GET", at(sea, "costumes/Fish/Cod.svg")]]) assert.equal(await status(who, ...what), 404, what.join(" "));
      assert.deepEqual(await who.ok("GET", "collections"), []);
    }
    for (const what of [["GET", "collections"], ["POST", "collections", { name: "x" }], ["GET", at(sea, "costumes/Fish/Cod.svg")]]) assert.equal(await status(student, ...what), 404);
    assert.equal(await status(nobody, "GET", at(sea, "costumes/Fish/Cod.svg")), 401);
    assert.equal(await status(nobody, "GET", "assets"), 401);
    assert.deepEqual(names(await anna.ok("GET", "assets")).costumes, ["Cod", "Kelp", "cat"]);
    assert.deepEqual(names(await student.ok("GET", "assets")), { costumes: ["cat"] });
  });
  let task;
  await check("a task offers what its teacher has chosen", async () => {
    task = (await give(anna, classes["9a"], { offer: { server: false, collections: [sea, "unknown"] } })).id;
    const found = await student.ok("GET", "assets?task=" + task);
    assert.deepEqual(names(found), { costumes: ["Cod", "Kelp"], sounds: ["Splash"], sprites: ["Crab"], files: ["2025.csv"] });
    // the name of a collection is a category, too
    assert.deepEqual(found.costumes.library.find(e => e.name === "Cod").tags, ["Sea", "Fish"]);
    assert.equal(found.costumes.library.find(e => e.name === "Cod").folder, "Sea/Fish");
    // the addresses are beside the one of the list
    const picture = await student.raw("GET", new URL(found.costumes.library.find(e => e.name === "Cod").url, "http://x/api/assets").pathname.slice(5));
    assert.deepEqual([picture.status, picture.headers.get("content-type"), await picture.text()], [200, "image/svg+xml", "<svg/>"]);
    assert.match(picture.headers.get("content-security-policy"), /^sandbox/);
    assert.equal(await status(student, "GET", at(sea, "costumes/Fish/Cod.svg"), null, { "if-none-match": picture.headers.get("etag") }), 304);
    assert.equal(found.sprites.library[0].code.file, "code.scratch");
    assert.equal(await status(stranger, "GET", at(sea, "costumes/Fish/Cod.svg")), 404);
    assert.equal(await status(stranger, "GET", "assets?task=" + task), 404);
    // what the task offers is nothing for the student to know otherwise
    assert.equal((await student.ok("GET", "tasks/" + task)).offer, undefined);
    assert.deepEqual((await anna.ok("GET", "tasks/" + task)).offer, { server: false, collections: [sea] });
    // new files are there at once
    await anna.ok("POST", `collections/${sea}/files`, { files: { "costumes/Eel.svg": b64("<svg/>") } });
    assert.ok(names(await student.ok("GET", "assets?task=" + task)).costumes.includes("Eel"));
    // nobody can offer what is not theirs
    const { id } = await give(ben, classes["9b"], { offer: { server: true, collections: [sea] } });
    assert.deepEqual((await ben.ok("GET", "tasks/" + id)).offer, { server: true, collections: [] });
  });
  await check("not before the task is seen", async () => {
    await anna.ok("PUT", "tasks/" + task, { ...project, title: "T", published: false, offer: { server: false, collections: [sea] } });
    assert.equal(await status(student, "GET", at(sea, "costumes/Fish/Cod.svg")), 404);
    await anna.ok("PUT", "tasks/" + task, { ...project, title: "T", start: Date.now() + 1e6, offer: { server: false, collections: [sea] } });
    assert.equal(await status(student, "GET", at(sea, "costumes/Fish/Cod.svg")), 404);
    await anna.ok("PUT", "tasks/" + task, { ...project, title: "T", offer: { server: false, collections: [sea] } });
    assert.equal(await status(student, "GET", at(sea, "costumes/Fish/Cod.svg")), 200);
  });
  await check("for everybody: only admins", async () => {
    assert.equal(await status(anna, "PATCH", "collections/" + sea, { everybody: true }), 404);
    const { id: all } = await admin.ok("POST", "collections", { name: "School" }), { id: open } = await give(anna, classes["9a"], {});
    await admin.ok("POST", `collections/${all}/files`, { files: { "costumes/Logo.svg": b64("<svg/>") } });
    await admin.ok("PATCH", "collections/" + all, { everybody: true });
    // without a choice, a task offers it, and so does every other project
    for (const [who, query] of [[student, ""], [stranger, ""], [student, "?task=" + open], [ben, ""]]) assert.ok(names(await who.ok("GET", "assets" + query)).costumes.includes("Logo"), query);
    assert.deepEqual(names(await student.ok("GET", "assets?task=" + task)).costumes, ["Cod", "Eel", "Kelp"]);
    assert.equal((await ben.ok("GET", "collections"))[0].canFill, false);
    assert.equal(await status(ben, "POST", `collections/${all}/files`, { files: { "costumes/x.svg": "" } }), 404);
    const { id } = await give(ben, classes["9b"], { offer: { server: false, collections: [all] } });
    assert.equal(await status(stranger, "GET", at(all, "costumes/Logo.svg")), 200);
    // no longer for everybody: also not in the tasks of others
    await admin.ok("PATCH", "collections/" + all, { everybody: false });
    assert.equal(await status(stranger, "GET", at(all, "costumes/Logo.svg")), 404);
    assert.deepEqual((await ben.ok("GET", "tasks/" + id)).offer, { server: false, collections: [] });
    assert.deepEqual(names(await stranger.ok("GET", "assets?task=" + id)), {});
  });
  await check("space, tidying and backups", async () => {
    const owner = data.get("SELECT id FROM users WHERE name = 'Anna'").id, before = data.spaceOf(owner), bytes = Buffer.from(Array.from({ length: 50000 }, (_, i) => (i * 7919) % 251 ^ i >> 8 & 255));
    await anna.ok("POST", `collections/${sea}/files`, { files: { "files/noise.bin": bytes.toString("base64") } });
    assert.ok(data.spaceOf(owner) > before);
    await data.tidy();
    const got = Buffer.from(await (await anna.raw("GET", at(sea, "files/noise.bin"))).arrayBuffer());
    assert.ok(got.equals(bytes));
    // plain files, as they are named
    const home = path.join(folder, "data/collections", owner);
    assert.ok(fs.readFileSync(path.join(home, "Sea/files/noise.bin")).equals(bytes));
    assert.equal(JSON.parse(fs.readFileSync(path.join(home, "Sea/collection.json"), "utf8")).id, sea);
    // a backup is one file, and has them, too
    const copy = fs.readdirSync(path.join(folder, "data/backups")).find(f => /^codebude-.*sqlite$/.test(f));
    fs.mkdirSync(path.join(folder, "again"));
    fs.copyFileSync(path.join(folder, "data/backups", copy), path.join(folder, "again/codebude.sqlite"));
    const again = new Data(path.join(folder, "again"));
    assert.ok(again.collections.read(again.get("SELECT * FROM collections WHERE id = ?", sea), "files/noise.bin").bytes.equals(bytes));
    assert.equal(again.get("SELECT count(*) AS n FROM asset_files").n, 0);
    again.close();
    // a sprite goes as a whole, and nothing else that begins like it
    await anna.ok("POST", `collections/${sea}/files`, { files: { "sprites/Beach/Crabs/a.svg": b64("<svg/>") } });
    await anna.ok("POST", `collections/${sea}/change`, { remove: ["sprites/Beach/Crab/"] });
    assert.deepEqual((await anna.ok("GET", "collections/" + sea)).files.map(f => f.path).filter(p => p.startsWith("sprites")), ["sprites/Beach/Crabs/a.svg"]);
    await anna.ok("DELETE", "collections/" + sea);
    assert.deepEqual((await anna.ok("GET", "tasks/" + task)).offer, { server: false, collections: [] });
    assert.ok(!fs.existsSync(path.join(home, "Sea")));
    assert.equal(data.collections.size(owner), 0);
  });
  await check("folders that somebody changes on the disk", async () => {
    const owner = data.get("SELECT id FROM users WHERE name = 'Anna'").id, home = path.join(folder, "data/collections", owner), names = async () => Object.fromEntries((await anna.ok("GET", "collections")).filter(c => c.canFill).map(c => [c.name, c.id]));
    fs.mkdirSync(path.join(home, "Woods/costumes/Trees"), { recursive: true });
    fs.writeFileSync(path.join(home, "Woods/costumes/Trees/oak.svg"), "<svg/>");
    fs.mkdirSync(path.join(home, "notes"));
    fs.writeFileSync(path.join(home, "notes/.hidden"), "no collection");
    const { Woods, ...others } = await names();
    assert.ok(Woods && !("notes" in others));
    await anna.ok("PUT", "tasks/" + task, { ...project, title: "T", offer: { server: false, collections: [Woods] } });
    // another name; and a copy, which is a collection of its own
    fs.renameSync(path.join(home, "Woods"), path.join(home, "Forest"));
    assert.equal((await names()).Forest, Woods);
    fs.cpSync(path.join(home, "Forest"), path.join(home, "A copy"), { recursive: true });
    const now = await names();
    assert.equal(now.Forest, Woods);
    assert.ok(now["A copy"] && now["A copy"] !== Woods);
    // an id of somebody else gives nothing
    const { id: bens } = await ben.ok("POST", "collections", { name: "Bens" });
    fs.writeFileSync(path.join(home, "A copy/collection.json"), JSON.stringify({ id: bens, note: "stays" }));
    assert.notEqual((await names())["A copy"], bens);
    assert.equal(JSON.parse(fs.readFileSync(path.join(home, "A copy/collection.json"), "utf8")).note, "stays");
    assert.equal((await ben.ok("GET", "collections/" + bens)).name, "Bens");
    // no links to somewhere else
    fs.symlinkSync("/etc", path.join(home, "Forest/files"));
    assert.equal(await status(anna, "GET", `assets/${Woods}/${encodeURIComponent("files/hostname")}`), 404);
    assert.deepEqual((await anna.ok("GET", "collections/" + Woods)).files.map(f => f.path), ["costumes/Trees/oak.svg"]);
    fs.unlinkSync(path.join(home, "Forest/files")); // rmSync of some versions of Node refuses a link to a folder
    // gone: a task still offers the one, nobody the other
    fs.rmSync(path.join(home, "Forest"), { recursive: true });
    fs.rmSync(path.join(home, "A copy"), { recursive: true });
    const left = await names();
    assert.deepEqual([left.Forest, left["A copy"]], [Woods, undefined]);
    // a missing disk is no reason to forget them
    fs.renameSync(home, home + "-away");
    assert.equal((await names()).Forest, Woods);
    fs.rmSync(home, { recursive: true, force: true });
    fs.renameSync(home + "-away", home);
  });
  await check("what a collection is for", async () => {
    const { id } = await anna.ok("POST", "collections", { name: "Web", type: "general" }), one = () => anna.ok("GET", "collections/" + id);
    await anna.ok("POST", `collections/${id}/files`, { files: { "Icons/home.svg": b64("<svg/>"), "menu/menu.js": b64("1"), "theme.css": b64("a{}"), "costumes/x.svg": b64("<svg/>"), "x.svg": b64("<svg/>"), "sprites/icons.png": b64("p") } });
    assert.equal((await one()).type, "general"); // said is said
    assert.deepEqual((await anna.ok("GET", "collections")).find(c => c.id === id).counts, { pictures: 4, costumes: 0, backdrops: 0, sounds: 0, sprites: 0, files: 2 });
    for (const p of ["collection.json", ".x.svg", "a/../x", "a//b"]) assert.equal(await status(anna, "POST", `collections/${id}/files`, { files: { [p]: b64("x") } }), 400, p);
    const script = await anna.raw("GET", at(id, "menu/menu.js"));
    assert.equal(script.headers.get("content-type"), "application/octet-stream"); // nothing runs on the server's own address
    assert.equal(await status(anna, "PATCH", "collections/" + id, { type: "other" }), 400);
    assert.equal(await status(anna, "POST", "collections", { name: "Other", type: "other" }), 400);
    await anna.ok("PATCH", "collections/" + id, { name: "Web 2", type: "blocks" });
    const c = await one(), manifest = JSON.parse(fs.readFileSync(path.join(data.collections.folder(data.get("SELECT teacher FROM collections WHERE id = ?", id).teacher), "Web 2/collection.json"), "utf8"));
    assert.deepEqual([c.name, c.type, manifest], ["Web 2", "blocks", { id, type: "blocks" }]);
    // for blocks, everything gets the folder that it needs
    assert.deepEqual(c.files.map(f => f.path), ["costumes/Icons/home.svg", "costumes/sprites/icons.png", "costumes/x 2.svg", "costumes/x.svg", "files/menu/menu.js", "files/theme.css"]);
    await anna.ok("PATCH", "collections/" + id, { type: "general" });
    assert.equal((await one()).files.length, 6);
    await anna.ok("DELETE", "collections/" + id);
  });
  await check("a change that fails leaves everything as it was", async () => {
    const { id } = await anna.ok("POST", "collections", { name: "Safe", type: "blocks" }), c = data.get("SELECT * FROM collections WHERE id = ?", id);
    await anna.ok("POST", `collections/${id}/files`, { files: { "files/a.txt": b64("a"), "files/b.txt": b64("b") } });
    // costumes is a file here, so nothing can be put into it
    fs.writeFileSync(path.join(folder, "data/collections", c.teacher, "Safe/costumes"), "x");
    assert.throws(() => data.collections.change(c, { remove: ["files/a.txt"], add: [["files/b.txt", Buffer.from("new")], ["costumes/x.svg", Buffer.from("x")]] }));
    assert.deepEqual(data.collections.files(c).map(f => [f.path, data.collections.read(c, f.path).bytes.toString()]), [["files/a.txt", "a"], ["files/b.txt", "b"]]);
    assert.deepEqual(fs.readdirSync(path.join(folder, "data/collections/.staging")), []);
  });
  await check("a teacher leaves: what is for everybody stays", async () => {
    const { password } = await admin.ok("POST", "admin/teachers", { name: "Cleo" }), cleo = person();
    await cleo.ok("POST", "login", { name: "Cleo", password });
    await cleo.ok("POST", "password", { old: password, password: "cleo-password" });
    const { id: own } = await cleo.ok("POST", "collections", { name: "Mine" }), { id: shared } = await cleo.ok("POST", "collections", { name: "Shared" });
    data.run("UPDATE collections SET everybody = 1 WHERE id = ?", shared);
    await admin.ok("DELETE", "admin/teachers/" + data.get("SELECT id FROM users WHERE name = 'Cleo'").id);
    assert.deepEqual(data.all("SELECT id FROM collections WHERE id IN (?, ?)", own, shared).map(c => c.id), [shared]);
    assert.ok(fs.existsSync(path.join(folder, "data/collections/everybody/Shared/collection.json")));
    await admin.ok("PATCH", "collections/" + shared, { everybody: false }); // and has somebody again
    assert.equal((await admin.ok("GET", "collections/" + shared)).canFill, true);
    assert.ok(!fs.existsSync(path.join(folder, "data/collections/everybody/Shared")));
  });
  await check("an import: what goes where", async () => {
    const plan = (paths, isSplit = false, type = null, isInside = false) => planImport(paths.map(p => ({ path: p, size: p.startsWith("Pack/huge") ? 3e7 : 5 })), { isSplit, isInside, typeOf: () => type }), places = (...a) => Object.fromEntries(placesOf(plan(...a).rows).map(p => [p.source.path, (p.collection && p.collection + ": ") + p.path]));
    // folders named like the kinds say it; what is in front of them is a topic
    assert.deepEqual(places(["Pack/Kostüme/Tiere/Hund.svg", "Pack/sprites/Ball/ball.png", "Pack/sprites/lost.png", "Pack/costumes/readme.txt", "Pack/.git/x", "Pack/A/sounds/x.wav"]), { "Pack/Kostüme/Tiere/Hund.svg": "costumes/Tiere/Hund.svg", "Pack/sprites/Ball/ball.png": "sprites/Ball/ball.png", "Pack/A/sounds/x.wav": "sounds/A/x.wav" });
    assert.deepEqual(plan(["Pack/sprites/lost.png", "Pack/huge.png", "Pack/a.png", "Pack/Thumbs.db"], false, "blocks").skipped, [{ path: "Pack/huge.png", why: "large" }, { path: "Pack/sprites/lost.png", why: "unfit" }]);
    // others are topics, and a folder with blocks is a sprite
    assert.deepEqual(places(["a.svg", "Sea/b.png", "Sea/d.mp3", "Sea/c.csv", "Crab/code.scratch", "Crab/crab.svg"]), { "a.svg": "costumes/a.svg", "Sea/b.png": "costumes/Sea/b.png", "Sea/d.mp3": "sounds/Sea/d.mp3", "Sea/c.csv": "files/Sea/c.csv", "Crab/code.scratch": "sprites/Crab/code.scratch", "Crab/crab.svg": "sprites/Crab/crab.svg" });
    // a collection for each folder
    const split = ["All/Sea, deep/Fish/cod.svg", "All/Sky/costumes/Birds/owl.svg", "All/lost.svg"];
    assert.deepEqual(places(split, true), { "All/Sea, deep/Fish/cod.svg": "Sea deep: Fish/cod.svg", "All/Sky/costumes/Birds/owl.svg": "Sky: costumes/Birds/owl.svg", "All/lost.svg": "lost.svg" });
    assert.deepEqual([plan(split, true).folders, aroundOf(split.map(p => ({ path: p })))], [["Sea, deep", "Sky"], "All"]);
    // a collection.json says what a folder is, whatever its name; neither it nor a list is an asset
    const made = Object.entries({ "de/library.json": "[]", "de/Klänge/collection.json": '{"type":"general"}', "de/Klänge/Glas/ping.wav": "1", "de/Musik/collection.json": '{"type":"blocks"}', "de/Musik/sounds/Tanz/beat.mp3": "1", "de/Neu/collection.json": "{", "de/Neu/list/library.json": "[]" });
    const { sources } = await openSources(made.map(([p, text]) => ({ path: p, file: new File([text], "x") })), {}), found = planImport(sources, { isSplit: true });
    assert.deepEqual(placesOf(found.rows).map(p => [p.collection, p.type, p.path]), [["Klänge", "general", "Glas/ping.wav"], ["Musik", "blocks", "sounds/Tanz/beat.mp3"], ["Neu", "general", "list/library.json"]]);
    assert.equal(planImport(sources.filter(s => s.path.includes("Musik")).map(s => ({ ...s, path: s.path.slice(3) }))).rows[0].type, "blocks");
    // without blocks, the folders stay as they are
    const web = ["Site/menu/js/menu.js", "Site/menu/menu.css", "Site/images/a.png", "Site/index.html"];
    assert.deepEqual(Object.values(places(web)), ["index.html", "images/a.png", "menu/js/menu.js", "menu/menu.css"]);
    assert.ok(Object.values(places(web, false, "general", true)).includes("Site/menu/js/menu.js"));
    assert.deepEqual(plan(web).rows.map(r => [r.topic, r.files.length]), [["", 1], ["images", 1], ["menu", 2]]);
    // what has been changed in the rows
    const [row] = plan(["Dog/dog-1.png", "Dog/dog-2.png", "x.svg"], false, "blocks").rows.filter(r => r.topic === "Dog"), as = change => placesOf([{ ...row, ...change }]).map(p => p.path);
    assert.deepEqual(as({ kind: "sprites", topic: "Animals" }), ["sprites/Animals/dog-1/dog-1.png", "sprites/Animals/dog-2/dog-2.png"]);
    assert.deepEqual(as({ kind: "sprite", topic: "", sprite: "Dog" }), ["sprites/Dog/dog-1.png", "sprites/Dog/dog-2.png"]);
    assert.deepEqual(as({ kind: "backdrops", topic: " a / /b? " }), ["backdrops/a/b-/dog-1.png", "backdrops/a/b-/dog-2.png"]);
    // two files for one place
    const rows = plan(["A/x.png", "B/x.png"]).rows.map(r => ({ ...r, topic: "" }));
    assert.deepEqual(placesOf(rows).map(p => p.path), ["x.png", "x 2.png"]);
    // into a collection that says what it is for
    const kinds = type => Object.values(places(["P/costumes/a.svg", "P/backdrops/b.svg", "P/pictures/c.svg", "P/d.svg"], false, type)).sort();
    assert.deepEqual(kinds("general"), ["backdrops/b.svg", "costumes/a.svg", "d.svg", "pictures/c.svg"]);
    assert.deepEqual(kinds("blocks"), ["backdrops/b.svg", "costumes/a.svg", "costumes/c.svg", "costumes/d.svg"]);
    assert.deepEqual(portions([["a", { length: 5 }], ["b", { length: 5 }], ["c", { length: 9 }]], 10).map(p => p.map(([n]) => n)), [["a", "b"], ["c"]]);
    assert.deepEqual(contentsOf([{ path: "sprites/Beach/Crab/a.svg", size: 1 }, { path: "sprites/Beach/Crab/code.scratch", size: 2 }], "blocks").sprites, [{ path: "sprites/Beach/Crab/", name: "Crab", topic: "Beach", picture: "sprites/Beach/Crab/a.svg", size: 3 }]);
  });
  await check("an import: archives and Scratch projects are opened", async () => {
    const file = text => new File([text], "x"), entries = { zip: [["Sea/cod.svg", "1"], ["Sea/__MACOSX/x", "2"]], flat: [["costumes/a.svg", "1"], ["b.png", "2"]] };
    const tools = { unzip: async bytes => entries[new TextDecoder().decode(bytes)]?.map(([p, t]) => [p, new TextEncoder().encode(t)]) ?? assert.fail("broken"), readScratch: async () => ({ files: { "Stage/code.scratch": "{}", "Cat/code.scratch": "{}" }, assets: { "Stage/beach.png": new Uint8Array(3), "Stage/pop.wav": new Uint8Array(2), "Cat/cat.svg": new Uint8Array(4) } }) };
    const real = console.error;
    console.error = () => { };
    const { sources, broken } = await openSources([{ path: "a.zip", file: file("zip") }, { path: "in/Pack.zip", file: file("flat") }, { path: "Game.sb3", file: file("x") }, { path: "bad.zip", file: file("?") }, { path: "c.txt", file: file("c") }], tools).finally(() => { console.error = real; });
    assert.deepEqual(sources.map(s => [s.path, s.size]), [["Sea/cod.svg", 1], ["in/Pack/costumes/a.svg", 1], ["in/Pack/b.png", 1], ["Game/backdrops/beach.png", 3], ["Game/sounds/pop.wav", 2], ["Game/sprites/Cat/cat.svg", 4], ["Game/sprites/Cat/code.scratch", 2], ["c.txt", 1]].toSorted((a, b) => sources.findIndex(s => s.path === a[0]) - sources.findIndex(s => s.path === b[0])));
    assert.deepEqual(broken, ["bad.zip"]);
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
