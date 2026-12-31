// node platform/server/tests/storage-test.mjs: how the server keeps contents: pictures once, older data, quota, tidying, the copy before an update. Needs no browser.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { gzipSync } from "node:zlib";
import { Data, hashOf, lastTime } from "../src/server/data.js";

const folder = fs.mkdtempSync(path.join(os.tmpdir(), "codebude-storage-"));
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
let data = new Data(path.join(folder, "data"));
const addUser = id => data.run("INSERT INTO users VALUES (?, ?, ?, 'student', 'x', 0, 0, ?)", id, id, id, Date.now());
const put = async (user, id, value) => {
  const packed = await data.pack(value);
  return data.all_or_nothing(() => {
    const hash = data.keep(packed);
    data.run("INSERT INTO projects (id, user, name, changes, time, rev) VALUES (?, ?, 'p', ?, 0, 1) ON CONFLICT DO UPDATE SET changes = excluded.changes", id, user, hash);
    return hash;
  });
};
const count = table => data.get(`SELECT count(*) AS n FROM ${table}`).n;
const picture = randomBytes(200000).toString("base64"), sound = randomBytes(5000).toString("base64");
const work = (text, assets = { "a.png": { data: picture } }) => ({ version: 1, files: { "Main.java": text }, assets, removed: [], written: {}, places: [] });
addUser("mia");
addUser("tom");

