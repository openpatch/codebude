// node platform/server/tests/media-test.mjs: the collection of costumes and sounds, as a folder that the server reads
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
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
