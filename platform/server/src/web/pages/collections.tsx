import { useEffect, useMemo, useRef, useState, type DragEvent, type ReactNode } from "react";
import type { schoolWords } from "../school-words.js";
import { contentsOf, join } from "../lib/collections.js";
import { addressOf } from "../routes";
import { Importer, sizeOf, type Chosen, type Send } from "./import-assets";

type Words = typeof schoolWords.en;
type Kind = keyof Words["assetKinds"];
type CollectionType = keyof Words["collectionTypes"];
type Summary = { id: string; source: string | null; name: string; type: CollectionType; everybody: boolean; canFill: boolean; size: number; tasks: number; counts: Record<Kind, number>; pictures: string[] };
export type Item = { path: string; name: string; topic: string; picture: string | null; size: number };
type Content = { id: string; source: string | null; name: string; type: CollectionType; everybody: boolean; canFill: boolean; tasks: number; files: { path: string; size: number }[] };
type Open = Parameters<typeof Importer>[0]["open"];

const fileOf = (id: string, path: string) => addressOf("home") + `api/assets/${id}/${encodeURIComponent(path)}`;

const placeOf = (address: string) => {
  const [, repository, branch, folder] = /^https:\/\/raw\.githubusercontent\.com\/([^/]+\/[^/]+)\/([^/]+)\/(?:(.+)\/)?[^/]+$/.exec(address) ?? [];
  return repository ? { href: `https://github.com/${repository}${folder ? `/tree/${branch}/${folder}` : ""}`, text: `github.com/${repository}` } : { href: address, text: URL.parse(address)?.host ?? address };
};

/** Files can be dropped anywhere on the page. */
function DropArea({ onFiles, text, children }: { onFiles?: (files: Chosen[]) => void; text: string; children: ReactNode }) {
  const [isOver, setOver] = useState(false);
  if (!onFiles) return <div className="collection">{children}</div>;
  return <div className="collection"
    onDragOver={(e: DragEvent) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setOver(true); } }}
    onDragLeave={(e: DragEvent) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false); }}
    onDrop={async (e: DragEvent) => {
      if (!e.dataTransfer.types.includes("Files")) return;
      e.preventDefault();
      setOver(false);
      const entries = [...e.dataTransfer.items].map(i => i.webkitGetAsEntry()).filter(x => x !== null); // before waiting: they are gone afterwards
      onFiles((await Promise.all(entries.map(filesIn))).flat());
    }}>{children}{isOver && <div className="drop-here" aria-hidden="true">{text}</div>}</div>;
}

export function Collections({ T, collections, create, git, remote, open, send }: { T: Words; collections: Summary[]; create: () => void; remote: () => void; git: () => void; open: Open; send: Send }) {
  const [chosen, setChosen] = useState<Chosen[] | null>(null);
  const known = useMemo(() => new Map<string, string>(collections.filter(c => c.canFill).map(c => [c.name, c.type])), [collections]);
  const groups: [string, Summary[]][] = [[T.ownCollections, collections.filter(c => !c.everybody)], [T.forEverybodyTitle, collections.filter(c => c.everybody)]];
  return <DropArea text={T.dropHere} onFiles={files => setChosen([...chosen ?? [], ...files])}>
    <div className="title"><h1>{T.assets}</h1>{!chosen && <div className="actions"><button onClick={git}>{T.withGit}</button><button onClick={remote}>{T.fromAddress}</button><button onClick={() => setChosen([])}>{T.importAssets}</button><button className="main" onClick={create}>{T.newCollection}</button></div>}</div>
    {chosen ? <Importer T={T} chosen={chosen} choose={setChosen} open={open} send={send} known={known} /> : <>
      <p className="soft">{T.assetsText}</p>
      {!collections.length && <div className="empty"><b>{T.assetsEmpty}</b><p>{T.assetsEmptyText}</p></div>}
      {groups.map(([title, list]) => !!list.length && <section key={title}><h2>{title}</h2><div className="asset-cards">{list.map(c =>
        <a key={c.id} href={addressOf("collections", c.id)}>
          <span className={`glimpse n${Math.min(4, c.pictures.length)}`} aria-hidden="true">{c.pictures.length ? c.pictures.slice(0, 4).map(p => <img key={p} src={fileOf(c.id, p)} alt="" loading="lazy" />) : <span className="paper">{c.size ? c.counts.sounds ? "♪" : "…" : "+"}</span>}</span>
          <b>{c.name}</b>
          <small>{(Object.keys(c.counts) as Kind[]).filter(k => c.counts[k]).map(k => `${T.assetKinds[k]}: ${c.counts[k]}`).join(" · ") || T.collectionEmpty}</small>
          <small>{[T.collectionTypes[c.type], c.size && sizeOf(c.size), c.tasks && T.inTasks(c.tasks)].filter(Boolean).join(" · ")}</small>
        </a>)}</div></section>)}
    </>}
  </DropArea>;
}