await check("everything comes back exactly as it was, in the same order", async () => {
  const odd = JSON.parse(`{"files":{},"assets":{"__proto__":{"data":"${sound}"},"z.png":{"data":"${picture}"},"a.png":{"data":"${picture}"},"tiny.png":{"data":"AAAA"},"b.png":{"from":"c.png"},"c.png":"examples/c.png","d.png":{"data":"${"not base64! ".repeat(200)}"}},"written":{"saves/1":"${sound}","saves/2":""},"solution":{"files":{},"assets":{"a.png":{"data":"${sound}"}}},"libraries":["web"]}`);
  const before = JSON.stringify(odd);
  for (const value of [odd, work("x"), { files: { "a.txt": "a" }, assets: {} }, [1, [2]], []]) {
    const text = JSON.stringify(value), packed = await data.pack(value);
    data.all_or_nothing(() => data.keep(packed));
    assert.equal(packed.hash, hashOf(text));
    assert.equal(JSON.stringify(await data.content(packed.hash)), text);
  }
  assert.equal(JSON.stringify(odd), before, "what is packed is not changed");
  assert.deepEqual([await data.pack(null), data.keep(null), await data.content(null), await data.content("none")], [null, null, null, null]);
});
await check("a picture is kept once, however often the code is saved, and for everybody", async () => {
  await data.tidy();
  assert.deepEqual([count("blobs"), count("parts")], [0, 0]);
  for (let i = 0; i < 20; i++) await put("mia", "p", work("version " + i));
  await put("tom", "p", work("another"));
  assert.equal(count("blobs"), 22);
  assert.ok(data.get("SELECT sum(length(data)) AS n FROM blobs").n < 220000);
});
await check("the quota counts a picture, once for each person", async () => {
  const one = data.spaceOf("mia");
  assert.ok(one > 200000 && one < 210000, one);
  await put("mia", "q", work("a second project"));
  assert.ok(data.spaceOf("mia") - one < 1000);
  assert.ok(data.spaceOf("tom") > 200000);
  const again = await data.pack(work("again")), fresh = await data.pack(work("fresh", { "b.png": { data: randomBytes(100000).toString("base64") } }));
  assert.ok(again.size < 1000 && fresh.size > 100000);
});
await check("tidying removes old states, and a picture only when nobody has it", async () => {
  await data.tidy();
  assert.deepEqual([count("blobs"), count("parts")], [4, 3]);
  data.run("DELETE FROM users WHERE id = 'mia'");
  await data.tidy();
  assert.equal((await data.content(data.get("SELECT changes FROM projects WHERE user = 'tom'").changes)).assets["a.png"].data, picture);
  data.run("DELETE FROM projects");
  await data.tidy();
  assert.deepEqual([count("blobs"), count("parts")], [0, 0]);
});
await check("tidied while something is packed or read", async () => {
  await put("tom", "p", work("one"));
  const packed = await data.pack(work("two"));
  assert.equal(packed.parts[0].data, null, "it is known, so it is not packed again");
  data.run("DELETE FROM projects");
  await data.tidy();
  data.all_or_nothing(() => data.keep(packed));
  const reading = data.content(packed.hash);
  data.run("DELETE FROM blobs WHERE hash = ?", packed.hash);
  data.run("DELETE FROM blobs");
  assert.deepEqual(await reading, work("two"));
});
await check("data from before: a copy is made, all of it can be read, and the same content is still the same", async () => {
  await data.tidy();
  // as version 7 had it
  data.database.exec("ALTER TABLE tasks DROP COLUMN network; DROP TABLE fetched; DROP TABLE offered; DROP TABLE asset_files; DROP TABLE collections; ALTER TABLE tasks DROP COLUMN offer; DROP TABLE parts; PRAGMA user_version = 7");
  const text = JSON.stringify(work("old")), hash = hashOf(text);
  data.run("INSERT INTO blobs VALUES (?, ?)", hash, gzipSync(text));
  data.run("INSERT INTO projects (id, user, name, changes, time, rev) VALUES ('old', 'tom', 'p', ?, 0, 1)", hash);
  data.close();
  data = new Data(path.join(folder, "data"));
  const copy = path.join(folder, "data/backups/before-update.sqlite");
  assert.equal(fs.statSync(copy).mode & 0o777, 0o600);
  assert.deepEqual(await data.content(hash), work("old"));
  assert.equal(await put("tom", "old", work("old")), hash);
  assert.deepEqual(await data.content(hash), work("old"));
  await put("tom", "old", work("newer"));
  await data.tidy();
  assert.deepEqual([count("blobs"), count("parts")], [2, 1]);
  // the copy is still what the older version can read
  fs.mkdirSync(path.join(folder, "again"));
  fs.copyFileSync(copy, path.join(folder, "again/codebude.sqlite"));
  const again = new Data(path.join(folder, "again"));
  assert.deepEqual(await again.content(again.get("SELECT changes FROM projects").changes), work("old"));
  again.close();
  // opened again, nothing is updated, so nothing is copied
  const { mtimeMs } = fs.statSync(copy);
  data.close();
  data = new Data(path.join(folder, "data"));
  assert.equal(fs.statSync(copy).mtimeMs, mtimeMs);
  await data.tidy(Date.now() + 6 * 864e5);
  assert.ok(fs.existsSync(copy));
  await data.tidy(Date.now() + 8 * 864e5);
  assert.ok(!fs.existsSync(copy), "what was deleted since is gone from all copies after a week");
});
await check("a daily backup has the pictures", async () => {
  const file = path.join(folder, "backup/codebude.sqlite");
  fs.mkdirSync(path.dirname(file));
  await data.backup(file);
  const copy = new Data(path.dirname(file));
  assert.deepEqual(await copy.content(copy.get("SELECT changes FROM projects").changes), work("newer"));
  copy.close();
});
await check("others go on while a backup is made, and it is whole", async () => {
  for (let i = 0; i < 30; i++) await put("tom", "large" + i, work("large", { "a.png": { data: randomBytes(1e6).toString("base64") } }));
  const file = path.join(folder, "large/codebude.sqlite");
  fs.mkdirSync(path.dirname(file));
  let isDone = false, writes = 0;
  const copying = data.backup(file).finally(() => { isDone = true; });
  while (!isDone) {
    await put("tom", "meanwhile", work("n" + writes++));
    assert.ok(!fs.existsSync(file) || isDone || fs.statSync(file).size > 30e6, "never half a file under this name");
    await new Promise(setImmediate);
  }
  await copying;
  assert.ok(writes > 3, writes);
  const copy = new Data(path.dirname(file));
  assert.equal(copy.get("PRAGMA integrity_check").integrity_check, "ok");
  assert.equal(copy.get("SELECT count(*) AS n FROM projects WHERE id LIKE 'large%'").n, 30);
  copy.close();
  await assert.rejects(data.backup(path.join(folder, "missing/x.sqlite")));
});
await check("at night, or later if the computer was off", async () => {
  const at = (day, hour, minute = 0) => new Date(2027, 0, day, hour, minute).getTime();
  assert.deepEqual([lastTime(3, at(5, 2, 59)), lastTime(3, at(5, 3)), lastTime(3, at(5, 23)), lastTime(0, at(1, 0))], [at(4, 3), at(5, 3), at(5, 3), at(1, 0)]);
  data.set("tidied", at(4, 3, 1));
  assert.deepEqual([at(4, 11), at(5, 2, 59), at(5, 3), at(5, 9)].map(now => data.isTidyDue(3, now)), [false, false, true, true]);
});
await check("a second folder for the backups; if it is missing, there still is the first one", async () => {
  const now = Date.now() + 100 * 864e5, names = f => fs.readdirSync(f).filter(f => f.startsWith("codebude-")).sort(), own = path.join(folder, "data/backups"), copies = path.join(folder, "copies");
  data.copies = copies;
  await assert.rejects(data.tidy(now), /ENOENT/);
  assert.ok(names(own).includes(`codebude-${new Date(now).toISOString().slice(0, 10)}.sqlite`));
  assert.ok(!data.isTidyDue(3, now) && !fs.existsSync(copies));
  fs.mkdirSync(copies);
  fs.writeFileSync(path.join(copies, "notes.txt"), "not ours");
  for (let i = 1; i < 10; i++) await data.tidy(now + i * 864e5);
  assert.equal(names(copies).length, 7);
  assert.deepEqual(names(copies), names(own));
  assert.ok(fs.existsSync(path.join(copies, "notes.txt")));
  assert.deepEqual(fs.readFileSync(path.join(copies, names(copies)[6])), fs.readFileSync(path.join(own, names(own)[6])));
});
data.close();
fs.rmSync(folder, { recursive: true });
console.log(failed ? `${failed} failed` : "all fine");
process.exit(failed ? 1 : 0);
