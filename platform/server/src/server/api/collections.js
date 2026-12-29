// The asset library: collections that teachers fill, and the files of the server itself.
import path from "node:path";
import { COLLECTION_TYPES, LARGEST_ASSET, MOST_COLLECTIONS, MOST_FILES, arrange, hasClash, isAssetPath, isCollectionName, typeOfAsset, withMore } from "../assets.js";
import { newId } from "../data.js";
import { createUpdates } from "../collection-updates.js";
import { addressOfList, readRemote } from "../remote.js";
import { id, isMap, isPath, name, no } from "./checks.js";

export function createCollections({ db, checkSpace, taskFor, serverAssets, github, isLocalFine }) {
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
  const updates = createUpdates({ db, changing, checkSpace, github, isLocalFine });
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

  const users = {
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
  };
  const teachers = {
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
    "POST collections/:id/update": ({ user, id, body }) => {
      const c = ownCollection(user, id);
      return body.isStart ? updates.start(user, c, body.language) : updates.goOn(user, c);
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
  };
  return { offer, offerOf, keepOffer, withNames, withIds, routes: { users, teachers } };
}
