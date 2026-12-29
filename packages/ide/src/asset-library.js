// The asset library: pictures, sounds, sprites and other files to choose from. It is never part of a project; what is chosen is copied into it. Whoever runs the website says what is in it; the format is Blockflow's.
import { make } from "./edit-parts.js";

export const ASSET_KINDS = ["pictures", "costumes", "backdrops", "sounds", "sprites", "files"];
const FOLDERS = { pictures: /^(pictures|bilder)$/i, costumes: /^(costumes|kostüme|kostueme)$/i, backdrops: /^(backdrops|bühnenbilder|buehnenbilder)$/i, sounds: /^(sounds|klänge|klaenge)$/i, sprites: /^(sprites|figuren)$/i, files: /^(files|dateien)$/i };
const PICTURE = /\.(svg|png|jpe?g|gif|bmp)$/i, SOUND = /\.(wav|mp3)$/i, CODE = /(^|\/)code\.scratch$/i;
const byName = new Intl.Collator("en", { numeric: true, sensitivity: "base" }).compare;

const isForBlocks = paths => paths.some(p => {
  const parts = p.normalize("NFC").split("/");
  return parts.length > 1 && (FOLDERS.costumes.test(parts[0]) || FOLDERS.backdrops.test(parts[0])) || parts.length > 2 && FOLDERS.sprites.test(parts[0]);
});
/**
 * What library.json says for the files in a folder, or null. `paths` begin in the folder. The same rules as on the server, see platform/server/src/server/assets.js (a test compares them).
 * `entry(path)` → { url }: where the file is.
 * General: any folders, and the endings say what is what. For blocks (`type`, or if there are such folders): costumes/, backdrops/, sounds/, sprites/ and files/.
 */
export function arrangeAssets(paths, entry, type = isForBlocks(paths) ? "blocks" : "general") {
  const found = Object.fromEntries(ASSET_KINDS.map(k => [k, { tags: [], library: [] }])), sprites = new Map();
  const item = f => ({ name: f.slice(f.lastIndexOf("/") + 1).replace(/\.\w+$/, "").normalize("NFC"), file: f.slice(f.lastIndexOf("/") + 1), ...entry(f) });
  const tagged = (kind, it, tag, folder = tag.split(" / ").join("/")) => {
    if (tag && !found[kind].tags.some(t => t.key === tag)) found[kind].tags.push({ key: tag, label: tag });
    found[kind].library.push({ ...it, ...tag ? { tags: [tag] } : {}, ...folder ? { folder } : {} });
  };
  for (const f of [...paths].sort(byName)) {
    if (["collection.json", "library.json"].includes(f)) continue;
    if (type !== "blocks") {
      const kind = PICTURE.test(f) ? "pictures" : SOUND.test(f) ? "sounds" : "files", between = f.split("/").slice(0, -1).map(p => p.normalize("NFC")), folder = between.join("/");
      if (between.length && FOLDERS[kind].test(between[0])) between.shift();
      tagged(kind, kind === "files" ? { ...item(f), name: f.slice(f.lastIndexOf("/") + 1).normalize("NFC") } : item(f), between.join(" / "), folder);
      continue;
    }
    const [folder, ...parts] = f.split("/"), kind = ASSET_KINDS.find(k => FOLDERS[k].test(folder.normalize("NFC"))), between = parts.slice(0, -1).map(p => p.normalize("NFC"));
    if (!kind || !parts.length) continue;
    if (kind === "files") tagged(kind, { ...item(f), name: parts.at(-1).normalize("NFC") }, between.join(" / "));
    else if (kind !== "sprites") {
      if ((kind === "sounds" ? SOUND : PICTURE).test(f)) tagged(kind, item(f), between.join(" / "));
    } else if (between.length && (PICTURE.test(f) || SOUND.test(f) || CODE.test(f))) {
      const key = between.join("/");
      if (!sprites.has(key)) sprites.set(key, { name: between.at(-1), costumes: [], sounds: [] });
      const sprite = sprites.get(key);
      if (CODE.test(f)) sprite.code = item(f);
      else sprite[PICTURE.test(f) ? "costumes" : "sounds"].push(item(f));
    }
  }
  for (const [key, sprite] of sprites) if (sprite.costumes.length) tagged("sprites", sprite, key.split("/").slice(0, -1).join(" / "));
  return ASSET_KINDS.some(k => found[k].library.length) ? found : null;
}

