import { useRef, useState, type DragEvent } from "react";
import type { schoolWords } from "../school-words.js";
import { contentsOf } from "../lib/collections.js";
import { addressOf } from "../routes";

type Words = typeof schoolWords.en;
type Kind = keyof Words["assetKinds"];
type Summary = { id: string; name: string; everybody: boolean; canFill: boolean; size: number; tasks: number; counts: Record<Kind, number>; pictures: string[] };
type Item = { path: string; name: string; topic: string; picture: string | null; size: number };
type Content = { id: string; name: string; everybody: boolean; canFill: boolean; tasks: number; files: { path: string; size: number }[] };

const fileOf = (id: string, path: string) => addressOf("home") + `api/assets/${id}/${encodeURIComponent(path)}`;
const sizeOf = (bytes: number) => bytes < 1e6 ? `${Math.ceil(bytes / 1e3)} kB` : `${(bytes / 1e6).toFixed(1)} MB`;

export function Collections({ T, collections, create }: { T: Words; collections: Summary[]; create: () => void }) {
  const groups: [string, Summary[]][] = [[T.ownCollections, collections.filter(c => !c.everybody)], [T.forEverybodyTitle, collections.filter(c => c.everybody)]];
  return <>
    <div className="title"><h1>{T.assets}</h1><div className="actions"><button className="main" onClick={create}>{T.newCollection}</button></div></div>
    <p className="soft">{T.assetsText}</p>
    {!collections.length && <p className="soft">{T.assetsEmpty}</p>}
    {groups.map(([title, list]) => !!list.length && <section className="library" key={title}><h2>{title}</h2><ul>{list.map(c =>
      <li key={c.id}>
        <span className="what">
          <a href={addressOf("collections", c.id)}>{c.name}</a>
          <small>{[...(Object.keys(c.counts) as Kind[]).filter(k => c.counts[k]).map(k => `${T.assetKinds[k]}: ${c.counts[k]}`), c.size ? sizeOf(c.size) : T.collectionEmpty, c.tasks && T.inTasks(c.tasks)].filter(Boolean).join(" · ")}</small>
        </span>
        <span className="glimpse" aria-hidden="true">{c.pictures.map(p => <img key={p} src={fileOf(c.id, p)} alt="" loading="lazy" />)}</span>
      </li>)}</ul></section>)}
  </>;
}

export function Collection({ T, collection: c, isAdmin, rename, share, remove, add, addFolder, change, drop }: {
  T: Words; collection: Content; isAdmin: boolean; rename: () => void; share: (everybody: boolean) => void; remove: () => void;
  add: () => void; addFolder: (files: { path: string; file: File }[]) => void; change: (item: Item, kind: Kind) => void; drop: (item: Item) => void;
}) {
  const folder = useRef<HTMLInputElement>(null), [isOver, setOver] = useState(false), found = contentsOf(c.files) as unknown as Record<Kind, Item[]>;
  const dropped = async (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    const entries = [...e.dataTransfer.items].map(i => i.webkitGetAsEntry()).filter(x => x !== null);
    addFolder((await Promise.all(entries.map(filesIn))).flat());
  };
  return <div className={`collection${isOver ? " over-it" : ""}`} {...c.canFill ? {
    onDragOver: (e: DragEvent) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setOver(true); } }, onDragLeave: () => setOver(false), onDrop: dropped,
  } : {}}>
    <div className="title"><h1>{c.name}</h1><a className="back" href={addressOf("collections")}>{T.assets}</a></div>
    {c.canFill ? <>
      <div className="actions">
        <button className="main" onClick={add}>{T.addToCollection}</button>
        <button onClick={() => folder.current?.click()}>{T.addFolder}</button>
        <button onClick={rename}>{T.renameCollection}</button>
        <button onClick={remove}>{T.deleteCollection}</button>
        <input ref={folder} type="file" hidden multiple {...{ webkitdirectory: "" }} onChange={e => {
          addFolder([...e.target.files ?? []].map(file => ({ path: file.webkitRelativePath || file.name, file })));
          e.target.value = "";
        }} />
      </div>
      <p className="soft">{T.collectionHint}</p>
    </> : <p className="soft">{T.onlyAdmins}</p>}
    {isAdmin && c.canFill ? <p><label className="tick"><input type="checkbox" checked={c.everybody} onChange={e => share(e.target.checked)} />{T.shareCollection}</label></p>
      : c.everybody && c.canFill && <p className="soft">{T.forEverybodyTitle}</p>}
    {(Object.keys(found) as Kind[]).filter(k => found[k].length).map(kind => <section key={kind}>
      <h2>{T.assetKinds[kind]}</h2>
      <ul className="asset-tiles">{found[kind].map(item => <li key={item.path}>
        {item.picture ? <img src={fileOf(c.id, item.picture)} alt="" loading="lazy" /> : kind === "sounds" ? <audio controls preload="none" src={fileOf(c.id, item.path)} aria-label={item.name} /> : <span className="paper" aria-hidden="true">{item.name.split(".").at(-1)}</span>}
        <b title={item.name}>{item.name}</b><small>{[item.topic, sizeOf(item.size)].filter(Boolean).join(" · ")}</small>
        {c.canFill && <span className="both"><button className="link" onClick={() => change(item, kind)} aria-label={`${T.changeAsset}: ${item.name}`}>{T.changeAsset}</button>
          <button className="link" onClick={() => drop(item)} aria-label={`${T.remove}: ${item.name}`}>{T.remove}</button></span>}
      </li>)}</ul></section>)}
    {!c.files.length && <p className="soft">{T.collectionEmpty}</p>}
  </div>;
}

/** What has been dropped, with everything in its folders. */
async function filesIn(entry: FileSystemEntry): Promise<{ path: string; file: File }[]> {
  if (entry.isFile) return [{ path: entry.fullPath.slice(1), file: await new Promise((done, failed) => (entry as FileSystemFileEntry).file(done, failed)) }];
  const reader = (entry as FileSystemDirectoryEntry).createReader(), all: FileSystemEntry[] = [];
  for (;;) { // it only tells a hundred at a time
    const some = await new Promise<FileSystemEntry[]>((done, failed) => reader.readEntries(done, failed));
    if (!some.length) return (await Promise.all(all.map(filesIn))).flat();
    all.push(...some);
  }
}
