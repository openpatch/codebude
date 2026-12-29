// Asset libraries on other servers: a teacher names the address of a library.json, and the server copies what is in it.
import dns from "node:dns";
import fs from "node:fs";
import http from "node:http";
import https from "node:https";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { COLLECTION_TYPES, LARGEST_ASSET, isAssetPath } from "./assets.js";
import { blobs, git } from "./repository.js";

const PATIENCE = 20000, LARGEST_LIST = 16 * 2 ** 20;
/** `code`: "remote": it does not answer as it should; "remoteLocal": an address inside the network of the server; "remoteList": it is no library. */
export class Unreachable extends Error {
  constructor(code, detail = "") {
    super(`${code} ${detail}`.trim());
    this.code = code;
  }
}

// What is not in the internet: otherwise somebody could read through this server what is only meant for the computers beside it.
const LOCAL = new net.BlockList();
for (const [address, bits] of /** @type {[string, number][]} */ ([["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["224.0.0.0", 3]])) LOCAL.addSubnet(address, bits, "ipv4");
export const isLocal = address => {
  const kind = net.isIP(address);
  // of IPv6 only what is given to the internet, without the ways that lead to an address of IPv4
  return kind === 4 ? LOCAL.check(address, "ipv4") : kind !== 6 || !/^[23]/.test(address) || !/^[0-9a-f]{4}:/i.test(address) || /^(2002|2001:0{0,4}):/i.test(address);
};
/** The address is checked when it is used: a name can lead somewhere else a moment later. */
/** @type {import("node:net").LookupFunction} */
const lookup = (name, options, done) => dns.lookup(name, { ...options, all: true }, (error, found) => {
  if (!error && (!found.length || found.some(f => isLocal(f.address)))) error = new Unreachable("remoteLocal", name);
  if (error) done(error, "");
  else if (options.all) done(null, found);
  else done(null, found[0].address, found[0].family);
});

/** { bytes, tag, address } or, if it still has the `tag`, null. Nothing about who asks is sent along. */
export async function load(address, { tag = null, most = LARGEST_ASSET, isLocalFine = false } = {}, left = 5) {
  let url;
  try { url = new URL(address); } catch { throw new Unreachable("remote", address); }
  if (!/^https?:$/.test(url.protocol) || url.username || url.password) throw new Unreachable("remote", address);
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (!isLocalFine && net.isIP(host) && isLocal(host)) throw new Unreachable("remoteLocal", host);
  const found = await new Promise((resolve, reject) => {
    const fail = e => reject(e instanceof Unreachable ? e : new Unreachable("remote", `${address}: ${e.message}`));
    const request = (url.protocol === "https:" ? https : http).get(url, { signal: AbortSignal.timeout(PATIENCE), headers: { "user-agent": "Codebude", "accept-encoding": "identity", ...tag ? { "if-none-match": tag } : {} }, ...isLocalFine ? {} : { lookup } }, answer => {
      const { statusCode: status, headers } = answer, stop = result => {
        answer.destroy();
        resolve(result);
      };
      if (status === 304 && tag) return stop(null);
      if ([301, 302, 303, 307, 308].includes(status) && headers.location) return stop({ to: headers.location });
      if (status !== 200) {
        answer.destroy();
        return fail(new Error(String(status)));
      }
      const parts = [];
      let size = 0;
      answer.on("data", part => {
        if ((size += part.length) > most) {
          fail(new Error("too large"));
          answer.destroy();
        } else parts.push(part);
      });
      answer.on("error", fail);
      answer.on("aborted", () => fail(new Error("stopped")));
      answer.on("end", () => resolve({ bytes: Buffer.concat(parts), tag: headers.etag ?? null, address: url.href }));
    });
    request.on("error", fail);
  });
  if (!found?.to) return found;
  if (!left) throw new Unreachable("remote", `${address}: too many redirects`);
  let next;
  try { next = new URL(found.to, url).href; } catch { throw new Unreachable("remote", address); }
  return load(next, { tag, most, isLocalFine }, left - 1);
}

/** Where GitHub has its repositories, and the single files in them. */
export const GITHUB = { git: "https://github.com/", files: "https://raw.githubusercontent.com/" };
/** What somebody types: without https://, a folder, or the page of a repository on GitHub. */
export function addressOfList(text, github = GITHUB) {
  const typed = String(text ?? "").trim(), url = URL.parse(/^[a-z][\w+.-]*:\/\//i.test(typed) ? typed : "https://" + typed);
  if (!typed || !url || !/^https?:$/.test(url.protocol) || url.href.length > 1000) throw new Unreachable("remote", typed);
  const [, owner, name, branch = "HEAD", folder = ""] = url.hostname === "github.com" && /^\/([^/]+)\/([^/]+?)(?:\.git)?(?:\/(?:tree|blob)\/([^/]+)(\/.*?)?)?\/?$/.exec(url.pathname) || [];
  if (owner) url.href = `${github.files}${owner}/${name}/${branch}${folder}`;
  url.hash = "";
  if (!/\.json$/i.test(url.pathname)) url.pathname = url.pathname.replace(/\/*$/, "/library.json");
  return url.href;
}

const KINDS = ["pictures", "costumes", "backdrops", "sounds", "sprites", "files"], listed = value => (Array.isArray(value) ? value : Array.isArray(value?.library) ? value.library : []).filter(e => e && typeof e === "object");
const clean = text => String(text).normalize("NFC").replace(/[\u0000-\u001f\\/:*?"<>|#%]+/g, "-").replace(/^[\s.]+|[\s.]+$/g, "").slice(0, 80);
const plain = url => { try { return decodeURIComponent(url).normalize("NFC"); } catch { return url; } };
/** What there is in a library: [{ part, name, type, files: [{ path, url }], left }]. `part`: the folder of a collection in it, "" for all; `left`: how many files cannot be taken. */
export function collectionsIn(content, address, language = "en") {
  if (!content || typeof content !== "object" || !KINDS.some(k => listed(content[k]).length)) throw new Unreachable("remoteList", address);
  const base = new URL(".", address), nameIn = name => typeof name === "string" ? name : name?.[language] ?? name?.en ?? Object.values(name ?? {})[0] ?? "";
  /** Where it lies in the folder of the library, or null. */
  const inside = url => url.origin === base.origin && url.pathname.startsWith(base.pathname) ? plain(url.pathname.slice(base.pathname.length)) : null;
  const all = KINDS.flatMap(kind => {
    const tags = new Map((Array.isArray(content[kind]?.tags) ? content[kind].tags : []).map(t => [t?.key, nameIn(t?.label)]));
    return listed(content[kind]).flatMap(entry => {
      const folder = (typeof entry.folder === "string" ? entry.folder.split("/") : [tags.get(entry.tags?.[0]) ?? ""]).map(clean).filter(Boolean), called = clean(nameIn(entry.name)) || "_";
      const file = (e, between, name) => {
        const url = typeof e === "string" ? e : e?.url, at = typeof url === "string" ? URL.parse(url, address) : null;
        if (!at || !/^https?:$/.test(at.protocol)) return { kind, url: null };
        const own = clean(plain(at.pathname.split("/").at(-1))), ending = /\.\w+$/.exec(own)?.[0] ?? "";
        return { kind, url: at.href, there: inside(at), other: [kind, ...folder, ...between, name ?? (called.toLowerCase().endsWith(ending.toLowerCase()) ? called : called + ending)].join("/") };
      };
      if (kind !== "sprites") return [file(entry, [])];
      return [...[...listed(entry.costumes), ...listed(entry.sounds)].map(e => {
        const own = clean(plain(String(e.url ?? "").split(/[?#]/)[0].split("/").at(-1)));
        return file(e, [called], own || "_");
      }), ...entry.code ? [file(entry.code, [called], "code.scratch")] : []];
    });
  });
  const made = (part, name, said, some) => {
    const type = COLLECTION_TYPES.includes(said) ? said : some.some(f => ["costumes", "backdrops", "sprites"].includes(f.kind)) ? "blocks" : "general", files = new Map(), urls = new Set(), taken = new Set();
    let left = 0;
    for (const f of some) {
      if (urls.has(f.url)) continue;
      const mine = f.there === null || f.there === undefined ? null : part ? f.there.slice(part.length + 1) : f.there, other = type === "blocks" ? f.other?.replace(/^pictures\//, "costumes/") : f.other?.slice(f.kind.length + 1);
      let path = [mine, other].find(p => p && isAssetPath(p, type));
      if (!f.url || !path) { left++; continue; }
      for (let n = 2, first = path; taken.has(path.toLowerCase()); n++) path = first.replace(/(\.\w+)?$/, ending => ` ${n}${ending}`);
      taken.add(path.toLowerCase());
      urls.add(f.url);
      files.set(path, f.url);
    }
    return { part, name, type, files: [...files].map(([path, url]) => ({ path, url })), left };
  };
  const parts = (Array.isArray(content.collections) ? content.collections : []).filter(c => typeof c?.name === "string" && c.name);
  if (parts.length) return parts.map(c => made(c.name, c.name, c.type, all.filter(f => f.there?.startsWith(c.name.normalize("NFC") + "/")))).filter(c => c.files.length);
  const folder = plain(base.pathname).split("/").filter(Boolean).at(-1);
  return [made("", clean(!folder || folder === "HEAD" ? base.pathname.split("/").filter(Boolean).at(-2) ?? base.hostname : folder), content.type, all)];
}
/** The library at an address: { address, collections }. There can be one for each language: { languages: { de: "de/library.json", … } }; then `address` is the one that fits. */
export async function readRemote(address, { language, isLocalFine }, isChosen = false) {
  const { bytes, address: at } = await load(address, { most: LARGEST_LIST, isLocalFine });
  let content;
  try { content = JSON.parse(bytes.toString().replace(/^\uFEFF/, "")); } catch { throw new Unreachable("remoteList", address); }
  const languages = content?.languages, next = languages && typeof languages === "object" ? languages[language] ?? languages.en ?? Object.values(languages)[0] : null;
  if (typeof next === "string" && !isChosen && URL.canParse(next, at)) return readRemote(new URL(next, at).href, { language, isLocalFine }, true);
  return { address, collections: collectionsIn(content, at, language) };
}

const LARGEST_COPY = 2 ** 30, LONGEST_COPY = 5 * 6e4;
/**
 * Files of a repository on GitHub all at once, with git: thousands of single requests would be refused. `files`: [{ path, url }], `isKnown(file, name)`: what does not have to be loaded, by the name that git gives to the content.
 * → { nameOf(url): null if it is not there, undefined if it is no file of this repository, sizeOf(name), read(names): Map, close() }, or null if it cannot be done like this.
 */
export async function readRepository(files, isKnown, github = GITHUB) {
  const partsOf = url => url.startsWith(github.files) ? /^([\w.-]+)\/([\w.-]+)\/([\w.-]+)\/(.+)$/.exec(url.slice(github.files.length)) : null, first = files.map(f => partsOf(f.url)).find(Boolean);
  if (!first) return null;
  const [, owner, repository, ref] = first, folder = fs.mkdtempSync(path.join(os.tmpdir(), "codebude-assets-")), close = () => fs.rmSync(folder, { recursive: true, force: true }), stop = new AbortController(), signal = AbortSignal.any([stop.signal, AbortSignal.timeout(LONGEST_COPY)]);
  const watch = setInterval(() => {
    let size = 0;
    for (const f of fs.readdirSync(folder, { recursive: true, withFileTypes: true })) if (f.isFile()) size += fs.statSync(path.join(f.parentPath, f.name), { throwIfNoEntry: false })?.size ?? 0;
    if (size > LARGEST_COPY) stop.abort();
  }, 1000);
  try {
    const run = (args, input) => git(folder, args, input, { signal }), load = ["-c", "fetch.negotiationAlgorithm=noop", "fetch", "-q", "--no-tags", "--no-write-fetch-head", "--recurse-submodules=no", "--filter=blob:none"];
    await run(["init", "-q", "--bare"]);
    // first only the names of all files, and then the contents that are needed
    fs.writeFileSync(path.join(folder, "config"), `[core]\n\trepositoryformatversion = 1\n\tbare = true\n[extensions]\n\tpartialClone = origin\n[remote "origin"]\n\turl = ${github.git}${owner}/${repository}.git\n\tpromisor = true\n\tpartialclonefilter = blob:none\n`);
    await run([...load, "--depth=1", "origin", `+${ref}:refs/heads/copy`]);
    const names = new Map((await run(["ls-tree", "-r", "-z", "refs/heads/copy"])).toString().split("\0").map(l => /^100\d+ blob (\w+)\t([^]*)$/.exec(l)).filter(Boolean).map(([, name, p]) => [p.normalize("NFC"), name]));
    const nameOf = url => {
      const [, o, r, b, p] = partsOf(url) ?? [];
      return o !== owner || r !== repository || b !== ref ? undefined : names.get(plain(p.split(/[?#]/)[0])) ?? null;
    };
    const wanted = [...new Set(files.filter(f => nameOf(f.url) && !isKnown(f, nameOf(f.url))).map(f => nameOf(f.url)))], text = wanted.join("\n") + "\n";
    if (wanted.length) await run([...load, "--stdin", "origin"], text);
    const sizes = new Map(wanted.length ? (await run(["cat-file", "--batch-check=%(objectname) %(objectsize)"], text)).toString().trim().split("\n").map(l => l.split(" ")).map(([n, size]) => [n, Number(size)]) : []);
    setTimeout(close, 18e5).unref(); // if nobody asks any more
    return { nameOf, sizeOf: name => sizes.get(name), read: some => blobs(folder, some), close };
  } catch {
    close();
    return null;
  } finally { clearInterval(watch); }
}
