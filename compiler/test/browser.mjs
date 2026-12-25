// Compiles Scratch, the extensions and the test programs in the browser; the result must equal build/jvm.mjs.
import http from "node:http"; import fs from "node:fs"; import os from "node:os"; import { spawn } from "node:child_process"; import path from "node:path"; import { createRequire } from "node:module";
process.chdir(new URL("..", import.meta.url).pathname); const pw = createRequire(new URL("../../../online-ide/package.json", import.meta.url))("playwright-core");
const map = u => ({ "/": "test/page.html", "/sdk.zip": "build/sdk.zip", "/runtime.js": "../packages/jaja/src/runtime.js" })[u] ?? (/^\/w\/[\w.-]+$/.test(u) ? "build/generated/teavm/wasm-gc/" + u.slice(3) : null);
const type = { ".html": "text/html", ".js": "text/javascript", ".wasm": "application/wasm" };
let job, done; const s = http.createServer(async (q, r) => { if (q.url === "/job") return r.end(JSON.stringify(job)); if (q.url === "/done") { let t = ""; for await (const c of q) t += c; r.end(); return done(JSON.parse(t)); } const f = map(q.url.split("?")[0]); if (!f || !fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { "content-type": type[path.extname(f)] ?? "application/octet-stream" }); fs.createReadStream(f).pipe(r); }); await new Promise(f => s.listen(0, "127.0.0.1", f));
const S = "../../scratch-for-java/", X = "org.openpatch.scratch.", files = {};
for (const d of [S + "core/src/main/java", ...["tiled", "ui", "drawing", "actions", "gamepad", "save"].map(e => S + "extensions/" + e + "/src/main/java"), "build/src"])
  for (const f of fs.readdirSync(d, { recursive: true }).filter(f => f.endsWith(".java") && !/(module|package)-info/.test(f)).sort()) files[f] = fs.readFileSync(d + "/" + f, "utf8");
const entries = ["parity.Drive", "parity.Interact", "parity.Live", "spike.SpikePlatform", ...["tiled.Tiled", "ui.Ui", "drawing.Drawing", "actions.Actions", "gamepad.Gamepad"].map(n => X + n + "Extension")];
const which = process.argv[2] ?? "chromium";
// Playwright cannot drive an installed Firefox: it gets its own empty profile, and the page fetches the job itself
const fox = { version: () => "installed", close() { }, async run(url, f, o) {
  job = [f, o]; const profile = fs.mkdtempSync(os.tmpdir() + "/jaja-firefox-"); fs.writeFileSync(profile + "/user.js", 'user_pref("browser.shell.checkDefaultBrowser", false); user_pref("datareporting.policy.dataSubmissionEnabled", false); user_pref("toolkit.telemetry.reportingpolicy.firstRun", false);');
  const p = spawn("firefox", ["--headless", "--no-remote", "--profile", profile, url + "?auto"], { stdio: "ignore" });
  try { return await Promise.race([new Promise(r => done = r), new Promise((_, n) => setTimeout(() => n(new Error("no answer from Firefox")), 40000).unref())]); } finally { const gone = new Promise(r => p.once("exit", r)); p.kill(); await gone; fs.rmSync(profile, { recursive: true, force: true }); } } };
const b = which === "firefox" ? fox : await pw[which].launch({ headless: true });
const show = (n, r) => { console.log(n, JSON.stringify({ ...r, js: r.js?.length })); return r; };
const run = async (n, f, o) => { if (b.run) return show(n, await b.run(`http://127.0.0.1:${s.address().port}/`, f, o)); const p = await b.newPage(); p.on("pageerror", e => console.log("PAGE", e.message)); p.on("console", m => console.log("console:", m.text().slice(0, 600))); await p.goto(`http://127.0.0.1:${s.address().port}/`); await p.waitForFunction(() => window.ready, null, { timeout: 10000 }); const r = await p.evaluate(([f, o]) => run(f, o), [f, o]); await p.close(); return show(n, r); };
console.log(which, b.version());
const bad = await run("errors", { "Main.java": 'public class Main {\n  public static void main(String[] a) {\n    int x = "a";\n    foo();\n  }\n}' }, { prefix: "Main", entries: ["Main"] });
const hello = await run("hello", { "Main.java": 'public class Main { public static void main(String[] a) { for (int i = 0; i < 3; i++) System.out.println("hi " + i); } }' }, { prefix: "Main", entries: ["Main"], repeat: 8 });
const blocks = await run("text blocks", { "Main.java": 'public class Main { static String s = """\n    a\n\n      b  \n    """; static String t = """\n  \\tx\n   y"""; public static void main(String[] a) { System.out.println(s + t); } }' }, { prefix: "Main", entries: ["Main"] });
console.log("text blocks", blocks.js?.includes('"a\\u000a\\u000a  b\\u000a\\u0009x\\u000a y"') || blocks.js?.includes('"a\\u000a\\u000a  b\\u000a"') ? "right" : "WRONG");
const compare = (all, name) => { if (all.js) { fs.writeFileSync("build/" + which + "-" + name + ".mjs", all.js); console.log(name, all.js === fs.readFileSync("build/" + name + ".mjs", "utf8") ? "SAME as on the JVM" : "DIFFERENT from the JVM"); } else console.log(name, "NOT COMPILED"); };
if (process.env.EXAMPLES) { // every example program: put together by examples.sh
  const e = JSON.parse(fs.readFileSync("build/examples.json", "utf8")); compare(await run("examples", e.files, { prefix: "", entries: e.entries }), "examples");
} else if (process.env.NUMBERS) compare(await run("numbers", { "Main.java": fs.readFileSync("build/numbers/Main.java", "utf8") }, { prefix: "", entries: ["Main"] }), "numbers");
else compare(await run("scratch", files, { prefix: "parity.", entries, repeat: 3 }), "jvm");
await b.close(); s.close();
