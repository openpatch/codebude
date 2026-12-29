// The collections of a teacher with git: the repository has what is in their folder, see collections.js. It is made when git asks for it for the first time.
// Before git reads anything, what has been changed in the folder becomes a commit; after a push, the folder gets what is in it.
import fs from "node:fs";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { isAssetPath, isCollectionName, typeOfCollection } from "./assets.js";
import { MANIFEST } from "./collections.js";
import { BRANCH, MB, Repositories, blobs, git, newest } from "./repository.js";

/** The commit that is in the folder. If the server is stopped after a push, before the folder has it, the rest is done the next time. */
const APPLIED = "refs/codebude/applied";
const README = `# Assets

Each folder is a collection, with any files and folders in it:

    Icons/
      home.svg
      Animals/dog.svg
      menu/menu.js

Only a collection for projects with blocks has folders with a meaning. In between, you can use folders as topics.

    Sea animals/
      costumes/Fish/cod.svg       pictures for sprites: svg, png, jpg, gif, bmp
      backdrops/beach.png         pictures for the stage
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
    const [, mode, name, size, at] = /^(\d+) \w+ ([0-9a-f]+) +(\d+|-)\t([^]*)$/.exec(line) ?? [];
    if (!at) continue;
    const cut = at.indexOf("/"), collection = at.slice(0, Math.max(0, cut)), inside = at.slice(cut + 1);
    found.set(at, { name, size: Number(size) || 0, at, collection, inside, why: !/^100/.test(mode) ? "link" : cut < 0 ? "outside" : inside === MANIFEST ? "manifest" : null });
  }
  // what a collection is for says what fits into it
  const manifests = [...found.values()].filter(f => f.why === "manifest" && f.size < 1e5), texts = await blobs(folder, manifests.map(f => f.name)), said = new Map(manifests.map(f => {
    try { return [f.collection, JSON.parse(texts.get(f.name).toString())?.type]; } catch { return [f.collection, null]; }
  }));
  for (const [collection, files] of Map.groupBy([...found.values()].filter(f => !f.why), f => f.collection)) {
    const type = typeOfCollection(said.get(collection), files.map(f => f.inside));
    for (const f of files) f.why = !isAssetPath(f.inside, type) ? "unfit" : isCollectionName(collection) ? null : "folder";
  }
  return found;
}

export class AssetRepositories extends Repositories {
  #data; #spool;
  hook = ["pre-receive", "assets-hook.js"];
  largestPush = 300 * MB;
  largest = 1000 * MB;
  constructor(root, data) {
    super(root);
    this.#data = data;
    this.#spool = path.join(root, ".pushes");
  }

  async serve(request, response, user, rest, query, headers, { space, language }) {
    const { collections } = this.#data, isAsking = rest === "info/refs";
    if (isAsking) await collections.write(user, () => this.#update(user, language, query.get("service") === "git-receive-pack"));
    if (isAsking || rest !== "git-receive-pack") return super.serve(request, response, user, rest, query, headers);
    // all of it first: nobody has to wait for a slow connection
    const file = path.join(this.#spool, `${user}-${Date.now()}-${Math.random().toString(36).slice(2)}`);
    fs.mkdirSync(this.#spool, { recursive: true, mode: 0o700 });
    try {
      let size = 0;
      const most = this.largestPush + MB;
      await pipeline(request, async function* (parts) {
        for await (const part of parts) {
          if ((size += part.length) > most) throw new Error("The push is too large");
          yield part;
        }
      }, fs.createWriteStream(file, { mode: 0o600 }));
      await collections.write(user, async () => {
        // if something has been changed since git asked, it refuses the push by itself
        await this.#update(user, language, true);
        const names = where => this.#data.all(`SELECT name FROM collections WHERE ${where}`, user).map(c => c.name), about = { space, own: names("teacher = ?"), taken: names("everybody = 1 AND teacher IS NOT ?") };
        const kept = Object.assign(fs.createReadStream(file), { method: request.method, headers: request.headers });
        await super.serve(kept, response, user, rest, query, headers, { CODEBUDE_ASSETS: JSON.stringify(about) }, () => this.#take(user));
      });
    } finally { fs.rmSync(file, { force: true }); }
  }

  /** git with the folder of the teacher. Files are what they are: no links, no other line ends, no filters. */
  async #git(user, ...args) {
    const folder = await this.open(user), attributes = path.join(folder, "info/attributes"), work = this.#data.collections.folder(user);
    if (!fs.existsSync(attributes)) {
      fs.mkdirSync(path.dirname(attributes), { recursive: true });
      fs.writeFileSync(attributes, "* -text -ident -filter -working-tree-encoding\n");
    }
    fs.mkdirSync(work, { recursive: true, mode: 0o700 });
    return (await git(folder, ["-c", "core.symlinks=false", "-c", "core.autocrlf=false", "-c", "core.fileMode=false", `--work-tree=${work}`, ...args])).toString();
  }
  async #applied(folder) { return (await git(folder, ["for-each-ref", "--format=%(objectname)", APPLIED])).toString().trim() || null; }
  /** Puts what has been pushed into the folder. If this is not possible, the push has not happened. */
  async #take(user) {
    const folder = await this.open(user), from = await this.#applied(folder), to = await newest(folder);
    if (from === to || !from) return;
    try { await this.#git(user, "reset", "--hard", "--quiet", to); } catch (e) {
      await git(folder, ["update-ref", BRANCH, from]);
      await this.#git(user, "reset", "--hard", "--quiet", from).catch(() => { });
      throw e;
    }
    await git(folder, ["update-ref", APPLIED, to]);
    this.#data.collections.scan(user);
  }
  /** What has been changed in the folder becomes a commit. */
  async #update(user, language, isPush) {
    await this.#take(user);
    const { collections } = this.#data, folder = await this.open(user), commit = await newest(folder), work = collections.folder(user), readme = path.join(work, "README.md");
    collections.scan(user);
    fs.mkdirSync(work, { recursive: true, mode: 0o700 });
    if (!commit && !fs.existsSync(readme)) fs.writeFileSync(readme, README);
    await this.#git(user, "add", "--all", "--force");
    const tree = (await this.#git(user, "write-tree")).trim();
    if (commit && tree === (await git(folder, ["rev-parse", `${commit}^{tree}`])).toString().trim()) return;
    const changed = (await this.#git(user, ...commit ? ["diff", "--cached", "--no-renames", "--name-status", "-z", commit] : ["ls-files", "-z"])).split("\0").filter(Boolean), names = [];
    for (let i = 0; i < changed.length; i += commit ? 2 : 1) names.push(commit ? { how: changed[i], at: changed[i + 1] } : { how: "A", at: changed[i] });
    // nobody has to pull only because new collections have got their ids: these come with the next change, or with a pull
    if (commit && isPush && names.every(n => n.how === "A" && n.at.split("/").length === 2 && n.at.endsWith("/" + MANIFEST))) return;
    const about = [...new Set(names.filter(n => n.at.includes("/")).map(n => n.at.split("/")[0]))], { id, name } = this.#data.get("SELECT id, name FROM users WHERE id = ?", user);
    const message = `${about.slice(0, 5).join(", ") || "Assets"}${about.length > 5 ? ", …" : ""} (${language === "de" ? "im Browser geändert" : "changed in the browser"})`;
    const made = (await git(folder, ["-c", `user.name=${name.replace(/[<>\n]/g, "") || "?"}`, "-c", `user.email=${id}@codebude.invalid`, "commit-tree", tree, ...commit ? ["-p", commit] : [], "-m", message])).toString().trim();
    await git(folder, ["update-ref", BRANCH, made]);
    await git(folder, ["update-ref", APPLIED, made]);
  }
}