/** What is in the collection. A general one has folders to go through, one for blocks a part for each kind. */
export function Collection({ T, collection: c, isAdmin, rename, share, remove, refresh, open, send, change, move, drop }: {
  T: Words; collection: Content; isAdmin: boolean; rename: () => void; share: (everybody: boolean) => void; remove: () => void; refresh: () => void; open: Open; send: Send;
  change: (item: Item) => void; move: (items: (Item & { below?: string })[], at: string) => Promise<boolean>; drop: (items: Item[]) => Promise<boolean>;
}) {
  const [chosen, setChosen] = useState<Chosen[] | null>(null), [kind, setKind] = useState<Kind | "">(""), [search, setSearch] = useState(""), [picked, setPicked] = useState<ReadonlySet<string>>(new Set()), [wantedPath, setPath] = useState<string[]>([]), [seen, setSeen] = useState<string | null>(null);
  const all = contentsOf(c.files, c.type) as unknown as Record<Kind, Item[]>, kinds = (Object.keys(all) as Kind[]).filter(k => all[k].length), shownKind = kind && all[kind].length ? kind : "", items = kinds.flatMap(k => all[k]), kindOf = new Map(kinds.flatMap(k => all[k].map(i => [i.path, k])));
  const isFree = c.type !== "blocks", wanted = search.trim().toLowerCase(), compare = new Intl.Collator(undefined, { numeric: true }).compare, isIn = (topic: string, at: string) => !at || topic === at || topic.startsWith(at + "/");
  // a folder can be gone by now
  let path = isFree ? wantedPath : [];
  while (path.length && !items.some(i => isIn(i.topic, path.join("/")))) path = path.slice(0, -1);
  const at = path.join("/"), here = items.filter(i => isIn(i.topic, at)), rest = (i: Item) => at ? i.topic.slice(at.length + 1) : i.topic;
  // who searches wants to find it in the folders, too
  const isFlat = !isFree || !!wanted || !!shownKind, fits = (i: Item) => (!shownKind || kindOf.get(i.path) === shownKind) && `${rest(i)}/${i.name}`.toLowerCase().includes(wanted);
  const folders = isFlat ? [] : [...new Set(here.map(i => rest(i).split("/")[0]).filter(Boolean))].sort(compare), visible = here.filter(i => isFlat ? fits(i) : i.topic === at).sort((a, b) => compare(a.topic, b.topic) || compare(a.name, b.name));
  const parts: [Kind | "", Item[]][] = isFree ? [["", visible]] : kinds.map((k): [Kind, Item[]] => [k, all[k].filter(fits)]).filter(([, list]) => list.length);
  const order = parts.flatMap(([, list]) => list), selected = items.filter(i => picked.has(i.path)), none = () => setPicked(new Set()), pickable = isFlat ? order : here;
  const pick = (paths: string[], isOn: boolean) => setPicked(old => {
    const next = new Set(old);
    for (const p of paths) if (isOn) next.add(p); else next.delete(p);
    return next;
  });
  const enter = (to: string[]) => {
    setPath(to);
    setSearch("");
    setKind("");
  };
  const index = order.findIndex(i => i.path === seen), looked = index < 0 ? null : order[index];
  const tile = (item: Item) => {
    const k = kindOf.get(item.path)!, picture = item.picture ? <img src={fileOf(c.id, item.picture)} alt="" loading="lazy" /> : <span className="paper" aria-hidden="true">{k === "sounds" ? "♪" : k === "sprites" ? "…" : item.name.split(".").at(-1)}</span>;
    return <li key={item.path} className={picked.has(item.path) ? "picked" : ""}>
      <button className="view" aria-label={`${T.lookAt}: ${item.name}`} onClick={() => setSeen(item.path)}>{picture}</button>
      {c.canFill && <input type="checkbox" aria-label={T.pick(item.name)} checked={picked.has(item.path)} onChange={e => pick([item.path], e.target.checked)} />}
      <b title={item.name}>{item.name}</b><small>{isFree && isFlat && rest(item) ? rest(item).replaceAll("/", " / ") : sizeOf(item.size)}</small>
      <span className="both">
        {k === "sounds" && <Sound T={T} name={item.name} src={fileOf(c.id, item.path)} />}
        {c.canFill && <button className="link" onClick={() => change(item)} aria-label={`${T.changeAsset}: ${item.name}`}>{T.changeAsset}</button>}
      </span>
    </li>;
  };
  return <DropArea text={at ? T.dropInto(path.at(-1)!) : T.dropHere} onFiles={c.canFill ? files => setChosen([...chosen ?? [], ...files]) : undefined}>
    <a className="crumb" href={addressOf("collections")}>‹ {T.assets}</a>
    <div className="title"><h1>{c.name}</h1>{c.canFill && !chosen && <div className="actions">
      <button onClick={rename}>{T.renameCollection}</button>
      <button onClick={remove}>{T.deleteCollection}</button>
      <button className="main" onClick={() => setChosen([])}>{T.addToCollection}</button>
    </div>}</div>
    <p className="soft facts">{[T.collectionTypes[c.type], items.length ? T.assetCount(items.length) : T.collectionEmpty, items.length && sizeOf(c.files.reduce((n, f) => n + f.size, 0)), c.tasks && T.inTasks(c.tasks), c.everybody && T.forEverybodyTitle].filter(Boolean).join(" · ")}</p>
    {c.source && <p className="soft facts">{T.copiedFrom} <a href={placeOf(c.source).href} target="_blank" rel="noreferrer">{placeOf(c.source).text}</a>{c.canFill && !chosen && <> · <button className="link" title={T.refreshText} onClick={refresh}>{T.refreshCollection}</button></>}</p>}
    {!c.canFill && <p className="soft">{T.onlyAdmins}</p>}
    {chosen ? <Importer T={T} chosen={chosen} choose={setChosen} open={open} send={send} existing={c.files.map(f => f.path)} type={c.type} into={at} /> : <>
      {isAdmin && c.canFill && <p><label className="tick"><input type="checkbox" checked={c.everybody} onChange={e => share(e.target.checked)} />{T.shareCollection}</label></p>}
      {!items.length && c.canFill && <button className="empty" onClick={() => setChosen([])}><b>{T.addToCollection}</b><span>{T.collectionHint}</span></button>}
      {items.length > 1 && <div className="finding">
        <div className="chips" role="group" aria-label={T.assetKind}>{kinds.length > 1 && (["", ...kinds] as const).map(k =>
          <button key={k} type="button" aria-pressed={k === shownKind} onClick={() => setKind(k)}>{k ? T.assetKinds[k] : T.allKinds} <small>{k ? here.filter(i => kindOf.get(i.path) === k).length : here.length}</small></button>)}</div>
        <input type="search" className="search" aria-label={at ? T.searchIn(path.at(-1)!) : T.searchAssets} placeholder={at ? T.searchIn(path.at(-1)!) : T.searchAssets} value={search} onChange={e => setSearch(e.target.value)} />
      </div>}
      {!!path.length && <nav className="asset-path" aria-label={T.fileFolder}>{[c.name, ...path].map((name, n) => n === path.length ? <b key={n} aria-current="true">{name}</b> : <button key={n} className="link" onClick={() => enter(path.slice(0, n))}>{name}</button>)}</nav>}
      {!!items.length && !order.length && !folders.length && <p className="soft">{T.noAssetFound}</p>}
      {isFree ? !!(folders.length || visible.length) && <ul className="asset-tiles free">{folders.map(name => {
        const inside = here.filter(i => isIn(rest(i), name)), paths = inside.map(i => i.path), count = paths.filter(p => picked.has(p)).length, whole = join(at, name), pictures = inside.filter(i => i.picture).slice(0, 4);
        return <li key={whole + "/"} className={count === paths.length ? "picked folder" : "folder"}>
          <button className="view" aria-label={`${T.openFolder}: ${name}`} onClick={() => enter([...path, name])}><span className="pocket">{pictures.map(i => <img key={i.path} src={fileOf(c.id, i.picture!)} alt="" loading="lazy" />)}</span></button>
          {c.canFill && <input type="checkbox" aria-label={T.pick(name)} ref={e => { if (e) e.indeterminate = count > 0 && count < paths.length; }} checked={count === paths.length} onChange={e => pick(paths, e.target.checked)} />}
          <b title={name}>{name}</b><small>{T.fileCount(inside.length)}</small>
          {c.canFill && <span className="both"><button className="link" onClick={() => change({ path: whole + "/", name, topic: at, picture: null, size: 0 })} aria-label={`${T.changeAsset}: ${name}`}>{T.changeAsset}</button></span>}
        </li>;
      })}{visible.map(tile)}</ul> : parts.map(([part, list]) => <section key={part}>
        <h2>{T.assetKinds[part as Kind]}</h2>
        {[...new Set(list.map(i => i.topic))].sort(compare).map(topic => {
          const some = list.filter(i => i.topic === topic), paths = some.map(i => i.path), isAll = paths.every(p => picked.has(p));
          return <div key={topic} className="topic">
            {(topic || c.canFill && some.length > 1) && <h3>{topic.replaceAll("/", " / ") || T.noTopic} <small>{some.length}</small>{c.canFill && some.length > 1 && <button className="link" aria-label={`${isAll ? T.pickNone : T.pickAll}: ${topic || T.noTopic}`} onClick={() => pick(paths, !isAll)}>{isAll ? T.pickNone : T.pickAll}</button>}</h3>}
            <ul className="asset-tiles">{some.map(tile)}</ul>
          </div>;
        })}
      </section>)}
      {!!selected.length && <div className="picked-bar" role="toolbar" aria-label={T.pickedCount(selected.length)}>
        <b aria-live="polite">{T.pickedCount(selected.length)}</b>
        <div className="actions">
          {pickable.some(i => !picked.has(i.path)) && <button onClick={() => pick(pickable.map(i => i.path), true)}>{T.pickAll}</button>}
          <button onClick={async () => { if (await move(selected.map(i => ({ ...i, below: !isFlat && isIn(i.topic, at) ? rest(i) : "" })), at)) none(); }}>{isFree ? T.moveFiles : T.moveAssets}</button>
          <button onClick={async () => { if (await drop(selected)) none(); }}>{T.removeAssets}</button>
          <button onClick={none}>{T.pickNone}</button>
        </div>
      </div>}
      {looked && <Viewer T={T} item={looked} kind={kindOf.get(looked.path)!} src={fileOf(c.id, looked.picture ?? looked.path)} place={order.length > 1 ? `${index + 1} / ${order.length}` : ""} close={() => setSeen(null)} step={n => setSeen(order[(index + n + order.length) % order.length].path)} />}
    </>}
  </DropArea>;
}

