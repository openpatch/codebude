// node platform/server/tests/media-test.mjs: the collection of costumes and sounds, as a folder that the server reads
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { arrangeMedia } from "../../../packages/ide/src/media.js";
import { listMedia, withMore } from "../src/server/media.js";
import { Data } from "../src/server/data.js";
import { createServer } from "../src/server/server.js";

const folder = fs.mkdtempSync(path.join(os.tmpdir(), "codebude-media-")), app = path.join(folder, "app"), media = path.join(folder, "media");
const write = (f, text) => {
  fs.mkdirSync(path.dirname(path.join(folder, f)), { recursive: true });
  fs.writeFileSync(path.join(folder, f), text);
};
write("app/index.html", "<html><head></head></html>");
write("app/media/library.json", '{"costumes":[]}');
write("secret.svg", "secret");
const data = new Data(path.join(folder, "data")), errors = [], server = createServer({ data, app, media, setupCode: "letmein", log: { error: e => errors.push(e) } });
await new Promise(done => server.listen(0, "127.0.0.1", done));
const get = f => fetch(`http://127.0.0.1:${server.address().port}/media/${f}`);
try {
  assert.deepEqual(await (await get("library.json")).json(), { costumes: [] }, "the one of the app, as long as there is no folder");
  for (const f of ["costumes/Tiere/Hund 2.svg", "costumes/Tiere/Hund 10.svg", "costumes/Stern.png", "costumes/notes.txt", "costumes/.hidden.svg", "Klänge/Wuff.mp3", "sprites/Tiere/Hund/a.svg", "sprites/Tiere/Hund/wuff.wav", "sprites/Ball/ball.png"]) write("media/" + f, "<svg/>");
  fs.symlinkSync(path.join(folder, "secret.svg"), path.join(media, "costumes/link.svg"));
  const found = await (await get("library.json")).json(), names = kind => found[kind].library.map(i => [i.name, i.url, ...i.tags ?? []].filter(Boolean));
  assert.deepEqual(names("costumes").filter(([n]) => n !== "link"), [["Stern", "costumes/Stern.png"], ["Hund 2", "costumes/Tiere/Hund%202.svg", "Tiere"], ["Hund 10", "costumes/Tiere/Hund%2010.svg", "Tiere"]].sort((a, b) => names("costumes").findIndex(n => n[0] === a[0]) - names("costumes").findIndex(n => n[0] === b[0])));
  assert.deepEqual(found.costumes.tags, [{ key: "Tiere", label: "Tiere" }]);
  assert.deepEqual(names("sounds"), [["Wuff", "Kl%C3%A4nge/Wuff.mp3"]]);
  assert.deepEqual(found.sprites.library.map(s => [s.name, s.costumes.length, s.sounds.length, s.tags]), [["Ball", 1, 0, undefined], ["Hund", 1, 1, ["Tiere"]]]);
  const picture = await get("costumes/Tiere/Hund%202.svg");
  assert.equal(picture.status, 200);
  assert.equal(picture.headers.get("content-type"), "image/svg+xml");
  assert.match(picture.headers.get("content-security-policy"), /^sandbox/);
  assert.equal((await get("Kl%C3%A4nge/Wuff.mp3")).status, 200);
  for (const f of ["costumes/link.svg", "..%2fsecret.svg", "costumes%2f..%2f..%2fsecret.svg", "costumes/notes.txt", "costumes/.hidden.svg", "costumes", "%00.svg", "%"]) assert.equal((await get(f)).status, 404, f);
  // the folder media/ of a project follows the same rules
  write("media/sprites/Tiere/Hund/code.scratch", "{}");
  assert.equal((await get("sprites/Tiere/Hund/code.scratch")).status, 200);
  const names2 = value => JSON.parse(JSON.stringify(value, (k, v) => k === "file" || k === "url" ? undefined : k === "code" ? true : v)), all = fs.readdirSync(media, { recursive: true }).filter(f => fs.lstatSync(path.join(media, f)).isFile() && !/(^|\/)\./.test(f));
  assert.deepEqual(names2(arrangeMedia(all.map(f => "media/" + f), f => ({ url: f }))), names2(listMedia(media)));
  assert.equal(listMedia(media).sprites.library.find(s => s.name === "Hund").code, "sprites/Tiere/Hund/code.scratch");
  // before the small collection of the app, or without it
  write("app2/index.html", "<html><head></head></html>");
  write("app2/media/costumes/cat.svg", "cat");
  write("app2/media/library.json", JSON.stringify({ costumes: { tags: [{ key: "animals", label: { en: "Animals", de: "Tiere" } }], library: [{ name: "cat", url: "costumes/cat.svg", tags: ["animals"] }] } }));
  for (const isMediaOnly of [false, true]) {
    const s = createServer({ data, app: path.join(folder, "app2"), media, isMediaOnly, setupCode: "letmein", log: { error: e => errors.push(e) } });
    await new Promise(done => s.listen(0, "127.0.0.1", done));
    const at = f => fetch(`http://127.0.0.1:${s.address().port}/media/${f}`), { costumes } = await (await at("library.json")).json(), cat = costumes.library.find(i => i.name === "cat");
    assert.deepEqual(cat?.tags, isMediaOnly ? undefined : ["Tiere"]);
    assert.deepEqual(costumes.tags, [{ key: "Tiere", label: isMediaOnly ? "Tiere" : { en: "Animals", de: "Tiere" } }]);
    assert.equal((await at("costumes/cat.svg")).status, isMediaOnly ? 404 : 200);
    assert.equal((await at("costumes/Stern.png")).status, 200);
    s.close();
    s.closeAllConnections();
  }
  assert.equal(withMore(listMedia(media), { sounds: [{ name: "a", url: "Kl%C3%A4nge/Wuff.mp3" }] }).sounds.library.length, 1);
  write("media/library.json", '{"sounds":[{"name":"x","url":"y.mp3"}]}');
  assert.deepEqual(await (await get("library.json")).json(), { sounds: [{ name: "x", url: "y.mp3" }] }, "library.json says everything");
  assert.deepEqual(errors, []);
  console.log("all fine");
} finally {
  server.close();
  server.closeAllConnections();
  data.close();
  fs.rmSync(folder, { recursive: true, force: true });
}
