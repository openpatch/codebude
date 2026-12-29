// The collections of a teacher as a git repository: a folder for each one, and in it costumes/Animals/Dog.svg and so on, see assets.js.
// The database is what counts. Before git reads anything, what has been changed in the browser becomes a commit; after a push, what is different in it is done in the database as well.
import { randomBytes } from "node:crypto";
import { hasClash, isAssetPath, isCollectionName } from "./assets.js";
import { BRANCH, MB, Repositories, blobName, blobs, git, newest, quote } from "./repository.js";

/** The commit that the database has. If the server is stopped after a push, before the database has it, the rest is done the next time. */
const APPLIED = "refs/codebude/applied";
const README = `# Assets

Each folder is a collection, with these folders in it. In between, you can use folders as topics.

    Sea animals/
      costumes/Fish/cod.svg       pictures: svg, png, jpg, gif, bmp
      backdrops/beach.png
      sounds/splash.wav           wav, mp3
      sprites/Crab/crab-1.svg     a folder for each sprite, with its pictures and sounds
      sprites/Crab/code.scratch   and its blocks, if it has some
      files/tides.csv             everything else

What you push is in Codebude at once.
`;

/** What a commit has: Map(path → { name of the blob, size, at: the path as git has it, collection, inside, why: null if it is an asset }). */
export async function readAssets(folder, commit) {
  const found = new Map();
  if (!commit) return found;
  for (const line of (await git(folder, ["ls-tree", "-r", "-z", "-l", commit])).toString().split("\0")) {
    const [, name, size, at] = /^100\d+ blob ([0-9a-f]+) +(\d+)\t([^]*)$/.exec(line) ?? []; // neither links nor other repositories
    if (!at) continue;
    const path = at.normalize("NFC"), cut = path.indexOf("/"), collection = path.slice(0, Math.max(0, cut)), inside = path.slice(cut + 1);
    if (cut > 0) found.set(path, { name, size: Number(size), at, collection, inside, why: !isAssetPath(inside) ? "unfit" : isCollectionName(collection) ? null : "folder" });
  }
  return found;
}
const onlyAssets = found => new Map([...found].filter(([, f]) => !f.why));

export class AssetRepositories extends Repositories {
  #data;
  hook = ["pre-receive", "assets-hook.js"];
  largestPush = 300 * MB;
  largest = 1000 * MB;
  constructor(root, data) {
    super(root);
    this.#data = data;
  }

