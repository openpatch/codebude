import { useMemo, useRef, useState, type DragEvent, type ReactNode } from "react";
import type { schoolWords } from "../school-words.js";
import { contentsOf } from "../lib/collections.js";
import { addressOf } from "../routes";
import { Importer, sizeOf, type Chosen, type Send } from "./import-assets";

type Words = typeof schoolWords.en;
type Kind = keyof Words["assetKinds"];
type CollectionType = keyof Words["collectionTypes"];
type Summary = { id: string; name: string; type: CollectionType; everybody: boolean; canFill: boolean; size: number; tasks: number; counts: Record<Kind, number>; pictures: string[] };
export type Item = { path: string; name: string; topic: string; picture: string | null; size: number };
type Content = { id: string; name: string; type: CollectionType; everybody: boolean; canFill: boolean; tasks: number; files: { path: string; size: number }[] };
type Open = Parameters<typeof Importer>[0]["open"];

const fileOf = (id: string, path: string) => addressOf("home") + `api/assets/${id}/${encodeURIComponent(path)}`;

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

export function Collections({ T, collections, create, git, open, send }: { T: Words; collections: Summary[]; create: () => void; git: () => void; open: Open; send: Send }) {
  const [chosen, setChosen] = useState<Chosen[] | null>(null);
  const known = useMemo(() => new Map<string, string>(collections.filter(c => c.canFill).map(c => [c.name, c.type])), [collections]);
  const groups: [string, Summary[]][] = [[T.ownCollections, collections.filter(c => !c.everybody)], [T.forEverybodyTitle, collections.filter(c => c.everybody)]];
  return <DropArea text={T.dropHere} onFiles={files => setChosen([...chosen ?? [], ...files])}>
    <div className="title"><h1>{T.assets}</h1>{!chosen && <div className="actions"><button onClick={git}>{T.withGit}</button><button onClick={() => setChosen([])}>{T.importAssets}</button><button className="main" onClick={create}>{T.newCollection}</button></div>}</div>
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

export function Collection({ T, collection: c, isAdmin, rename, share, remove, open, send, change, move, drop }: {
  T: Words; collection: Content; isAdmin: boolean; rename: () => void; share: (everybody: boolean) => void; remove: () => void; open: Open; send: Send;
  change: (item: Item) => void; move: (items: Item[]) => Promise<boolean>; drop: (items: Item[]) => Promise<boolean>;
}) {
  const [chosen, setChosen] = useState<Chosen[] | null>(null), [kind, setKind] = useState<Kind | "">(""), [search, setSearch] = useState(""), [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const all = contentsOf(c.files, c.type) as unknown as Record<Kind, Item[]>, kinds = (Object.keys(all) as Kind[]).filter(k => all[k].length), shownKind = kind && all[kind].length ? kind : "", items = kinds.flatMap(k => all[k]);
  const wanted = search.trim().toLowerCase(), shown = kinds.filter(k => !shownKind || k === shownKind).map(k => [k, all[k].filter(i => `${i.topic}/${i.name}`.toLowerCase().includes(wanted))] as const).filter(([, list]) => list.length);
  // for blocks a part for each kind; otherwise the folders, as they are
  const isFree = c.type !== "blocks", kindOf = new Map(kinds.flatMap(k => all[k].map(i => [i.path, k]))), compare = new Intl.Collator(undefined, { numeric: true }).compare, noTopic = isFree ? T.noFileFolder : T.noTopic;
  const parts: [Kind | "", Item[]][] = !isFree ? shown.map(([k, list]) => [k, list]) : shown.length ? [["", shown.flatMap(([, list]) => list).sort((a, b) => compare(a.topic, b.topic) || compare(a.name, b.name))]] : [];
  const selected = items.filter(i => picked.has(i.path)), visible = shown.flatMap(([, list]) => list), none = () => setPicked(new Set());
  const pick = (paths: string[], isOn: boolean) => setPicked(old => {
    const next = new Set(old);
    for (const p of paths) if (isOn) next.add(p); else next.delete(p);
    return next;
  });
  return <DropArea text={T.dropHere} onFiles={c.canFill ? files => setChosen([...chosen ?? [], ...files]) : undefined}>
    <a className="crumb" href={addressOf("collections")}>‹ {T.assets}</a>
    <div className="title"><h1>{c.name}</h1>{c.canFill && !chosen && <div className="actions">
      <button onClick={rename}>{T.renameCollection}</button>
      <button onClick={remove}>{T.deleteCollection}</button>
      <button className="main" onClick={() => setChosen([])}>{T.addToCollection}</button>
    </div>}</div>
    <p className="soft facts">{[T.collectionTypes[c.type], items.length ? T.assetCount(items.length) : T.collectionEmpty, items.length && sizeOf(c.files.reduce((n, f) => n + f.size, 0)), c.tasks && T.inTasks(c.tasks), c.everybody && T.forEverybodyTitle].filter(Boolean).join(" · ")}</p>
    {!c.canFill && <p className="soft">{T.onlyAdmins}</p>}
    {chosen ? <Importer T={T} chosen={chosen} choose={setChosen} open={open} send={send} existing={c.files.map(f => f.path)} type={c.type} /> : <>
      {isAdmin && c.canFill && <p><label className="tick"><input type="checkbox" checked={c.everybody} onChange={e => share(e.target.checked)} />{T.shareCollection}</label></p>}
      {!items.length && c.canFill && <button className="empty" onClick={() => setChosen([])}><b>{T.addToCollection}</b><span>{T.collectionHint}</span></button>}
      {items.length > 1 && <div className="finding">
        <div className="chips" role="group" aria-label={T.assetKind}>{kinds.length > 1 && (["", ...kinds] as const).map(k =>
          <button key={k} type="button" aria-pressed={k === shownKind} onClick={() => setKind(k)}>{k ? T.assetKinds[k] : T.allKinds} <small>{k ? all[k].length : items.length}</small></button>)}</div>
        <input type="search" className="search" aria-label={T.searchAssets} placeholder={T.searchAssets} value={search} onChange={e => setSearch(e.target.value)} />
      </div>}
      {!!items.length && !shown.length && <p className="soft">{T.noAssetFound}</p>}
      {parts.map(([part, list]) => <section key={part}>
        {part && <h2>{T.assetKinds[part]}</h2>}
        {[...new Set(list.map(i => i.topic))].map(topic => {
          const some = list.filter(i => i.topic === topic), paths = some.map(i => i.path), isAll = paths.every(p => picked.has(p));
          return <div key={topic} className="topic">
            {(topic || c.canFill && some.length > 1) && <h3>{topic.replaceAll("/", " / ") || noTopic} <small>{some.length}</small>{c.canFill && some.length > 1 && <button className="link" aria-label={`${isAll ? T.pickNone : T.pickAll}: ${topic || noTopic}`} onClick={() => pick(paths, !isAll)}>{isAll ? T.pickNone : T.pickAll}</button>}</h3>}
            <ul className="asset-tiles">{some.map(item => [item, kindOf.get(item.path)!] as const).map(([item, k]) => <li key={item.path} className={picked.has(item.path) ? "picked" : ""}>
              <label className="view">
                {c.canFill && <input type="checkbox" aria-label={T.pick(item.name)} checked={picked.has(item.path)} onChange={e => pick([item.path], e.target.checked)} />}
                {item.picture ? <img src={fileOf(c.id, item.picture)} alt="" loading="lazy" /> : <span className="paper" aria-hidden="true">{k === "sounds" ? "♪" : k === "sprites" ? "…" : item.name.split(".").at(-1)}</span>}
              </label>
              <b title={item.name}>{item.name}</b><small>{sizeOf(item.size)}</small>
              <span className="both">
                {k === "sounds" && <Sound T={T} name={item.name} src={fileOf(c.id, item.path)} />}
                {c.canFill && <button className="link" onClick={() => change(item)} aria-label={`${T.changeAsset}: ${item.name}`}>{T.changeAsset}</button>}
              </span>
            </li>)}</ul>
          </div>;
        })}
      </section>)}
      {!!selected.length && <div className="picked-bar" role="toolbar" aria-label={T.pickedCount(selected.length)}>
        <b aria-live="polite">{T.pickedCount(selected.length)}</b>
        <div className="actions">
          {selected.length < visible.length && <button onClick={() => pick(visible.map(i => i.path), true)}>{T.pickAll}</button>}
          <button onClick={async () => { if (await move(selected)) none(); }}>{isFree ? T.moveFiles : T.moveAssets}</button>
          <button onClick={async () => { if (await drop(selected)) none(); }}>{T.removeAssets}</button>
          <button onClick={none}>{T.pickNone}</button>
        </div>
      </div>}
    </>}
  </DropArea>;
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
