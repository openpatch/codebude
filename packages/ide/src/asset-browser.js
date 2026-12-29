// The asset library for projects without sprites: folders to go through, as on a computer. It stays open, so that somebody can take several things.
import { fileOf, nameIn } from "./asset-library.js";
import { make } from "./edit-parts.js";

const byName = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" }).compare, plain = text => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const TEXT = /\.(txt|md|csv|tsv|json|xml|html?|css|m?js|py|java|sql|typ|bib|scad|svg|glsl|asm|ya?ml)$/i, endingOf = name => /\.(\w{1,5})$/.exec(name)?.[1] ?? "…";

/**
 * `kinds`: [{ kind, items }] · `start`: the folder to begin with, if it is still there
 * `take(what)`: copies { kind, item, prefix: what comes before its name }, or { folder: its name, files: [{ item, below: names of the folders in it }] }, → { text: what has happened, lines: what somebody can write now }
 * Resolves to the folder that was open at the end.
 */
export function browseAssets(parent, { title, kinds, start = [], lang, T, take }) {
  let path = [], player = null, chosen = null;
  const quiet = () => {
    player?.pause();
    player = null;
    for (const b of dialog.querySelectorAll(".play.on")) b.classList.remove("on");
  };
  const all = kinds.flatMap(({ kind, items }) => items.map(item => ({ kind, item, name: nameIn(item.name, lang), folder: item.folder.map(n => nameIn(n, lang)), isTaken: false }))).sort((a, b) => byName(a.name, b.name));
  const below = at => all.filter(t => at.every((name, i) => t.folder[i] === name)), foldersIn = at => [...new Set(below(at).filter(t => t.folder.length > at.length).map(t => t.folder[at.length]))].sort(byName);

  /** Many files are called alike, such as Knight/walk.png and Boy/walk.png: then the nearest folder that tells them apart is in the name. */
  const alike = Map.groupBy(all, t => `${t.kind}/${t.name}`.toLowerCase()), prefixOf = t => {
    const same = alike.get(`${t.kind}/${t.name}`.toLowerCase()), among = name => same.filter(o => o.folder.includes(name)).length;
    return same.length < 2 || !t.folder.length ? "" : [...t.folder].reverse().reduce((best, name) => among(name) < among(best) ? name : best);
  };
  const search = make("input", { type: "search", autocomplete: "off" }), list = make("div", { className: "asset-items browser" }), none = make("p", { className: "none", role: "status" }, T.nothing);
  const nav = make("nav", { className: "asset-path", ariaLabel: T.folder }), whole = make("button", { type: "button", className: "whole", onclick: () => addFolder() }), side = make("aside", { className: "asset-preview", hidden: true, ariaLabel: T.preview });

  // ---- one file
  for (const t of all) {
    const where = make("small", { className: "where" }), look = make("button", { type: "button", className: "asset-item", title: t.name, onclick: () => {
      // a second click takes it, and so does Enter
      if (chosen !== t) open(t);
      else if (!t.isTaken) add(t);
    } }, t.kind === "pictures" ? make("img", { src: t.item.url, alt: "", loading: "lazy", draggable: false }) : make("i", { className: t.kind, ariaHidden: "true" }, t.kind === "sounds" ? "♪" : endingOf(t.name)), make("span", {}, t.name), where);
    t.look = look;
    t.where = where;
    t.node = look;
    if (t.kind !== "sounds") continue;
    const play = make("button", { type: "button", className: "play", title: T.listen(t.name), ariaLabel: T.listen(t.name), onclick: () => {
      const wasOn = play.classList.contains("on");
      quiet();
      if (wasOn) return;
      player = new Audio(t.item.url);
      player.onended = quiet;
      play.classList.add("on");
      player.play().catch(quiet);
    } });
    t.node = make("div", { className: "asset-sound" }, look, play);
  }
  const leave = () => {
    quiet();
    chosen?.look.classList.remove("chosen");
    chosen = null;
    side.hidden = true;
    side.replaceChildren();
  };
  /** The picture large, the sound with a player, the beginning of a text. */
  const open = t => {
    leave();
    chosen = t;
    t.look.classList.add("chosen");
    const about = make("small"), fail = () => { about.textContent = T.failed; };
    let shown = make("i", { ariaHidden: "true" }, endingOf(t.name));
    if (t.kind === "pictures") shown = make("img", { alt: t.name, onerror: fail, onload: () => { if (shown.naturalWidth) about.textContent = `${shown.naturalWidth} × ${shown.naturalHeight}`; }, src: t.item.url });
    else if (t.kind === "sounds") shown = make("audio", { controls: true, preload: "metadata", ariaLabel: t.name, onerror: fail, src: t.item.url, onplay: () => {
      if (player !== shown) quiet();
      player = shown;
    } });
    else if (TEXT.test(t.name)) fetch(t.item.url).then(a => a.ok ? a.text() : Promise.reject(new Error(String(a.status)))).then(text => shown.replaceWith(make("pre", { tabIndex: 0 }, text.length > 3000 ? text.slice(0, 3000) + "\n…" : text)), fail);
    side.append(make("div", { className: `shown ${t.kind}` }, shown), make("b", {}, t.name), about, make("button", { type: "button", className: "add", onclick: () => add(t) }, T.take), make("div", { className: "done", role: "status" }));
    side.hidden = false;
    t.look.scrollIntoView({ block: "nearest" });
  };
  /** Says beside it what has happened. */
  const copy = async (button, what) => {
    const done = side.querySelector(".done"), at = path;
    button.disabled = true;
    try {
      const { text, lines } = await take(what);
      if (at !== path || !done.isConnected) return true;
      done.replaceChildren(make("p", {}, `✓ ${text}`), ...!lines.length ? [] : [make("p", {}, T.include), make("code", {}, lines.join("\n")), make("button", { type: "button", onclick: async e => {
        const b = e.currentTarget;
        try {
          await navigator.clipboard.writeText(lines.join("\n"));
          b.textContent = T.copied;
        } catch { getSelection().selectAllChildren(done.querySelector("code")); }
      } }, T.copy)]);
      done.scrollIntoView({ block: "nearest" });
      return true;
    } catch (e) {
      console.error(e);
      done.replaceChildren(make("p", { className: "failed" }, T.failed));
      return false;
    } finally { button.disabled = false; }
  };
  const add = async t => {
    const button = side.querySelector(".add");
    if (button.disabled || !await copy(button, { kind: t.kind, item: t.item, prefix: prefixOf(t) })) return;
    t.isTaken = true;
    t.look.classList.add("taken");
    button.textContent = T.takeAgain;
    button.classList.add("again");
  };
  // ---- files that belong together, such as a script and its style
  const addFolder = async () => {
    const files = below(path);
    leave();
    side.append(make("b", {}, path.at(-1)), make("div", { className: "done", role: "status" }));
    side.hidden = false;
    if (!await copy(whole, { folder: path.at(-1), files: files.map(t => ({ item: t.item, below: t.folder.slice(path.length) })) })) return;
    for (const t of files) {
      t.isTaken = true;
      t.look.classList.add("taken");
    }
  };

  // ---- the folders
  /** `at`: where it is, seen from here. */
  const folder = at => {
    const name = at.at(-1), inside = below([...path, ...at]), pictures = inside.filter(t => t.kind === "pictures").slice(0, 4);
    return make("button", { type: "button", className: "asset-item folder", title: name, onclick: () => enter([...path, ...at]) },
      make("i", { ariaHidden: "true" }, ...pictures.map(t => make("img", { src: t.item.url, alt: "", loading: "lazy", draggable: false }))), make("span", {}, name), make("small", {}, at.length > 1 ? at.slice(0, -1).join(" / ") : T.files(inside.length)));
  };
  const enter = (to, from = null) => {
    leave();
    path = to;
    search.value = "";
    show();
    list.scrollTop = 0;
    ([...list.querySelectorAll(".folder")].find(b => b.title === from) ?? list.querySelector(".asset-item"))?.focus();
  };
  const show = () => {
    const wanted = plain(search.value.trim()), files = below(path).filter(t => wanted ? plain(t.name).includes(wanted) : t.folder.length === path.length);
    for (const t of files) {
      t.where.textContent = wanted ? t.folder.slice(path.length).join(" / ") : "";
      t.where.hidden = !t.where.textContent;
    }
    // who searches finds folders that are further down, too
    const deeper = new Map(!wanted ? [] : below(path).flatMap(t => t.folder.slice(path.length).map((name, n, rest) => [rest.slice(0, n + 1).join("/"), rest.slice(0, n + 1)])).filter(([, at]) => plain(at.at(-1)).includes(wanted)));
    list.replaceChildren(...(wanted ? [...deeper.values()].sort((a, b) => byName(a.at(-1), b.at(-1))) : foldersIn(path).map(name => [name])).map(folder), ...files.map(t => t.node));
    nav.replaceChildren(...[T.all, ...path].map((name, n) => make("button", { type: "button", ariaCurrent: n === path.length ? "true" : null, onclick: () => enter(path.slice(0, n), path[n]) }, name)));
    bar.hidden = !path.length;
    whole.hidden = !!wanted;
    whole.textContent = T.takeFolder(below(path).length);
    search.placeholder = search.ariaLabel = path.length ? T.searchIn(path.at(-1)) : T.search;
    none.hidden = list.children.length > 0;
  };
  const bar = make("div", { className: "asset-bar" }, nav, whole);
  const dialog = make("dialog", { className: "asset-library wide" }, make("div", { className: "asset-head" }, make("b", {}, title), search, make("button", { type: "button", className: "close", title: T.close, ariaLabel: T.close, onclick: () => dialog.close() }, "×")), bar, make("div", { className: "asset-body" }, make("div", { className: "asset-list" }, list, none), side));
  dialog.addEventListener("keydown", e => {
    e.stopPropagation();
    if (!list.contains(e.target)) {
      if (e.target === search && e.key === "ArrowDown") {
        e.preventDefault();
        list.querySelector(".asset-item")?.focus();
      }
      return;
    }
    if (e.key === "Backspace" && path.length) return enter(path.slice(0, -1), path.at(-1));
    const items = [...list.querySelectorAll(".asset-item")], at = items.indexOf(e.target), top = b => b.getBoundingClientRect().top, columns = items.findIndex(b => Math.abs(top(b) - top(items[0])) > 2);
    const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: columns, ArrowUp: -columns }[e.key];
    if (at < 0 || step === undefined) return;
    e.preventDefault();
    if (columns < 0 && /Up|Down/.test(e.key)) return;
    items[at + step]?.focus();
  });
  dialog.addEventListener("click", e => { if (e.target === dialog) dialog.close(); });
  search.oninput = () => {
    leave();
    show();
  };
  if (start.length && below(start).length) path = start;
  // nobody has to open a folder that is alone
  else for (let only; (only = foldersIn(path)).length === 1 && below(path).every(t => t.folder.length > path.length);) path = [...path, only[0]];
  show();
  parent.append(dialog);
  return new Promise(resolve => {
    dialog.onclose = () => {
      quiet();
      dialog.remove();
      resolve(path);
    };
    dialog.showModal();
  });
}

