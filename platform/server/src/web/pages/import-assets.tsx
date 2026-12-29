import { useEffect, useMemo, useRef, useState } from "react";
import type { schoolWords } from "../school-words.js";
import { MOST_FILES, aroundOf, join, kindsFor, nameFor, placesOf, planImport } from "../lib/collections.js";

type Words = typeof schoolWords.en;
export type Chosen = { path: string; file: File };
type Source = { path: string; size: number; type?: string; read: () => Promise<Uint8Array>; blob: () => Blob };
type Opened = { sources: Source[]; broken: string[] };
type Row = { key: string; collection: string; type: string; medium: "picture" | "sound" | "sprite" | "other"; kind: string; topic: string; files: { name: string; sprite: string; source: Source }[]; sprite?: string; isOff?: boolean };
type Place = { collection: string; type: string; path: string; source: Source };
/** Sends the files; false if not all of them have arrived. */
export type Send = (places: Place[], isReplacing: boolean, progress: (sent: number) => void) => Promise<boolean>;

export const sizeOf = (bytes: number) => bytes < 1e6 ? `${Math.ceil(bytes / 1e3)} kB` : `${(bytes / 1e6).toFixed(1)} MB`;

/** Many files at once: what they are is suggested, and can be changed before anything is sent. `existing`: what is in the collection; without it, new collections are made. `known`: the names of those there are, and what they are for. `type`: what this one is for. `into`: the folder that is open. */
export function Importer({ T, chosen, choose, open, send, existing, type, into = "", known = new Map() }: {
  T: Words; chosen: Chosen[]; choose: (files: Chosen[] | null) => void; open: (files: Chosen[]) => Promise<Opened>; send: Send; existing?: string[]; type?: string; into?: string; known?: Map<string, string>;
}) {
  const isNew = !existing, files = useRef<HTMLInputElement>(null), folder = useRef<HTMLInputElement>(null);
  const [opened, setOpened] = useState<Opened>({ sources: [], broken: [] }), [isOpening, setOpening] = useState(false), [changes, setChanges] = useState<Record<string, Partial<Row>>>({});
  const [isSplit, setSplit] = useState(true), [name, setName] = useState<string | null>(null), [isReplacing, setReplacing] = useState(false), [wanted, setWanted] = useState(""), [sent, setSent] = useState<number | null>(null);
  // only what is new is opened: archives can be large
  const done = useRef(0);
  useEffect(() => {
    if (chosen.length <= done.current) return;
    const some = chosen.slice(done.current);
    done.current = chosen.length;
    setOpening(true);
    open(some).then(found => setOpened(old => ({ sources: [...old.sources, ...found.sources], broken: [...old.broken, ...found.broken] }))).finally(() => setOpening(false));
  }, [chosen]);
  const title = name ?? nameFor(aroundOf(opened.sources)), given = type ?? known.get(title.trim()) ?? (wanted || null);
  const plan = useMemo(() => planImport(opened.sources, { isSplit: isNew && isSplit, isInside: !isNew, typeOf: (n: string) => n ? known.get(n) : given }), [opened, isNew, isSplit, given, known]) as unknown as { rows: Row[]; skipped: { path: string; why: "large" | "unfit" }[]; folders: string[] };
  const canSplit = isNew && plan.folders.length > 1, rows = plan.rows.map(r => ({ ...r, ...changes[r.key] }));
  const isMany = canSplit && isSplit, places = (placesOf(rows.filter(r => !r.isOff)) as Place[]).map(p => ({ ...p, path: join(into, p.path), collection: isNew ? isMany && p.collection || title.trim() : "" }));
  const there = new Set(existing), doubles = places.filter(p => there.has(p.path)).length, collections = [...new Set(places.map(p => p.collection))], isKnown = isNew && collections.some(c => known.has(c)), restType = rows.find(r => !r.collection)?.type;
  const count = isReplacing || !doubles ? places.length : places.length - doubles, needsName = isNew && collections.includes(""), isFull = !isNew && there.size + places.length - doubles > MOST_FILES || isNew && collections.some(c => places.filter(p => p.collection === c).length > MOST_FILES);
  const edit = (key: string, change: Partial<Row>) => setChanges(old => ({ ...old, [key]: { ...old[key], ...change } })), isBusy = sent !== null;
  const add = (input: HTMLInputElement) => {
    choose([...chosen, ...[...input.files ?? []].map(file => ({ path: file.webkitRelativePath || file.name, file }))]);
    input.value = "";
  };
  const skipped = [...plan.skipped.map(s => `${s.path}: ${T.whySkipped[s.why]}`), ...opened.broken.map(p => `${p}: ${T.whySkipped.broken}`)];
  return <section className="importer" aria-label={T.importTitle}>
    <div className="drop-zone" data-is-small={!!rows.length || undefined}>
      {!rows.length && <><b>{isOpening ? T.opening : T.dropHere}</b><p>{T.importText}</p>{into && <p><b>{T.intoFolder(into.replaceAll("/", " / "))}</b></p>}</>}
      <div className="actions">
        <button type="button" disabled={isBusy} className={rows.length ? "" : "main"} onClick={() => files.current?.click()}>{T.chooseFiles}</button>
        <button type="button" disabled={isBusy} onClick={() => folder.current?.click()}>{T.chooseFolder}</button>
        {!rows.length && <button type="button" onClick={() => choose(null)}>{T.cancel}</button>}
        {!!rows.length && into && <span className="soft">{T.intoFolder(into.replaceAll("/", " / "))}</span>}
        {!!rows.length && isOpening && <span className="soft">{T.opening}</span>}
      </div>
      <input ref={files} type="file" hidden multiple aria-label={T.chooseFiles} onChange={e => add(e.target)} />
      <input ref={folder} type="file" hidden multiple aria-label={T.chooseFolder} {...{ webkitdirectory: "" }} onChange={e => add(e.target)} />
    </div>
    {!!rows.length && <>
      {isNew && <div className="into">
        {canSplit && <label className="tick"><input type="checkbox" disabled={isBusy} checked={isSplit} onChange={e => { setSplit(e.target.checked); setChanges({}); }} />{T.splitFolders(plan.folders.length)}</label>}
        {(!isMany || places.some(p => p.collection === title.trim())) && <label><span>{isMany ? T.restName : T.collectionName}</span><input value={title} maxLength={60} disabled={isBusy} onChange={e => setName(e.target.value)} /></label>}
        {restType && <label><span>{T.collectionType}</span><select value={restType} disabled={isBusy || known.has(title.trim())} onChange={e => { setWanted(e.target.value); setChanges({}); }}>{(Object.keys(T.collectionTypes) as (keyof Words["collectionTypes"])[]).map(t => <option key={t} value={t}>{T.collectionTypes[t]}</option>)}</select></label>}
      </div>}
      <ul className="import-rows">{rows.map((r, n) => <li key={r.key} className={r.isOff ? "off" : ""}>
        {isMany && (n === 0 || rows[n - 1].collection !== r.collection) && <h3>{r.collection || title || T.restName}{known.has(r.collection || title.trim()) && <small> {T.isThere}</small>}</h3>}
        <input type="checkbox" aria-label={T.takeRow(r.files.length, r.topic)} checked={!r.isOff} disabled={isBusy} onChange={e => edit(r.key, { isOff: !e.target.checked })} />
        <Preview row={r} />
        <span className="names"><b>{r.medium === "sprite" ? T.spriteCount(new Set(r.files.map(f => f.sprite)).size) : T.fileCount(r.files.length)}</b>
          <small>{[...new Set(r.files.map(f => f.sprite || f.name))].slice(0, 4).join(", ")}{new Set(r.files.map(f => f.sprite || f.name)).size > 4 && " …"}</small></span>
        {r.type === "blocks" && <label><span>{T.assetKind}</span>{kindsFor(r.medium)!.length > 1
          ? <select value={r.kind} disabled={isBusy || r.isOff} onChange={e => edit(r.key, { kind: e.target.value, sprite: r.sprite ?? (r.topic.split("/").at(-1) || r.files[0].name.replace(/\.\w+$/, "").replace(/[\s_-]*\d+$/, "")) })}>{kindsFor(r.medium)!.map((k: string) => <option key={k} value={k}>{T.importKinds[k as keyof Words["importKinds"]]}</option>)}</select>
          : <output>{T.importKinds[(r.medium === "sprite" ? "whole" : r.kind) as keyof Words["importKinds"]]}</output>}</label>}
        {r.kind === "sprite" && <label><span>{T.assetName}</span><input value={r.sprite ?? ""} maxLength={60} disabled={isBusy || r.isOff} onChange={e => edit(r.key, { sprite: e.target.value })} /></label>}
        <label><span>{r.type === "blocks" ? T.topic : T.fileFolder}</span><input value={r.topic} maxLength={80} placeholder={r.type === "blocks" ? T.noTopic : T.noFileFolder} disabled={isBusy || r.isOff} onChange={e => edit(r.key, { topic: e.target.value })} /></label>
      </li>)}</ul>
    </>}
    {!!skipped.length && <details className="skipped"><summary>{T.skipped(skipped.length)}</summary><ul>{skipped.slice(0, 200).map(s => <li key={s}>{s}</li>)}</ul></details>}
    {!!rows.length && <div className="import-end">
      {(!!doubles || isKnown) && <label className="tick"><input type="checkbox" disabled={isBusy} checked={isReplacing} onChange={e => setReplacing(e.target.checked)} />{doubles ? T.replaceDoubles(doubles) : T.replaceSame}</label>}
      {isFull && <p className="notice">{T.tooManyAssets(MOST_FILES)}</p>}
      {isBusy && <progress value={sent} max={places.length} aria-label={T.sending(sent, places.length)} />}
      <div className="actions">
        <button type="button" className="main" disabled={isBusy || isOpening || !count || needsName || isFull} onClick={async () => {
          setSent(0);
          if (await send(places, isReplacing, setSent)) choose(null);
          setSent(null);
        }}>{isBusy ? T.sending(sent, places.length) : isMany ? T.importInto(count, collections.length) : T.importCount(count)}</button>
        <button type="button" disabled={isBusy} onClick={() => choose(null)}>{T.cancel}</button>
        <span className="soft">{sizeOf(places.reduce((n, p) => n + p.source.size, 0))}</span>
      </div>
    </div>}
  </section>;
}

function Preview({ row }: { row: Row }) {
  const pictures = useMemo(() => row.files.filter(f => /\.(svg|png|jpe?g|gif|bmp)$/i.test(f.name)).slice(0, 3), [row.files]), [urls, setUrls] = useState<string[]>([]);
  useEffect(() => {
    const made = pictures.map(f => URL.createObjectURL(f.source.blob()));
    setUrls(made);
    return () => made.forEach(u => URL.revokeObjectURL(u));
  }, [pictures]);
  return <span className="samples" aria-hidden="true">{pictures.length ? urls.map(u => <img key={u} src={u} alt="" />) : <span className="paper">{row.medium === "sound" ? "♪" : row.files[0].name.split(".").at(-1)}</span>}</span>;
}