/** A picture large, or a sound with a player; the arrow keys show the next one. */
function Viewer({ T, item, kind, src, place, close, step }: { T: Words; item: Item; kind: Kind; src: string; place: string; close: () => void; step: (n: number) => void }) {
  const dialog = useRef<HTMLDialogElement>(null), [size, setSize] = useState(""), isPicture = !!item.picture;
  useEffect(() => { dialog.current?.showModal(); }, []);
  useEffect(() => setSize(""), [item.path]);
  return <dialog ref={dialog} className="viewer" aria-label={item.name} onClose={close} onClick={e => { if (e.target === e.currentTarget) dialog.current?.close(); }} onKeyDown={e => {
    // in the player they go through the sound
    if (!place || e.target instanceof HTMLMediaElement || !["ArrowLeft", "ArrowRight"].includes(e.key)) return;
    e.preventDefault();
    step(e.key === "ArrowRight" ? 1 : -1);
  }}>
    <div className="shown">{isPicture ? <img key={src} src={src} alt={item.name} onLoad={e => { const { naturalWidth: w, naturalHeight: h } = e.currentTarget; if (w) setSize(`${w} × ${h}`); }} />
      : kind === "sounds" ? <audio key={src} src={src} controls aria-label={item.name} /> : <span className="paper">{item.name.split(".").at(-1)}</span>}</div>
    <div className="about"><span><b>{item.name}</b><small>{[item.topic.replaceAll("/", " / "), size, sizeOf(item.size), place].filter(Boolean).join(" · ")}</small></span>
      <span className="actions">{!!place && <><button type="button" aria-label={T.previousAsset} title={T.previousAsset} onClick={() => step(-1)}>‹</button><button type="button" aria-label={T.nextAsset} title={T.nextAsset} onClick={() => step(1)}>›</button></>}
        {kind !== "sprites" && <a href={src} download={item.name}>{T.downloadAsset}</a>}<button type="button" onClick={() => dialog.current?.close()}>{T.closeAsset}</button></span></div>
  </dialog>;
}