/** What a file is called where it lies, also if its address has its content. */
export const realName = (item, lang, ending) => /^data:/i.test(item.url) ? `${nameIn(item.name, lang).replace(new RegExp(`\\.${ending}$`, "i"), "")}.${ending}` : fileOf(item);

export const browserStyle = `
dialog.asset-library.wide { width: min(960px, 94vw); height: min(640px, 88vh); }
.asset-body { flex: 1; min-height: 0; display: flex; } .asset-list { flex: 1; min-width: 0; min-height: 0; display: flex; flex-direction: column; }
.asset-bar { flex: none; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 4px 12px; padding: 6px 14px 6px 6px; border-bottom: 1px solid var(--line); } .asset-bar[hidden], .asset-bar .whole[hidden] { display: none; } .asset-bar .whole { width: auto; height: 36px; padding: 0 12px; }
.asset-path { display: flex; flex-wrap: wrap; align-items: center; } .asset-path button { width: auto; height: 36px; padding: 0 8px; border: 0; background: none; color: var(--accent); } .asset-path button + button::before { content: "›"; margin-inline-end: 12px; color: var(--soft); } .asset-path [aria-current] { color: inherit; font-weight: 600; }
.browser { grid-template-columns: repeat(auto-fill, minmax(124px, 1fr)); align-content: start; }
.browser button.asset-item { position: relative; align-content: start; gap: 2px; width: 100%; min-width: 0; padding: 10px 8px 8px; border-width: 1px; border-radius: 10px; } .browser button.asset-item:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
.browser .asset-item > :is(img, i) { height: 76px; margin-bottom: 4px; } .browser small { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--soft); font-size: 12px; }
.browser i { display: grid; place-items: center; box-sizing: border-box; font: 600 13px var(--mono, monospace); text-transform: uppercase; color: var(--soft); } .browser i.files { width: 58px; border: 2px solid var(--line); border-radius: 6px 16px 6px 6px; } .browser i.sounds { width: 76px; border-radius: 50%; background: color-mix(in srgb, var(--accent) 14%, transparent); color: var(--accent); font-size: 30px; }
.browser .folder i { position: relative; width: 92px; height: 62px !important; margin-top: 14px; grid-template-columns: 1fr 1fr; gap: 2px 6px; padding: 6px 8px; border-radius: 2px 8px 8px 8px; background: color-mix(in srgb, var(--accent) 24%, transparent); } .browser .folder i::before { content: ""; position: absolute; left: 0; top: -9px; width: 38px; height: 9px; border-radius: 6px 6px 0 0; background: inherit; }
.browser .folder i img { width: 100%; height: 100%; min-height: 0; object-fit: contain; } .browser .folder i img:only-child { grid-column: 1 / 3; } .browser .folder i:has(img:nth-child(3)) { grid-template-rows: 1fr 1fr; }
.browser button.asset-item.chosen { border-color: var(--accent); box-shadow: 0 0 0 2px var(--accent); } .browser .taken::after { content: "✓"; position: absolute; top: 6px; inset-inline-start: 6px; display: grid; place-items: center; width: 22px; height: 22px; border-radius: 50%; background: var(--accent); color: var(--on-accent); font-size: 13px; font-weight: 600; }
.asset-sound { position: relative; min-width: 0; } .asset-sound .play { position: absolute; top: 6px; inset-inline-end: 6px; width: 34px; height: 34px; padding: 0; border-radius: 50%; color: var(--accent); font-size: 13px; } .asset-sound .play::before { content: "▶"; } .asset-sound .play.on::before { content: "■"; }
.asset-preview { flex: none; box-sizing: border-box; width: 300px; display: flex; flex-direction: column; gap: 8px; padding: 14px; overflow: auto; border-inline-start: 1px solid var(--line); } .asset-preview[hidden] { display: none; }
.asset-preview .shown { position: relative; flex: 0 1 250px; min-height: 90px; display: grid; place-items: center; } .asset-preview .shown.sounds { flex-basis: 90px; } .asset-preview .shown.files { flex-basis: 170px; } .asset-preview img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; border-radius: 8px; background: repeating-conic-gradient(#fff 0 25%, #e4e4e4 0 50%) 0 0 / 20px 20px; } .asset-preview audio { width: 100%; }
.asset-preview pre { position: absolute; inset: 0; margin: 0; padding: 8px; overflow: auto; border: 1px solid var(--line); border-radius: 8px; font: 12px/1.5 var(--mono, monospace); } .asset-preview i { display: grid; place-items: center; width: 90px; height: 116px; border: 2px solid var(--line); border-radius: 8px 24px 8px 8px; font: 600 18px var(--mono, monospace); text-transform: uppercase; color: var(--soft); }
.asset-preview b { flex: none; overflow-wrap: anywhere; } .asset-preview small { flex: none; color: var(--soft); } .asset-preview small:empty { display: none; } .asset-preview .add { flex: none; width: 100%; height: 44px; background: var(--accent); border-color: var(--accent); color: var(--on-accent); } .asset-preview .add.again { background: none; border-color: var(--line); color: inherit; }
.asset-preview .done { flex: none; display: grid; gap: 6px; font-size: 14px; } .asset-preview .done:empty { display: none; } .asset-preview p { margin: 0; overflow-wrap: anywhere; } .asset-preview .failed { color: var(--error); } .asset-preview code { padding: 8px; border-radius: 6px; background: var(--panel, rgb(128 128 128 / .14)); font: 12px/1.5 var(--mono, monospace); white-space: pre-wrap; overflow-wrap: anywhere; user-select: all; } .asset-preview .done button { width: auto; justify-self: start; height: 34px; padding: 0 12px; }
@media (max-width: 640px) { .asset-body { flex-direction: column; } .asset-preview { width: 100%; max-height: 58%; border-inline-start: 0; border-top: 1px solid var(--line); } .asset-preview .shown.pictures { flex-basis: 150px; } .asset-preview .shown.files { flex-basis: 110px; } }
`;
