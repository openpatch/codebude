// What the server keeps: one SQLite file, and beside it the libraries and the collections of assets. Contents (files, changes) lie once each, packed, under their hash; and so do the pictures and sounds in them.
import { createHash, randomBytes, randomInt, scrypt, timingSafeEqual } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { promisify } from "node:util";
import { Worker } from "node:worker_threads";
import { gunzip, gzip, gzipSync } from "node:zlib";
import { AssetRepositories } from "./asset-repository.js";
import { Collections } from "./collections.js";
import { Libraries } from "./library.js";

const pack = promisify(gzip), unpack = promisify(gunzip);
/** @type {(password: string, salt: Buffer, length: number, options: import("node:crypto").ScryptOptions) => Promise<Buffer>} */
const derive = promisify(scrypt);
export const hashOf = text => createHash("sha256").update(text).digest("base64url");
export const newId = () => randomBytes(12).toString("base64url");
/** Letters and digits that cannot be mixed up on paper. */
export const newCode = length => Array.from({ length }, () => "abcdefghjkmnpqrstuvwxyz23456789"[randomInt(31)]).join("");

const COST = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
export async function hashPassword(password) {
  const salt = randomBytes(16);
  return `${salt.toString("base64url")}.${(await derive(password.normalize("NFKC"), salt, 32, COST)).toString("base64url")}`;
}
/** Students have only a code. It is found by its hash, so all codes of a server share one salt; `scrypt` keeps a stolen file from being guessed quickly. */
export const hashCode = async (code, salt) => "code." + (await derive(code, Buffer.from(salt, "base64url"), 32, COST)).toString("base64url");
export const newSalt = () => randomBytes(16).toString("base64url");
const NOBODY = `${"A".repeat(22)}.${"A".repeat(43)}`;
/** Takes as long for a name that does not exist, so that names cannot be guessed. */
export async function isPassword(password, kept) {
  const [salt, key] = (kept ?? NOBODY).split(".").map(x => Buffer.from(x, "base64url"));
  return timingSafeEqual(await derive(password.normalize("NFKC"), salt, 32, COST), key) && !!kept;
}

/** Shorter ones stay where they are. */
const SMALLEST_PART = 1000;
const isObject = o => o !== null && typeof o === "object" && !Array.isArray(o);
/** Takes pictures, sounds and what programs have written out of a content: { rest, parts: [{ path, hash, bytes }] }. The value itself stays as it is. */
function split(value) {
  const parts = [];
  const take = (text, path) => {
    if (typeof text !== "string" || text.length < SMALLEST_PART) return text;
    const bytes = Buffer.from(text, "base64");
    if (bytes.toString("base64") !== text) return text; // it has to come back exactly as it was
    parts.push({ path, hash: createHash("sha256").update("part:").update(bytes).digest("base64url"), bytes });
    return "";
  };
  const each = (o, job) => Object.fromEntries(Object.entries(o).map(([p, x]) => [p, job(x, p)]));
  const without = (o, path) => ({
    ...o, ...isObject(o.assets) ? { assets: each(o.assets, (a, p) => isObject(a) ? { ...a, data: take(a.data, [...path, "assets", p, "data"]) } : a) } : {},
    ...isObject(o.written) ? { written: each(o.written, (text, p) => take(text, [...path, "written", p])) } : {},
  });
  if (!isObject(value)) return { rest: value, parts };
  const rest = without(value, []);
  if (isObject(value.solution)) rest.solution = without(value.solution, ["solution"]);
  return { rest, parts };
}

