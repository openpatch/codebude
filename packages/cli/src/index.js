#!/usr/bin/env node
// codebude <command>
import { assets } from "./assets.js";

const [command, ...rest] = process.argv.slice(2);
if (command === "assets") process.exitCode = assets(rest, "codebude assets");
else {
  console.error("codebude assets [folder …]    writes the list library.json for folders with assets\n\ncodebude assets --help says more.");
  process.exitCode = command && !/^(-h|--help|help)$/.test(command) ? 1 : 0;
}
