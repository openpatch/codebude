// A collection of costumes, backdrops, sounds and sprites to choose from. Whoever runs the website says what is in it; the format is Blockflow's.
import { make } from "./edit-parts.js";

export const MEDIA_KINDS = ["costumes", "backdrops", "sounds", "sprites"];
const ENDINGS = { "image/svg+xml": "svg", "image/png": "png", "image/jpeg": "jpg", "image/gif": "gif", "image/bmp": "bmp", "audio/wav": "wav", "audio/x-wav": "wav", "audio/mpeg": "mp3" };

/** `source`: the address of a JSON file, or what is in it. → { costumes: { tags, items }, … }; addresses are whole ones. */
export async function readMedia(source) {
  let base = document.baseURI, media = source;
  if (typeof source === "string" || source instanceof URL) {
    const answer = await fetch(base = new URL(source, base).href);
    if (!answer.ok) throw new Error(`${base}: ${answer.status}`);
    media = await answer.json();
  }
  const at = entry => ({ name: entry.name, url: new URL(entry.url, base).href, centre: Number.isFinite(entry.centerX) && Number.isFinite(entry.centerY) ? [entry.centerX, entry.centerY] : null, tags: entry.tags ?? [] });
  const files = list => (list ?? []).filter(e => e?.name && e.url).map(at);
  return Object.fromEntries(MEDIA_KINDS.map(kind => {
    const given = media?.[kind], { library = [], tags = [], enabled = true } = Array.isArray(given) ? { library: given } : given ?? {};
    const items = !enabled ? [] : kind !== "sprites" ? files(library) : library.filter(s => s?.name).map(s => ({ name: s.name, tags: s.tags ?? [], costumes: files(s.costumes), sounds: files(s.sounds) })).filter(s => s.costumes.length);
    return [kind, { tags: tags.filter(t => items.some(i => i.tags.includes(t.key))), items }];
  }));
}
/** A name can be one for each language. */
export const nameIn = (name, lang) => typeof name === "string" ? name : String(name?.[lang] ?? name?.en ?? Object.values(name ?? {})[0] ?? "");
/** { bytes, ending } of an entry. */
export async function loadMedia({ url }) {
  const answer = await fetch(url);
  if (!answer.ok) throw new Error(`${url}: ${answer.status}`);
  const ending = /\.(svg|png|jpe?g|gif|bmp|wav|mp3)$/i.exec(new URL(url).pathname)?.[1].toLowerCase() ?? ENDINGS[answer.headers.get("content-type")?.split(";")[0].trim()];
  if (!ending) throw new Error(`${url}: neither a picture nor a sound`);
  return { bytes: new Uint8Array(await answer.arrayBuffer()), ending };
}

/** Shows the collection. Resolves to the chosen item, or null. */
export function chooseMedia(parent, { title, tags, items, isSound, lang, T }) {
  let tag = null, player = null, chosen = null;
  const plain = text => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase(), quiet = () => {
    player?.pause();
    player = null;
    for (const b of dialog.querySelectorAll(".play.on")) b.classList.remove("on");
  };
  const search = make("input", { type: "search", placeholder: T.search, ariaLabel: T.search, autocomplete: "off" }), list = make("div", { className: "media-items" }), none = make("p", { className: "none", role: "status" }, T.nothing);
  const tiles = items.map(item => {
    const name = nameIn(item.name, lang), choose = () => {
      chosen = item;
      dialog.close();
    };
    if (!isSound) {
      const { url } = item.costumes?.[0] ?? item;
      return { item, name, node: make("button", { type: "button", className: "media-item", title: name, onclick: choose }, make("img", { src: url, alt: "", loading: "lazy", draggable: false }), make("span", {}, name)) };
    }
    const play = make("button", { type: "button", className: "play", title: T.listen(name), ariaLabel: T.listen(name), onclick: () => {
      const wasOn = play.classList.contains("on");
      quiet();
      if (wasOn) return;
      player = new Audio(item.url);
      player.onended = quiet;
      play.classList.add("on");
      player.play().catch(quiet);
    } });
    return { item, name, node: make("div", { className: "media-item sound" }, play, make("button", { type: "button", className: "take", title: name, onclick: choose }, name)) };
  });
  const show = () => {
    const wanted = plain(search.value.trim()), seen = tiles.filter(t => (!tag || t.item.tags.includes(tag)) && plain(t.name).includes(wanted));
    list.replaceChildren(...seen.map(t => t.node));
    none.hidden = seen.length > 0;
    for (const b of filters.children) b.ariaPressed = String((b.dataset.tag || null) === tag);
  };
  const filters = make("div", { className: "media-tags", role: "group", hidden: tags.length < 2 }, ...[{ key: "", label: T.all }, ...tags].map(({ key, label }) => {
    const b = make("button", { type: "button", onclick: () => {
      tag = key || null;
      show();
    } }, nameIn(label, lang));
    b.dataset.tag = key;
    return b;
  }));
  const dialog = make("dialog", { className: "media" }, make("div", { className: "media-head" }, make("b", {}, title), search, make("button", { type: "button", className: "close", title: T.close, ariaLabel: T.close, onclick: () => dialog.close() }, "×")), filters, list, none);
  dialog.addEventListener("keydown", e => e.stopPropagation());
  dialog.addEventListener("click", e => { if (e.target === dialog) dialog.close(); });
  search.oninput = show;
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

export const mediaStyle = `
dialog.media { width: min(760px, 94vw); height: min(560px, 86vh); padding: 0; overflow: hidden; }
dialog.media[open] { display: flex; flex-direction: column; }
.media-head { flex: none; display: flex; align-items: center; gap: 12px; padding: 12px 14px; border-bottom: 1px solid var(--line); } .media-head b { font-size: 16px; white-space: nowrap; }
.media-head input { flex: 1; min-width: 0; width: auto; margin: 0; } .media-head .close { flex: none; width: 36px; height: 36px; padding: 0; font-size: 20px; }
.media-tags { flex: none; display: flex; flex-wrap: wrap; gap: 6px; padding: 10px 14px 0; } .media-tags button { border-radius: 999px; } .media-tags [aria-pressed="true"] { background: var(--accent); border-color: var(--accent); color: var(--on-accent); }
.media-items { flex: 1; min-height: 0; overflow: auto; display: grid; grid-template-columns: repeat(auto-fill, minmax(112px, 1fr)); grid-auto-rows: max-content; gap: 10px; padding: 14px; }
.media-items:empty { display: none; } .media .none { margin: 0; padding: 30px; text-align: center; color: var(--soft); }
button.media-item { display: grid; gap: 6px; justify-items: center; width: auto; height: auto; padding: 10px 6px; border: 2px solid var(--line); border-radius: 12px; } button.media-item:is(:hover, :focus-visible) { border-color: var(--accent); }
.media-item img { width: 100%; height: 76px; object-fit: contain; } .media-item span { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.media-items:has(.sound) { grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); }
.media-item.sound { display: flex; border: 2px solid var(--line); border-radius: 12px; overflow: hidden; } .media-item.sound button { height: 48px; border: 0; border-radius: 0; }
.media-item .play { flex: none; width: 48px; padding: 0; color: var(--accent); font-size: 16px; } .media-item .play::before { content: "▶"; } .media-item .play.on::before { content: "■"; }
.media-item .take { flex: 1; min-width: 0; padding: 0 10px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-align: start; border-inline-start: 1px solid var(--line); }
`;