const ENDINGS = { "image/svg+xml": "svg", "image/png": "png", "image/jpeg": "jpg", "image/gif": "gif", "image/bmp": "bmp", "audio/wav": "wav", "audio/x-wav": "wav", "audio/mpeg": "mp3" };

/** `source`: the address of a JSON file, or what is in it. → { costumes: { tags, items }, … }; addresses are whole ones. */
export async function readLibrary(source) {
  let base = document.baseURI, content = source;
  if (typeof source === "string" || source instanceof URL) {
    const answer = await fetch(base = new URL(source, base).href);
    if (!answer.ok) throw new Error(`${base}: ${answer.status}`);
    content = await answer.json();
  }
  const at = entry => ({ name: entry.name, file: entry.file, url: new URL(entry.url, base).href, folder: folderOf(entry, []), centre: Number.isFinite(entry.centerX) && Number.isFinite(entry.centerY) ? [entry.centerX, entry.centerY] : null, tags: entry.tags ?? [] });
  /** The names of the folders that something is in. A library that does not know folders has categories. */
  const folderOf = (entry, tags) => {
    if (typeof entry.folder === "string") return entry.folder.split("/").filter(Boolean);
    const tag = tags.find(t => t.key === entry.tags?.[0]);
    return tag ? [tag.label] : [];
  };
  const files = list => (list ?? []).filter(e => e?.name && e.url).map(at);
  return Object.fromEntries(ASSET_KINDS.map(kind => {
    const given = content?.[kind], { library = [], tags = [], enabled = true } = Array.isArray(given) ? { library: given } : given ?? {};
    const items = !enabled ? [] : kind !== "sprites" ? files(library).map((e, n) => ({ ...e, folder: folderOf(library.filter(x => x?.name && x.url)[n], tags) })) : library.filter(s => s?.name).map(s => ({ name: s.name, folder: folderOf(s, tags), tags: s.tags ?? [], costumes: files(s.costumes), sounds: files(s.sounds), code: s.code ? at(typeof s.code === "string" ? { name: "code", url: s.code } : s.code) : null })).filter(s => s.costumes.length);
    return [kind, { tags: tags.filter(t => items.some(i => i.tags.includes(t.key))), items }];
  }));
}
/** The addresses and contents that a page names: one or several, in an attribute with spaces between them. A folder stands for the library.json in it. */
export const librariesIn = value => (Array.isArray(value) ? value : typeof value === "string" ? value.trim().split(/\s+/) : [value]).filter(Boolean).map(s => typeof s === "string" && s.endsWith("/") ? s + "library.json" : s);
/** Several libraries as one; categories with the same key are the same. One that cannot be read is left out, unless there is no other. */
export async function readLibraries(sources) {
  const found = await Promise.allSettled(sources.map(readLibrary)), read = found.filter(r => r.status === "fulfilled").map(r => r.value), failed = found.filter(r => r.status === "rejected");
  for (const { reason } of failed) console.warn("Codebude: an asset library is missing,", reason);
  if (failed.length && !read.length) throw failed[0].reason;
  return Object.fromEntries(ASSET_KINDS.map(kind => [kind, {
    tags: [...new Map(read.flatMap(r => r[kind].tags).map(t => [t.key, t])).values()], items: read.flatMap(r => r[kind].items),
  }]));
}
/** A name can be one for each language. */
export const nameIn = (name, lang) => typeof name === "string" ? name : String(name?.[lang] ?? name?.en ?? Object.values(name ?? {})[0] ?? "");
/** { bytes, ending } of an entry. */
export async function loadFile({ url }) {
  const answer = await fetch(url);
  if (!answer.ok) throw new Error(`${url}: ${answer.status}`);
  return new Uint8Array(await answer.arrayBuffer());
}
export async function loadAsset({ url }) {
  const answer = await fetch(url);
  if (!answer.ok) throw new Error(`${url}: ${answer.status}`);
  const ending = /\.(\w+)$/.exec(new URL(url).pathname)?.[1].toLowerCase() ?? ENDINGS[answer.headers.get("content-type")?.split(";")[0].trim()];
  if (!ending) throw new Error(`${url}: what kind of file is this?`);
  return { bytes: new Uint8Array(await answer.arrayBuffer()), ending };
}

/** What a file is called where it lies: the blocks of a sprite name its costumes like that. */
export const fileOf = ({ url, file }) => file ?? decodeURIComponent(new URL(url).pathname.split("/").at(-1));
/** The text of a sprite's code.scratch. */
export async function loadCode({ url }) {
  const answer = await fetch(url);
  if (!answer.ok) throw new Error(`${url}: ${answer.status}`);
  return answer.text();
}