const SCHEMA = [`
  CREATE TABLE settings (name TEXT PRIMARY KEY, value TEXT NOT NULL);
  CREATE TABLE blobs (hash TEXT PRIMARY KEY, data BLOB NOT NULL);
  CREATE TABLE users (id TEXT PRIMARY KEY, name TEXT NOT NULL, folded TEXT NOT NULL UNIQUE, role TEXT NOT NULL CHECK (role IN ('admin', 'teacher', 'student')),
    password TEXT NOT NULL, fresh INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL, seen INTEGER NOT NULL);
  CREATE TABLE sessions (hash TEXT PRIMARY KEY, user TEXT NOT NULL REFERENCES users ON DELETE CASCADE, ends INTEGER NOT NULL);
  CREATE INDEX sessions_user ON sessions (user);
  CREATE TABLE classes (id TEXT PRIMARY KEY, name TEXT NOT NULL, teacher TEXT NOT NULL REFERENCES users, code TEXT NOT NULL UNIQUE, open INTEGER NOT NULL, created INTEGER NOT NULL);
  CREATE TABLE members (class TEXT NOT NULL REFERENCES classes ON DELETE CASCADE, user TEXT NOT NULL REFERENCES users ON DELETE CASCADE, PRIMARY KEY (class, user));
  CREATE INDEX members_user ON members (user);
  CREATE TABLE tasks (id TEXT PRIMARY KEY, class TEXT NOT NULL REFERENCES classes ON DELETE CASCADE, title TEXT NOT NULL, text TEXT NOT NULL, due INTEGER, published INTEGER NOT NULL,
    base TEXT NOT NULL, roles TEXT NOT NULL, created INTEGER NOT NULL);
  CREATE INDEX tasks_class ON tasks (class);
  CREATE TABLE projects (id TEXT NOT NULL, user TEXT NOT NULL REFERENCES users ON DELETE CASCADE, task TEXT REFERENCES tasks, name TEXT NOT NULL, base TEXT, changes TEXT,
    time INTEGER NOT NULL, rev INTEGER NOT NULL, PRIMARY KEY (user, id));
  CREATE UNIQUE INDEX projects_task ON projects (user, task) WHERE task IS NOT NULL;
  CREATE TABLE versions (id TEXT PRIMARY KEY, user TEXT NOT NULL, project TEXT NOT NULL, name TEXT, time INTEGER NOT NULL, changes TEXT,
    FOREIGN KEY (user, project) REFERENCES projects (user, id) ON DELETE CASCADE);
  CREATE INDEX versions_project ON versions (user, project);
  CREATE TABLE submissions (id TEXT PRIMARY KEY, task TEXT NOT NULL REFERENCES tasks ON DELETE CASCADE, user TEXT NOT NULL REFERENCES users ON DELETE CASCADE, time INTEGER NOT NULL,
    base TEXT NOT NULL, roles TEXT NOT NULL, changes TEXT, results TEXT, checked TEXT, state TEXT NOT NULL CHECK (state IN ('new', 'returned', 'accepted')), feedback TEXT, answered INTEGER);
  CREATE INDEX submissions_task ON submissions (task, user, time);
  CREATE INDEX submissions_user ON submissions (user);
`, `
  ALTER TABLE tasks ADD COLUMN start INTEGER;
`, `
  -- what people show each other: a copy of a project, seen by others only as "accepted"
  CREATE TABLE exhibits (id TEXT PRIMARY KEY, user TEXT NOT NULL REFERENCES users ON DELETE CASCADE, project TEXT NOT NULL, task TEXT, name TEXT NOT NULL, text TEXT NOT NULL, picture TEXT, content TEXT NOT NULL,
    time INTEGER NOT NULL, state TEXT NOT NULL CHECK (state IN ('new', 'returned', 'accepted')), note TEXT, teacher TEXT REFERENCES users ON DELETE SET NULL);
  CREATE INDEX exhibits_user ON exhibits (user, project);
  CREATE INDEX exhibits_state ON exhibits (state, time);
  CREATE TABLE studios (id TEXT PRIMARY KEY, name TEXT NOT NULL, text TEXT NOT NULL, teacher TEXT REFERENCES users ON DELETE SET NULL, created INTEGER NOT NULL, password TEXT);
  -- who has entered the password of a studio
  CREATE TABLE opened (studio TEXT NOT NULL REFERENCES studios ON DELETE CASCADE, user TEXT NOT NULL REFERENCES users ON DELETE CASCADE, PRIMARY KEY (studio, user));
  CREATE TABLE shown (studio TEXT NOT NULL REFERENCES studios ON DELETE CASCADE, exhibit TEXT NOT NULL REFERENCES exhibits ON DELETE CASCADE, PRIMARY KEY (studio, exhibit));
  CREATE INDEX shown_exhibit ON shown (exhibit);
`, `
  -- "new" is seen by the class, in its studio (a teacher has decided about it if there is one); "accepted" now by everybody, also without an account:
  -- so what was accepted before that waits for a new decision
  ALTER TABLE exhibits ADD COLUMN class TEXT REFERENCES classes ON DELETE SET NULL;
  UPDATE exhibits SET class = coalesce((SELECT class FROM tasks WHERE tasks.id = exhibits.task), (SELECT min(class) FROM members WHERE members.user = exhibits.user));
  UPDATE exhibits SET state = 'new', teacher = NULL WHERE state = 'accepted';
  CREATE INDEX exhibits_class ON exhibits (class);
`, `
  -- where the comments are in the student's code by now, and which ones are done: { id: { file, line, code, isDone } }
  ALTER TABLE submissions ADD COLUMN marks TEXT;
`, `
  -- the folder in the teacher's library that a task was made from, and which version of it
  ALTER TABLE tasks ADD COLUMN origin TEXT;
  ALTER TABLE tasks ADD COLUMN version TEXT;
  -- what git logs in with, instead of the password
  CREATE TABLE keys (id TEXT PRIMARY KEY, user TEXT NOT NULL REFERENCES users ON DELETE CASCADE, name TEXT NOT NULL, hash TEXT NOT NULL UNIQUE, created INTEGER NOT NULL, used INTEGER);
  CREATE INDEX keys_user ON keys (user);
  -- only in backups: the libraries, which lie in folders of their own otherwise
  CREATE TABLE bundles (user TEXT PRIMARY KEY, data BLOB NOT NULL);
`, `
  -- for the live view of a task: when the last change came in, by the server's clock, and the last run of the tests: { passed, all, at }
  ALTER TABLE projects ADD COLUMN received INTEGER;
  ALTER TABLE projects ADD COLUMN progress TEXT;
`, `
  -- pictures and sounds of a content lie in blobs of their own. A content that is in here is kept as [content without them, [[path, part], …]], all others as they are
  CREATE TABLE parts (content TEXT NOT NULL REFERENCES blobs ON DELETE CASCADE, part TEXT NOT NULL REFERENCES blobs, PRIMARY KEY (content, part)) WITHOUT ROWID;
  CREATE INDEX parts_part ON parts (part);
`, `
  -- pictures, sounds and other files that are copied into projects: of a teacher, or (made so by an admin) for everybody. A file is a blob like the parts above
  CREATE TABLE collections (id TEXT PRIMARY KEY, name TEXT NOT NULL, teacher TEXT REFERENCES users ON DELETE SET NULL, everybody INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL);
  CREATE INDEX collections_teacher ON collections (teacher);
  CREATE TABLE assets (collection TEXT NOT NULL REFERENCES collections ON DELETE CASCADE, path TEXT NOT NULL, hash TEXT NOT NULL REFERENCES blobs, size INTEGER NOT NULL, PRIMARY KEY (collection, path)) WITHOUT ROWID;
  CREATE INDEX assets_hash ON assets (hash);
  -- what there is to choose from in a task. offer: null for everything that is for everybody, also what comes later; otherwise the collections in "offered", and 1 or 0 for the files of the server itself
  ALTER TABLE tasks ADD COLUMN offer INTEGER;
  CREATE TABLE offered (task TEXT NOT NULL REFERENCES tasks ON DELETE CASCADE, collection TEXT NOT NULL REFERENCES collections ON DELETE CASCADE, PRIMARY KEY (task, collection)) WITHOUT ROWID;
  CREATE INDEX offered_collection ON offered (collection);
`, `
  -- the files of the collections are in folders now, see collections.js
  DROP TABLE assets;
  -- only in backups: these files
  CREATE TABLE asset_files (path TEXT PRIMARY KEY, data BLOB NOT NULL);
`, `
  -- what has been copied from another server into a collection, as it was then: so an update knows what somebody has changed here
  CREATE TABLE fetched (collection TEXT NOT NULL REFERENCES collections ON DELETE CASCADE, path TEXT NOT NULL, hash TEXT NOT NULL, tag TEXT, PRIMARY KEY (collection, path)) WITHOUT ROWID;
`, `
  ALTER TABLE tasks ADD COLUMN network INTEGER NOT NULL DEFAULT 0;
`];
/** The copy from before an update of the tables: scripts/deploy-server.sh puts it back if the new version does not start. */
const BEFORE_UPDATE = "before-update.sqlite";
const DAILY = /^codebude-\d{4}-\d\d-\d\d\.sqlite$/, KEPT = 7;
/** When it was last this hour (of the server's clock). */
export function lastTime(hour, now = Date.now()) {
  const at = new Date(now);
  at.setHours(hour, 0, 0, 0);
  if (at.getTime() > now) at.setDate(at.getDate() - 1);
  return at.getTime();
}

