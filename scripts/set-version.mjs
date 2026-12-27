// node scripts/set-version.mjs 0.2.0: all packages have the same version, and want exactly that of each other.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url))), version = process.argv[2];
if (!/^\d+\.\d+\.\d+(-[\w.]+)?$/.test(version ?? "")) {
  console.error("Which version? For example: npm run set-version 0.2.0");
  process.exit(1);
}
const files = fs.readdirSync(path.join(root, "packages")).map(p => path.join(root, "packages", p, "package.json")).filter(f => fs.existsSync(f));
files.push(path.join(root, "platform/server/package.json"));
for (const file of files) {
  const about = JSON.parse(fs.readFileSync(file, "utf8"));
  about.version = version;
  for (const name in about.dependencies) if (name.startsWith("@code-bude/")) about.dependencies[name] = version;
  fs.writeFileSync(file, JSON.stringify(about, null, 2) + "\n");
}
execFileSync("npm", ["install", "--package-lock-only", "--no-audit", "--no-fund"], { cwd: root, stdio: "inherit" });
