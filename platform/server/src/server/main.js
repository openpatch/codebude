#!/usr/bin/env node
// Starts the server: node main.js [--port 8080] [--host 127.0.0.1] [--data ./data] [--app folder] [--assets folder] [--assets-only] [--local-addresses] [--proxy] [--hour 3] [--copies folder]
//                    node main.js reset "name": a new first password, for an admin who has forgotten the own one
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { Data, hashPassword, newCode } from "./data.js";
import { createServer } from "./server.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const { values, positionals } = parseArgs({ allowPositionals: true, options: { port: { type: "string" }, host: { type: "string" }, data: { type: "string" }, app: { type: "string" }, assets: { type: "string" }, "assets-only": { type: "boolean" }, "local-addresses": { type: "boolean" }, proxy: { type: "boolean" }, hour: { type: "string" }, copies: { type: "string" } } });
const setting = (name, otherwise) => values[name] ?? process.env["CODEBUDE_" + name.toUpperCase().replaceAll("-", "_")] ?? otherwise;
const isOn = name => /^(true|1|yes)$/.test(String(setting(name, false)));
const hour = Number(setting("hour", 3)), copies = setting("copies", null);
if (!Number.isInteger(hour) || hour < 0 || hour > 23) throw new Error("The hour for the daily backup is a number from 0 to 23");
const data = new Data(path.resolve(setting("data", "data")), { copies: copies && path.resolve(copies) });

if (positionals[0] === "reset") {
  const password = newCode(10), name = positionals[1]?.normalize("NFKC").toLowerCase() ?? "", hash = await hashPassword(password);
  const found = data.run("UPDATE users SET password = ?, fresh = 1 WHERE folded = ?", hash, name);
  if (found) data.run("DELETE FROM sessions WHERE user = (SELECT id FROM users WHERE folded = ?)", name);
  console.log(found ? `New first password: ${password}` : "There is no account with this name.");
  data.close();
  process.exit(found ? 0 : 1);
}

const app = path.resolve(setting("app", [path.join(here, "../../app"), path.join(here, "../../../../packages/ide/dist/app")].find(f => fs.existsSync(f)) ?? "app"));
const setupCode = data.get("SELECT 1 FROM users") ? null : newCode(10), port = Number(setting("port", 8080)), host = setting("host", "127.0.0.1");
const server = createServer({ data, app, assets: path.resolve(setting("assets", path.join(setting("data", "data"), "assets"))), isAssetsOnly: isOn("assets-only"), isBehindProxy: isOn("proxy"), isLocalFine: isOn("local-addresses"), setupCode });
server.listen(port, host, () => {
  console.log(`Codebude is running: http://${host}:${port}/`);
  if (setupCode) console.log(`Open it to make the first account. The code for it: ${setupCode}`);
});
let isTidying = false, notBefore = 0;
/** Looks at the clock instead of waiting for a day: so it is also right after the computer was asleep or the time has changed. */
const tidy = async () => {
  if (isTidying || Date.now() < notBefore || !data.isTidyDue(hour)) return;
  isTidying = true;
  try { await data.tidy(); } catch (e) {
    console.error("The daily backup did not work", e);
    notBefore = Date.now() + 36e5;
  } finally { isTidying = false; }
};
if (!data.libraries.isAvailable) console.log("There is no git on this computer: teachers cannot use the task library.");
tidy();
setInterval(tidy, 6e4).unref();
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => {
  server.close(() => {
    data.close();
    process.exit(0);
  });
  server.closeIdleConnections();
  setTimeout(() => process.exit(0), 5000).unref();
});
