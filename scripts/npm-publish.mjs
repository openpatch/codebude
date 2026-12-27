// node scripts/npm-publish.mjs [--pack folder | --from folder | --dry-run]: puts the packages on npm, after `npm run build`.
// --pack only writes the archives, --from publishes such a folder. What is there in this version already is left out, so it can be repeated.
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { PACKAGES } from "./npm-packages.mjs";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const { values: options } = parseArgs({ options: { pack: { type: "string" }, from: { type: "string" }, "dry-run": { type: "boolean" } } });
const stop = text => {
  console.error(text);
  process.exit(1);
};

const about = PACKAGES.map(p => JSON.parse(fs.readFileSync(path.join(root, "packages", p, "package.json"), "utf8"))), { version } = about[0];
for (const { name, version: own, dependencies = {} } of about) {
  if (own !== version) stop(`${name} is ${own}, others are ${version}: npm run set-version <version>`);
  for (const [other, wanted] of Object.entries(dependencies)) if (about.some(a => a.name === other) && wanted !== version) stop(`${name} wants ${other} ${wanted}, not ${version}`);
}
const tag = process.env.GITHUB_REF_TYPE === "tag" ? process.env.GITHUB_REF_NAME : null;
if (tag && tag !== "v" + version) stop(`The tag is ${tag}, but the packages are ${version}`);

const folder = path.resolve(options.pack ?? options.from ?? fs.mkdtempSync(path.join(os.tmpdir(), "codebude-publish-")));
if (!options.from) {
  if (!fs.existsSync(path.join(root, "packages/ide/dist/package/index.js"))) stop("Nothing is built yet: npm run build");
  fs.mkdirSync(folder, { recursive: true });
  execFileSync("npm", ["pack", "--silent", "--pack-destination", folder, ...PACKAGES.map(p => "--workspace=packages/" + p)], { cwd: root, stdio: ["ignore", "ignore", "inherit"] });
}
const isThere = name => spawnSync("npm", ["view", `${name}@${version}`, "version"], { encoding: "utf8" }).stdout.trim() === version;
for (const { name } of about) {
  const file = path.join(folder, `${name.slice(1).replace("/", "-")}-${version}.tgz`);
  if (!fs.existsSync(file)) stop(file + " is missing");
  if (options.pack) continue;
  if (isThere(name)) {
    console.log(`${name}@${version} is on npm already`);
    continue;
  }
  console.log(`${name}@${version} …`);
  // npm asks for the second factor itself, so it needs the terminal
  const { status } = spawnSync("npm", ["publish", file, "--access", "public", ...version.includes("-") ? ["--tag", "next"] : [], ...options["dry-run"] ? ["--dry-run", "--loglevel", "error"] : []], { stdio: "inherit" });
  if (status) stop(`${name} was not published. Start this again when the reason is gone; the packages before it stay.`);
}
if (!options.pack && !options.from) fs.rmSync(folder, { recursive: true });
