// node host/missing.mjs [folder]: used JDK members the runtime has not got
import "./node.mjs"; import fs from "node:fs"; import path from "node:path";
const dir = path.resolve(process.argv[2] ?? "out/f"); const names = fs.readFileSync(dir + "/out/jdk.txt", "utf8").trim().split("\n");
fs.writeFileSync(dir + "/m.mjs", fs.readFileSync(dir + "/scratch.mjs", "utf8") + "\nexport const get=n=>eval(n);"); const { get } = await import(dir + "/m.mjs"); fs.rmSync(dir + "/m.mjs");
for (const n of names) { const [, c, k, m] = /^([^.#]+)([.#])(.*)$/.exec(n); let C; try { C = get(c); } catch { console.log("class", c, m); continue; }
  const p = { java_lang_String: String, java_lang_Integer: Number, java_lang_Number: Number, java_lang_Boolean: Boolean, java_lang_Long: BigInt }[c]?.prototype ?? {};
  if (k === "." ? !(m in C) : !(m in C.prototype) && !(m in p) && (!C.$isIface || C.toString().length < 60 && !names.length)) console.log(n); }
