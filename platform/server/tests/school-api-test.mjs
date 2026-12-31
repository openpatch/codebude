// node platform/server/tests/school-api-test.mjs: the server for schools: who may do what, two devices, retention, backup. Needs no browser.
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { Data } from "../src/server/data.js";
import { createServer } from "../src/server/server.js";

const folder = fs.mkdtempSync(path.join(os.tmpdir(), "codebude-school-")), app = path.join(folder, "app");
fs.mkdirSync(app);
fs.writeFileSync(path.join(app, "index.html"), "<html><head></head></html>");
for (const f of ["app.js", "school-aB3_-x9Z.js", "some-language.js"]) fs.writeFileSync(path.join(app, f), "");
fs.writeFileSync(path.join(app, "chunks.json"), JSON.stringify({ hashed: ["school-aB3_-x9Z.js"], preload: ["school-aB3_-x9Z.js", "gone.js"] }));
const data = new Data(path.join(folder, "data")), errors = [], server = createServer({ data, app, setupCode: "letmein", log: { error: e => errors.push(e) } });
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
  const ask = async (method, address, body, headers = {}) => {
    const answer = await fetch(base + "api/" + address, { method, headers: { cookie, ...method === "GET" ? {} : { "content-type": "application/json" }, ...headers }, body: method === "GET" ? undefined : JSON.stringify(body ?? {}) });
    const set = answer.headers.get("set-cookie");
    if (set) cookie = set.split(";")[0];
    const value = await answer.json();
    return { status: answer.status, value, set };
  };
  ask.ok = async (...what) => {
    const { status, value } = await ask(...what);
    assert.equal(status, 200, `${what[0]} ${what[1]}: ${status} ${JSON.stringify(value)}`);
    return value;
  };
  ask.no = async (code, ...what) => {
    const { value, status } = await ask(...what);
    assert.equal(value.error, code, `${what[0]} ${what[1]}: ${status} ${JSON.stringify(value).slice(0, 200)}`);
  };
  return ask;
};
const admin = person(), teacher = person(), other = person(), mia = person(), tom = person(), stranger = person();
let room, code, task, miaName, miaCode, tomName;
const project = { files: { "Main.java": "class Main { }", "MainTest.java": "@Test", "Solution.java": "SECRET" }, assets: { "a.png": { data: "AAAA" }, "b.png": "examples/b.png" } };
const work = files => ({ version: 1, files, assets: {}, removed: [], written: {}, places: [] });