  async serve(request, response, user, rest, query, headers, { space, language }) {
    const isAsking = rest === "info/refs";
    if (isAsking) await this.write(user, () => this.#update(user, language));
    if (isAsking || rest !== "git-receive-pack") return super.serve(request, response, user, rest, query, headers);
    await this.write(user, async () => {
      // if something has been changed since git asked, it refuses the push by itself
      await this.#update(user, language);
      const data = this.#data, names = where => data.all(`SELECT name FROM collections WHERE ${where}`, user).map(c => c.name);
      const about = { space, own: names("teacher = ?"), taken: names("everybody = 1 AND teacher IS NOT ?") };
      await super.serve(request, response, user, rest, query, headers, { CODEBUDE_ASSETS: JSON.stringify(about) }, () => this.#apply(user));
    });
  }

  async #applied(folder) { return (await git(folder, ["for-each-ref", "--format=%(objectname)", APPLIED])).toString().trim() || null; }
  /** Does in the database what has been pushed. If this is not possible, the push has not happened. */
  async #apply(user) {
    const folder = await this.open(user), from = await this.#applied(folder), to = await newest(folder);
    if (from === to || !to) return;
    try { await this.#take(user, folder, onlyAssets(await readAssets(folder, from)), onlyAssets(await readAssets(folder, to))); } catch (e) {
      await git(folder, from ? ["update-ref", BRANCH, from] : ["update-ref", "-d", BRANCH]);
      throw e;
    }
    await git(folder, ["update-ref", APPLIED, to]);
  }
  /** Only what is different between the two: what somebody changes in the browser meanwhile stays. */
  async #take(user, folder, before, after) {
    const data = this.#data, byCollection = found => Map.groupBy(found.values(), f => f.collection), old = byCollection(before), now = byCollection(after), renamed = new Map();
    // a folder with a new name is still the same collection, also for the tasks that offer it
    for (const [name, files] of old) {
      if (now.has(name)) continue;
      const contents = new Set(files.map(f => f.name)), shared = n => now.get(n).filter(f => contents.has(f.name)).length;
      const [best] = [...now.keys()].filter(n => !old.has(n) && !renamed.has(n)).sort((a, b) => shared(b) - shared(a));
      if (best && shared(best) * 2 >= files.length) renamed.set(best, name);
    }
    const had = new Map([...before.values()].map(f => [`${[...renamed].find(([, name]) => name === f.collection)?.[0] ?? f.collection}/${f.inside}`, f]));
    const gone = [...had.keys()].filter(p => !after.has(p)), wanted = [...after].filter(([p, f]) => had.get(p)?.name !== f.name).map(([, f]) => f), hashes = new Map();
    for (let i = 0; i < wanted.length;) {
      const some = [];
      for (let size = 0; i < wanted.length && (!some.length || size + wanted[i].size <= 32 * MB); i++) {
        some.push(wanted[i]);
        size += wanted[i].size;
      }
      const packed = await Promise.all([...await blobs(folder, some.map(f => f.name))].map(async ([name, bytes]) => [name, await data.packFile(bytes)]));
      data.all_or_nothing(() => { for (const [name, p] of packed) hashes.set(name, data.keepFile(p)); });
    }
    data.all_or_nothing(() => {
      const own = name => data.get("SELECT * FROM collections WHERE teacher = ? AND name = ?", user, name);
      for (const [to, from] of renamed) if (own(from) && !own(to)) data.run("UPDATE collections SET name = ? WHERE id = ?", to, own(from).id);
      const split = p => [p.slice(0, p.indexOf("/")), p.slice(p.indexOf("/") + 1)], touched = new Set();
      for (const [name, inside] of gone.map(split)) {
        const c = own(name);
        if (c) data.run("DELETE FROM assets WHERE collection = ? AND path = ?", c.id, inside);
        if (c) touched.add(c.id);
      }
      for (const f of wanted) {
        if (!own(f.collection)) data.run("INSERT INTO collections (id, name, teacher, created) VALUES (?, ?, ?, ?)", randomBytes(12).toString("base64url"), f.collection, user, Date.now());
        const { id } = own(f.collection);
        data.run("INSERT INTO assets (collection, path, hash, size, blob) VALUES (?, ?, ?, ?, ?) ON CONFLICT DO UPDATE SET hash = excluded.hash, size = excluded.size, blob = excluded.blob", id, f.inside, hashes.get(f.name), f.size, f.name);
        touched.add(id);
      }
      for (const id of touched) {
        if (hasClash(data.all("SELECT path FROM assets WHERE collection = ?", id).map(a => a.path))) throw new Error("A file and a folder have the same name");
        // git has no empty folders; a collection that somebody still offers stays, without files
        data.run("DELETE FROM collections WHERE id = ?1 AND everybody = 0 AND NOT EXISTS (SELECT 1 FROM assets WHERE collection = ?1) AND NOT EXISTS (SELECT 1 FROM offered WHERE collection = ?1)", id);
      }
    });
  }

  /** What has been changed in the browser becomes a commit. */
  async #update(user, language) {
    await this.#apply(user);
    const data = this.#data, folder = await this.open(user), commit = await newest(folder), there = onlyAssets(await readAssets(folder, commit)), wanted = new Map();
    for (const a of data.all("SELECT assets.*, collections.name FROM assets JOIN collections ON collections.id = assets.collection WHERE collections.teacher = ? ORDER BY collections.name, path", user)) {
      if (!isCollectionName(a.name)) continue;
      if (!a.blob) {
        a.blob = blobName(await data.file(a.hash));
        data.run("UPDATE assets SET blob = ? WHERE collection = ? AND path = ? AND hash = ?", a.blob, a.collection, a.path, a.hash);
      }
      wanted.set(`${a.name}/${a.path}`, a);
    }
    const gone = [...there].filter(([p]) => !wanted.has(p)), fresh = [...wanted].filter(([p, a]) => there.get(p)?.name !== a.blob);
    if (commit && !gone.length && !fresh.length) return;
    const lines = async function* () {
      if (!commit) yield `M 100644 inline README.md\ndata ${Buffer.byteLength(README)}\n${README}\n`;
      for (const [, f] of gone) yield `D ${quote(f.at)}\n`;
      for (const [p, a] of fresh) {
        const bytes = await data.file(a.hash);
        if (there.has(p)) yield `D ${quote(there.get(p).at)}\n`;
        yield `M 100644 inline ${quote(p)}\ndata ${bytes.length}\n`;
        yield bytes;
        yield "\n";
      }
    };
    const names = [...new Set([...gone.map(([, f]) => f.collection), ...fresh.map(([, a]) => a.name)])];
    await this.commit(user, commit, data.get("SELECT id, name FROM users WHERE id = ?", user), `${names.slice(0, 5).join(", ") || "Assets"}${names.length > 5 ? ", …" : ""} (${language === "de" ? "im Browser geändert" : "changed in the browser"})`, lines());
    await git(folder, ["update-ref", APPLIED, await newest(folder)]);
  }
}
