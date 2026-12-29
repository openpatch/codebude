// node playground/cli-test.mjs: `codebude assets`, which keeps the list of an asset library up to date
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const root = fs.mkdtempSync(path.join(os.tmpdir(), "codebude-cli-")), cli = path.resolve("packages/cli/dist/codebude.mjs");
process.on("exit", () => fs.rmSync(root, { recursive: true, force: true }));
const put = files => {
  for (const [f, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true });
    fs.writeFileSync(path.join(root, f), typeof text === "string" ? text : JSON.stringify(text));
  }
}, run = (...args) => {
  const { status, stdout, stderr } = spawnSync("node", [cli, ...args], { cwd: root, encoding: "utf8" });
  return [status, stdout + stderr];
}, read = folder => JSON.parse(fs.readFileSync(path.join(root, folder, "library.json"), "utf8")), git = (...args) => execFileSync("git", ["-C", path.join(root, "repo"), "-c", "user.name=T", "-c", "user.email=t@example.org", ...args], { encoding: "utf8" });
const ok = (...args) => {
  const [status, text] = run("assets", ...args);
  assert.equal(status, 0, text);
  return text;
}, fails = (what, ...args) => {
  const [status, text] = run("assets", ...args);
  assert.equal(status, 1, text);
  assert.match(text, what);
};

// a new list
put({ "one/Icons/home 1.svg": "x", "one/menu/menu.js": "x", "one/ping.mp3": "x", "one/node_modules/x/y.js": "x", "one/.hidden": "x" });
fails(/not up to date[^]*missing: Icons\/home 1\.svg/, "--check", "one");
assert.ok(!fs.existsSync(path.join(root, "one/library.json")));
assert.match(ok("one"), /1 pictures, 1 sounds, 1 files/);
assert.deepEqual(read("one").pictures.library, [{ name: "home 1", url: "Icons/home%201.svg", tags: ["Icons"], folder: "Icons" }]);
assert.match(ok("--check", "one"), /up to date/);
// what somebody has changed stays, in its order and its kind; what is missing comes in, what is gone goes
const list = read("one");
list.pictures.library[0].name = { en: "Home", de: "Start" };
list.pictures.library[0].author = "A. Example";
list.pictures.tags[0].label = { en: "Icons", de: "Symbole" };
list.pictures.library.unshift({ name: "away", url: "https://example.org/a.svg" });
list.license = "CC0";
list.sounds = [{ name: "Ping!", url: "ping.mp3" }]; // the short form
put({ "one/library.json": list, "one/Icons/cat.svg": "x" });
fs.rmSync(path.join(root, "one/menu"), { recursive: true });
fails(/missing: Icons\/cat\.svg\n {2}gone: menu\/menu\.js/, "--check", "one");
assert.match(ok("one"), /\+ Icons\/cat\.svg\n {2}- menu\/menu\.js/);
const now = read("one");
assert.deepEqual(now.pictures.library.map(e => e.name), ["away", { en: "Home", de: "Start" }, "cat"]);
assert.deepEqual([now.pictures.library[1].author, now.pictures.tags[0].label.de, now.license, now.sounds.library[0].name, now.files], ["A. Example", "Symbole", "CC0", "Ping!", { tags: [], library: [] }]);
ok("--fresh", "one");
assert.deepEqual([read("one").license, read("one").pictures.library.length], [undefined, 2]);
// sprites: a new costume belongs to the sprite that is there
put({ "two/sprites/Dog/dog-1.svg": "x", "two/sprites/Dog/code.scratch": "{}", "two/backdrops/sea.png": "x" });
ok("two");
const two = read("two");
two.sprites.library[0].name = "Hund";
two.sprites.library[0].costumes[0].centerX = 4;
put({ "two/library.json": two, "two/sprites/Dog/dog-2.svg": "x", "two/sprites/Cat/cat.svg": "x" });
fs.rmSync(path.join(root, "two/sprites/Dog/code.scratch"));
ok("two");
assert.deepEqual(read("two").sprites.library.map(s => [s.name, s.costumes.map(c => [c.name, c.centerX]), s.code]), [["Hund", [["dog-1", 4], ["dog-2", undefined]], undefined], ["Cat", [["cat", undefined]], undefined]]);
fs.rmSync(path.join(root, "two/sprites/Dog"), { recursive: true });
ok("two");
assert.deepEqual(read("two").sprites.library.map(s => s.name), ["Cat"]);
// a clone of a server's collections: one list, each as its type says
put({ "all/README.md": "x", "all/Web/collection.json": { id: "a", type: "general" }, "all/Web/costumes/x.svg": "x", "all/Sea/collection.json": { id: "b", type: "blocks" }, "all/Sea/costumes/Fish/cod.svg": "x" });
ok("all");
assert.deepEqual(read("all").pictures.library.map(e => [e.url, e.folder]), [["Web/costumes/x.svg", "Web/costumes"]]);
assert.deepEqual(read("all").costumes.library, [{ name: "cod", url: "Sea/costumes/Fish/cod.svg", tags: ["Sea", "Fish"], folder: "Sea/Fish" }]);
assert.deepEqual(read("all").collections, [{ name: "Sea", type: "blocks" }, { name: "Web", type: "general" }]);
// a second time, nothing changes, not even the order
put({ "same/collection.json": { type: "blocks" }, "same/sprites/Dog/dog.svg": "x", "same/sprites/Dog/code.scratch": "{}" });
for (const f of ["same", "all"]) {
  ok(f);
  const before = fs.readFileSync(path.join(root, f, "library.json"), "utf8");
  ok(f);
  assert.equal(fs.readFileSync(path.join(root, f, "library.json"), "utf8"), before);
}
// what cannot be: nothing is written over
put({ "bad/library.json": "{ no", "bad/a.svg": "x" });
fails(/this is no JSON/, "bad");
assert.equal(fs.readFileSync(path.join(root, "bad/library.json"), "utf8"), "{ no");
fs.mkdirSync(path.join(root, "empty"));
fails(/there is nothing in it/, "empty");
fails(/no such folder/, "nowhere");
fails(/Unknown option/, "--nonsense");
assert.equal(run("other")[0], 1);
assert.equal(run("--help")[0], 0);
// before a commit: only what is in it
put({ "repo/assets/a.svg": "x", "repo/assets/later.svg": "x" });
git("init", "-q");
fs.writeFileSync(path.join(root, "repo/.git/hooks/pre-commit"), `#!/bin/sh\nexec node "${cli}" assets --staged assets\n`, { mode: 0o755 });
git("add", "assets/a.svg");
git("commit", "-qm", "x");
assert.deepEqual(JSON.parse(git("show", "HEAD:assets/library.json")).pictures.library.map(e => e.name), ["a"]);
git("add", "assets/later.svg");
git("rm", "-q", "assets/a.svg");
git("commit", "-qm", "y");
assert.deepEqual(JSON.parse(git("show", "HEAD:assets/library.json")).pictures.library.map(e => e.name), ["later"]);
assert.equal(git("status", "--porcelain"), "");
fails(/git cannot say/, "--staged", "one");
console.log("all fine");
