// What Python and Typst need beside their npm packages: Python's libraries and Typst's fonts. Everything is checked against its
// SHA-256 and kept in packages/*/downloads, which is not in Git. Called by scripts/build.mjs.
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

const fonts = "https://cdn.jsdelivr.net/gh/typst/typst-assets@v0.14.0/files/fonts/";
const FONTS = JSON.parse(fs.readFileSync(path.join(root, "scripts/fonts.json"), "utf8"));
const PYFLAKES = ["pyflakes.whl", "https://files.pythonhosted.org/packages/fd/52/98c9a0e4718abe887121279457bc7140115df22d714b7183880eb61e359f/pyflakes-4.1.0-py2.py3-none-any.whl", "b2e05e6bac8e49b67be2a6ffa63422c60f7193fc72e8180255907b41ec997dc1"];
/** What programs can import, and jedi, which completes them. What these need comes with them. */
const LIBRARIES = ["numpy", "pandas", "matplotlib", "pillow", "pygame-ce", "sympy", "jedi"];

const sum = bytes => createHash("sha256").update(bytes).digest("hex");
async function get(folder, [name, url, sha256]) {
  const file = path.join(folder, name);
  if (fs.existsSync(file) && sum(fs.readFileSync(file)) === sha256) return;
  console.log("getting", url);
  const answer = await fetch(url);
  if (!answer.ok) throw new Error(`${url}: ${answer.status}`);
  const bytes = Buffer.from(await answer.arrayBuffer());
  if (sum(bytes) !== sha256) throw new Error(`${url} is not the file that was expected: ${sum(bytes)}`);
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(file, bytes);
}

/** Python's libraries; returns the folder, the names of the files, and Pyodide's list of packages with only these. */
export async function pythonPackages() {
  const folder = path.join(root, "packages/python/downloads"), pyodide = path.join(root, "node_modules/pyodide"), lock = JSON.parse(fs.readFileSync(path.join(pyodide, "pyodide-lock.json"), "utf8")), { version } = JSON.parse(fs.readFileSync(path.join(pyodide, "package.json"), "utf8"));
  const wanted = new Map(), add = name => {
    if (wanted.has(name)) return;
    const p = lock.packages[name];
    if (!p) throw new Error(`Pyodide ${version} has no package ${name}`);
    wanted.set(name, p);
    p.depends.forEach(d => add(d.toLowerCase()));
  };
  LIBRARIES.forEach(add);
  const files = [...wanted.values()].map(p => [p.file_name, `https://cdn.jsdelivr.net/pyodide/v${version}/full/${p.file_name}`, p.sha256]);
  for (const f of [...files, PYFLAKES]) await get(folder, f);
  return { folder, files: [...files.map(f => f[0]), PYFLAKES[0]], lock: { ...lock, packages: Object.fromEntries(wanted) } };
}

export async function typstFonts() {
  const folder = path.join(root, "packages/typst/downloads");
  for (const [name, sha256] of Object.entries(FONTS)) await get(folder, [name, fonts + name, sha256]);
  return { folder, files: Object.keys(FONTS) };
}
