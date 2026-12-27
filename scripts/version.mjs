// The version of a build: the commit it was made from, with + when the working tree had uncommitted
// changes, and the date of that commit. Written as version.js into the app, like templates.js.
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

export function buildStamp(cwd) {
  const git = command => execSync(command, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  try {
    const dirty = git("git status --porcelain") !== "";
    return { sha: git("git rev-parse --short HEAD") + (dirty ? "+" : ""), date: git("git log -1 --format=%cI") };
  } catch {
    return { sha: "", date: "" }; // no git, such as in a downloaded copy
  }
}

export function writeVersion(appDir, cwd) {
  fs.writeFileSync(path.join(appDir, "version.js"), `export const version = ${JSON.stringify(buildStamp(cwd))};\n`);
}