/** Before the name of somebody in the table bundles: the repository with their collections of assets. */
const ASSETS = "assets/";

export class Data {
  #statements = new Map();
  /** `copies`: one more folder for the daily backups, on another disk or computer. */
  constructor(folder, { copies = null } = {}) {
    this.copies = copies;
    fs.mkdirSync(folder, { recursive: true, mode: 0o700 });
    this.folder = folder;
    this.database = new DatabaseSync(path.join(folder, "codebude.sqlite"));
    this.database.exec("PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000; PRAGMA secure_delete = ON;");
    const { user_version: version } = this.get("PRAGMA user_version");
    if (version > SCHEMA.length) throw new Error("These data belong to a newer version of Codebude");
    if (version && version < SCHEMA.length) this.#copyBeforeUpdate();
    if (version < SCHEMA.length) this.all_or_nothing(() => { for (let i = version; i < SCHEMA.length; i++) this.database.exec(`${SCHEMA[i]}; PRAGMA user_version = ${i + 1};`); });
    this.libraries = new Libraries(path.join(folder, "libraries"));
    this.collections = new Collections(path.join(folder, "collections"), this, newId);
    this.assets = new AssetRepositories(path.join(folder, "asset-repositories"), this);
    // the file is a backup that has been put in place
    this.collections.restore();
    if (this.libraries.isAvailable) for (const { user, data } of this.all("SELECT * FROM bundles")) {
      if (user.startsWith(ASSETS)) this.assets.restore(user.slice(ASSETS.length), data);
      else this.libraries.restore(user, data);
      this.run("DELETE FROM bundles WHERE user = ?", user);
    }
  }