await check("the first account needs the code; there is only one first", async () => {
  await admin.no("setup", "POST", "setup", { code: "x", name: "Ada", password: "12345678" });
  await admin.no("short", "POST", "setup", { code: "letmein", name: "Ada", password: "1234567" });
  assert.equal((await admin.ok("POST", "setup", { code: "letmein", name: "Ada", password: "password-a", school: "Test school" })).user.role, "admin");
  await stranger.no("missing", "POST", "setup", { code: "letmein", name: "Eve", password: "password-e" });
  const { user, server: s, setup } = await admin.ok("GET", "me");
  assert.deepEqual([user.name, s.name, setup], ["Ada", "Test school", false]);
});
await check("teachers: the first password has to be changed before anything works", async () => {
  const { password } = await admin.ok("POST", "admin/teachers", { name: "Mr  Smith" });
  await admin.no("taken", "POST", "admin/teachers", { name: "mr smith" });
  assert.equal((await teacher.ok("POST", "login", { name: "MR SMITH", password })).user.fresh, true);
  await teacher.no("fresh", "GET", "classes");
  await teacher.no("same", "POST", "password", { old: password, password });
  await teacher.ok("POST", "password", { old: password, password: "password-t" });
  await teacher.ok("GET", "classes");
  const second = await admin.ok("POST", "admin/teachers", { name: "Other" });
  await other.ok("POST", "login", { name: "Other", password: second.password });
  await other.ok("POST", "password", { old: second.password, password: "password-o" });
  await teacher.no("missing", "GET", "admin");
  await teacher.no("missing", "GET", "admin/backup");
});
await check("a class: joining with the code, accounts by the teacher", async () => {
  room = (await teacher.ok("POST", "classes", { name: "10a" })).id;
  code = (await teacher.ok("GET", `classes/${room}`)).code;
  await stranger.no("code", "POST", "join", { code: "zzzzzz" });
  // a name that is sent all the same is not kept
  const { user, code: own } = await mia.ok("POST", "join", { code: ` ${code.toUpperCase()} `, name: "Mia Realname", language: "de" });
  assert.match(own, /^[a-z2-9]{4}-[a-z2-9]{4}$/);
  miaCode = own;
  assert.equal(user.role, "student");
  assert.match(user.name, /^\p{L}+ \d{3}$/u);
  miaName = user.name;
  await teacher.no("invalid", "POST", `classes/${room}/students`, { names: ["Tom Realname"] });
  const list = await teacher.ok("POST", `classes/${room}/students`, { count: 30, names: ["Tom Realname"] });
  assert.equal(new Set(list.map(s => s.name)).size, 30);
  tomName = list[0].name;
  for (const f of fs.readdirSync(path.join(folder, "data")).filter(f => f.startsWith("codebude.sqlite"))) assert.ok(!fs.readFileSync(path.join(folder, "data", f)).includes("Realname"), f);
  await tom.ok("POST", "login", { code: ` ${list[0].code.toUpperCase().replace("-", " ")}` });
  await stranger.no("login", "POST", "login", { name: tomName, password: list[0].code });
  await tom.no("missing", "POST", "password", { old: list[0].code, password: "password-j" });
  assert.equal((await teacher.ok("GET", `classes/${room}`)).students.filter(s => s.fresh).length, 29);
  await teacher.ok("PATCH", `classes/${room}`, { open: false });
  await stranger.no("code", "POST", "join", { code, name: "Eve", password: "password-e" });
  await teacher.ok("PATCH", `classes/${room}`, { open: true, code: true });
  assert.notEqual((await teacher.ok("GET", `classes/${room}`)).code, code);
});
await check("classroom networks are private to a task, opt-in and time-limited", async () => {
  const base = { files: { "Main.java": "class Main {}" }, title: "Network", published: true, libraries: ["nrw"] };
  const path = "tasks/" + (await teacher.ok("POST", `classes/${room}/tasks`, base)).id, address = path + "/network";
  const join = { join: true }, enabled = { ...base, network: true };
  await mia.no("missing", "POST", address, join);
  await mia.no("missing", "PUT", path, enabled);
  await teacher.ok("PUT", path, enabled);
  await stranger.no("session", "POST", address, join);
  await other.no("missing", "POST", address, join);
  const a = await mia.ok("POST", address, join), b = await tom.ok("POST", address, join);
  const ip = (await mia.ok("GET", path)).networkIP;
  await tom.no("missing", "POST", address, a);
  const listen = { op: "listen", id: 1, port: 8080 }, connect = { ...listen, op: "connect", ip };
  await mia.ok("POST", address, { ...a, commands: [listen] });
  const second = "tasks/" + (await teacher.ok("POST", `classes/${room}/tasks`, enabled)).id;
  const c = await tom.ok("POST", second + "/network", join);
  assert.deepEqual((await tom.ok("POST", second + "/network", { ...c, commands: [connect] })).events, [{ op: "closed", id: 1 }]);
  await teacher.ok("DELETE", second);
  assert.deepEqual((await tom.ok("POST", address, { ...b, commands: [connect] })).events, [{ op: "ready", id: 1 }]);
  await tom.no("invalid", "POST", address, { ...b, commands: [{ op: "send", id: 1, text: "x".repeat(4097) }] });
  await teacher.ok("PUT", path, { ...enabled, due: Date.now() - 1 });
  await tom.no("missing", "POST", address, b);
  await teacher.ok("PUT", path, enabled);
  await mia.no("missing", "POST", address, a);
  await teacher.ok("PUT", path, { ...enabled, published: false });
  await teacher.no("missing", "POST", address, join);
  await teacher.ok("DELETE", path);
});
await check("a task: drafts are not visible, files for teachers never leave", async () => {
  const body = { ...project, title: "Bees", text: "# Do", due: Date.now() + 1e6, published: false, roles: { "MainTest.java": "hidden", "Solution.java": "teacher", "Main.java": "edit", "nothing": "hidden" } };
  task = (await teacher.ok("POST", `classes/${room}/tasks`, body)).id;
  await mia.no("missing", "GET", `tasks/${task}`);
  assert.deepEqual((await mia.ok("GET", "classes"))[0].tasks, []);
  await teacher.ok("PUT", `tasks/${task}`, { ...body, published: true });
  const { value } = await mia("GET", `tasks/${task}`);
  assert.deepEqual(Object.keys(value.files), ["Main.java", "MainTest.java"]);
  assert.deepEqual(value.roles, { "MainTest.java": "hidden" });
  assert.ok(!JSON.stringify(value).includes("Solution") && !JSON.stringify(value).includes("SECRET"));
  assert.deepEqual((await teacher.ok("GET", `tasks/${task}`)).files, project.files);
});
await check("a task that starts later is not there before", async () => {
  const body = { ...project, title: "Later", text: "", published: true, due: Date.now() + 2e6 }, seen = async () => (await mia.ok("GET", "classes"))[0].tasks.map(t => t.title);
  await teacher.no("times", "POST", `classes/${room}/tasks`, { ...body, start: body.due + 1 });
  const later = (await teacher.ok("POST", `classes/${room}/tasks`, { ...body, start: Date.now() + 1e6 })).id;
  assert.deepEqual(await seen(), ["Bees"]);
  await mia.no("missing", "GET", `tasks/${later}`);
  await mia.no("missing", "POST", `tasks/${later}/submissions`, { changes: null });
  await teacher.ok("PUT", `tasks/${later}`, { ...body, start: Date.now() - 1000 });
  assert.deepEqual((await seen()).toSorted(), ["Bees", "Later"]);
  await mia.ok("GET", `tasks/${later}`);
  await teacher.ok("DELETE", `tasks/${later}`);
});
await check("nobody gets at what belongs to others", async () => {
  await mia.ok("PUT", "projects/p1", { name: "Mine", time: 5, changes: null, base: project });
  await tom.no("missing", "GET", "projects/p1");
  await tom.no("missing", "GET", "projects/p1/versions");
  await tom.no("missing", "DELETE", "projects/p1");
  await tom.ok("PUT", "projects/p1", { name: "Also p1", base: project }); // ids are only unique for one person
  assert.equal((await mia.ok("GET", "projects/p1")).name, "Mine");
  for (const [method, address] of [["GET", `classes/${room}`], ["PATCH", `classes/${room}`], ["DELETE", `classes/${room}`], ["GET", `tasks/${task}`], ["PUT", `tasks/${task}`], ["DELETE", `tasks/${task}`], ["POST", `classes/${room}/students`], ["POST", `classes/${room}/tasks`], ["GET", `classes/${room}/submissions`], ["GET", `tasks/${task}/submissions`]]) {
    await other.no("missing", method, address, { ...project, title: "x", count: 1 });
    await stranger.no("session", method, address, {});
  }
  for (const [method, address] of [["GET", `classes/${room}`], ["DELETE", `classes/${room}`], ["PUT", `tasks/${task}`], ["POST", "classes"], ["GET", `classes/${room}/submissions`], ["GET", "admin"], ["POST", "admin/teachers"]]) await mia.no("missing", method, address, { ...project, title: "x", name: "x" });
});
await check("two devices: the later one wins, the other one is a version", async () => {
  const at = Date.now() - 1e5;
  const first = await mia.ok("PUT", "projects/two", { name: "Two", time: at, changes: work({ a: "0" }), base: project });
  assert.equal(first.rev, 1);
  await mia.ok("PUT", "projects/two", { name: "Two", time: at + 10, rev: 1, changes: work({ a: "school" }) });
  // at home, from the same start, but later
  const later = await mia.ok("PUT", "projects/two", { name: "Two", time: at + 20, rev: 1, changes: work({ a: "home" }) });
  assert.equal(later.project, undefined);
  assert.equal((await mia.ok("GET", "projects/two")).changes.files.a, "home");
  assert.deepEqual((await mia.ok("GET", "projects/two/versions")).map(v => [v.name, v.changes.files.a]), [["@other", "school"]]);
  // a third device comes with something older
  const older = await mia.ok("PUT", "projects/two", { name: "Two", time: at + 15, rev: 1, changes: work({ a: "old laptop" }) });
  assert.equal(older.project.changes.files.a, "home");
  assert.equal((await mia.ok("GET", "projects/two/versions")).length, 2);
  // the same content is no conflict
  await mia.ok("PUT", "projects/two", { name: "Two", time: at + 30, rev: 1, changes: work({ a: "home" }) });
  assert.equal((await mia.ok("GET", "projects/two/versions")).length, 2);
});
await check("versions: 30 automatic ones, named ones stay", async () => {
  await mia.ok("POST", "projects/two/versions", { name: "First idea", changes: work({ a: "idea" }), time: 1 });
  for (let i = 0; i < 40; i++) await mia.ok("POST", "projects/two/versions", { changes: work({ a: String(i) }) });
  const list = await mia.ok("GET", "projects/two/versions");
  assert.equal(list.filter(v => !v.name || v.name === "@other").length, 30);
  assert.ok(list.some(v => v.name === "First idea"));
});
await check("handing in, giving back, the answer", async () => {
  await mia.ok("PUT", `projects/task-${task}`, { name: "x", task, changes: work({ "Main.java": "mine" }) });
  const results = [{ suite: "MainTest", test: "a", name: "a", state: "passed", message: null }];
  const { id } = await mia.ok("POST", `tasks/${task}/submissions`, { changes: work({ "Main.java": "mine" }), results });
  await mia.no("submitted", "POST", `tasks/${task}/submissions`, { changes: work({ "Main.java": "mine" }), results });
  assert.equal((await teacher.ok("GET", "classes"))[0].waiting, 1);
  const seen = await teacher.ok("GET", `submissions/${id}`);
  assert.equal(seen.student, miaName);
  assert.equal(seen.files["Solution.java"], "SECRET");
  await other.no("missing", "GET", `submissions/${id}`);
  await mia.no("missing", "GET", `submissions/${id}`);
  await mia.no("missing", "PATCH", `submissions/${id}`, { state: "accepted" });
  const feedback = { text: "Good", comments: [{ id: "c1", file: "Main.java", line: 1, code: "mine", text: "Why?" }] };
  await teacher.ok("PATCH", `submissions/${id}`, { feedback, checked: [{ state: "failed" }] });
  assert.equal((await mia.ok("GET", `tasks/${task}/submissions`))[0].feedback, null, "a draft is not shown");
  await teacher.ok("PATCH", `submissions/${id}`, { state: "returned" });
  const [answer] = await mia.ok("GET", `tasks/${task}/submissions`);
  assert.deepEqual([answer.state, answer.feedback, answer.results], ["returned", feedback, { passed: 0, all: 1 }]);
  assert.deepEqual(await tom.ok("GET", `tasks/${task}/submissions`), []);
  // what the student does about a comment
  const marks = { c1: { file: "Main.java", line: 4, code: "yours", isDone: true, more: 1 }, other: { line: 1 } }, seenBy = async () => (await teacher.ok("GET", `submissions/${id}`)).feedback.comments[0];
  await tom.no("missing", "PATCH", `submissions/${id}/marks`, { marks });
  await teacher.no("missing", "PATCH", `submissions/${id}/marks`, { marks });
  await mia.ok("PATCH", `submissions/${id}/marks`, { marks });
  assert.deepEqual(await seenBy(), { ...feedback.comments[0], isDone: true, now: { file: "Main.java", line: 4, code: "yours" } });
  await teacher.ok("PATCH", `submissions/${id}`, { feedback: { ...feedback, text: "Very good" } });
  assert.equal((await seenBy()).isDone, true, "the comment is the same");
  await teacher.ok("PATCH", `submissions/${id}`, { feedback: { ...feedback, comments: [{ ...feedback.comments[0], text: "Why now?" }] } });
  assert.equal((await seenBy()).isDone, undefined, "it says something else now");
  await mia.ok("PATCH", `submissions/${id}/marks`, { marks: null });
  await teacher.ok("PATCH", `submissions/${id}`, { feedback });
  assert.equal((await mia.ok("GET", "classes"))[0].tasks[0].state, "returned");
  assert.equal((await teacher.ok("GET", `classes/${room}/submissions`))[0].student, miaName);
});
await check("live: who has begun, the tests, the newest work; only for the teacher of the class", async () => {
  const of = async who => (await teacher.ok("GET", `tasks/${task}/live`)).students.find(s => s.name === who), { id: miaId } = await of(miaName), before = await of(miaName);
  assert.equal((await of(tomName)).work, null);
  assert.equal(before.submission.state, "returned");
  await mia.no("invalid", "POST", `tasks/${task}/progress`, { passed: 3, all: 2 });
  await mia.ok("POST", `tasks/${task}/progress`, { passed: 1, all: 2 });
  const { work } = await of(miaName);
  assert.deepEqual([work.progress.passed, work.progress.all], [1, 2]);
  assert.ok(work.received <= work.progress.at);
  const seen = await teacher.ok("GET", `tasks/${task}/works/${miaId}`);
  assert.equal(seen.files["Solution.java"], "SECRET");
  assert.equal(seen.changes.files["Main.java"], "mine");
  assert.equal((await teacher.ok("GET", `tasks/${task}/works/${miaId}?rev=${seen.rev}`)).changes, undefined, "nothing newer");
  for (const [who, code] of [[mia, "missing"], [tom, "missing"], [other, "missing"], [stranger, "session"]]) for (const address of ["live", `works/${miaId}`]) await who.no(code, "GET", `tasks/${task}/${address}`);
});
await check("a corrected task reaches the work; the submission stays as it was", async () => {
  const body = { ...project, title: "Bees 2", published: true, roles: { "Solution.java": "teacher" }, files: { ...project.files, "Help.md": "new" } };
  const before = (await mia.ok("GET", "projects")).find(p => p.task === task).base;
  await teacher.ok("PUT", `tasks/${task}`, body);
  const mine = (await mia.ok("GET", "projects")).find(p => p.task === task), full = await mia.ok("GET", `projects/${mine.id}`);
  assert.notEqual(mine.base, before);
  assert.deepEqual([full.files["Help.md"], full.changes.files["Main.java"], full.name, full.base], ["new", "mine", "Bees 2", mine.base]);
  const [s] = (await teacher.ok("GET", `classes/${room}`)).submissions;
  assert.equal((await teacher.ok("GET", `submissions/${s.id}`)).files["Help.md"], undefined);
});
await check("other websites and strange content are refused", async () => {
  await mia.no("origin", "POST", "logout", {}, { "sec-fetch-site": "cross-site" });
  await mia.no("origin", "POST", "logout", {}, { origin: "https://evil.example" });
  await mia.no("origin", "POST", "logout", {}, { "content-type": "text/plain" });
  for (const base of [{ files: { "../x": "" } }, { files: { "/etc/passwd": "" } }, { files: { a: 1 } }, { files: {}, assets: { a: "https://evil.example/x.png" } }, { files: {}, assets: { a: "//evil.example/x" } }, {}]) await mia.no("invalid", "PUT", "projects/strange", { name: "x", base });
  await mia.no("invalid", "PUT", "projects/two", { name: "x", changes: { assets: { a: { url: "https://evil.example/x.png" } } } });
  await mia.no("invalid", "PUT", "projects/a%2Fb", { name: "x", base: project });
  await mia.no("missing", "GET", "__proto__");
  const raw = await new Promise(done => http.get(base + "../../../etc/passwd", done));
  assert.equal(raw.statusCode, 404);
  const page = await fetch(base);
  assert.match(await page.text(), /<meta name="codebude-server" content="\/api\/">/);
  assert.match(page.headers.get("content-security-policy"), /default-src 'none'/);
  // what the build says never changes is kept, other names that only look like it are not
  const cached = async f => (await fetch(new URL(f, base))).headers.get("cache-control");
  assert.equal(await cached("school-aB3_-x9Z.js"), "public, max-age=31536000, immutable");
  for (const f of ["", "app.js", "some-language.js"]) assert.equal(await cached(f), "no-cache", f);
  const start = await (await fetch(base)).text();
  for (const link of ['rel="preload" as="fetch" crossorigin href="/api/me"', 'rel="modulepreload" crossorigin href="/school-aB3_-x9Z.js"']) assert.ok(start.includes(link), link);
  assert.ok(!start.includes("gone.js"));
  assert.equal((await fetch(base, { headers: { "if-none-match": page.headers.get("etag") } })).status, 304);
});
await check("cookies, logging out, a new code ends all sessions", async () => {
  const phone = person(), { set } = await phone("POST", "login", { code: miaCode, stay: true });
  assert.match(set, /HttpOnly; SameSite=Strict; Max-Age=7776000/);
  await phone.ok("POST", "logout");
  await phone.no("session", "GET", "projects");
  await mia.ok("GET", "projects");
  const { id } = (await teacher.ok("GET", `classes/${room}`)).students.find(s => s.name === miaName);
  await other.no("missing", "POST", `classes/${room}/students/${id}/code`);
  const { code: fresh } = await teacher.ok("POST", `classes/${room}/students/${id}/code`);
  await mia.no("session", "GET", "projects");
  await mia.no("loginCode", "POST", "login", { code: miaCode });
  await mia.ok("POST", "login", { code: fresh });
  assert.ok((await mia.ok("GET", "projects")).length > 1, "the work is still there");
  // teachers: a new password ends the other sessions
  const laptop = person();
  await laptop.ok("POST", "login", { name: "Mr Smith", password: "password-t" });
  await teacher.ok("POST", "password", { old: "password-t", password: "password-u" });
  await laptop.no("session", "GET", "classes");
  await teacher.ok("GET", "classes");
  for (const f of fs.readdirSync(path.join(folder, "data")).filter(f => f.startsWith("codebude.sqlite"))) for (const secret of [fresh, fresh.replace("-", ""), "password-u"]) assert.ok(!fs.readFileSync(path.join(folder, "data", f)).includes(secret), f);
});
await check("guessing is slowed down", async () => {
  const thief = person();
  for (let i = 0; i < 10; i++) await thief.no("login", "POST", "login", { name: "Other", password: "guess" + i });
  await thief.no("wait", "POST", "login", { name: "Other", password: "password-o" });
  await other.ok("GET", "projects"); // whoever is logged in goes on
  for (const code of ["", null, 5, {}, "code."]) await thief.no("loginCode", "POST", "login", { code });
  await Promise.all(Array.from({ length: 195 }, (_, i) => thief("POST", "login", { code: "guess" + i })));
  await thief.no("wait", "POST", "login", { code: "guess" });
  // all at once is no way around it, and who is right does not count
  const at = async (count, body) => Object.entries(Object.groupBy(await Promise.all(Array.from({ length: count }, () => person()("POST", "login", body))), a => a.status)).map(([status, all]) => [+status, all.length]);
  assert.deepEqual(await at(40, { name: "Nobody", password: "guess" }), [[403, 10], [429, 30]]);
  for (let i = 0; i < 3; i++) assert.deepEqual(await at(8, { name: "Ada", password: "password-a" }), [[200, 8]]);
});
await check("a deleted task leaves the work to the students, a class goes with its accounts", async () => {
  await teacher.ok("DELETE", `tasks/${task}`);
  const mine = (await mia.ok("GET", "projects")).find(p => p.id === `task-${task}`), full = await mia.ok("GET", `projects/${mine.id}`);
  assert.deepEqual([mine.task, full.name, full.changes.files["Main.java"], full.files["Solution.java"]], [null, "Bees 2", "mine", undefined]);
  const second = (await other.ok("POST", "classes", { name: "Club" })).id;
  await mia.ok("POST", "join", { code: (await other.ok("GET", `classes/${second}`)).code });
  await admin.no("classes", "DELETE", `admin/teachers/${(await admin.ok("GET", "admin")).teachers.find(t => t.name === "Mr Smith").id}`);
  await teacher.ok("DELETE", `classes/${room}?accounts=1`);
  await mia.ok("GET", "projects");
  await tom.no("session", "GET", "projects");
  const { id } = (await other.ok("GET", `classes/${second}`)).students[0];
  await other.ok("DELETE", `classes/${second}/students/${id}`);
  await mia.no("session", "GET", "projects");
  assert.equal(data.get("SELECT count(*) AS n FROM projects").n, 0);
});
await check("the backup, what nobody needs, and accounts that are not used", async () => {
  const answer = await fetch(base + "api/admin/backup", { headers: { cookie: "" } });
  assert.equal(answer.status, 401);
  data.set("months", 6);
  const now = Date.now();
  data.run("INSERT INTO users VALUES ('old', 'Old', 'old', 'student', 'x', 0, 0, 0), ('new', 'New', 'new', 'student', 'x', 0, 0, ?)", now);
  await data.tidy(now);
  assert.deepEqual(data.all("SELECT id FROM users WHERE role = 'student'").map(u => u.id), ["new"]);
  assert.equal(data.get("SELECT count(*) AS n FROM blobs").n, 0);
  for (let i = 1; i < 10; i++) await data.tidy(now + i * 864e5);
  const copies = fs.readdirSync(path.join(folder, "data/backups"));
  assert.equal(copies.length, 7);
  fs.mkdirSync(path.join(folder, "again"));
  fs.copyFileSync(path.join(folder, "data/backups", copies[6]), path.join(folder, "again/codebude.sqlite"));
  const again = new Data(path.join(folder, "again"));
  assert.equal(again.setting("name"), "Test school");
  again.close();
});
await check("no errors in the server", async () => assert.deepEqual(errors, []));
server.close();
server.closeAllConnections();
data.close();
fs.rmSync(folder, { recursive: true });
console.log(failed ? `${failed} failed` : "all fine");
process.exit(failed ? 1 : 0);
