import { Fragment, useState } from "react";
import type { schoolWords } from "../school-words.js";
import { addressOf } from "../routes";
import { TypeIcon, type Kind } from "./projects";

type Words = typeof schoolWords.en;
type Item = {
  title: string; path: string; type: Kind; uses: { className: string; isNewer: boolean }[];
  problems: { code: keyof Words["itemProblems"]; file: string; other: string }[];
};
type Props = {
  T: Words; tasks: Item[]; isAvailable: boolean; typeName: (kind: Kind) => string;
  create: () => void; git: () => void; assign: (task: Item) => void;
};

export function Library({ T, tasks, isAvailable, typeName, create, git, assign }: Props) {
  const [query, setQuery] = useState("");
  const found = tasks.filter(t => [t.title, t.path, typeName(t.type)].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  const groups = Map.groupBy(found.toSorted((a, b) => a.path.localeCompare(b.path, undefined, { numeric: true })),
    t => t.path.split("/").slice(0, -1).join("/"));
  return <>
    <div className="title"><h1>{T.library}</h1><div className="actions">{isAvailable && <>
      {tasks.length > 8 && <input type="search" className="search" placeholder={T.searchTasks} aria-label={T.searchTasks}
        value={query} onChange={e => setQuery(e.target.value)} />}
      <button className="main" onClick={create}>{T.newTask}</button>
      <button onClick={git}>{T.withGit}</button>
    </>}</div></div>
    {!isAvailable ? <p className="notice">{T.problems.git}</p> : <>
      <p className="soft">{T.libraryText}</p>
      <div className="library">{[...groups].map(([folder, items]) =>
        <Fragment key={folder}><h2>{folder || T.noFolder}</h2><ul>{items.map(t => {
          const newer = t.uses.filter(u => u.isNewer).map(u => u.className);
          return <li key={t.path}>
            <TypeIcon type={t.type} />
            <span className="what">
              <a href={addressOf("item", "", { path: t.path })}>{t.title}</a>
              <small>{[t.path.split("/").at(-1), t.uses.length && T.usedIn([...new Set(t.uses.map(u => u.className))].join(", "))].filter(Boolean).join(" · ")}</small>
              {t.problems.map((x, i) => <small key={i} className="over">{T.itemProblems[x.code](x.file, x.other)}</small>)}
              {!!newer.length && <small className="over">{T.olderIn([...new Set(newer)].join(", "))}</small>}
            </span>
            <button onClick={() => assign(t)}>{T.assign}</button>
          </li>;
        })}</ul></Fragment>)}</div>
      {!found.length && <p className="soft">{tasks.length ? T.nothingFound : T.libraryEmpty}</p>}
    </>}
  </>;
}
