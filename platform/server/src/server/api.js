// What people may ask the server for. A request that is not for them gets the same answer as one for something that does not exist.
import fs from "node:fs";
import path from "node:path";
import { COLLECTION_TYPES, arrange, isAssetPath, typeOfAsset, withMore, LARGEST_ASSET, MOST_COLLECTIONS, MOST_FILES, hasClash, isCollectionName } from "./assets.js";
import { newPseudonym } from "./pseudonyms.js";
import { isFolder, slug, typeOf } from "./library.js";
import { GITHUB, Unreachable, addressOfList, load, readRemote, readRepository } from "./remote.js";
import { Changed } from "./repository.js";
import { hashCode, hashOf, hashPassword, isPassword, newCode, newId, newSalt } from "./data.js";
import { STARTS } from "../shared/project-types.js";

export class Refused extends Error {
  /** `code`: the app has words for it. */
  constructor(status, code) {
    super(code);
    this.status = status;
  }
}
const no = (status, code) => { throw new Refused(status, code); };

const HOUR = 36e5, AUTOMATIC = 30, SPACE = 300 * 2 ** 20;
/** The name of a version that another device had written. The app has words for it. */
const OTHER = "@other";

// ---- what comes in is checked here
const text = (value, longest, code = "invalid") => typeof value === "string" && value.trim() && value.length <= longest ? value.trim() : no(400, code);
const name = value => text(typeof value === "string" ? value.replace(/\s+/g, " ").replace(/\p{C}/gu, "") : value, 60, "name");
const folded = value => value.normalize("NFKC").toLowerCase();
const password = value => typeof value !== "string" || value.length > 200 ? no(400, "invalid") : value.length < 8 ? no(400, "short") : value;
const id = value => typeof value === "string" && /^[\w-]{1,80}$/.test(value) ? value : no(400, "invalid");
const time = value => Number.isFinite(value) ? Math.min(Math.max(0, Math.round(value)), Date.now()) : Date.now();
const isPath = p => p.length <= 300 && !p.startsWith("/") && p.split("/").every(x => x && x !== "..");
const isMap = (o, fits) => o !== null && typeof o === "object" && !Array.isArray(o) && Object.keys(o).length <= 3000 && Object.entries(o).every(([p, v]) => isPath(p) && fits(v));
/** A picture of the examples is an address next to the app, everything else is in the project. */
const isAsset = a => typeof a === "string" ? !/^([a-z][\w+.-]*:|\/|\\)/i.test(a) : typeof a?.data === "string";
/** Without `libraries`, a project may use all there are. */
const isLibraries = l => l === undefined || l === null || Array.isArray(l) && l.length <= 20 && l.every(n => typeof n === "string" && /^[a-z][\w-]{0,30}$/.test(n));
const base = value => isMap(value?.files, v => typeof v === "string") && isMap(value.assets ?? {}, isAsset) && isLibraries(value.libraries) ? { files: value.files, assets: value.assets ?? {}, ...value.libraries ? { libraries: value.libraries } : {} } : no(400, "invalid");
function changes(value) {
  if (value === null || value === undefined) return null;
  const fits = typeof value === "object" && isMap(value.files ?? {}, v => typeof v === "string") && isMap(value.written ?? {}, v => typeof v === "string") && Array.isArray(value.removed ?? [])
    && isMap(value.assets ?? {}, a => typeof a?.data === "string" || typeof a?.from === "string" || typeof a?.url === "string" && !/^\s*(javascript|https?:|\/\/)/i.test(a.url));
  return fits ? value : no(400, "invalid");
}
function results(value) {
  if (value === null || value === undefined) return null;
  if (!Array.isArray(value) || value.length > 500) no(400, "invalid");
  return JSON.stringify(value.map(r => Object.fromEntries(["suite", "test", "name", "state", "message"].map(k => [k, String(r?.[k] ?? "").slice(0, 1000)]))));
}
/** Who sees which file of a task: only what differs from "can be changed" is kept. */
const roles = (value, files) => JSON.stringify(Object.fromEntries(Object.entries(value ?? {}).filter(([p, r]) => p in files && ["readonly", "hidden", "teacher", "target"].includes(r))));
const parse = value => JSON.parse(value ?? "null");
const counts = value => {
  const list = parse(value);
  return list && { passed: list.filter(r => r.state === "passed").length, all: list.length };
};

/** A task's project. `solution`: { files, assets } that are to become of files with the same names. Whoever sends a task to a student goes through `forStudent`. */
function taskBase(value) {
  const project = base(value), r = value.roles ?? {}, { files = {}, assets = {} } = value.solution ?? {}, all = { ...project.files, ...project.assets };
  if (!isMap(files, v => typeof v === "string") || !isMap(assets, isAsset)) no(400, "invalid");
  const fitting = o => Object.fromEntries(Object.entries(o).filter(([p]) => Object.hasOwn(all, p) && r[p] !== "teacher")), solution = { files: fitting(files), assets: fitting(assets) };
  return { ...project, ...Object.keys({ ...solution.files, ...solution.assets }).length ? { solution } : {} };
}
/** The project of a task in the library. */
const fromItem = ({ files, assets, libraries, solution }) => ({ files, assets, ...libraries ? { libraries } : {}, ...solution ? { solution } : {} });

const isTutorial = p => /^tutorial(\.(de|en))?\.md$/i.test(p);
/** The project a student gets: without the files that are only for teachers. */
const forStudent = ({ files, assets, libraries }, r) => {
  const mine = o => Object.fromEntries(Object.entries(o).filter(([p]) => r[p] !== "teacher"));
  const found = { files: mine(files), assets: mine(assets), libraries }, unseen = Object.keys({ ...found.files, ...found.assets }).filter(isTutorial); // it is a card
  return { ...found, roles: { ...Object.fromEntries(Object.entries(r).filter(([, x]) => x !== "teacher")), ...Object.fromEntries(unseen.map(p => [p, "hidden"])) } };
};

