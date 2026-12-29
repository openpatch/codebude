// Collections of pictures, sounds and other files, which are copied into projects.
import { createElement } from "react";
import { join, nameFor, openSources, portions, safe } from "./lib/collections.js";
import { encodeProject } from "./lib/server-store.js";
import { Collection, Collections } from "./pages/collections";
import { addressOf } from "./routes";

export class SchoolCollections {
  /** @type {import("./school-desk.js").Desk} */ #desk;
  /** `desk`: what school.js lends. */
  constructor(desk) { this.#desk = desk; }

  async draw() {
    return [createElement(Collections, { T: this.#desk.T, collections: await this.#desk.call("GET", "collections"), create: () => this.#create(), remote: () => this.#newFromAddress(), git: () => this.#desk.attempt(async () => {
      await this.#desk.showGit(await this.#desk.call("GET", "keys"), { repository: "assets", words: this.#desk.T.gitAssets });
      this.#desk.draw(true);
    }), open: files => this.#openSources(files), send: async (places, isReplacing, progress) => {
      const into = [...Map.groupBy(places, p => p.collection)];
      let sent = 0, last;
      const isDone = await this.#desk.attempt(async () => {
        const known = new Map((await this.#desk.call("GET", "collections")).filter(c => c.canFill).map(c => [c.name, c.id]));
        for (const [name, some] of into) {
          last = known.get(name) ?? (await this.#desk.call("POST", "collections", { name, type: some[0].type })).id;
          known.set(name, last);
          await this.#import(last, some, isReplacing, n => progress(sent + n));
          sent += some.length;
          this.#desk.app.toast(this.#desk.T.added(sent));
        }
        return true;
      });
      if (isDone && into.length === 1) this.#desk.app.go(addressOf("collections", last));
      else this.#desk.draw(true); // some collections can be there even if not everything went well
      return !!isDone;
    } })];
  }
  #typeField(value) { return { id: "type", label: this.#desk.T.collectionType, value, options: Object.entries(this.#desk.T.collectionTypes).map(([value, text]) => ({ value, text })) }; }
  /** Copies what is new from the address that a collection comes from; `name` is said while it lasts. Resolves to what has been done. */
  async #refresh(id, name) {
    const at = `collections/${id}/update`, T = this.#desk.T;
    let r = await this.#desk.call("POST", at, { isStart: true, language: this.#desk.app.language });
    while (!r.isDone) {
      this.#desk.app.toast(T.copying(name, r.done, r.total));
      r = await this.#desk.call("POST", at, {});
    }
    return r;
  }
  /** Collections from another server. */
  async #newFromAddress() {
    const T = this.#desk.T, title = T.fromAddress.replace(" …", ""), v = await this.#desk.ask({ title, text: T.fromAddressText, fields: [{ id: "address", label: T.address, type: "url", placeholder: "https://…/library.json", maxLength: 1000 }], ok: T.goOn });
    if (!v?.address.trim()) return;
    await this.#desk.attempt(async () => {
      this.#desk.app.toast(T.opening);
      const { address, collections } = await this.#desk.call("POST", "remote", { address: v.address, language: this.#desk.app.language }), mine = await this.#desk.call("GET", "collections"), taken = new Set(mine.map(c => c.name.toLowerCase()));
      const isThere = c => mine.find(m => m.canFill && m.source === address && m.part === c.part), nameOf = c => {
        const name = nameFor(c.name) || T.assets;
        for (let n = 1; ; n++) if (!taken.has((n > 1 ? `${name.slice(0, 56)} ${n}` : name).toLowerCase())) return n > 1 ? `${name.slice(0, 56)} ${n}` : name;
      };
      const [only] = collections, isOne = collections.length === 1, said = await this.#desk.ask({ title, text: T.foundThere(collections.length), ok: T.copyAssets, fields: isOne && !isThere(only) ? [{ id: "name", label: T.name, value: nameOf(only), maxLength: 60 }]
        : collections.map((c, n) => ({ id: String(n), label: `${c.name} (${T.fileCount(c.count)}${isThere(c) ? ", " + T.isThereAlready : ""})`, type: "checkbox", value: !isThere(c) })) });
      if (!said) return;
      const chosen = collections.filter((_, n) => isOne && "name" in said || said[n]), sum = { added: 0, changed: 0, removed: 0, failed: [] };
      let last;
      try {
        for (const c of chosen) {
          const name = said.name ?? nameOf(c);
          last = isThere(c)?.id ?? (await this.#desk.call("POST", "collections", { name, type: c.type, source: address, part: c.part })).id;
          taken.add(name.toLowerCase());
          const r = await this.#refresh(last, c.name);
          for (const k of ["added", "changed", "removed", "failed"]) sum[k] = sum[k] instanceof Array ? [...sum[k], ...r[k]] : sum[k] + r[k];
        }
        if (chosen.length) this.#desk.app.toast(T.refreshed(sum));
      } finally {
        if (chosen.length === 1 && last) await this.#desk.app.go(addressOf("collections", last));
        else await this.#desk.draw(true);
      }
    });
  }
  async #create() {
    const T = this.#desk.T, v = await this.#desk.ask({ title: T.newCollection.replace(" …", ""), text: T.newCollectionText, fields: [{ id: "name", label: T.name, maxLength: 60 }, this.#typeField("general")], ok: T.create });
    if (v) await this.#desk.attempt(async () => this.#desk.app.go(addressOf("collections", (await this.#desk.call("POST", "collections", v)).id)));
  }
  async drawOne(id) {
    const T = this.#desk.T, c = await this.#desk.call("GET", `collections/${id}`), at = `collections/${id}`, update = job => this.#desk.attempt(async () => {
      if (await job() !== false) this.#desk.draw(true);
    });
    /** Says whether it has been done. */
    const both = async job => await this.#desk.attempt(async () => await job() !== false && (await this.#desk.draw(true), true)) ?? false;
    // in a general one, the folders are only folders
    const isFree = c.type !== "blocks", kindOf = path => isFree ? "" : path.split("/")[0];
    this.#desk.shownName = c.name;
    return [createElement(Collection, {
      T, collection: c, isAdmin: this.#desk.user.role === "admin",
      rename: () => update(async () => {
        const v = await this.#desk.ask({ title: T.renameCollection.replace(" …", ""), fields: [{ id: "name", label: T.name, value: c.name, maxLength: 60 }, this.#typeField(c.type)], ok: T.save });
        return v ? this.#desk.call("PATCH", at, v) : false;
      }),
      refresh: () => update(async () => {
        const r = await this.#refresh(id, c.name);
        this.#desk.app.toast(T.refreshed(r));
      }),
      share: everybody => update(() => this.#desk.call("PATCH", at, { everybody })),
      remove: () => this.#desk.attempt(async () => {
        if (!await this.#desk.ask({ title: T.deleteCollection.replace(" …", ""), text: T.deleteCollectionText(c.name, c.tasks), ok: T.remove })) return;
        await this.#desk.call("DELETE", at);
        await this.#desk.app.go(addressOf("collections"));
      }),
      open: files => this.#openSources(files),
      send: async (places, isReplacing, progress) => {
        const isDone = await this.#desk.attempt(async () => (await this.#import(id, places, isReplacing, progress), true));
        await this.#desk.draw(true);
        return !!isDone;
      },
      change: item => update(async () => {
        const isSprite = item.path.endsWith("/"), dot = isSprite ? -1 : item.name.lastIndexOf("."), ending = dot > 0 ? item.name.slice(dot) : "";
        const v = await this.#desk.ask({ title: T.changeAsset, fields: [{ id: "name", label: T.name, value: dot > 0 ? item.name.slice(0, dot) : item.name, maxLength: 80 }, { id: "topic", label: isFree ? T.assetFolder : T.assetTopic, value: item.topic, maxLength: 80 }], ok: T.save });
        if (!v || !safe(v.name)) return false;
        const to = join(kindOf(item.path), ...v.topic.split("/").map(safe), safe(v.name)) + (isSprite ? "/" : ending);
        return to !== item.path ? this.#desk.call("POST", `${at}/change`, { move: [{ from: item.path, to }] }) : false;
      }),
      move: (items, from) => both(async () => {
        const topics = isFree ? new Set([from]) : new Set(items.map(i => i.topic)), v = await this.#desk.ask({ title: (isFree ? T.moveFiles : T.moveAssets).replace(" …", ""), text: isFree ? T.moveFilesText(items.length) : T.moveAssetsText(items.length), fields: [{ id: "topic", label: isFree ? T.assetFolder : T.assetTopic, value: topics.size === 1 ? [...topics][0] : "", maxLength: 80 }], ok: T.save });
        if (!v) return false;
        const topic = v.topic.split("/").map(safe), move = items.map(({ path: from, name, below = "" }) => ({ from, to: join(kindOf(from), ...topic, below, name) + (from.endsWith("/") ? "/" : "") })).filter(m => m.from !== m.to);
        if (move.length) await this.#desk.call("POST", `${at}/change`, { move });
      }),
      drop: items => both(async () => {
        if (!await this.#desk.ask({ title: T.removeAssets.replace(" …", ""), text: T.removeAssetsText(items.length, items[0].name), ok: T.remove })) return false;
        await this.#desk.call("POST", `${at}/change`, { remove: items.map(i => i.path) });
      }),
    })];
  }
  #openSources(files) { return openSources(files, { unzip: this.#desk.app.unzip, readScratch: this.#desk.app.readScratch }); }
  /** `places`: [{ path, source }] of an import. Without `isReplacing`, what is there stays. */
  async #import(id, places, isReplacing, progress) {
    const there = new Set(isReplacing ? [] : (await this.#desk.call("GET", `collections/${id}`)).files.map(f => f.path)), files = places.filter(p => !there.has(p.path));
    await this.send(id, files.map(({ path, source }) => [path, { length: source.size, read: source.read }]), n => progress(places.length - files.length + n));
  }
  /** `files`: [[path, bytes or { length, read() }]]; they are only read when it is their turn. */
  async send(id, files, progress = () => { }) {
    let sent = 0;
    for (const some of portions(files)) {
      const assets = Object.fromEntries(await Promise.all(some.map(async ([p, x]) => [p, x.read ? await x.read() : x])));
      await this.#desk.call("POST", `collections/${id}/files`, { files: Object.fromEntries(Object.entries(encodeProject({ files: {}, assets }).assets).map(([p, a]) => [p, a.data])) });
      sent += some.length;
      progress(sent);
    }
    this.#desk.app.toast(this.#desk.T.added(files.length));
  }
}
