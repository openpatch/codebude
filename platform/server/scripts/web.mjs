import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";
import { frameDocument } from "../../../packages/ide/src/web-boot.js";

const configFile = fileURLToPath(new URL("../vite.config.ts", import.meta.url));

// Both the standalone site and the school server use the same app.
export async function buildWeb(app) {
  await build({ configFile, build: { outDir: app } });
  fs.writeFileSync(path.join(app, "web-frame.html"), frameDocument);
  // Static hosting also serves projects/?id=... one directory below the app.
  fs.mkdirSync(path.join(app, "projects"), { recursive: true });
  const html = fs.readFileSync(path.join(app, "index.html"), "utf8");
  fs.writeFileSync(path.join(app, "projects/index.html"), html.replace(/(href|src)="(?:\.\/)?(?=\w)/g, '$1="../'));
}
