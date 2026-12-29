// Writes library.json for a folder with pictures, sounds and other files, for websites that cannot say what is in a folder. What somebody has changed in the list stays.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { ASSET_KINDS, arrangeAssets } from "../../ide/src/asset-library.js";

const help = name => `${name} [--check | --staged] [--fresh] [folder …]

Writes the list library.json into each folder (without one: into this folder). New files are added, files that are gone are taken out; what has been changed by hand stays.
A folder can have any files and folders. For projects with sprites and blocks: costumes, backdrops, sounds, sprites and files.

  --check   writes nothing, and fails if a list is not up to date
  --staged  takes the files that git is about to commit, and adds the list to the commit
  --fresh   makes the list anew, without what has been changed by hand`;

const urlOf = f => f.split("/").map(encodeURIComponent).join("/"), plain = url => {
  try { return decodeURIComponent(url).replace(/^\.\//, "").normalize("NFC"); } catch { return url; }
};
/** Not in this folder, so nobody knows here whether it is still there. */
const isAway = url => /^([a-z][\w+.-]*:|\/|\.\.\/)/i.test(url);
const listed = value => Array.isArray(value) ? { tags: [], library: value } : { ...value, tags: value?.tags ?? [], library: value?.library ?? [] };
const git = (folder, ...args) => execFileSync("git", ["-C", folder, ...args], { encoding: "utf8", maxBuffer: 2 ** 28 });

const filesIn = folder => fs.readdirSync(folder, { recursive: true, withFileTypes: true }).filter(f => f.isFile()).map(f => path.relative(folder, path.join(f.parentPath, f.name)).replaceAll("\\", "/"));
const typeIn = folder => {
  try {
    const { type } = JSON.parse(fs.readFileSync(path.join(folder, "collection.json"), "utf8"));
    return ["general", "blocks"].includes(type) ? type : undefined;
  } catch { }
};
/** What library.json says for these files. If there are collections in the folder, each is arranged as its type says, and is a folder and a category. */
function arrange(folder, files) {
  const entry = below => f => ({ url: urlOf(below + f) }), collections = [...new Set(files.filter(f => /^[^/]+\/collection\.json$/.test(f)).map(f => f.split("/")[0]))];
  const parts = [[null, arrangeAssets(files.filter(f => !collections.includes(f.split("/")[0])), entry(""), typeIn(folder))], ...collections.map(c => [c, arrangeAssets(files.filter(f => f.startsWith(c + "/")).map(f => f.slice(c.length + 1)), entry(c + "/"), typeIn(path.join(folder, c)))])];
  // the name of a file is in its address
  const all = Object.fromEntries(ASSET_KINDS.map(kind => {
    const tags = new Map(), library = [];
    for (const [name, found] of parts) if (found?.[kind].library.length) {
      const c = name?.normalize("NFC");
      for (const t of [...c ? [{ key: c, label: c }] : [], ...found[kind].tags]) if (!tags.has(t.key)) tags.set(t.key, t);
      library.push(...found[kind].library.map(e => c ? { ...e, tags: [...new Set([c, ...e.tags ?? []])], folder: [c, e.folder].filter(Boolean).join("/") } : e));
    }
    return [kind, { tags: [...tags.values()], library }];
  }));
  // whoever copies the library to another place wants to know what its folders are for
  const type = typeIn(folder);
  if (type) all.type = type;
  if (collections.length) all.collections = collections.map(c => ({ name: c.normalize("NFC"), type: typeIn(path.join(folder, c)) ?? (all.sprites.library.some(e => e.tags?.includes(c)) ? "blocks" : "general") }));
  return JSON.parse(JSON.stringify(all, (key, value) => key === "file" ? undefined : value));
}

/** The list that is there, with what is missing and without what is gone. → { list, added, removed }: names of files */
export function update(old, fresh, files) {
  const there = new Set(files.map(f => f.normalize("NFC"))), isThere = e => typeof e?.url === "string" && (isAway(e.url) || there.has(plain(e.url))), added = [], removed = [];
  const merge = (mine, theirs) => {
    const known = new Set(mine.map(e => plain(e.url ?? "")));
    return [...mine.filter(isThere), ...theirs.filter(e => !known.has(plain(e.url)))];
  };
  // somebody may have put a file into another kind
  const known = new Set(ASSET_KINDS.filter(k => k !== "sprites").flatMap(k => listed(old?.[k]).library.map(e => plain(e?.url ?? ""))));
  // what has a place in the list keeps it, so that git only shows what is new
  const list = { ...old };
  for (const k of ["type", "collections"]) if (fresh[k]) list[k] = fresh[k]; else delete list[k];
  for (const kind of ASSET_KINDS) {
    const mine = listed(old?.[kind]), theirs = fresh[kind];
    let library;
    if (kind !== "sprites") {
      const more = theirs.library.filter(e => !known.has(plain(e.url)));
      added.push(...more.map(e => plain(e.url)));
      removed.push(...mine.library.filter(e => !isThere(e)).map(e => plain(e?.url ?? "?")));
      library = [...mine.library.filter(isThere), ...more];
    } else {
      const urls = s => [...s?.costumes ?? [], ...s?.sounds ?? []].map(e => plain(e?.url ?? "")), rest = new Set(theirs.library);
      library = mine.library.flatMap(s => {
        const own = urls(s), now = [...rest].find(t => urls(t).some(u => own.includes(u)));
        rest.delete(now);
        const costumes = merge(s?.costumes ?? [], now?.costumes ?? []), sounds = merge(s?.sounds ?? [], now?.sounds ?? []), { code, ...others } = s ?? {}, codeUrl = typeof code === "string" ? { url: code } : code;
        added.push(...urls({ costumes, sounds }).filter(u => !own.includes(u)));
        removed.push(...own.filter(u => !urls({ costumes, sounds }).includes(u)));
        const blocks = codeUrl && isThere(codeUrl) ? code : now?.code;
        const next = { ...s, costumes, sounds, ...blocks ? { code: blocks } : {} };
        if (!blocks) delete next.code;
        return costumes.length ? [next] : [];
      });
      library.push(...rest);
      added.push(...[...rest].flatMap(urls));
    }
    const used = new Set(library.flatMap(e => e.tags ?? [])), tags = [...mine.tags, ...theirs.tags.filter(t => !mine.tags.some(m => m.key === t.key))].filter(t => used.has(t.key));
    list[kind] = { ...mine, tags, library };
  }
  return { list, added, removed };
}

/** `args`: what stands behind the name of the command. → the exit code */
export function assets(args, name) {
  let values, positionals;
  try { ({ values, positionals } = parseArgs({ args, allowPositionals: true, options: { check: { type: "boolean" }, staged: { type: "boolean" }, fresh: { type: "boolean" }, help: { type: "boolean", short: "h" } } })); } catch (e) {
    console.error(`${e.message}\n\n${help(name)}`);
    return 1;
  }
  if (values.help) {
    console.log(help(name));
    return 0;
  }
  let code = 0;
  const fail = text => {
    console.error(text);
    code = 1;
  };
  for (const folder of positionals.length ? positionals : ["."]) {
    const target = path.join(folder, "library.json");
    if (!fs.statSync(folder, { throwIfNoEntry: false })?.isDirectory()) { fail(`${folder}: there is no such folder`); continue; }
    let files, text = null, old = null;
    try { files = values.staged ? git(folder, "ls-files", "-z").split("\0").filter(Boolean) : filesIn(folder); } catch (e) { fail(`${folder}: git cannot say what is in it. ${String(e.stderr ?? e.message).trim()}`); continue; }
    files = files.filter(f => f !== "library.json" && !f.split("/").some(p => p.startsWith(".") || p === "node_modules"));
    if (fs.existsSync(target)) {
      text = fs.readFileSync(target, "utf8");
      try { old = JSON.parse(text); } catch (e) {
        // it may have been written by hand
        if (!values.fresh) { fail(`${target}: this is no JSON, so it stays as it is (${e.message}). --fresh makes it anew.`); continue; }
      }
    }
    const { list, added, removed } = update(values.fresh ? null : old, arrange(folder, files), files), now = JSON.stringify(list, null, 2) + "\n";
    if (!ASSET_KINDS.some(k => list[k].library.length)) { fail(`${folder}: there is nothing in it`); continue; }
    const counts = ASSET_KINDS.filter(k => list[k].library.length).map(k => `${list[k].library.length} ${k}`).join(", ");
    // only the content counts, not how somebody has written it
    if (old && JSON.stringify(old) === JSON.stringify(list)) console.log(`${target}: up to date, ${counts}`);
    else if (values.check) fail([`${target}: not up to date`, ...added.map(f => `  missing: ${f}`), ...removed.map(f => `  gone: ${f}`)].join("\n"));
    else {
      fs.writeFileSync(target, now);
      console.log([`${target}: ${counts}`, ...old ? [...added.map(f => `  + ${f}`), ...removed.map(f => `  - ${f}`)] : []].join("\n"));
    }
    if (values.staged && !code) git(folder, "add", "--", "library.json");
  }
  return code;
}
