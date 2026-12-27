import { useEffect, useState } from "react";
import { addressOf } from "../routes";
import type { schoolWords } from "../school-words.js";
import { stateOf } from "../lib/progress.js";

type Words = typeof schoolWords.en;
type Work = { received: number; progress?: { all: number; passed: number; at: number } };
type Student = { id: string; name: string; work: Work | null; submission: { id: string; time: number; state: string } | null };
type Snapshot = { now: number; students: Student[]; title: string; due?: number; id: string; class: string; className: string };
type Props = {
  T: Words; initial: Snapshot; language: string; nameOf: (s: Student) => string;
  time: (value: number) => string; load: () => Promise<Snapshot>;
};
const kinds = ["open", "working", "quiet", "ready", "away", "new", "accepted"] as const;

function Progress({ T, work }: { T: Words; work: Work }) {
  const { progress, received } = work;
  if (!progress?.all) return <small className="soft">{T.noTestsYet}</small>;
  const old = received > progress.at;
  return <div className={old ? "progress old" : "progress"} title={old ? T.changedSince : ""}>
    <span className="bar" aria-hidden="true"><span style={{ width: 100 * progress.passed / progress.all + "%" }} /></span>
    <small>{T.tests(progress)}{old ? " · " + T.changedSince : ""}</small>
  </div>;
}

export function Live({ T, initial, language, nameOf, time, load }: Props) {
  const [found, setFound] = useState(initial);
  const [lost, setLost] = useState(false);
  const [wanted, setWanted] = useState<string>("");
  useEffect(() => {
    let active = true;
    setFound(initial);
    const poll = async () => {
      if (!document.hidden) {
        try {
          const next = await load();
          if (active) { setFound(next); setLost(false); }
        } catch { if (active) setLost(true); }
      }
      if (active) timer = window.setTimeout(poll, 5000);
    };
    let timer = window.setTimeout(poll, 5000);
    return () => { active = false; clearTimeout(timer); };
  }, [initial, load]);
  const all = found.students.map(s => ({ ...s, state: stateOf(T, s, found.now), shown: nameOf(s) }))
    .sort((a, b) => a.shown.localeCompare(b.shown, language, { numeric: true }));
  const shown = all.filter(s => !wanted || s.state.kind === wanted);
  return <>
    <div className="title"><h1>{found.title}</h1><div className="actions">
      <a className="back" href={addressOf("tasks", found.id)}>{T.editTask}</a>
      <a className="back" href={addressOf("classes", found.class)}>{found.className}</a>
    </div></div>
    <p className="soft">{[T.liveText, found.due && T.until(time(found.due))].filter(Boolean).join(" · ")}</p>
    {lost && <p className="notice">{T.offline}</p>}
    <div className="chips" role="group" aria-label={T.live}>
      {(["", ...kinds] as const).map(kind => {
        const count = kind ? all.filter(s => s.state.kind === kind).length : all.length;
        return (!kind || kind === wanted || count > 0) && <button key={kind} aria-pressed={kind === wanted}
          onClick={() => setWanted(kind)}>{kind ? T.liveKinds[kind] : T.wholeClass} <b>{count}</b></button>;
      })}
    </div>
    <div className="live-grid">{shown.map(s => {
      const body = <><b>{s.shown}</b><span>{s.state.text}</span>{s.work && <Progress work={s.work} T={T} />}</>;
      const className = "tile " + s.state.kind;
      const href = s.submission && (s.state.kind === "new" || s.state.kind === "accepted")
        ? addressOf("submissions", s.submission.id) : s.work && addressOf("work", found.id + "/" + s.id);
      return href ? <a key={s.id} className={className} href={href}>{body}</a>
        : <div key={s.id} className={className}>{body}</div>;
    })}</div>
    {!shown.length && <p className="soft">{all.length ? T.nothingFound : T.noStudents}</p>}
  </>;
}