/**
 * Shows the library. `kinds`: [{ kind, items, tags }]. With `isBrowser`, all of them in their folders, like files on a computer, and a file is shown large before it is taken; otherwise it is one kind, with a button for each category.
 * Resolves to { kind, item }, for a whole folder to { folder: its name, files: [{ item, below: names of the folders in it }] }, or null.
 */
export function chooseAsset(parent, { title, kinds, isBrowser = false, lang, T }) {
  let tag = null, path = [], player = null, chosen = null;
  const plain = text => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase(), quiet = () => {
    player?.pause();
    player = null;
    for (const b of dialog.querySelectorAll(".play.on")) b.classList.remove("on");
  };
  const search = make("input", { type: "search", placeholder: T.search, ariaLabel: T.search, autocomplete: "off" }), list = make("div", { className: isBrowser ? "asset-items browser" : "asset-items" }), none = make("p", { className: "none", role: "status" }, T.nothing);
  const tile = (kind, item) => {
    const name = nameIn(item.name, lang), take = () => {
      chosen = { kind, item };
      dialog.close();
    }, choose = e => isBrowser ? look(kind, item, name, take, e.currentTarget) : take();
    if (kind === "files") return make("button", { type: "button", className: "asset-item file", title: name, onclick: choose }, make("i", { ariaHidden: "true" }, /\.(\w{1,5})$/.exec(name)?.[1] ?? "…"), make("span", {}, name));
    if (kind !== "sounds") return make("button", { type: "button", className: "asset-item", title: name, onclick: choose }, make("img", { src: (item.costumes?.[0] ?? item).url, alt: "", loading: "lazy", draggable: false }), make("span", {}, name));
    const play = make("button", { type: "button", className: "play", title: T.listen(name), ariaLabel: T.listen(name), onclick: () => {
      const wasOn = play.classList.contains("on");
      quiet();
      if (wasOn) return;
      player = new Audio(item.url);
      player.onended = quiet;
      play.classList.add("on");
      player.play().catch(quiet);
    } });
    return make("div", { className: "asset-item sound" }, play, make("button", { type: "button", className: "take", title: name, onclick: choose }, name));
  };
  const preview = make("aside", { className: "asset-preview", hidden: true, ariaLabel: T.preview }), leave = () => {
    quiet();
    preview.hidden = true;
    preview.replaceChildren();
    list.querySelector(".chosen")?.classList.remove("chosen");
  };
  /** The picture large, or the sound with a player. */
  const look = (kind, item, name, take, from) => {
    leave();
    from.closest(".asset-item").classList.add("chosen");
    const about = make("small"), add = make("button", { type: "button", className: "add", onclick: take }, T.take);
    let shown;
    if (kind === "pictures") {
      shown = make("img", { alt: name, onload: () => { if (shown.naturalWidth) about.textContent = `${shown.naturalWidth} × ${shown.naturalHeight}`; }, onerror: () => { about.textContent = T.failed; } });
      shown.src = item.url;
    } else if (kind === "sounds") {
      shown = make("audio", { controls: true, preload: "metadata", ariaLabel: name, onerror: () => { about.textContent = T.failed; }, onplay: () => {
        if (player !== shown) quiet();
        player = shown;
      } });
      shown.src = item.url;
    } else shown = make("i", { ariaHidden: "true" }, /\.(\w{1,5})$/.exec(name)?.[1] ?? "…");
    preview.append(make("div", { className: `shown ${kind}` }, shown), make("b", {}, name), about, add);
    preview.hidden = false;
    from.scrollIntoView({ block: "nearest" });
    add.focus({ preventScroll: true });
  };
  const all = kinds.flatMap(({ kind, items }) => items.map(item => ({ item, name: nameIn(item.name, lang), folder: item.folder.map(n => nameIn(n, lang)), node: tile(kind, item) })));
  if (isBrowser) all.sort((a, b) => byName(a.name, b.name));
  const nav = make("div", { className: isBrowser ? "asset-path" : "asset-tags", role: "group", ariaLabel: isBrowser ? T.folder : "" });
  const below = at => all.filter(t => at.every((name, i) => t.folder[i] === name)), foldersIn = at => [...new Set(below(at).filter(t => t.folder.length > at.length).map(t => t.folder[at.length]))].sort(byName);
  // files that belong together, such as a script and its style
  const whole = make("button", { type: "button", className: "whole", hidden: true, onclick: () => {
    chosen = { folder: path.at(-1), files: below(path).map(t => ({ item: t.item, below: t.folder.slice(path.length) })) };
    dialog.close();
  } });
  const enter = to => {
    leave();
    path = to;
    search.value = "";
    list.scrollTop = 0;
    show();
    nav.lastElementChild.focus();
  };
  const show = () => {
    const wanted = plain(search.value.trim());
    if (isBrowser) {
      // a search looks into the folders, too
      const files = below(path).filter(t => wanted ? plain(t.name).includes(wanted) : t.folder.length === path.length), folders = foldersIn(path).filter(name => plain(name).includes(wanted));
      list.replaceChildren(...folders.map(name => make("button", { type: "button", className: "asset-item folder", title: name, onclick: () => enter([...path, name]) }, make("i", { ariaHidden: "true" }), make("span", {}, name))), ...files.map(t => t.node));
      nav.replaceChildren(...[T.all, ...path].map((name, n) => make("button", { type: "button", ariaCurrent: n === path.length ? "true" : null, onclick: () => enter(path.slice(0, n)) }, name)));
      nav.hidden = !path.length && !foldersIn([]).length;
      whole.hidden = !path.length || !!wanted;
      whole.textContent = T.takeFolder(below(path).length);
    } else {
      list.replaceChildren(...all.filter(t => (!tag || t.item.tags.includes(tag)) && plain(t.name).includes(wanted)).map(t => t.node));
      for (const b of nav.children) b.ariaPressed = String((b.dataset.tag || null) === tag);
    }
    none.hidden = list.children.length > 0;
  };
  if (isBrowser) {
    // nobody has to open a folder that is alone
    for (let only; (only = foldersIn(path)).length === 1 && below(path).every(t => t.folder.length > path.length);) path = [...path, only[0]];
  } else {
    const { tags } = kinds[0];
    nav.hidden = tags.length < 2;
    nav.append(...[{ key: "", label: T.all }, ...tags].map(({ key, label }) => {
      const b = make("button", { type: "button", onclick: () => {
        tag = key || null;
        show();
      } }, nameIn(label, lang));
      b.dataset.tag = key;
      return b;
    }));
  }
  const dialog = make("dialog", { className: "asset-library" }, make("div", { className: "asset-head" }, make("b", {}, title), search, make("button", { type: "button", className: "close", title: T.close, ariaLabel: T.close, onclick: () => dialog.close() }, "×")), make("div", { className: "asset-bar" }, nav, whole), make("div", { className: "asset-body" }, make("div", { className: "asset-list" }, list, none), preview));
  dialog.classList.toggle("wide", isBrowser);
  dialog.addEventListener("keydown", e => e.stopPropagation());
  dialog.addEventListener("click", e => { if (e.target === dialog) dialog.close(); });
  search.oninput = () => {
    leave();
    show();
  };
  show();
  parent.append(dialog);
  return new Promise(resolve => {
    dialog.onclose = () => {
      quiet();
      dialog.remove();
      resolve(chosen);
    };
    dialog.showModal();
  });
}

