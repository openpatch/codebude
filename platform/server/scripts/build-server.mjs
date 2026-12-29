import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const server = fileURLToPath(new URL("../", import.meta.url));

// The release keeps src/main.js as its entry point for Docker and PM2.
export function buildServer(app) {
  const dist = path.join(server, "dist");
  fs.rmSync(dist, { recursive: true, force: true });
  for (const dir of ["src/server", "src/shared"]) {
    fs.cpSync(path.join(server, dir), path.join(dist, dir), { recursive: true });
  }
  // the release has no packages/
  fs.copyFileSync(path.join(server, "../../packages/ide/src/type-files.js"), path.join(dist, "src/shared/project-types.js"));
  // React and the frontend toolchain are bundled or used only during the build.
  const { scripts, dependencies, devDependencies, ...manifest } = JSON.parse(fs.readFileSync(path.join(server, "package.json"), "utf8"));
  fs.writeFileSync(path.join(dist, "package.json"), JSON.stringify(manifest, null, 2) + "\n");
  for (const file of ["src/main.js", "README.md", "Dockerfile", "compose.yaml", "Caddyfile"]) {
    fs.copyFileSync(path.join(server, file), path.join(dist, file));
  }
  for (const file of ["LICENSE", "THIRD-PARTY.md", "openjdk.license.md"]) {
    fs.copyFileSync(path.join(server, "../..", file), path.join(dist, file));
  }
  fs.cpSync(app, path.join(dist, "app"), { recursive: true });
}