  /** An older version of Codebude cannot read the tables of a newer one. */
  #copyBeforeUpdate() {
    const folder = path.join(this.folder, "backups"), file = path.join(folder, BEFORE_UPDATE), unfinished = file + ".new";
    fs.mkdirSync(folder, { recursive: true, mode: 0o700 });
    fs.rmSync(unfinished, { force: true });
    this.database.prepare("VACUUM INTO ?").run(unfinished);
    fs.chmodSync(unfinished, 0o600);
    fs.renameSync(unfinished, file); // so there is never half a copy under this name
  }

  #prepare(sql) {
    let s = this.#statements.get(sql);
    if (!s) this.#statements.set(sql, s = this.database.prepare(sql));
    return s;
  }
  get(sql, ...values) { return this.#prepare(sql).get(...values); }
  all(sql, ...values) { return this.#prepare(sql).all(...values); }
  run(sql, ...values) { return this.#prepare(sql).run(...values).changes; }
  /** `job` must not wait for anything. */
  all_or_nothing(job) {
    this.database.exec("BEGIN IMMEDIATE");
    try {
      const result = job();
      this.database.exec("COMMIT");
      return result;
    } catch (e) {
      this.database.exec("ROLLBACK");
      throw e;
    }
  }

  setting(name, otherwise = null) { return JSON.parse(this.get("SELECT value FROM settings WHERE name = ?", name)?.value ?? "null") ?? otherwise; }
  set(name, value) { this.run("INSERT INTO settings VALUES (?, ?) ON CONFLICT DO UPDATE SET value = excluded.value", name, JSON.stringify(value)); }

  /** Packs a value; `keep` it in the same transaction as what refers to it. */
  async pack(value) {
    if (value === null || value === undefined) return null;
    // the hash is always the one of the whole content, however it is kept
    const text = JSON.stringify(value), { rest, parts } = split(value), data = await pack(parts.length ? JSON.stringify([rest, parts.map(p => [p.path, p.hash])]) : text), own = new Map();
    for (const { hash, bytes } of parts) if (!own.has(hash)) own.set(hash, { hash, bytes, data: this.get("SELECT 1 FROM blobs WHERE hash = ?", hash) ? null : await pack(bytes) });
    return { hash: hashOf(text), data, parts: [...own.values()], size: [...own.values()].reduce((sum, p) => sum + (p.data?.length ?? 0), data.length) };
  }
  keep(packed) {
    if (!packed) return null;
    const { hash, data, parts } = packed;
    if (this.get("SELECT 1 FROM blobs WHERE hash = ?", hash)) return hash;
    // one that was there when this was packed may have been tidied away since
    for (const p of parts) if (!this.get("SELECT 1 FROM blobs WHERE hash = ?", p.hash)) this.run("INSERT INTO blobs VALUES (?, ?)", p.hash, p.data ?? gzipSync(p.bytes));
    this.run("INSERT INTO blobs VALUES (?, ?)", hash, data);
    for (const p of parts) this.run("INSERT INTO parts VALUES (?, ?)", hash, p.hash);
    return hash;
  }
  async content(hash) {
    if (!hash) return null;
    const row = this.get("SELECT data FROM blobs WHERE hash = ?", hash);
    if (!row) return null;
    // all of it is read before anything is waited for: it may be tidied away meanwhile
    const parts = this.all("SELECT hash, data FROM parts JOIN blobs ON blobs.hash = parts.part WHERE parts.content = ?", hash), found = JSON.parse((await unpack(row.data)).toString());
    if (!parts.length) return found;
    const [content, places] = found, texts = new Map(await Promise.all(parts.map(async p => [p.hash, (await unpack(p.data)).toString("base64")])));
    for (const [at, part] of places) at.slice(0, -1).reduce((o, name) => o[name], content)[at.at(-1)] = texts.get(part);
    return content;
  }

  /** Bytes of everything a person keeps. */
  spaceOf(user) {
    return this.get(`WITH mine (hash) AS (
      SELECT base FROM projects WHERE user = ?1 UNION SELECT changes FROM projects WHERE user = ?1 UNION SELECT changes FROM versions WHERE user = ?1 UNION SELECT changes FROM submissions WHERE user = ?1 UNION SELECT content FROM exhibits WHERE user = ?1
      UNION SELECT base FROM tasks WHERE class IN (SELECT id FROM classes WHERE teacher = ?1))
      SELECT coalesce(sum(length(data)), 0) AS size FROM blobs WHERE hash IN (SELECT hash FROM mine UNION SELECT part FROM parts WHERE content IN (SELECT hash FROM mine))`, user).size + this.collections.size(user);
  }

  /** One consistent file with everything, also while others write. It has its name only when it is complete. */
  async backup(file) {
    const bundles = [...await this.libraries.bundles(), ...(await this.assets.bundles()).map(([user, bundle]) => [ASSETS + user, bundle])], unfinished = file + ".new";
    fs.rmSync(unfinished, { force: true });
    try {
      await new Promise((done, failed) => {
        const worker = new Worker(new URL("./copy.js", import.meta.url), { workerData: { from: path.join(this.folder, "codebude.sqlite"), to: unfinished, bundles, collections: this.collections.root } });
        worker.on("error", failed);
        worker.on("exit", code => code ? failed(new Error(`The copy ended with ${code}`)) : done());
      });
      fs.renameSync(unfinished, file);
    } catch (e) {
      fs.rmSync(unfinished, { force: true });
      throw e;
    }
  }

  /** Whether the daily work has not been done since it was last `hour` o'clock: at night, or as soon as a computer that was off then is on. */
  isTidyDue(hour, now = Date.now()) { return this.setting("tidied", 0) < lastTime(hour, now); }

  /** Once a day: what nobody needs any more goes, and a copy is made. */
  async tidy(now = Date.now()) {
    const months = this.setting("months", 0);
    this.all_or_nothing(() => {
      this.run("DELETE FROM sessions WHERE ends < ?", now);
      if (months) this.run("DELETE FROM users WHERE role = 'student' AND seen < ?", now - months * 30.5 * 864e5);
      this.run(`WITH used (hash) AS (SELECT base FROM projects WHERE base NOT NULL UNION SELECT changes FROM projects WHERE changes NOT NULL UNION SELECT changes FROM versions WHERE changes NOT NULL
        UNION SELECT base FROM tasks UNION SELECT base FROM submissions UNION SELECT changes FROM submissions WHERE changes NOT NULL UNION SELECT content FROM exhibits)
        DELETE FROM blobs WHERE hash NOT IN (SELECT hash FROM used UNION SELECT part FROM parts WHERE content IN (SELECT hash FROM used))`);
    });
    for (const all of [this.libraries, this.assets, this.collections]) await all.tidy(user => !!this.get("SELECT 1 FROM users WHERE id = ?", user));
    const folder = path.join(this.folder, "backups");
    fs.mkdirSync(folder, { recursive: true, mode: 0o700 });
    // what a server that was stopped in the middle has left
    for (const [where, unfinished] of [[folder, /^codebude-.*\.new$/], [this.folder, /^download-/]]) for (const f of fs.readdirSync(where).filter(f => unfinished.test(f))) if (now - fs.statSync(path.join(where, f)).mtimeMs > 864e5) fs.rmSync(path.join(where, f));
    const name = `codebude-${new Date(now).toISOString().slice(0, 10)}.sqlite`, forget = where => { for (const f of fs.readdirSync(where).filter(f => DAILY.test(f)).sort().slice(0, -KEPT)) fs.rmSync(path.join(where, f)); };
    await this.backup(path.join(folder, name));
    forget(folder);
    // the copies around an update hold what has been deleted since, so they do not stay longer than the others
    for (const f of fs.readdirSync(folder).filter(f => /^(before|failed)-update\.sqlite/.test(f))) if (now - fs.statSync(path.join(folder, f)).mtimeMs > KEPT * 864e5) fs.rmSync(path.join(folder, f));
    this.set("tidied", now);
    if (!this.copies) return;
    // the folder is not made here: if it is missing, the other disk is, too
    const file = path.join(this.copies, name);
    try {
      await fs.promises.copyFile(path.join(folder, name), file + ".new");
      await fs.promises.chmod(file + ".new", 0o600).catch(() => { }); // not every disk knows this
      await fs.promises.rename(file + ".new", file);
      forget(this.copies);
    } catch (e) { throw new Error(`The backup is in ${folder}, but not in the second folder: ${e.message}`, { cause: e }); }
  }
  close() { this.database.close(); }
}