export const libraryStyle = `
dialog.asset-library { width: min(760px, 94vw); height: min(560px, 86vh); padding: 0; overflow: hidden; }
dialog.asset-library[open] { display: flex; flex-direction: column; }
dialog.asset-library.wide { width: min(960px, 94vw); height: min(620px, 88vh); }
.asset-body { flex: 1; min-height: 0; display: flex; } .asset-list { flex: 1; min-width: 0; min-height: 0; display: flex; flex-direction: column; }
.asset-preview { flex: none; box-sizing: border-box; width: 300px; display: flex; flex-direction: column; gap: 8px; padding: 14px; overflow: auto; border-inline-start: 1px solid var(--line); } .asset-preview[hidden] { display: none; }
.asset-preview .shown { position: relative; flex: 0 1 260px; min-height: 90px; display: grid; place-items: center; } .asset-preview .shown.sounds { flex-basis: 90px; } .asset-preview .shown.files { flex-basis: 130px; } .asset-preview img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; border-radius: 8px; background: repeating-conic-gradient(#fff 0 25%, #e4e4e4 0 50%) 0 0 / 20px 20px; } .asset-preview audio { width: 100%; }
.asset-preview i { display: grid; place-items: center; width: 90px; height: 116px; border: 2px solid var(--line); border-radius: 8px 24px 8px 8px; font: 600 18px var(--mono, monospace); text-transform: uppercase; color: var(--soft); }
.asset-preview b { overflow-wrap: anywhere; } .asset-preview small { color: var(--soft); } .asset-preview small:empty { display: none; } .asset-preview .add { flex: none; width: 100%; height: 44px; background: var(--accent); border-color: var(--accent); color: var(--on-accent); }
.asset-item.chosen, button.asset-item.chosen { border-color: var(--accent); box-shadow: 0 0 0 2px var(--accent); }
@media (max-width: 640px) { .asset-body { flex-direction: column; } .asset-preview { width: 100%; max-height: 55%; border-inline-start: 0; border-top: 1px solid var(--line); } .asset-preview .shown.pictures { flex-basis: 170px; } }
.asset-head { flex: none; display: flex; align-items: center; gap: 12px; padding: 12px 14px; border-bottom: 1px solid var(--line); } .asset-head b { font-size: 16px; white-space: nowrap; }
.asset-head input { flex: 1; min-width: 0; width: auto; margin: 0; } .asset-head .close { flex: none; width: 36px; height: 36px; padding: 0; font-size: 20px; }
.asset-bar { flex: none; display: flex; flex-wrap: wrap; align-items: center; } .asset-bar .whole { width: auto; height: 36px; margin: 6px 14px 0; margin-inline-start: auto; padding: 0 12px; } .asset-bar .whole[hidden] { display: none; }
.asset-path { flex: 0 1 auto; display: flex; flex-wrap: wrap; align-items: center; padding: 6px 8px 0; } .asset-path button { width: auto; height: 40px; padding: 0 8px; border: 0; background: none; color: var(--accent); } .asset-path button + button::before { content: "›"; margin-inline-end: 12px; color: var(--soft); } .asset-path [aria-current] { color: inherit; font-weight: 600; }
:is(.asset-path, .asset-tags)[hidden] { display: none; }
.asset-tags { flex: none; display: flex; flex-wrap: wrap; gap: 6px; padding: 10px 14px 0; } .asset-tags button { border-radius: 999px; } .asset-tags [aria-pressed="true"] { background: var(--accent); border-color: var(--accent); color: var(--on-accent); }
.asset-items { flex: 1; min-height: 0; overflow: auto; display: grid; grid-template-columns: repeat(auto-fill, minmax(112px, 1fr)); grid-auto-rows: max-content; gap: 10px; padding: 14px; }
.asset-items:empty { display: none; } .asset-library .none { margin: 0; padding: 30px; text-align: center; color: var(--soft); }
button.asset-item { display: grid; gap: 6px; justify-items: center; width: auto; height: auto; padding: 10px 6px; border: 2px solid var(--line); border-radius: 12px; } button.asset-item:is(:hover, :focus-visible) { border-color: var(--accent); }
.asset-item img { width: 100%; height: 76px; object-fit: contain; } .asset-item span { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.asset-items:not(.browser):has(.sound) { grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); }
.asset-item.sound { display: flex; border: 2px solid var(--line); border-radius: 12px; overflow: hidden; } .asset-item.sound button { height: 48px; border: 0; border-radius: 0; }
.asset-item i { display: grid; place-items: center; height: 76px; font: 600 13px var(--mono, monospace); text-transform: uppercase; color: var(--soft); } .asset-item.file i { width: 58px; border: 2px solid var(--line); border-radius: 6px 16px 6px 6px; }
.asset-item.folder i { position: relative; width: 78px; height: 54px; margin: 14px 0 8px; border-radius: 4px 8px 8px 8px; background: var(--accent); } .asset-item.folder i::before { content: ""; position: absolute; left: 0; top: -8px; width: 34px; height: 12px; border-radius: 6px 6px 0 0; background: inherit; }
.browser .asset-item.sound { display: grid; } .browser .asset-item.sound .play { width: 100%; height: 88px; font-size: 24px; } .browser .asset-item.sound .take { height: 36px; text-align: center; border: 0; }
.asset-item .play { flex: none; width: 48px; padding: 0; color: var(--accent); font-size: 16px; } .asset-item .play::before { content: "▶"; } .asset-item .play.on::before { content: "■"; }
.asset-item .take { flex: 1; min-width: 0; padding: 0 10px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-align: start; border-inline-start: 1px solid var(--line); }
`;
