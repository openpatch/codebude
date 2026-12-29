// Runs in a thread of its own (see `backup` in data.js), so that everybody else goes on while a large file is copied: one consistent copy of the database, with the libraries and the collections of assets in it.
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { workerData } from "node:worker_threads";

const { from, to, bundles, collections } = workerData;
const source = new DatabaseSync(from);
try {
  source.exec("PRAGMA busy_timeout = 5000");
  source.prepare("VACUUM INTO ?").run(to);
} finally { source.close(); }
fs.chmodSync(to, 0o600);
const copy = new DatabaseSync(to);
try {
  for (const [user, bundle] of bundles) copy.prepare("INSERT OR REPLACE INTO bundles VALUES (?, ?)").run(user, bundle);
  const keep = copy.prepare("INSERT OR REPLACE INTO asset_files VALUES (?, ?)");
  copy.exec("BEGIN");
  const walk = below => {
    for (const e of fs.readdirSync(path.join(collections, below), { withFileTypes: true })) {
      const at = below ? `${below}/${e.name}` : e.name;
      if (at === ".staging") continue;
      if (e.isDirectory()) walk(at);
      else if (e.isFile() && below) try { keep.run(at, fs.readFileSync(path.join(collections, at))); } catch (e) { if (e.code !== "ENOENT") throw e; } // removed meanwhile
    }
  };
  if (fs.existsSync(collections)) walk("");
  copy.exec("COMMIT");
} finally { copy.close(); }
