// Copies what is new at the address that a collection comes from. That takes longer than a request may, so it goes in rounds:
// the first request starts one, and each of the others copies some files, until all are done.
// What somebody has changed, moved or removed here stays like this: the table `fetched` knows what was copied.
import { LARGEST_ASSET, MOST_FILES, hasClash, isAssetPath } from "./assets.js";
import { no } from "./api/checks.js";
import { hashOf } from "./data.js";
import { Unreachable, load, readRemote, readRepository } from "./remote.js";

/** So long a round is kept that nobody goes on with, and how many there can be. */
const FORGOTTEN = 10 * 60000, MOST_ROUNDS = 50;
/** For one request: how long it may load, how much, and how many files at a time. */
const LONGEST = 6000, LARGEST = 24 * 2 ** 20, AT_ONCE = 8;
/** So long a request waits for git. */
const PATIENCE = 5000;

const answerOf = ({ files, done, added, changed, removed, failed }) => ({ done, total: files.length, isDone: files.length > 0 && done >= files.length, added, changed, removed, failed: failed.slice(0, 20) });

/** `changing(user, id, job)`: does something with a collection when it is its turn. */
export function createUpdates({ db, changing, checkSpace, github, isLocalFine }) {
  /** Collections that are being copied from another server right now, by their id. */
  const rounds = new Map();
  const endRound = id => {
    rounds.get(id)?.repository.then(r => r?.close());
    rounds.delete(id);
  };
  const sourceOf = c => {
    const { source, part } = db.collections.content(c);
    return source ? { source, part } : no(404, "missing");
  };
  /** What was copied into a collection: path → { path, hash, tag } */
  const fetchedOf = c => new Map(db.all("SELECT path, hash, tag FROM fetched WHERE collection = ?", c.id).map(f => [f.path, f]));
  const forgetOld = () => { for (const [id, r] of rounds) if (Date.now() - r.time > FORGOTTEN) endRound(id); };

  /** Loads the next files of a round: { next, got: [{ path, bytes, tag, hash }], failed: [path] }. `isMine(path)`: it was changed here. */
  async function loadSome(r, repository, known, isMine) {
    const got = [], failed = [], until = Date.now() + LONGEST, names = new Map();
    let next = r.done, size = 0;
    const loadNext = async () => {
      const f = r.files[next++], old = known.get(f.path);
      if (old && isMine(f.path)) return;
      const name = repository?.nameOf(f.url);
      if (name === null || repository?.sizeOf(name) > LARGEST_ASSET) return void failed.push(f.path);
      if (name) {
        if (old?.tag === `git:${name}`) return;
        size += repository.sizeOf(name);
        names.set(f.path, name);
        return;
      }
      try {
        const answer = await load(f.url, { tag: old?.tag, isLocalFine });
        if (!answer) return; // nothing new
        size += answer.bytes.length;
        got.push({ path: f.path, bytes: answer.bytes, tag: answer.tag, hash: hashOf(answer.bytes) });
      } catch (e) {
        if (!(e instanceof Unreachable)) throw e;
        failed.push(f.path);
      }
    };
    await Promise.all(Array.from({ length: AT_ONCE }, async () => { while (next < r.files.length && Date.now() < until && size < LARGEST) await loadNext(); }));
    if (names.size) {
      const contents = await repository.read(names.values());
      for (const [path, name] of names) got.push({ path, bytes: contents.get(name), tag: `git:${name}`, hash: hashOf(contents.get(name)) });
    }
    return { next, got, failed };
  }

  /** Puts files that were loaded into the collection; with the last ones, what is gone at the address goes here, too. */
  function keep(user, c, r, { got, known, here, isMine, isLast }) {
    const { type, files } = db.collections.content(c), sizes = new Map(files.map(f => [f.path, f.size])), add = [], kept = [], remove = [], forget = [];
    for (const g of got) {
      const old = known.get(g.path), mine = here(g.path);
      // somebody has done something with it in the meantime, or has an own file there
      if (!isAssetPath(g.path, type) || mine !== g.hash && mine !== (old?.hash ?? null)) continue;
      if (mine !== g.hash) {
        add.push([g.path, g.bytes]);
        r[old ? "changed" : "added"]++;
      }
      kept.push(g);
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
      for (const g of kept) db.run("INSERT INTO fetched (collection, path, hash, tag) VALUES (?, ?, ?, ?) ON CONFLICT DO UPDATE SET hash = excluded.hash, tag = excluded.tag", c.id, g.path, g.hash, g.tag);
      for (const p of forget) db.run("DELETE FROM fetched WHERE collection = ? AND path = ?", c.id, p);
    });
  }

  return {
    async start(user, c, language) {
      forgetOld();
      const { source, part } = sourceOf(c);
      if (rounds.size >= MOST_ROUNDS) no(429, "busy");
      const time = Date.now(), found = (await readRemote(source, { language, isLocalFine })).collections.find(x => x.part === part) ?? no(404, "remoteList");
      if (found.files.length > MOST_FILES) no(413, "space");
      const known = fetchedOf(c), r = {
        user: user.id, time, files: found.files, done: 0, added: 0, changed: 0, removed: 0, failed: [], isBusy: false,
        repository: readRepository(found.files, (f, name) => known.get(f.path)?.tag === `git:${name}`, github),
      };
      endRound(c.id);
      rounds.set(c.id, r);
      return answerOf(r);
    },
    async goOn(user, c) {
      forgetOld();
      sourceOf(c);
      const r = rounds.get(c.id);
      if (!r || r.user !== user.id || r.isBusy) no(409, "changed");
      r.isBusy = true;
      try {
        const repository = await Promise.race([r.repository, new Promise(done => setTimeout(done, PATIENCE, undefined))]);
        r.time = Date.now();
        if (repository === undefined) return answerOf(r); // git is still loading
        const known = fetchedOf(c), here = p => {
          const file = db.collections.read(c, p);
          return file && hashOf(file.bytes);
        }, isMine = p => (known.get(p)?.hash ?? null) !== here(p);
        const { next, got, failed } = await loadSome(r, repository, known, isMine);
        // one file can be missing; if nothing comes, the other server is gone
        if (failed.length && failed.length === next - r.done && !r.done) no(400, "remote");
        const isLast = next >= r.files.length;
        await changing(user, c.id, now => keep(user, now, r, { got, known, here, isMine, isLast }));
        Object.assign(r, { done: next, time: Date.now() });
        r.failed.push(...failed);
        if (isLast) endRound(c.id);
        return answerOf(r);
      } finally { r.isBusy = false; }
    },
  };
}
