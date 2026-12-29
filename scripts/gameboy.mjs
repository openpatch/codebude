// node scripts/gameboy.mjs: writes packages/assembler/src/gameboy-player.js from packages/assembler/gameboy/player.asm.
// Only needed when the player changes. RGBDS (https://rgbds.gbdev.io) has to be installed, or be in the folder RGBDS=….
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { pixelText } from "../packages/ide/src/pixel-font.js";

const own = fileURLToPath(new URL("../packages/assembler/", import.meta.url)), folder = fs.mkdtempSync(path.join(os.tmpdir(), "codebude-gameboy-"));
const run = (name, ...options) => execFileSync(process.env.RGBDS ? path.join(process.env.RGBDS, name) : name, options, { stdio: ["ignore", "pipe", "inherit"], encoding: "utf8" });
try {
  // the characters 32 to 127, one bit a dot
  const font = new Uint8Array(96 * 8);
  for (let c = 32; c < 127; c++) pixelText(String.fromCharCode(c), (x, y) => { if (x < 8 && y < 8) font[(c - 32) * 8 + y] |= 0x40 >> x; });
  fs.writeFileSync(path.join(folder, "font.bin"), font);
  const file = name => path.join(folder, name);
  run("rgbasm", "-Wall", "-I", folder, "-o", file("player.o"), path.join(own, "gameboy/player.asm"));
  run("rgblink", "-t", "-n", file("player.sym"), "-o", file("player.gb"), file("player.o"));
  run("rgbfix", "-v", "-p", "0", file("player.gb"));
  const rom = fs.readFileSync(file("player.gb")), used = rom.subarray(0, rom.findLastIndex(b => b !== 0) + 1);
  if (used.length > 0x4000) throw new Error("the player reaches into the place of the program");
  fs.writeFileSync(path.join(own, "src/gameboy-player.js"), `// Made by scripts/gameboy.mjs from gameboy/player.asm with ${run("rgbasm", "--version").trim()}. Do not change it here.\nexport const player = "${used.toString("base64")}";\n`);
  if (process.argv[2]) fs.copyFileSync(file("player.sym"), process.argv[2]);
  console.log(`packages/assembler/src/gameboy-player.js: ${used.length} bytes`);
} finally { fs.rmSync(folder, { recursive: true, force: true }); }