/** Slows down whoever tries passwords. A whole school may have one address, so names count, too. */
class Attempts {
  #failed = new Map();
  #since = Date.now();
  /** Counts at once, before the slow part: otherwise many at the same time would all get through. Whoever was right calls what this returns. */
  start(keys) {
    if (Date.now() - this.#since > HOUR / 6) {
      this.#failed.clear();
      this.#since = Date.now();
    }
    for (const [key, most] of keys) if ((this.#failed.get(key) ?? 0) >= most) no(429, "wait");
    const failed = this.#failed, add = n => { for (const [key] of keys) failed.set(key, Math.max(0, (failed.get(key) ?? 0) + n)); };
    add(1);
    return () => add(-1);
  }
}

export function createApi(data, { setupCode = null, appFile = () => null, serverAssets = () => null, isLocalFine = false, github = GITHUB } = {}) {
  const attempts = new Attempts(), db = data, { libraries } = data;
  const userOf = row => ({ id: row.id, name: row.name, role: row.role, fresh: !!row.fresh && row.role !== "student" });
  const info = () => ({ name: db.setting("name", "") });

  const startSession = (user, stay) => {
    const token = newId() + newId(), ends = Date.now() + (stay ? 90 * 24 : 12) * HOUR;
    db.run("INSERT INTO sessions VALUES (?, ?, ?)", hashOf(token), user.id, ends);
    db.run("UPDATE users SET seen = ? WHERE id = ?", Date.now(), user.id);
    return { answer: { user: userOf(user), server: info() }, cookie: { token, stay } };
  };
  if (!db.setting("salt")) db.set("salt", newSalt());
  const plain = code => String(code ?? "").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 40);
  /** What a student logs in with: "abcd-efgh". Only its hash is kept. */
  const loginCode = async () => {
    const code = newCode(8);
    return { code: `${code.slice(0, 4)}-${code.slice(4)}`, hash: await hashCode(code, db.setting("salt")) };
  };
  const isFree = n => !db.get("SELECT 1 FROM users WHERE folded = ?", folded(n));
  /** Hashing takes a while: check the name again afterwards. */
  const addUser = (n, role, hash, fresh) => {
    const user = { id: newId(), name: n, role, fresh: +fresh }, now = Date.now();
    db.run("INSERT INTO users VALUES (?, ?, ?, ?, ?, ?, ?, ?)", user.id, n, folded(n), role, hash, +fresh, now, now);
    return user;
  };
  const checkSpace = (user, packed) => { if (db.spaceOf(user.id) + (packed?.size ?? 0) > SPACE) no(413, "space"); };

  // ---- whose is it?
  const classOf = (user, wanted) => db.get("SELECT * FROM classes WHERE id = ? AND teacher = ?", id(wanted), user.id) ?? no(404, "missing");
  const taskFor = (user, wanted) => {
    const task = db.get("SELECT tasks.*, classes.teacher, classes.name AS className FROM tasks JOIN classes ON classes.id = tasks.class WHERE tasks.id = ?", id(wanted));
    if (task && (task.teacher === user.id || task.published && !(task.start > Date.now()) && db.get("SELECT 1 FROM members WHERE class = ? AND user = ?", task.class, user.id))) return task;
    return no(404, "missing");
  };
  const ownTask = (user, wanted) => {
    const task = taskFor(user, wanted);
    return task.teacher === user.id ? task : no(404, "missing");
  };
  // ---- the asset library: collections that teachers fill, and the files of the server itself
  const canFill = (user, c) => c.teacher === user.id || !!c.everybody && user.role === "admin";
  const collectionOf = (user, wanted) => db.get("SELECT * FROM collections WHERE id = ? AND (teacher = ? OR everybody = 1)", id(wanted), user.id) ?? no(404, "missing");
  const ownCollection = (user, wanted) => {
    const found = collectionOf(user, wanted);
    return canFill(user, found) ? found : no(404, "missing");
  };
  /** Nobody else changes the collections of the same teacher meanwhile; whose it is, is looked up again when it is its turn. */
  const changing = (user, wanted, job, find = ownCollection) => {
    const { teacher } = find(user, wanted);
    return db.collections.write(teacher, () => {
      const c = find(user, wanted);
      return c.teacher === teacher ? job(c) : no(409, "changed");
    });
  };
  /** Names go into task.md, with commas between them. */
  const collectionName = (user, value, but = "") => {
    const n = name(value);
    if (!isCollectionName(n)) no(400, "collectionName");
    return db.get("SELECT 1 FROM collections WHERE name = ? AND id <> ? AND (teacher = ? OR everybody = 1)", n, but, user.id) ? no(409, "collectionTaken") : n;
  };
  /** Some pictures of a collection, if possible from different folders: the pictures of one sprite look alike. */
  const glimpse = files => {
    const all = files.map(f => f.path).filter(p => /\.(svg|png|jpe?g|gif|bmp)$/i.test(p)), folders = new Set(), first = all.filter(p => !folders.has(path.posix.dirname(p)) && folders.add(path.posix.dirname(p)));
    return [...new Set([...first, ...all])].slice(0, 5);
  };
  /** Collections that are being copied from another server right now. */
  const rounds = new Map(), endRound = id => {
    rounds.get(id)?.repository.then(r => r?.close());
    rounds.delete(id);
  }, roundOf = ({ files, done, added, changed, removed, failed }) => ({ done, total: files.length, isDone: files.length > 0 && done >= files.length, added, changed, removed, failed: failed.slice(0, 20) });
  const forEverybody = () => db.all("SELECT * FROM collections WHERE everybody = 1 ORDER BY name");
  const usable = user => db.all("SELECT * FROM collections WHERE teacher = ? OR everybody = 1 ORDER BY everybody, name", user.id);
  /** What a task offers: null, or { server, collections: ids }. What is not there (any more) is left out. */
  const offer = (user, value) => {
    if (value === null || value === undefined) return null;
    if (!Array.isArray(value.collections)) no(400, "invalid");
    const known = new Set(usable(user).map(c => c.id));
    return { server: !!value.server, collections: [...new Set(value.collections)].filter(c => known.has(c)) };
  };
  const offerOf = task => task.offer === null ? null : { server: !!task.offer, collections: db.all("SELECT collection FROM offered WHERE task = ?", task.id).map(o => o.collection) };
  const keepOffer = (task, value) => {
    db.run("UPDATE tasks SET offer = ? WHERE id = ?", value && +value.server, task);
    db.run("DELETE FROM offered WHERE task = ?", task);
    for (const c of value?.collections ?? []) db.run("INSERT INTO offered VALUES (?, ?)", task, c);
  };
  /** The task library names collections, because numbers would say nothing to whoever edits it. */
  const withNames = value => value && { server: value.server, names: value.collections.map(c => db.get("SELECT name FROM collections WHERE id = ?", c).name) };
  const withIds = (user, value) => {
    if (!value) return { offer: null, missing: [] };
    const ids = new Map(usable(user).map(c => [c.name, c.id]));
    return { offer: { server: value.server, collections: value.names.flatMap(n => ids.get(n) ?? []) }, missing: value.names.filter(n => !ids.has(n)) };
  };
  /** One library of several collections, as the IDE reads it. Each collection is a category, too. */
  const libraryOf = (collections, hasServer) => {
    const server = hasServer ? serverAssets() : null, at = entry => ({ ...entry, ...entry.url ? { url: "../asset-library/" + entry.url } : {} });
    const own = server && Object.fromEntries(Object.entries(server).map(([kind, value]) => {
      const list = (Array.isArray(value) ? value : value?.library ?? []).map(e => ({ ...at(e), ...e.costumes ? { costumes: e.costumes.map(at) } : {}, ...e.sounds ? { sounds: e.sounds.map(at) } : {}, ...e.code ? { code: typeof e.code === "string" ? "../asset-library/" + e.code : at(e.code) } : {} }));
      return [kind, { tags: value?.tags ?? [], library: value?.enabled === false ? [] : list }];
    }));
    return collections.reduceRight((rest, c) => {
      const { type, files } = db.collections.content(c), found = arrange(files.map(a => a.path), f => ({ url: `assets/${c.id}/${encodeURIComponent(f)}`, file: f.slice(f.lastIndexOf("/") + 1) }), type);
      for (const kind of Object.values(found)) if (kind.library.length) {
        kind.tags = [{ key: c.name, label: c.name }, ...kind.tags.filter(t => t.key !== c.name)];
        for (const e of kind.library) Object.assign(e, { tags: [...new Set([c.name, ...e.tags ?? []])], folder: [c.name, e.folder].filter(Boolean).join("/") });
      }
      return withMore(found, rest);
    }, own);
  };

  // ---- the library, see library.js
  const words = (language, de, en) => language === "de" ? de : en;
  const itemOf = async (user, wanted) => {
    if (!libraries.isAvailable) no(503, "git");
    return typeof wanted === "string" && (await libraries.read(user.id)).tasks.get(wanted) || no(404, "missing");
  };
  /** What a task has to do with the library now. A folder that was only moved is found by what is in it. */
  const originOf = (task, tasks) => {
    if (!task.origin) return null;
    const now = tasks?.get(task.origin) ?? [...tasks?.values() ?? []].find(t => t.version === task.version);
    return { path: now?.path ?? task.origin, version: now?.version ?? null, isNewer: !!now && now.version !== task.version, isGone: !!tasks && !now };
  };
  const tasksOf = async user => libraries.isAvailable ? (await libraries.read(user.id)).tasks : null;
  /** A checked project into the library: { title, text, project, roles } to a folder. */
  const intoLibrary = async (user, { from = null, to, version = null, title, text: about, project, roles: r, offer: given = null, language }) => {
    if (!libraries.isAvailable) no(503, "git");
    const bytesOf = ({ files, assets }) => new Map([...Object.entries(files).map(([p, t]) => [p, Buffer.from(t)]), ...Object.entries(assets).map(([p, a]) => [p, typeof a === "string" ? appFile(a) ?? no(400, "invalid") : Buffer.from(a.data, "base64")])]);
    const contents = bytesOf(project), solution = bytesOf(project.solution ?? { files: {}, assets: {} });
    if (to !== from && !isFolder(to)) no(400, "folder");
    try {
      return await libraries.save(user.id, user, { from, to, version, title, text: about, libraries: project.libraries ?? null, offer: withNames(given), roles: r, contents, solution }, `${title} (${from === null ? words(language, "im Browser angelegt", "made in the browser") : words(language, "im Browser geändert", "changed in the browser")})`);
    } catch (e) {
      if (e instanceof Changed) no(409, "changed");
      if (e.message === "taken") no(409, "folderTaken");
      throw e;
    }
  };
  /** A folder that is still free: "java/bees", "java/bees-2" … */
  const freeFolder = async (user, project, title) => {
    const { entries } = await libraries.read(user.id), first = `${typeOf(project.libraries)}/${slug(title)}`, taken = p => [...entries.keys()].some(e => e === p || e.startsWith(p + "/"));
    let at = first;
    for (let i = 2; taken(at); i++) at = `${first}-${i}`;
    return at;
  };
  const times = body => {
    const [start, due] = [body.start, body.due].map(t => Number.isFinite(t) ? Math.round(t) : null);
    if (start !== null && due !== null && start >= due) no(400, "times");
    return [start, due];
  };

  const projectOf = (user, wanted) => db.get("SELECT * FROM projects WHERE user = ? AND id = ?", user.id, id(wanted)) ?? no(404, "missing");
  const studioOf = (user, wanted) => db.get("SELECT * FROM studios WHERE id = ? AND (teacher = ? OR ? = 'admin')", id(wanted), user.id, user.role) ?? no(404, "missing");
  const memberOf = (row, wanted) => db.get("SELECT users.* FROM users JOIN members ON members.user = users.id WHERE members.class = ? AND users.id = ? AND users.role = 'student'", row.id, id(wanted)) ?? no(404, "missing");
  const codeOf = value => db.get("SELECT * FROM classes WHERE code = ? AND open = 1", String(value ?? "").toLowerCase().replace(/[^a-z0-9]/g, "")) ?? no(404, "code");

  /** Changes whenever what a project began with changes. */
  const baseOf = row => {
    const task = row.task && db.get("SELECT base, roles FROM tasks WHERE id = ?", row.task);
    return task ? hashOf(task.base + task.roles) : row.base;
  };
  const fullProject = async row => {
    const task = row.task && db.get("SELECT * FROM tasks WHERE id = ?", row.task), kept = await db.content(task ? task.base : row.base);
    return { id: row.id, name: task ? task.title : row.name, task: row.task, time: row.time, rev: row.rev, base: baseOf(row), changes: await db.content(row.changes), ...task ? forStudent(kept, parse(task.roles)) : { ...kept, roles: {} } };
  };
  const addVersion = (user, project, hash, versionName, at = Date.now()) => {
    const list = db.all("SELECT * FROM versions WHERE user = ? AND project = ? ORDER BY time DESC, rowid DESC", user.id, project);
    if (list.length && list[0].changes === hash) {
      if (versionName) db.run("UPDATE versions SET name = ? WHERE id = ?", versionName, list[0].id);
      return;
    }
    db.run("INSERT INTO versions VALUES (?, ?, ?, ?, ?, ?)", newId(), user.id, project, versionName, at, hash);
    for (const v of list.filter(v => !v.name || v.name === OTHER).slice(AUTOMATIC - 1)) db.run("DELETE FROM versions WHERE id = ?", v.id);
  };
  /** Works on this task become projects of their own, without what students were not to see. */
  const freeWorks = async tasks => {
    const jobs = [];
    for (const task of tasks) {
      const { files, assets, libraries: l } = await db.content(task.base), r = parse(task.roles), mine = o => Object.fromEntries(Object.entries(o).filter(([p]) => !["teacher", "hidden", "target"].includes(r[p])));
      const packed = await db.pack({ files: mine(files), assets: mine(assets), ...l ? { libraries: l } : {} });
      jobs.push(() => {
        db.keep(packed);
        db.run("UPDATE projects SET task = NULL, base = ?, name = ?, rev = rev + 1 WHERE task = ?", packed.hash, task.title, task.id);
      });
    }
    return () => { for (const job of jobs) job(); };
  };
  /** With what the student has done about each comment. */
  const feedbackOf = s => {
    const found = parse(s.feedback), marks = parse(s.marks) ?? {};
    return found && { ...found, comments: found.comments.map((c, i) => {
      const id = c.id ?? `n${i}`, { isDone, ...now } = Object.hasOwn(marks, id) ? marks[id] : {};
      return { ...c, id, ...isDone ? { isDone } : {}, ...now.line ? { now } : {} };
    }) };
  };
  const feedback = value => {
    if (value === null || value === undefined) return null;
    if (!Array.isArray(value.comments ?? []) || (value.comments ?? []).length > 500) no(400, "invalid");
    return JSON.stringify({
      text: String(value.text ?? "").slice(0, 20000),
      comments: (value.comments ?? []).map(c => ({ id: typeof c?.id === "string" && /^[\w-]{1,40}$/.test(c.id) ? c.id : newId(), file: String(c?.file ?? "").slice(0, 300), line: Math.max(1, Math.round(Number(c?.line)) || 1), code: String(c?.code ?? "").slice(0, 300), text: String(c?.text ?? "").slice(0, 5000) })),
    });
  };

  const anyone = {
    "GET me": ({ user }) => ({ user: user && userOf(user), server: info(), setup: !db.get("SELECT 1 FROM users") }),
    "POST setup": async ({ body }) => {
      if (!setupCode || db.get("SELECT 1 FROM users")) no(404, "missing");
      const isRight = attempts.start([["setup", 20]]);
      if (String(body.code ?? "").trim() !== setupCode) no(403, "setup");
      isRight();
      const n = name(body.name), hash = await hashPassword(password(body.password));
      return startSession(db.all_or_nothing(() => {
        if (db.get("SELECT 1 FROM users")) no(404, "missing");
        db.set("name", String(body.school ?? "").trim().slice(0, 80));
        return addUser(n, "admin", hash, false);
      }), false);
    },
    "POST login": async ({ body, address }) => {
      if (body.code !== undefined) {
        // a whole school may come from one address; 200 wrong codes of 31^8 in ten minutes are no danger
        const isRight = attempts.start([[`code ${address}`, 200]]);
        const student = db.get("SELECT * FROM users WHERE role = 'student' AND password = ?", await hashCode(plain(body.code), db.setting("salt")));
        if (!student) no(403, "loginCode");
        isRight();
        db.run("UPDATE users SET fresh = 0 WHERE id = ?", student.id);
        return startSession(student, !!body.stay);
      }
      const n = folded(String(body.name ?? "").replace(/\s+/g, " ").trim()).slice(0, 80), isRight = attempts.start([[`${address} ${n}`, 10], [`name ${n}`, 60], [`address ${address}`, 200]]);
      const user = db.get("SELECT * FROM users WHERE folded = ? AND role <> 'student'", n);
      if (!await isPassword(String(body.password ?? "").slice(0, 200), user?.password)) no(403, "login");
      isRight();
      return startSession(user, !!body.stay);
    },
    "POST logout": ({ token }) => {
      if (token) db.run("DELETE FROM sessions WHERE hash = ?", hashOf(token));
      return { answer: {}, cookie: { token: "" } };
    },
    /** With the code of a class: a new account, or one more class for the own one. */
    "POST join": async ({ body, user, address }) => {
      const isRight = attempts.start([[`join ${address}`, 60]]), row = codeOf(body.code);
      isRight();
      const enter = person => {
        if (db.get("SELECT count(*) AS n FROM members WHERE class = ?", row.id).n >= 300) no(400, "full");
        db.run("INSERT OR IGNORE INTO members VALUES (?, ?)", row.id, person.id);
      };
      if (user) {
        if (user.role !== "student") no(400, "teacher");
        enter(user);
        return { class: row.name };
      }
      // no name is asked for, and one that is sent is not looked at
      const { code, hash } = await loginCode(), entered = startSession(db.all_or_nothing(() => {
        const person = addUser(newPseudonym(isFree, body.language), "student", hash, false);
        enter(person);
        return person;
      }), !!body.stay);
      return { ...entered, answer: { ...entered.answer, code } };
    },
  };

  const users = {
    // ---- own projects
    "GET projects": ({ user }) => db.all("SELECT projects.id, coalesce(tasks.title, projects.name) AS name, projects.task, projects.time, projects.rev, projects.base, tasks.base AS taskBase, tasks.roles FROM projects LEFT JOIN tasks ON tasks.id = projects.task WHERE projects.user = ?", user.id)
      .map(({ taskBase, roles: r, ...p }) => ({ ...p, base: p.task ? hashOf(taskBase + r) : p.base })),
    "GET projects/:id": ({ user, id }) => fullProject(projectOf(user, id)),
    "PUT projects/:id": async ({ user, id: wanted, body }) => {
      id(wanted);
      const task = body.task && !db.get("SELECT 1 FROM projects WHERE user = ? AND id = ?", user.id, wanted) ? taskFor(user, body.task) : null, n = name(body.name), at = time(body.time), packed = await db.pack(changes(body.changes)), first = body.base ? await db.pack(base(body.base)) : null;
      const { row, isTheirs } = db.all_or_nothing(() => {
        checkSpace(user, packed);
        const old = db.get("SELECT * FROM projects WHERE user = ? AND id = ?", user.id, wanted), hash = db.keep(packed);
        if (!old) {
          if (!task && !first) no(404, "missing");
          if (db.get("SELECT count(*) AS n FROM projects WHERE user = ?", user.id).n >= 1000) no(413, "space");
          db.run("INSERT INTO projects (id, user, task, name, base, changes, time, rev, received) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)", wanted, user.id, task?.id ?? null, n, task ? null : db.keep(first), hash, at, Date.now());
          return { row: db.get("SELECT * FROM projects WHERE user = ? AND id = ?", user.id, wanted) };
        }
        // two devices: the later one wins, and what the other had written becomes a version
        const isConflict = old.rev !== body.rev && old.changes !== hash, isTheirs = isConflict && old.time > at;
        if (isConflict) addVersion(user, wanted, isTheirs ? hash : old.changes, OTHER, isTheirs ? at : old.time);
        if (!isTheirs) db.run("UPDATE projects SET name = ?, base = ?, changes = ?, time = ?, rev = rev + 1, received = ? WHERE user = ? AND id = ?", n, first && !old.task ? db.keep(first) : old.base, hash, at, old.changes === hash ? old.received : Date.now(), user.id, wanted);
        return { row: db.get("SELECT * FROM projects WHERE user = ? AND id = ?", user.id, wanted), isTheirs };
      });
      return { rev: row.rev, base: baseOf(row), ...isTheirs ? { project: await fullProject(row) } : {} };
    },
    "DELETE projects/:id": ({ user, id }) => {
      projectOf(user, id);
      db.run("DELETE FROM projects WHERE user = ? AND id = ?", user.id, id);
      return {};
    },
    "GET projects/:id/versions": ({ user, id }) => {
      projectOf(user, id);
      return Promise.all(db.all("SELECT id, name, time, changes FROM versions WHERE user = ? AND project = ? ORDER BY time DESC, rowid DESC", user.id, id).map(async v => ({ ...v, changes: await db.content(v.changes) })));
    },
    "POST projects/:id/versions": async ({ user, id, body }) => {
      projectOf(user, id);
      const packed = await db.pack(changes(body.changes)), n = body.name ? name(body.name) : null;
      db.all_or_nothing(() => {
        checkSpace(user, packed);
        projectOf(user, id);
        addVersion(user, id, db.keep(packed), n, time(body.time));
      });
      return {};
    },
    "DELETE versions/:id": ({ user, id }) => {
      db.run("DELETE FROM versions WHERE user = ? AND id = ?", user.id, id);
      return {};
    },

    // ---- for students
    "GET classes": ({ user }) => user.role === "student"
      ? db.all("SELECT classes.id, classes.name, users.name AS teacher FROM classes JOIN members ON members.class = classes.id JOIN users ON users.id = classes.teacher WHERE members.user = ? ORDER BY classes.created DESC", user.id).map(c => ({
        ...c, tasks: db.all(`SELECT id, title, due, (SELECT time FROM projects WHERE task = tasks.id AND user = ?1) AS begun, (SELECT state FROM submissions WHERE task = tasks.id AND user = ?1 ORDER BY time DESC, rowid DESC LIMIT 1) AS state
          FROM tasks WHERE class = ?2 AND published = 1 AND (start IS NULL OR start <= ?3) ORDER BY due IS NULL, due, created`, user.id, c.id, Date.now()),
      }))
      : db.all(`SELECT id, name, code, open, (SELECT count(*) FROM members WHERE class = classes.id) AS students, (SELECT count(*) FROM tasks WHERE class = classes.id) AS tasks,
          (SELECT count(*) FROM submissions AS s JOIN tasks ON tasks.id = s.task WHERE tasks.class = classes.id AND s.state = 'new' AND NOT EXISTS (SELECT 1 FROM submissions AS n WHERE n.task = s.task AND n.user = s.user AND n.rowid > s.rowid)) AS waiting
          FROM classes WHERE teacher = ? ORDER BY created DESC`, user.id),
    /** What there is to choose from: in a task what it offers, in other projects everything. The IDE reads it from this address. */
    "GET assets": ({ user, query }) => {
      const task = query.get("task") ? taskFor(user, query.get("task")) : null, given = task && offerOf(task);
      if (given) return libraryOf(db.all("SELECT collections.* FROM collections JOIN offered ON offered.collection = collections.id WHERE offered.task = ? ORDER BY everybody, name", task.id), given.server);
      return libraryOf(task || user.role === "student" ? forEverybody() : usable(user), true);
    },
    "GET assets/:id/:file": async ({ user, id: wanted, file }) => {
      let at;
      try { at = decodeURIComponent(file); } catch { no(400, "invalid"); }
      const c = db.get(`SELECT * FROM collections WHERE id = ?1 AND (everybody = 1 OR teacher = ?2
        OR EXISTS (SELECT 1 FROM offered JOIN tasks ON tasks.id = offered.task JOIN members ON members.class = tasks.class WHERE offered.collection = ?1 AND members.user = ?2 AND tasks.published = 1 AND (tasks.start IS NULL OR tasks.start <= ?3)))`, id(wanted), user.id, Date.now());
      return { ...c && db.collections.read(c, at) || no(404, "missing"), type: typeOfAsset(at) };
    },
    "GET tasks/:id": async ({ user, id }) => {
      const task = taskFor(user, id), isMine = task.teacher === user.id, kept = await db.content(task.base), r = parse(task.roles), library = isMine ? originOf(task, await tasksOf(user)) : null;
      return { id: task.id, class: task.class, className: task.className, title: task.title, text: task.text, start: task.start, due: task.due, published: !!task.published, base: hashOf(task.base + task.roles), ...isMine ? { ...kept, roles: r, library, offer: offerOf(task) } : forStudent(kept, r) };
    },
    "GET tasks/:id/submissions": ({ user, id }) => {
      const task = taskFor(user, id);
      return db.all("SELECT * FROM submissions WHERE task = ? AND user = ? ORDER BY time DESC, rowid DESC", task.id, user.id)
        .map(s => ({ id: s.id, time: s.time, state: s.state, results: counts(s.checked ?? s.results), late: !!task.due && s.time > task.due, feedback: s.state === "new" ? null : feedbackOf(s) }));
    },
    /** What the student has done about the comments: { id: { file, line, code, isDone } }. */
    "PATCH submissions/:id/marks": ({ user, id: wanted, body }) => {
      const s = db.get("SELECT * FROM submissions WHERE id = ? AND user = ? AND state <> 'new'", id(wanted), user.id) ?? no(404, "missing"), marks = {};
      for (const { id } of feedbackOf(s)?.comments ?? []) {
        const m = body.marks !== null && typeof body.marks === "object" && Object.hasOwn(body.marks, id) ? body.marks[id] : null;
        if (m) marks[id] = { ...m.isDone === true ? { isDone: true } : {}, ...Number.isInteger(m.line) && m.line > 0 ? { file: String(m.file ?? "").slice(0, 300), line: m.line, code: String(m.code ?? "").slice(0, 300) } : {} };
      }
      db.run("UPDATE submissions SET marks = ? WHERE id = ?", JSON.stringify(marks), s.id);
      return {};
    },
    /** The student has run the tests: { passed, all }. */
    "POST tasks/:id/progress": ({ user, id, body }) => {
      const task = taskFor(user, id), [passed, all] = [body.passed, body.all];
      if (!Number.isInteger(all) || !Number.isInteger(passed) || passed < 0 || passed > all || all > 500) no(400, "invalid");
      db.run("UPDATE projects SET progress = ? WHERE user = ? AND task = ?", JSON.stringify({ passed, all, at: Date.now() }), user.id, task.id);
      return {};
    },
    "POST tasks/:id/submissions": async ({ user, id, body }) => {
      const packed = await db.pack(changes(body.changes)), found = results(body.results);
      return db.all_or_nothing(() => {
        const task = taskFor(user, id), last = db.get("SELECT * FROM submissions WHERE task = ? AND user = ? ORDER BY time DESC, rowid DESC", task.id, user.id);
        if (user.role !== "student") no(400, "teacher");
        checkSpace(user, packed);
        const hash = db.keep(packed);
        if (last && last.changes === hash && last.base === task.base) no(409, "submitted");
        const submission = newId();
        db.run("INSERT INTO submissions VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, 'new', NULL, NULL, NULL)", submission, task.id, user.id, Date.now(), task.base, task.roles, hash, found);
        return { id: submission };
      });
    },
  };

  // ---- the gallery. What students show is first seen by their class, in its studio; a teacher decides whether everybody sees it, also without an account
  const PAGE = 24;
  // SQLite itself knows only the capitals of English
  db.database.function("folded", { deterministic: true }, folded);
  const authorOf = "SELECT e.id, e.user, e.project, e.name, e.text, e.picture, e.time, e.state, e.note, e.task, e.class, e.teacher, e.content, users.name AS author, users.role FROM exhibits AS e JOIN users ON users.id = e.user";
  /** A studio with a password is open for who has entered it, its owner and admins. For a query with the user as `:user` and `:role`. */
  const OPEN = "(s.password IS NULL OR s.teacher = :user OR :role = 'admin' OR EXISTS (SELECT 1 FROM opened WHERE studio = s.id AND user = :user))";
  /** What is only in studios with a password is seen by those who may enter one of them, its author and the author's teachers. */
  const SEEN = `(e.state = 'accepted' AND (e.user = :user OR EXISTS (SELECT 1 FROM shown JOIN studios AS s ON s.id = shown.studio WHERE shown.exhibit = e.id AND ${OPEN}) OR NOT EXISTS (SELECT 1 FROM shown JOIN studios AS s ON s.id = shown.studio WHERE shown.exhibit = e.id AND s.password IS NOT NULL)))`;
  /** In the studio of a class: seen by its teacher and students. Of a task only by who has handed it in, too: it may be the solution. */
  const IN_CLASS = `(e.state IN ('new', 'accepted') AND (EXISTS (SELECT 1 FROM classes WHERE id = e.class AND (teacher = :user OR :role = 'admin')) OR e.user = :user
    OR EXISTS (SELECT 1 FROM members WHERE class = e.class AND user = :user) AND (e.task IS NULL OR NOT EXISTS (SELECT 1 FROM tasks WHERE id = e.task) OR EXISTS (SELECT 1 FROM submissions WHERE task = e.task AND user = :user))))`;
  /** Without an account, both are empty. */
  const me = user => ({ user: user?.id ?? "", role: user?.role ?? "" });
  const openStudios = user => db.all(`SELECT s.id, s.name FROM studios AS s WHERE ${OPEN}`, me(user));
  const studiosOf = (user, exhibit) => db.all(`SELECT s.id, s.name FROM studios AS s JOIN shown ON shown.studio = s.id WHERE shown.exhibit = :exhibit AND ${OPEN} ORDER BY s.name`, { ...me(user), exhibit });
  /** The classes somebody is in, or teaches: each has a studio. */
  const classesOf = user => !user ? [] : user.role === "student" ? db.all("SELECT classes.id, classes.name FROM classes JOIN members ON members.class = classes.id WHERE members.user = ? ORDER BY classes.name", user.id) : db.all("SELECT id, name FROM classes WHERE teacher = ? ORDER BY name", user.id);
  /** Teachers decide about their own work and their students'. What a student leaves behind stays with who had accepted it. */
  const decides = (user, e) => !!user && user.role !== "student" && (user.role === "admin" || e.user === user.id || e.teacher === user.id || !!db.get("SELECT 1 FROM members JOIN classes ON classes.id = members.class WHERE members.user = ? AND classes.teacher = ?", e.user, user.id));
  const exhibitFor = (user, wanted) => {
    const e = db.get(`${authorOf} WHERE e.id = ?`, id(wanted));
    return e && (e.user === user?.id || decides(user, e) || db.get(`SELECT 1 FROM exhibits AS e WHERE e.id = :id AND (${SEEN} OR ${IN_CLASS})`, { ...me(user), id: e.id })) ? e : no(404, "missing");
  };
  /** What nobody has decided about yet. */
  const waitingFor = user => !user || user.role === "student" ? [] : db.all(`${authorOf} WHERE e.state = 'new' AND e.teacher IS NULL AND (?1 = 'admin' OR e.user = ?2 OR e.user IN (SELECT members.user FROM members JOIN classes ON classes.id = members.class WHERE classes.teacher = ?2)) ORDER BY e.time LIMIT 200`, user.role, user.id);
  /** Teachers have real names, which are only for those with an account. */
  const cardOf = (user, e) => ({ id: e.id, name: e.name, picture: e.picture, time: e.time, author: user || e.role === "student" ? e.author : "", ...user ? { user: e.user } : {} });
  const picture = value => value === null || value === undefined ? null : typeof value === "string" && value.length <= 150000 && /^data:image\/(jpeg|png|webp);base64,[\w+/]+=*$/.test(value) ? value : no(400, "invalid");
  const about = value => String(value ?? "").trim().slice(0, 2000);
  /** An accepted version takes the place of the one that was shown before, so that its address and studios stay. */
  const accept = (user, e) => {
    const before = db.get("SELECT id FROM exhibits WHERE user = ? AND project = ? AND state = 'accepted' AND id <> ?", e.user, e.project, e.id);
    if (before) {
      db.run("UPDATE exhibits SET (task, class, name, text, picture, content, time) = (SELECT task, class, name, text, picture, content, time FROM exhibits WHERE id = ?) WHERE id = ?", e.id, before.id);
      db.run("INSERT OR IGNORE INTO shown SELECT studio, ? FROM shown WHERE exhibit = ?", before.id, e.id);
      db.run("DELETE FROM exhibits WHERE id = ?", e.id);
    }
    const kept = before?.id ?? e.id;
    db.run("UPDATE exhibits SET state = 'accepted', note = NULL, teacher = ? WHERE id = ?", user.id, kept);
    return kept;
  };
  // the first password was on paper: until there is a new one, nobody is known
  const known = user => user?.fresh && user.role !== "student" ? null : user;
  Object.assign(anyone, {
    /** `studio`: only what is in it, or in the class with this id. */
    "GET gallery": ({ user: who, query }) => {
      const user = known(who), words = folded((query.get("search") ?? "").slice(0, 60)).trim(), studio = query.get("studio"), from = Math.min(Math.max(0, Math.floor(Number(query.get("from"))) || 0), 1e9);
      const group = studio && (classesOf(user).find(c => c.id === studio) ?? (user?.role === "admin" ? db.get("SELECT id, name FROM classes WHERE id = ?", id(studio)) : null));
      const found = studio && !group ? db.get("SELECT * FROM studios WHERE id = ?", id(studio)) ?? no(404, "missing") : null;
      const mayEnter = new Set(openStudios(user).map(s => s.id)), isClosed = !!found && !mayEnter.has(found.id);
      if (isClosed && !user) no(401, "session");
      // of a project that everybody sees, the class sees the newest version
      const isOld = "EXISTS (SELECT 1 FROM exhibits AS n WHERE n.user = e.user AND n.project = e.project AND n.state = 'new' AND n.class = e.class AND e.state = 'accepted')";
      // the page is found first, without the pictures of all the others
      const list = isClosed ? [] : db.all(`${authorOf} WHERE e.rowid IN (SELECT e.rowid FROM exhibits AS e WHERE ${group ? `e.class = :studio AND ${IN_CLASS} AND NOT ${isOld}` : `${SEEN} ${found ? "AND e.id IN (SELECT exhibit FROM shown WHERE studio = :studio)" : ""}`}
        ${words ? "AND instr(folded(e.name || ' ' || e.text || ' ' || (SELECT CASE WHEN :user <> '' OR role = 'student' THEN name ELSE '' END FROM users WHERE id = e.user)), :words)" : ""}
        ORDER BY e.time DESC, e.rowid DESC LIMIT ${PAGE + 1} OFFSET :from) ORDER BY e.time DESC, e.rowid DESC`, { ...me(user), from, ...studio ? { studio } : {}, ...words ? { words } : {} });
      return {
        items: list.slice(0, PAGE).map(e => ({ ...cardOf(user, e), ...group && e.state === "accepted" ? { isPublic: true } : {} })), more: list.length > PAGE,
        studio: group ? { id: group.id, name: group.name, text: "", isClass: true, isClosed: false, isMine: false } : found && { id: found.id, name: found.name, text: isClosed ? "" : found.text, isClosed, isPrivate: !!found.password, isMine: found.teacher === user?.id || user?.role === "admin" },
        classes: classesOf(user),
        // a password can only be entered with an account
        studios: db.all("SELECT id, name, password IS NOT NULL AS isPrivate, (SELECT count(*) FROM shown JOIN exhibits ON exhibits.id = shown.exhibit WHERE studio = studios.id AND state = 'accepted') AS n FROM studios ORDER BY name")
          .filter(s => user || !s.isPrivate).map(s => ({ id: s.id, name: s.name, isPrivate: !!s.isPrivate, ...mayEnter.has(s.id) ? { n: s.n } : { isClosed: true } })),
        waiting: from ? [] : waitingFor(user).map(e => cardOf(user, e)),
      };
    },
    "GET gallery/:id": async ({ user: who, id: wanted }) => {
      const user = known(who), e = exhibitFor(user, wanted), mayDecide = decides(user, e), isMine = e.user === user?.id, group = user && e.class && db.get("SELECT id, name FROM classes WHERE id = ?", e.class);
      return {
        ...cardOf(user, e), text: e.text, state: e.state, isMine, mayDecide, studios: studiosOf(user, e.id), content: await db.content(e.content), ...isMine || mayDecide ? { note: e.note } : {},
        // the name of the class is not for everybody
        ...group && (mayDecide || classesOf(user).some(c => c.id === group.id)) ? { class: group } : {},
        ...mayDecide ? { isDecided: !!e.teacher, task: e.task && db.get("SELECT title FROM tasks WHERE id = ?", e.task)?.title, isUpdate: e.state !== "accepted" && !!db.get("SELECT 1 FROM exhibits WHERE user = ? AND project = ? AND state = 'accepted'", e.user, e.project) } : {},
      };
    },
  });
  Object.assign(users, {
    /** With its password, once; a new password asks everybody again. */
    "POST studios/:id/open": async ({ user, id: wanted, body, address }) => {
      const studio = db.get("SELECT * FROM studios WHERE id = ?", id(wanted)) ?? no(404, "missing");
      if (!studio.password) return {};
      const isRight = attempts.start([[`studio ${studio.id} ${user.id}`, 10], [`studios ${address}`, 300]]);
      if (!await isPassword(String(body.password ?? "").slice(0, 200), studio.password)) no(403, "studio");
      isRight();
      // it may have been changed while this was computed
      db.run("INSERT OR IGNORE INTO opened SELECT id, ? FROM studios WHERE id = ? AND password = ?", user.id, studio.id, studio.password);
      return {};
    },
    /** Out of the gallery: by whoever made it, or a teacher. */
    "DELETE gallery/:id": ({ user, id }) => {
      const e = exhibitFor(user, id);
      if (e.user !== user.id && !decides(user, e)) no(404, "missing");
      db.run("DELETE FROM exhibits WHERE id = ?", e.id);
      return {};
    },
    /** What is shown of a project, and what waits. */
    "GET projects/:id/gallery": ({ user, id: wanted }) => db.all("SELECT id, name, text, time, state, note FROM exhibits WHERE user = ? AND project = ? ORDER BY state = 'accepted'", user.id, id(wanted)),
    "POST projects/:id/gallery": async ({ user, id: wanted, body }) => {
      const project = projectOf(user, wanted), classes = classesOf(user), group = !project.task ? null : db.get("SELECT class FROM tasks WHERE id = ?", project.task)?.class, n = name(body.name), words = about(body.text), shot = picture(body.picture), content = base(body.content), task = project.task && db.get("SELECT roles FROM tasks WHERE id = ?", project.task);
      if (task) {
        // others are not to see what belongs to the teacher
        const r = parse(task.roles);
        for (const o of [content.files, content.assets]) for (const p in o) if (["teacher", "hidden", "target"].includes(r[p])) delete o[p];
      }
      if (!Object.keys(content.files).some(p => STARTS[Object.keys(STARTS).find(t => content.libraries?.includes(t)) ?? "java"].test(p))) no(400, "invalid");
      const packed = await db.pack(content);
      return db.all_or_nothing(() => {
        checkSpace(user, packed);
        // to the class of the task, else to the one that was chosen
        const to = user.role !== "student" ? null : (classes.find(c => c.id === group) ?? classes.find(c => c.id === body.class) ?? classes[0] ?? no(400, "noClass")).id;
        db.run("DELETE FROM exhibits WHERE user = ? AND project = ? AND state <> 'accepted'", user.id, wanted);
        const e = { id: newId(), user: user.id, project: wanted };
        db.run("INSERT INTO exhibits VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'new', NULL, NULL, ?)", e.id, user.id, wanted, project.task, n, words, shot, db.keep(packed), Date.now(), to);
        return user.role === "student" ? { id: e.id, state: "new" } : { id: accept(user, e), state: "accepted" };
      });
    },
  });

  const studioPassword = value => typeof value !== "string" || value.length > 200 ? no(400, "invalid") : value.length < 4 ? no(400, "studioShort") : hashPassword(value);

  const teachers = {
    /** `state`: "accepted" (for everybody), "new" (only for the class) or "returned" with a `note`; `studios`: all it is in from now on. */
    "PATCH gallery/:id": ({ user, id: wanted, body }) => {
      const e = exhibitFor(user, wanted);
      if (!decides(user, e)) no(404, "missing");
      if (body.state !== undefined && !["accepted", "new", "returned"].includes(body.state)) no(400, "invalid");
      return db.all_or_nothing(() => {
        let kept = e.id;
        if (body.state === "accepted" && e.state !== "accepted") kept = accept(user, e);
        else if (body.state === "returned") {
          db.run("DELETE FROM exhibits WHERE user = ? AND project = ? AND state <> 'accepted' AND id <> ?", e.user, e.project, e.id);
          db.run("UPDATE exhibits SET state = 'returned', note = ?, teacher = ? WHERE id = ?", about(body.note), user.id, e.id);
        } else if (body.state === "new") {
          // a newer version is there already
          const newer = e.state === "accepted" && db.get("SELECT id FROM exhibits WHERE user = ? AND project = ? AND state = 'new'", e.user, e.project);
          if (newer) db.run("DELETE FROM exhibits WHERE id = ?", e.id);
          kept = newer?.id ?? e.id;
          db.run("UPDATE exhibits SET state = 'new', note = NULL, teacher = ? WHERE id = ?", user.id, kept);
        }
        if (body.studios !== undefined) {
          if (!Array.isArray(body.studios) || body.studios.length > 100) no(400, "invalid");
          // studios this teacher cannot enter stay as they are: otherwise something private would be public
          const chosen = new Set(body.studios.map(id));
          for (const s of openStudios(user)) chosen.has(s.id) ? db.run("INSERT OR IGNORE INTO shown VALUES (?, ?)", s.id, kept) : db.run("DELETE FROM shown WHERE studio = ? AND exhibit = ?", s.id, kept);
        }
        return { id: kept };
      });
    },
    "POST studios": async ({ user, body }) => {
      const studio = newId(), n = name(body.name), hash = body.password ? await studioPassword(body.password) : null;
      db.run("INSERT INTO studios VALUES (?, ?, ?, ?, ?, ?)", studio, n, about(body.text), user.id, Date.now(), hash);
      return { id: studio };
    },
    /** `password`: a new one, "" for none; without it, everything stays. */
    "PATCH studios/:id": async ({ user, id, body }) => {
      studioOf(user, id);
      const n = name(body.name), hash = body.password ? await studioPassword(body.password) : null;
      db.all_or_nothing(() => {
        db.run("UPDATE studios SET name = ?, text = ? WHERE id = ?", n, about(body.text), id);
        if (body.password === undefined || body.password === null) return;
        db.run("UPDATE studios SET password = ? WHERE id = ?", hash, id);
        db.run("DELETE FROM opened WHERE studio = ?", id);
      });
      return {};
    },
    /** The projects in it stay in the gallery. What only those with a password could see goes back to the class, so that nothing becomes public by itself. */
    "DELETE studios/:id": ({ user, id }) => {
      const studio = studioOf(user, id);
      db.all_or_nothing(() => {
        if (studio.password) db.run("UPDATE exhibits SET state = 'new', teacher = NULL WHERE state = 'accepted' AND id IN (SELECT exhibit FROM shown WHERE studio = ?1) AND id NOT IN (SELECT exhibit FROM shown WHERE studio <> ?1)", id);
        db.run("DELETE FROM studios WHERE id = ?", id);
      });
      return {};
    },
    "POST password": async ({ user, body, address, token }) => {
      const isRight = attempts.start([[`${address} ${folded(user.name)}`, 10]]);
      if (!await isPassword(String(body.old ?? "").slice(0, 200), user.password)) no(403, "login");
      isRight();
      const hash = await hashPassword(password(body.password));
      if (body.password === body.old) no(400, "same");
      db.all_or_nothing(() => {
        db.run("UPDATE users SET password = ?, fresh = 0 WHERE id = ?", hash, user.id);
        db.run("DELETE FROM sessions WHERE user = ? AND hash <> ?", user.id, hashOf(token));
      });
      return {};
    },
    "POST classes": ({ user, body }) => {
      const row = { id: newId(), name: name(body.name) };
      let code;
      do code = newCode(6); while (db.get("SELECT 1 FROM classes WHERE code = ?", code));
      db.run("INSERT INTO classes VALUES (?, ?, ?, ?, 1, ?)", row.id, row.name, user.id, code, Date.now());
      return row;
    },
    "PATCH classes/:id": ({ user, id, body }) => {
      const row = classOf(user, id);
      db.run("UPDATE classes SET name = ?, open = ?, code = ? WHERE id = ?", body.name === undefined ? row.name : name(body.name), +(body.open ?? row.open), body.code ? newCode(6) : row.code, id);
      return {};
    },
    "GET classes/:id": async ({ user, id }) => {
      const row = classOf(user, id), known = db.get("SELECT 1 FROM tasks WHERE class = ? AND origin NOT NULL", id) ? await tasksOf(user) : null;
      return {
        id, name: row.name, code: row.code, open: !!row.open,
        students: db.all("SELECT users.id, users.name, users.seen, users.fresh FROM users JOIN members ON members.user = users.id WHERE members.class = ? ORDER BY users.folded", id).map(s => ({ ...s, fresh: !!s.fresh })),
        tasks: db.all("SELECT id, title, start, due, published, origin, version FROM tasks WHERE class = ? ORDER BY created DESC, rowid DESC", id).map(({ origin, version, ...t }) => ({ ...t, published: !!t.published, isNewer: !!originOf({ origin, version }, known)?.isNewer })),
        works: db.all("SELECT projects.task, projects.user, projects.time FROM projects JOIN tasks ON tasks.id = projects.task WHERE tasks.class = ?", id),
        submissions: db.all(`SELECT s.id, s.task, s.user, s.time, s.state, s.results, s.checked, tasks.due FROM submissions AS s JOIN tasks ON tasks.id = s.task
          WHERE tasks.class = ? AND NOT EXISTS (SELECT 1 FROM submissions AS n WHERE n.task = s.task AND n.user = s.user AND n.rowid > s.rowid)`, id)
          .map(({ due, results: r, checked, ...s }) => ({ ...s, late: !!due && s.time > due, results: counts(checked ?? r), isChecked: !!checked })),
      };
    },
    /** `accounts`: also the students who are in no other class. */
    "DELETE classes/:id": async ({ user, id, query }) => {
      classOf(user, id);
      const free = await freeWorks(db.all("SELECT * FROM tasks WHERE class = ?", id));
      db.all_or_nothing(() => {
        if (query.get("accounts")) db.run("DELETE FROM users WHERE role = 'student' AND id IN (SELECT user FROM members WHERE class = ?1) AND id NOT IN (SELECT user FROM members WHERE class <> ?1)", id);
        free();
        db.run("DELETE FROM classes WHERE id = ?", id);
      });
      return {};
    },
    /** Everything the students of a class have handed in, for the teacher's own files. */
    "GET classes/:id/submissions": async ({ user, id }) => {
      classOf(user, id);
      const list = db.all("SELECT s.*, users.id AS studentId, users.name AS student, tasks.title FROM submissions AS s JOIN tasks ON tasks.id = s.task JOIN users ON users.id = s.user WHERE tasks.class = ? ORDER BY s.time", id), out = [];
      for (const s of list) out.push({ user: s.studentId, student: s.student, task: s.title, time: s.time, state: s.state, results: counts(s.checked ?? s.results), feedback: parse(s.feedback), ...forStudent(await db.content(s.base), parse(s.roles)), changes: await db.content(s.changes) });
      return out;
    },
    "POST classes/:id/students": async ({ user, id, body }) => {
      classOf(user, id);
      if (!Number.isInteger(body.count) || body.count < 1 || body.count > 100) no(400, "invalid");
      const list = await Promise.all(Array.from({ length: body.count }, loginCode));
      return db.all_or_nothing(() => list.map(s => {
        const person = addUser(newPseudonym(isFree, body.language), "student", s.hash, true);
        db.run("INSERT INTO members VALUES (?, ?)", id, person.id);
        return { id: person.id, name: person.name, code: s.code };
      }));
    },
    "POST classes/:id/students/:other/code": async ({ user, id, other }) => {
      const person = memberOf(classOf(user, id), other), { code, hash } = await loginCode();
      db.all_or_nothing(() => {
        db.run("UPDATE users SET password = ?, fresh = 1 WHERE id = ?", hash, person.id);
        db.run("DELETE FROM sessions WHERE user = ?", person.id);
      });
      return { id: person.id, name: person.name, code };
    },
    /** Out of the class; an account without any class goes with everything in it. */
    "DELETE classes/:id/students/:other": ({ user, id, other }) => {
      const person = memberOf(classOf(user, id), other);
      db.all_or_nothing(() => {
        db.run("DELETE FROM members WHERE class = ? AND user = ?", id, person.id);
        db.run("UPDATE exhibits SET class = NULL WHERE class = ? AND user = ?", id, person.id);
        if (!db.get("SELECT 1 FROM members WHERE user = ?", person.id)) db.run("DELETE FROM users WHERE id = ?", person.id);
      });
      return {};
    },
    // ---- the library
    // ---- collections of assets
    "GET collections": async ({ user }) => {
      await db.collections.write(user.id, () => db.collections.scan(user.id));
      return usable(user).map(c => {
        const { type, files, source, part } = db.collections.content(c), found = arrange(files.map(f => f.path), undefined, type);
        return {
          id: c.id, name: c.name, type, source, part, everybody: !!c.everybody, canFill: canFill(user, c), size: files.reduce((n, f) => n + f.size, 0), counts: Object.fromEntries(Object.entries(found).map(([kind, { library }]) => [kind, library.length])),
          pictures: glimpse(files), tasks: db.get("SELECT count(*) AS n FROM offered WHERE collection = ?", c.id).n,
        };
      });
    },
    /** What there is at an address: { address, collections: [{ part, name, type, count, left }] } */
    "POST remote": async ({ body }) => {
      const { address, collections } = await readRemote(addressOfList(body.address, github), { language: body.language, isLocalFine });
      return { address, collections: collections.map(({ files, ...c }) => ({ ...c, count: files.length })) };
    },
    "POST collections": ({ user, body }) => db.collections.write(user.id, () => {
      if (db.get("SELECT count(*) AS n FROM collections WHERE teacher = ?", user.id).n >= MOST_COLLECTIONS) no(400, "invalid");
      const made = newId(), type = body.type === undefined ? null : COLLECTION_TYPES.includes(body.type) ? body.type : no(400, "invalid");
      const from = body.source === undefined ? {} : { source: addressOfList(body.source, github), part: typeof body.part === "string" && body.part.length <= 200 ? body.part : no(400, "invalid") };
      return db.collections.create({ id: made, name: collectionName(user, body.name), teacher: user.id, type, ...from }) ? { id: made } : no(409, "collectionTaken");
    }),
    "GET collections/:id": async ({ user, id }) => {
      const c = await changing(user, id, found => {
        db.collections.scan(found.teacher);
        return collectionOf(user, id);
      }, collectionOf);
      const { type, files, source } = db.collections.content(c);
      return { id: c.id, name: c.name, type, source, everybody: !!c.everybody, canFill: canFill(user, c), tasks: db.get("SELECT count(*) AS n FROM offered WHERE collection = ?", c.id).n, files };
    },
    "PATCH collections/:id": ({ user, id, body }) => changing(user, id, async c => {
      if (body.everybody !== undefined && user.role !== "admin") no(404, "missing");
      if (body.type !== undefined && !COLLECTION_TYPES.includes(body.type)) no(400, "invalid");
      const called = body.name === undefined ? c.name : collectionName(user, body.name, c.id);
      // somebody has to own what is no longer for everybody
      const teacher = body.everybody === false ? c.teacher ?? user.id : c.teacher, rename = () => db.collections.rename(c, called, teacher) || no(409, "collectionTaken");
      await (teacher === c.teacher ? rename() : db.collections.write(teacher, rename));
      if (body.type) db.collections.setType({ ...c, name: called, teacher }, body.type);
      if (body.everybody === undefined) return {};
      db.all_or_nothing(() => {
        db.run("UPDATE collections SET everybody = ? WHERE id = ?", +!!body.everybody, c.id);
        // the tasks of others cannot offer it any more
        if (!body.everybody) db.run("DELETE FROM offered WHERE collection = ?1 AND task IN (SELECT tasks.id FROM tasks JOIN classes ON classes.id = tasks.class WHERE classes.teacher <> (SELECT teacher FROM collections WHERE id = ?1))", c.id);
      });
      return {};
    }),
    "DELETE collections/:id": ({ user, id }) => changing(user, id, c => {
      db.collections.remove(c);
      return {};
    }),
    /**
     * Copies what is new at the address that the collection comes from. The first request has { isStart: true }, and the others go on until it `isDone`: { done, total, isDone, added, changed, removed, failed: paths }.
     * What somebody has changed, moved or removed here stays like this.
     */
    "POST collections/:id/update": async ({ user, id, body }) => {
      const now = Date.now();
      for (const [k, r] of rounds) if (now - r.time > 6e5) endRound(k);
      const c = ownCollection(user, id), { source, part } = db.collections.content(c);
      if (!source) no(404, "missing");
      if (body.isStart) {
        if (rounds.size >= 50) no(429, "busy");
        const found = (await readRemote(source, { language: body.language, isLocalFine })).collections.find(x => x.part === part) ?? no(404, "remoteList");
        if (found.files.length > MOST_FILES) no(413, "space");
        const r = { user: user.id, time: now, files: found.files, done: 0, added: 0, changed: 0, removed: 0, failed: [], isBusy: false }, known = new Map(db.all("SELECT path, tag FROM fetched WHERE collection = ?", c.id).map(f => [f.path, f.tag]));
        r.repository = readRepository(found.files, (f, name) => known.get(f.path) === `git:${name}`, github);
        endRound(c.id);
        rounds.set(c.id, r);
        return roundOf(r);
      }
      const r = rounds.get(c.id);
      if (!r || r.user !== user.id || r.isBusy) no(409, "changed");
      r.isBusy = true;
      try {
        const repository = await Promise.race([r.repository, new Promise(done => setTimeout(done, 5000, undefined))]);
        r.time = Date.now();
        if (repository === undefined) return roundOf(r); // git is still loading
        const known = new Map(db.all("SELECT path, hash, tag FROM fetched WHERE collection = ?", c.id).map(f => [f.path, f])), here = p => {
          const file = db.collections.read(c, p);
          return file && hashOf(file.bytes);
        }, isMine = p => (known.get(p)?.hash ?? null) !== here(p), got = [], failed = [], until = Date.now() + 6000, names = new Map();
        let next = r.done, size = 0;
        await Promise.all(Array.from({ length: 8 }, async () => {
          while (next < r.files.length && Date.now() < until && size < 24 * 2 ** 20) {
            const f = r.files[next++], old = known.get(f.path);
            if (old && isMine(f.path)) continue;
            const name = repository?.nameOf(f.url);
            if (name === null || repository?.sizeOf(name) > LARGEST_ASSET) {
              failed.push(f.path);
              continue;
            }
            if (name) {
              if (old?.tag === `git:${name}`) continue;
              size += repository.sizeOf(name);
              names.set(f.path, name);
              continue;
            }
            try {
              const answer = await load(f.url, { tag: old?.tag, isLocalFine });
              if (!answer) continue;
              size += answer.bytes.length;
              got.push({ path: f.path, bytes: answer.bytes, tag: answer.tag, hash: hashOf(answer.bytes) });
            } catch (e) {
              if (!(e instanceof Unreachable)) throw e;
              failed.push(f.path);
            }
          }
        }));
        if (names.size) {
          const contents = await repository.read(names.values());
          for (const [p, name] of names) got.push({ path: p, bytes: contents.get(name), tag: `git:${name}`, hash: hashOf(contents.get(name)) });
        }
        // one file can be missing; if nothing comes, the other server is gone
        if (failed.length && failed.length === next - r.done && !r.done) no(400, "remote");
        const isLast = next >= r.files.length;
        await changing(user, id, c => {
          const { type, files } = db.collections.content(c), sizes = new Map(files.map(f => [f.path, f.size])), add = [], keep = [], remove = [], forget = [];
          for (const g of got) {
            const old = known.get(g.path), mine = here(g.path);
            // somebody has done something with it in the meantime, or has an own file there
            if (!isAssetPath(g.path, type) || mine !== g.hash && mine !== (old?.hash ?? null)) continue;
            if (mine !== g.hash) {
              add.push([g.path, g.bytes]);
              r[old ? "changed" : "added"]++;
            }
            keep.push(g);
          }
          if (isLast) {
            const listed = new Set(r.files.map(f => f.path));
            for (const p of known.keys()) if (!listed.has(p)) {
              if (!isMine(p)) remove.push(p);
              forget.push(p);
            }
          }
          const gone = new Set(remove), paths = new Set([...sizes.keys()].filter(p => !gone.has(p)).concat(add.map(([p]) => p)));
          checkSpace(user, { size: add.reduce((n, [p, bytes]) => n + bytes.length - (sizes.get(p) ?? 0), 0) });
          if (paths.size > MOST_FILES) no(413, "space");
          if (hasClash(paths)) no(409, "assetTaken");
          if (add.length || remove.length) db.collections.change(c, { add, remove });
          r.removed += remove.length;
          db.all_or_nothing(() => {
            for (const g of keep) db.run("INSERT INTO fetched (collection, path, hash, tag) VALUES (?, ?, ?, ?) ON CONFLICT DO UPDATE SET hash = excluded.hash, tag = excluded.tag", c.id, g.path, g.hash, g.tag);
            for (const p of forget) db.run("DELETE FROM fetched WHERE collection = ? AND path = ?", c.id, p);
          });
        });
        Object.assign(r, { done: next, time: Date.now() });
        r.failed.push(...failed);
        if (isLast) endRound(c.id);
        return roundOf(r);
      } finally { r.isBusy = false; }
    },
    /** { files: { path: base64 } }; what has the same path is replaced. */
    "POST collections/:id/files": ({ user, id, body }) => {
      const add = Object.entries(isMap(body.files, v => typeof v === "string") ? body.files : no(400, "invalid")).map(([p, data]) => [p.normalize("NFC"), Buffer.from(data, "base64")]);
      return changing(user, id, c => {
        const { type, files } = db.collections.content(c);
        if (!add.every(([p]) => isAssetPath(p, type))) no(400, "assetPath");
        if (add.some(([, bytes]) => bytes.length > LARGEST_ASSET)) no(413, "assetSize");
        const sizes = new Map(files.map(f => [f.path, f.size])), paths = new Set([...sizes.keys(), ...add.map(([p]) => p)]);
        checkSpace(user, { size: add.reduce((n, [p, bytes]) => n + bytes.length - (sizes.get(p) ?? 0), 0) });
        if (paths.size > MOST_FILES) no(413, "space");
        if (hasClash(paths)) no(409, "assetTaken");
        db.collections.change(c, { add });
        return {};
      });
    },
    /** { remove: [path], move: [{ from, to }] }: all of it, or nothing. A path is a file, or a sprite with "/" at the end. */
    "POST collections/:id/change": ({ user, id, body }) => changing(user, id, c => {
      const { remove = [], move = [] } = body, isList = (list, fits) => Array.isArray(list) && list.length <= 2000 && list.every(fits), isText = v => typeof v === "string" && v !== "";
      if (!isList(remove, isText) || !isList(move, m => isText(m?.from) && isText(m.to))) no(400, "invalid");
      const { type, files: there } = db.collections.content(c), all = new Set(there.map(f => f.path)), take = p => {
        const found = [...all].filter(a => p.endsWith("/") ? a.startsWith(p) : a === p);
        if (!found.length) no(404, "missing");
        for (const a of found) all.delete(a);
        return found;
      };
      const gone = remove.flatMap(take), moved = move.map(({ from, to }) => ({ from, to: to.normalize("NFC"), files: take(from) })), places = [];
      for (const { from, to, files } of moved) {
        const now = files.map(a => to + a.slice(from.length));
        if (from.endsWith("/") !== to.endsWith("/") || !now.every(p => isPath(p) && isAssetPath(p, type))) no(400, "assetPath");
        if (now.some(p => all.has(p)) || to.endsWith("/") && [...all].some(p => p.startsWith(to))) no(409, "assetTaken");
        now.forEach((p, n) => {
          all.add(p);
          places.push([files[n], p]);
        });
      }
      if (hasClash(all)) no(409, "assetTaken");
      db.collections.change(c, { remove: gone, move: places });
      return {};
    }),

    "GET library": async ({ user }) => {
      if (!libraries.isAvailable) return { isAvailable: false, tasks: [], keys: [] };
      const { tasks } = await libraries.read(user.id), given = db.all("SELECT tasks.id, tasks.origin, tasks.version, classes.name AS className FROM tasks JOIN classes ON classes.id = tasks.class WHERE classes.teacher = ? AND origin NOT NULL ORDER BY tasks.created DESC", user.id);
      const uses = Map.groupBy(given.map(g => ({ task: g.id, className: g.className, ...originOf(g, tasks) })), g => g.path);
      return {
        isAvailable: true, tasks: [...tasks.values()].map(({ path: at, title, type, version, problems }) => ({ path: at, title, type, version, problems, uses: (uses.get(at) ?? []).map(({ task, className, isNewer }) => ({ task, className, isNewer })) })),
        keys: db.all("SELECT id, name, created, used FROM keys WHERE user = ? ORDER BY created DESC", user.id),
      };
    },
    /** What git logs in with, for the library and the collections. */
    "GET keys": ({ user }) => libraries.isAvailable ? db.all("SELECT id, name, created, used FROM keys WHERE user = ? ORDER BY created DESC", user.id) : no(503, "git"),
    "GET library/task": async ({ user, query }) => {
      await itemOf(user, query.get("path"));
      const task = await libraries.task(user.id, query.get("path")), { offer: given, missing } = withIds(user, task.offer);
      return { ...task, offer: given, problems: [...task.problems, ...missing.map(n => ({ code: "collection", file: n }))] };
    },
    /** `from`: where the task was, null for a new one; `path`: where it goes, empty for a folder named after the title; `version`: what was changed, null to overwrite. */
    "PUT library/task": async ({ user, body }) => {
      const project = taskBase(body), title = text(body.title, 100, "name"), from = body.from ? (await itemOf(user, body.from)).path : null;
      const to = String(body.path ?? "").trim().replace(/^\/+|\/+$/g, "") || from || (libraries.isAvailable ? await freeFolder(user, project, title) : "");
      const kept = await intoLibrary(user, { from, to, version: from !== null && body.version ? String(body.version) : null, title, text: String(body.text ?? "").slice(0, 100000), project, roles: parse(roles(body.roles, { ...project.files, ...project.assets })), offer: offer(user, body.offer), language: body.language });
      // the tasks of classes go on belonging to it
      if (from !== null && from !== to) db.run("UPDATE tasks SET origin = ? WHERE origin = ? AND class IN (SELECT id FROM classes WHERE teacher = ?)", to, from, user.id);
      return { path: kept.path, version: kept.version };
    },
    "DELETE library/task": async ({ user, query }) => {
      const item = await itemOf(user, query.get("path"));
      await libraries.remove(user.id, user, item.path, `${item.title} (${words(query.get("language"), "im Browser gelöscht", "deleted in the browser")})`);
      return {};
    },
    /** A task of the library for some classes: { path, classes, start, due, published }. */
    "POST library/assign": async ({ user, body }) => {
      const item = await itemOf(user, body.path), [start, due] = times(body), rows = Array.isArray(body.classes) && body.classes.length && body.classes.length <= 50 ? body.classes.map(c => classOf(user, c)) : no(400, "noClass");
      const full = await libraries.task(user.id, item.path), { title, text: about, version, roles: r } = full, packed = await db.pack(fromItem(full));
      return db.all_or_nothing(() => {
        checkSpace(user, packed);
        db.keep(packed);
        return rows.map(row => {
          const task = newId();
          db.run("INSERT INTO tasks (id, class, title, text, start, due, published, base, roles, created, origin, version) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", task, row.id, title, about, start, due, +!!body.published, packed.hash, JSON.stringify(r), Date.now(), item.path, version);
          keepOffer(task, withIds(user, full.offer).offer);
          return { id: task, class: row.id };
        });
      });
    },
    /** What the library has by now, for a task of a class. The times stay, and what students have written. */
    "POST tasks/:id/update": async ({ user, id }) => {
      const task = ownTask(user, id), origin = originOf(task, await tasksOf(user)), item = origin?.version ? await libraries.task(user.id, origin.path) : no(404, "missing"), packed = await db.pack(fromItem(item));
      db.all_or_nothing(() => {
        checkSpace(user, packed);
        db.keep(packed);
        db.run("UPDATE tasks SET title = ?, text = ?, base = ?, roles = ?, origin = ?, version = ? WHERE id = ?", item.title, item.text, packed.hash, JSON.stringify(item.roles), item.path, item.version, id);
        keepOffer(id, withIds(user, item.offer).offer);
      });
      return {};
    },
    /** A task of a class goes into the library, or back to where it came from. `isForced`: also over what has changed there. */
    "POST tasks/:id/library": async ({ user, id, body }) => {
      if (!libraries.isAvailable) no(503, "git");
      const task = ownTask(user, id), origin = originOf(task, await tasksOf(user)), project = await db.content(task.base), from = origin?.version ? origin.path : null;
      const kept = await intoLibrary(user, { from, to: from ?? await freeFolder(user, project, task.title), version: from !== null && !body.isForced ? task.version : null, title: task.title, text: task.text, project, roles: parse(task.roles), offer: offerOf(task), language: body.language });
      db.run("UPDATE tasks SET origin = ?, version = ? WHERE id = ?", kept.path, kept.version, id);
      return { path: kept.path };
    },
    /** What git asks for as a password. It is shown once. */
    "POST keys": ({ user, body }) => {
      if (db.get("SELECT count(*) AS n FROM keys WHERE user = ?", user.id).n >= 50) no(400, "invalid");
      const key = `cb-${newId()}${newId()}`, row = { id: newId(), name: name(body.name) };
      db.run("INSERT INTO keys VALUES (?, ?, ?, ?, ?, NULL)", row.id, user.id, row.name, hashOf(key), Date.now());
      return { ...row, key };
    },
    "DELETE keys/:id": ({ user, id }) => db.run("DELETE FROM keys WHERE id = ? AND user = ?", id, user.id) ? {} : no(404, "missing"),

    "POST classes/:id/tasks": ctx => saveTask(ctx, null),
    "PUT tasks/:id": ctx => saveTask(ctx, ownTask(ctx.user, ctx.id)),
    "DELETE tasks/:id": async ({ user, id }) => {
      const free = await freeWorks([ownTask(user, id)]);
      db.all_or_nothing(() => {
        free();
        db.run("DELETE FROM tasks WHERE id = ?", id);
      });
      return {};
    },
    // ---- a task while the class works on it
    "GET tasks/:id/live": ({ user, id }) => {
      const task = ownTask(user, id);
      return {
        id, title: task.title, class: task.class, className: task.className, due: task.due, now: Date.now(),
        students: db.all(`SELECT users.id, users.name, projects.received, projects.progress, projects.id AS project FROM members JOIN users ON users.id = members.user LEFT JOIN projects ON projects.user = users.id AND projects.task = ?1
          WHERE members.class = ?2 AND users.role = 'student' ORDER BY users.folded`, id, task.class).map(({ project, progress, received, ...s }) => {
          const last = db.get("SELECT id, time, state, results, checked FROM submissions WHERE task = ? AND user = ? ORDER BY time DESC, rowid DESC", id, s.id);
          return { ...s, work: project ? { received, progress: parse(progress) } : null, submission: last ? { id: last.id, time: last.time, state: last.state, results: counts(last.checked ?? last.results) } : null };
        }),
      };
    },
    /** What a student has written so far. With `rev`, only if there is something newer. */
    "GET tasks/:id/works/:other": async ({ user, id, other, query }) => {
      const task = ownTask(user, id), work = db.get("SELECT projects.*, users.name AS student FROM projects JOIN users ON users.id = projects.user JOIN members ON members.user = users.id AND members.class = ? WHERE projects.task = ? AND projects.user = ?", task.class, id, other) ?? no(404, "missing");
      const about = { rev: work.rev, received: work.received, progress: parse(work.progress), now: Date.now() };
      if (query.get("rev") === String(work.rev)) return about;
      return { ...about, task: id, class: task.class, title: task.title, user: work.user, student: work.student, ...await db.content(task.base), roles: parse(task.roles), changes: await db.content(work.changes) };
    },
    "GET submissions/:id": async ({ user, id: wanted }) => {
      const s = db.get("SELECT s.*, users.name AS student, tasks.title, tasks.due, tasks.class FROM submissions AS s JOIN users ON users.id = s.user JOIN tasks ON tasks.id = s.task JOIN classes ON classes.id = tasks.class WHERE s.id = ? AND classes.teacher = ?", id(wanted), user.id) ?? no(404, "missing");
      return { id: s.id, task: s.task, class: s.class, title: s.title, user: s.user, student: s.student, time: s.time, late: !!s.due && s.time > s.due, state: s.state, results: parse(s.results), checked: parse(s.checked), feedback: feedbackOf(s), ...await db.content(s.base), roles: parse(s.roles), changes: await db.content(s.changes),
        all: db.all("SELECT id, time, state FROM submissions WHERE task = ? AND user = ? ORDER BY time DESC, rowid DESC", s.task, s.user),
        // what was said about the version before this one
        before: feedbackOf(db.get("SELECT o.* FROM submissions AS o JOIN submissions AS n ON n.id = ? WHERE o.task = n.task AND o.user = n.user AND o.rowid < n.rowid AND o.feedback IS NOT NULL ORDER BY o.rowid DESC", s.id) ?? {})?.comments ?? [] };
    },
    "PATCH submissions/:id": ({ user, id: wanted, body }) => {
      const s = db.get("SELECT s.* FROM submissions AS s JOIN tasks ON tasks.id = s.task JOIN classes ON classes.id = tasks.class WHERE s.id = ? AND classes.teacher = ?", id(wanted), user.id) ?? no(404, "missing");
      if (body.state !== undefined && !["new", "returned", "accepted"].includes(body.state)) no(400, "invalid");
      const said = body.feedback === undefined ? s.feedback : feedback(body.feedback), marks = parse(s.marks);
      if (marks && said !== s.feedback) {
        // what is said differently now is not done
        const before = new Map(feedbackOf(s)?.comments.map(c => [c.id, c.text]));
        for (const c of parse(said)?.comments ?? []) if (before.get(c.id) !== c.text) delete marks[c.id]?.isDone;
        db.run("UPDATE submissions SET marks = ? WHERE id = ?", JSON.stringify(marks), s.id);
      }
      db.run("UPDATE submissions SET state = ?, feedback = ?, checked = ?, answered = ? WHERE id = ?", body.state ?? s.state, said, body.checked === undefined ? s.checked : results(body.checked), body.state ? Date.now() : s.answered, s.id);
      return {};
    },
  };
  async function saveTask({ user, id, body }, old) {
    const row = old ? null : classOf(user, id), project = taskBase(body), packed = await db.pack(project), [start, due] = times(body), given = offer(user, body.offer);
    // made from the library: later versions of it are told
    const origin = !old && typeof body.origin?.path === "string" && /^[0-9a-f]{40,64}$/.test(body.origin.version) ? [body.origin.path.slice(0, 1000), body.origin.version] : [null, null];
    const values = [text(body.title, 100, "name"), String(body.text ?? "").slice(0, 100000), start, due, +!!body.published, packed.hash, roles(body.roles, { ...project.files, ...project.assets })];
    return db.all_or_nothing(() => {
      checkSpace(user, packed);
      db.keep(packed);
      if (old) {
        db.run("UPDATE tasks SET title = ?, text = ?, start = ?, due = ?, published = ?, base = ?, roles = ? WHERE id = ?", ...values, old.id);
        keepOffer(old.id, given);
        return { id: old.id };
      }
      const task = newId();
      db.run("INSERT INTO tasks (title, text, start, due, published, base, roles, id, class, created, origin, version) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", ...values, task, row.id, Date.now(), ...origin);
      keepOffer(task, given);
      return { id: task };
    });
  }

  const teacherOf = wanted => db.get("SELECT * FROM users WHERE id = ? AND role <> 'student'", id(wanted)) ?? no(404, "missing");
  const admins = {
    "GET admin": () => ({
      name: db.setting("name", ""), months: db.setting("months", 0),
      teachers: db.all("SELECT id, name, role, seen, fresh, (SELECT count(*) FROM classes WHERE teacher = users.id) AS classes FROM users WHERE role <> 'student' ORDER BY folded").map(t => ({ ...t, fresh: !!t.fresh })),
      students: db.get("SELECT count(*) AS n FROM users WHERE role = 'student'").n, size: fs.statSync(path.join(db.folder, "codebude.sqlite")).size,
    }),
    "PATCH admin": ({ body }) => {
      if (body.name !== undefined) db.set("name", String(body.name).trim().slice(0, 80));
      if (body.months !== undefined) db.set("months", [0, 6, 12, 24, 36].includes(body.months) ? body.months : no(400, "invalid"));
      return {};
    },
    "POST admin/teachers": async ({ body }) => {
      const n = name(body.name), first = newCode(10), hash = await hashPassword(first);
      if (!isFree(n)) no(409, "taken");
      addUser(n, "teacher", hash, true);
      return { name: n, password: first };
    },
    "POST admin/teachers/:id/password": async ({ id }) => {
      const person = teacherOf(id), first = newCode(10), hash = await hashPassword(first);
      db.all_or_nothing(() => {
        db.run("UPDATE users SET password = ?, fresh = 1 WHERE id = ?", hash, person.id);
        db.run("DELETE FROM sessions WHERE user = ?", person.id);
        db.run("DELETE FROM keys WHERE user = ?", person.id);
      });
      return { name: person.name, password: first };
    },
    "DELETE admin/teachers/:id": async ({ user, id }) => {
      const person = teacherOf(id);
      if (person.id === user.id) no(400, "yourself");
      if (db.get("SELECT 1 FROM classes WHERE teacher = ?", person.id)) no(409, "classes");
      await db.collections.leave(person.id);
      db.run("DELETE FROM users WHERE id = ?", person.id);
      libraries.forget(person.id);
      db.assets.forget(person.id);
      return {};
    },
    "GET admin/backup": async () => {
      const file = path.join(db.folder, `download-${newId()}.sqlite`);
      await db.backup(file);
      return { file, name: `codebude-${new Date().toISOString().slice(0, 10)}.sqlite` };
    },
  };

  const routes = [[anyone, []], [users, ["student", "teacher", "admin"]], [teachers, ["teacher", "admin"]], [admins, ["admin"]]].flatMap(([list, allowed]) => Object.entries(list).map(([key, job]) => {
    const [method, address] = key.split(" "), names = [...address.matchAll(/:(\w+)/g)].map(m => m[1]);
    return { method, pattern: new RegExp(`^${address.replace(/:\w+/g, "([^/]+)")}$`), names, job, allowed };
  }));

  /** Answers `{ answer, cookie }`, `{ file, name }` or `{ bytes, type, tag }`. */
  return Object.assign(async function api({ method, address, query, body, token, from }) {
    const user = token ? db.get("SELECT users.* FROM sessions JOIN users ON users.id = sessions.user WHERE sessions.hash = ? AND sessions.ends > ?", hashOf(token), Date.now()) ?? null : null;
    for (const { method: m, pattern, names, job, allowed } of routes) {
      const found = m === method && pattern.exec(address);
      if (!found) continue;
      if (allowed.length) {
        if (!user) no(401, "session");
        if (!allowed.includes(user.role)) no(404, "missing");
        // the first password was on paper: nothing works before there is a new one
        if (user.fresh && user.role !== "student" && address !== "password") no(403, "fresh");
        if (Date.now() - user.seen > HOUR) db.run("UPDATE users SET seen = ? WHERE id = ?", Date.now(), user.id);
      }
      const answer = await Promise.resolve().then(() => job({ user, token, query, body: body ?? {}, address: from, ...Object.fromEntries(names.map((n, i) => [n, found[i + 1]])) })).catch(e => { throw e instanceof Unreachable ? new Refused(400, e.code) : e; });
      return answer?.cookie || answer?.file || answer?.bytes ? answer : { answer };
    }
    return no(404, "missing");
  }, {
    /** Bytes that somebody can still add. */
    spaceLeft: user => SPACE - db.spaceOf(user.id),
    /** Whose key for git this is. */
    userOfKey(key) {
      const row = /^cb-[\w-]{32}$/.test(key) && db.get("SELECT keys.id AS key, keys.used, users.* FROM keys JOIN users ON users.id = keys.user WHERE keys.hash = ? AND users.role <> 'student' AND users.fresh = 0", hashOf(key));
      if (!row) return null;
      if (Date.now() - (row.used ?? 0) > HOUR / 12) {
        db.run("UPDATE keys SET used = ? WHERE id = ?", Date.now(), row.key);
        db.run("UPDATE users SET seen = ? WHERE id = ?", Date.now(), row.id);
      }
      return row;
    },
  });
}
