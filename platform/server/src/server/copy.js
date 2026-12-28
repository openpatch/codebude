// Runs in a thread of its own (see `backup` in data.js), so that everybody else goes on while a large file is copied: one consistent copy of the database, with the libraries in it.
import fs from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { workerData } from "node:worker_threads";

const { from, to, bundles } = workerData;
const source = new DatabaseSync(from);
try {
  source.exec("PRAGMA busy_timeout = 5000");
  source.prepare("VACUUM INTO ?").run(to);
} finally { source.close(); }
fs.chmodSync(to, 0o600);
const copy = new DatabaseSync(to);
try { for (const [user, bundle] of bundles) copy.prepare("INSERT OR REPLACE INTO bundles VALUES (?, ?)").run(user, bundle); } finally { copy.close(); }