/** One small button instead of a whole player. */
function Sound({ T, name, src }: { T: Words; name: string; src: string }) {
  const audio = useRef<HTMLAudioElement>(null), [isOn, setOn] = useState(false);
  return <><button className="link" aria-label={`${isOn ? T.stopSound : T.playSound}: ${name}`} onClick={() => {
    const a = audio.current!;
    if (!a.paused) return a.pause();
    for (const other of document.querySelectorAll<HTMLAudioElement>(".asset-tiles audio")) other.pause();
    a.currentTime = 0;
    a.play().catch(() => setOn(false));
  }}>{isOn ? T.stopSound : T.playSound}</button>
    <audio ref={audio} preload="none" src={src} onPlay={() => setOn(true)} onPause={() => setOn(false)} onEnded={() => setOn(false)} /></>;
}

/** What has been dropped, with everything in its folders. */
async function filesIn(entry: FileSystemEntry): Promise<Chosen[]> {
  if (entry.isFile) return [{ path: entry.fullPath.slice(1), file: await new Promise((done, failed) => (entry as FileSystemFileEntry).file(done, failed)) }];
  const reader = (entry as FileSystemDirectoryEntry).createReader(), all: FileSystemEntry[] = [];
  for (;;) { // it only tells a hundred at a time
    const some = await new Promise<FileSystemEntry[]>((done, failed) => reader.readEntries(done, failed));
    if (!some.length) return (await Promise.all(all.map(filesIn))).flat();
    all.push(...some);
  }
}
