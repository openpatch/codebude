import { useEffect, useRef, useState } from "react";
import { addressOf } from "../routes";
import type { schoolWords } from "../school-words.js";
import { Icon } from "../components/layout";

type Exhibit = { id: string; name: string; picture?: string; author?: string; user: string; isPublic?: boolean };
type Studio = { id: string; name: string; n?: number; isClass?: boolean; isPrivate?: boolean; isMine?: boolean; text?: string };
type Results = { items: Exhibit[]; more: boolean };
type GalleryData = Results & { studio?: Studio; studios: Studio[]; classes: Studio[]; waiting: Exhibit[] };
type Labels = { T: typeof schoolWords.en; nameOf: (id: string, author: string) => string };

function Exhibits({ items, T, nameOf }: Labels & { items: Exhibit[] }) {
  return <div className="exhibits">{items.map(e =>
    <a key={e.id} className="exhibit" href={addressOf("gallery", e.id)}>
      {e.picture ? <img src={e.picture} loading="lazy" alt="" /> : <span className="no-picture" aria-hidden="true">&gt;_</span>}
      <b>{e.name}</b>
      <small>{[e.author && T.by(nameOf(e.user, e.author)), e.isPublic && T.isPublic].filter(Boolean).join(" · ")}</small>
    </a>)}</div>;
}

export function Featured({ items, ...labels }: Labels & { items: Exhibit[] }) {
  return <>
    <div className="title"><h2>{labels.T.fromGallery}</h2>
      {items.length > 8 && <a className="back" href={addressOf("gallery")}>{labels.T.toGallery}</a>}
    </div>
    <Exhibits {...labels} items={items.slice(0, 8)} />
  </>;
}

type Props = Labels & {
  initial: GalleryData; guest: boolean; student: boolean;
  search: (text: string, from: number) => Promise<Results | undefined>;
  edit: () => void; remove: () => void;
};

export function Gallery({ initial, guest, student, search, edit, remove, ...labels }: Props) {
  const { T } = labels, { studio, classes, studios, waiting } = initial;
  const [results, setResults] = useState<Results>(initial);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const turn = useRef(0);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => { clearTimeout(timer.current); turn.current++; }, []);

  async function load(text: string, append: boolean) {
    const mine = ++turn.current;
    setBusy(true);
    const next = await search(text, append ? results.items.length : 0);
    if (mine !== turn.current) return;
    if (next) setResults(append ? { ...next, items: [...results.items, ...next.items] } : next);
    setBusy(false);
  }

  const links: Studio[] = [{ id: "", name: guest ? T.allProjects : T.everybody },
    ...classes.map(c => ({ ...c, isClass: true })), ...studios];
  return <>
    <div className="title">
      <h1>{studio?.isClass ? T.studioOf(studio.name) : studio?.name ?? T.gallery}</h1>
      <div className="actions">
        <input type="search" placeholder={T.search} aria-label={T.search} maxLength={60} value={query} onChange={e => {
          const value = e.target.value;
          setQuery(value);
          turn.current++;
          setBusy(true);
          clearTimeout(timer.current);
          timer.current = window.setTimeout(() => load(value, false), 250);
        }} />
        {!guest && !student && (studio?.isMine ? <>
          <button type="button" onClick={edit}>{T.editStudio}</button>
          <button type="button" onClick={remove}>{T.deleteStudio}</button>
        </> : !studio && <button type="button" onClick={edit}>{T.newStudio}</button>)}
      </div>
    </div>
    {studio?.isClass ? <p className="soft">{T.classStudioText(student)}</p>
      : studio ? studio.text && <p className="words">{studio.text}</p>
      : <p className="soft">{guest ? T.guestText : T.galleryText(student)}</p>}
    {!studio && waiting.length > 0 && <section className="waiting-room">
      <h2>{T.requests(waiting.length)}</h2><Exhibits items={waiting} {...labels} />
    </section>}
    {links.length > 1 && <nav className="studios" aria-label={T.studios}>{links.map(link =>
      <a key={link.id} href={link.id ? addressOf("studios", link.id) : addressOf("gallery")}
        title={link.isClass ? T.studioOf(link.name) : undefined} aria-current={link.id === (studio?.id ?? "") ? "page" : undefined}>
        {link.isClass ? <Icon name="people" /> : link.isPrivate && <span className="lock" title={T.isPrivate} role="img" aria-label={T.isPrivate}>🔒 </span>}
        {link.name}{link.n !== undefined && <small> {link.n}</small>}
      </a>)}</nav>}
    <Exhibits items={results.items} {...labels} />
    {!results.items.length && <p className="soft">{query.trim() ? T.nothingFound : studio ? T.studioEmpty : T.galleryEmpty}</p>}
    <p className="actions"><button type="button" disabled={busy} hidden={!results.more} onClick={() => load(query, true)}>{T.more}</button></p>
  </>;
}
