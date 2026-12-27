#!/usr/bin/env node
// Starts the server: node main.js [--port 8080] [--host 127.0.0.1] [--data ./data] [--app folder] [--proxy]
//                    node main.js reset "name": a new first password, for an admin who has forgotten the own one
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { Data, hashPassword, newCode } from "./data.js";
import { createServer } from "./server.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const { values, positionals } = parseArgs({ allowPositionals: true, options: { port: { type: "string" }, host: { type: "string" }, data: { type: "string" }, app: { type: "string" }, proxy: { type: "boolean" } } });
const setting = (name, otherwise) => values[name] ?? process.env["CODEBUDE_" + name.toUpperCase()] ?? otherwise;
const data = new Data(path.resolve(setting("data", "data")));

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
const server = createServer({ data, app, isBehindProxy: /^(true|1|yes)$/.test(String(setting("proxy", false))), setupCode });
server.listen(port, host, () => {
  console.log(`Codebude is running: http://${host}:${port}/`);
  if (setupCode) console.log(`Open it to make the first account. The code for it: ${setupCode}`);
});
const tidy = () => data.tidy().catch(e => console.error("The daily backup did not work", e));
if (!data.libraries.isAvailable) console.log("There is no git on this computer: teachers cannot use the task library.");
tidy();
setInterval(tidy, 864e5).unref();
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => {
  server.close(() => {
    data.close();
    process.exit(0);
  });
  server.closeIdleConnections();
  setTimeout(() => process.exit(0), 5000).unref();
});
