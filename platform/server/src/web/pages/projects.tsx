import { useState, type ReactNode } from "react";
import { paths, TYPES } from "../lib/types.js";

export type Kind = keyof typeof TYPES;
type Card = { type: Kind; title: string; about: string; action: string | (() => void) };
type Words = {
  types: Record<Kind, [string, string]>;
  make: string; subtitle: string; yours: string; examples: string; everything: string;
  searchProjects: string; nothingFound: string; noProjects: string; open: string; openCard: string;
  openFolder: string; folderCard: string; backUp: string; onlyHere: (count: number) => string;
};
type Props = {
  T: Words; account: boolean; projects: Card[]; examples: Card[]; endangered: number;
  create: (type: Kind) => void; open: () => void; folder?: () => void; backup: () => void;
  filter: string; saveFilter: (type: string) => void; first?: ReactNode; more?: { text: string; action: () => void };
};
const kinds = Object.keys(TYPES) as Kind[];

export function TypeIcon({ type }: { type: Kind }) {
  return <span className="type-icon" data-type={type}><svg className="icon" viewBox="0 0 24 24"
    aria-hidden="true" dangerouslySetInnerHTML={{ __html: paths[type] }} /></span>;
}

function ProjectCard({ type, title, about, action }: Card) {
  const body = <><TypeIcon type={type} /><span><b>{title}</b><small>{about}</small></span></>;
  return typeof action === "string" ? <a className="with-icon" href={action}>{body}</a>
    : <button className="with-icon" type="button" onClick={action}>{body}</button>;
}

export function Projects({ T, account, projects, examples, endangered, create, open, folder, backup, filter, saveFilter, first, more }: Props) {
  const [search, setSearch] = useState("");
  const [choice, setChoice] = useState(Object.hasOwn(TYPES, filter) ? filter : "");
  const found = projects.filter(p => p.title.toLowerCase().includes(search.trim().toLowerCase()));
  const Title = account ? "h2" : "h1";
  return <>
    <section className="making">
      <Title>{T.make}</Title>
      {!account && <p className="soft">{T.subtitle}</p>}
      <div className="tiles">{kinds.map(type =>
        <button key={type} type="button" data-type={type} onClick={() => create(type)}>
          <TypeIcon type={type} /><b>{T.types[type][0]}</b><small>{T.types[type][1]}</small>
        </button>)}</div>
    </section>
    {endangered > 0 && <p className="notice">{T.onlyHere(endangered)} <button onClick={backup}>{T.backUp}</button></p>}
    {first}
    <div className="title"><h2>{T.yours}</h2><div className="actions">
      {projects.length > 8 && <input type="search" className="search" aria-label={T.searchProjects}
        placeholder={T.searchProjects} value={search} onChange={e => setSearch(e.target.value)} />}
      <button type="button" onClick={open} title={T.openCard}>{T.open.replace(/ \(.*/, "")}</button>
      {folder && <button type="button" onClick={folder} title={T.folderCard}>{T.openFolder.replace(" …", "")}</button>}
      {more && <button type="button" onClick={more.action}>{more.text}</button>}
    </div></div>
    <div className="cards yours">{found.map(p => <ProjectCard key={String(p.action)} {...p} />)}</div>
    <p className="soft" hidden={!!found.length}>{projects.length ? T.nothingFound : T.noProjects}</p>
    <div className="title"><h2>{T.examples}</h2><div className="chips" role="group" aria-label={T.examples}>
      {(["", ...kinds] as const).map(type => <button key={type} type="button" aria-pressed={type === choice}
        onClick={() => { setChoice(type); saveFilter(type); }}>{type ? T.types[type][0] : T.everything}</button>)}
    </div></div>
    <div className="cards examples">{examples.filter(p => !choice || p.type === choice)
      .map(p => <ProjectCard key={p.type + p.title} {...p} />)}</div>
  </>;
}
