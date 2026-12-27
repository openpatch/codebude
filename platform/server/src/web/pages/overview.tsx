import { Fragment } from "react";
import type { schoolWords } from "../school-words.js";
import { addressOf } from "../routes";

type Words = typeof schoolWords.en;
type Classroom = { id: string; name: string };
type TeacherClass = Classroom & { students: number; tasks: number; waiting: number };
type Task = { id: string; title: string; due?: number; state?: keyof Words["states"]; begun: boolean };
type StudentClass = Classroom & { teacher: string; tasks: Task[] };
type Overview = { T: Words; user: string };

export function TeacherOverview({ T, user, classes, waiting, create }: Overview & {
  classes: TeacherClass[]; waiting: number; create: () => void;
}) {
  return <>
    <h1>{T.welcome(user)}</h1>
    {waiting > 0 && <p className="notice">{T.requests(waiting)} <a href={addressOf("gallery")}>{T.look}</a></p>}
    <div className="title"><h2>{T.classes}</h2><div className="actions">
      <button type="button" className={classes.length ? "" : "main"} onClick={create}>{T.newClass}</button>
    </div></div>
    {classes.length ? <div className="cards">{classes.map(c =>
      <a key={c.id} className={c.waiting ? "waiting" : ""} href={addressOf("classes", c.id)}>
        <b>{c.name}</b><small>{T.classAbout(c)}{c.waiting ? " · " + T.waiting(c.waiting) : ""}</small>
      </a>)}</div> : <p className="soft">{T.newClassText}</p>}
  </>;
}

export function StudentOverview({ T, user, classes, join, time }: Overview & {
  classes: StudentClass[]; join: () => void; time: (value: number) => string;
}) {
  return <>
    <div className="title"><h1>{T.welcome(user)}</h1><div className="actions">
      <button type="button" onClick={join}>{T.joinTitle} …</button>
    </div></div>
    {!classes.length && <p>{T.noClasses}</p>}
    {classes.map(c => <Fragment key={c.id}>
      <h2>{c.name}<small> {T.teacher(c.teacher)}</small></h2>
      {c.tasks.length ? <div className="cards tasks">{c.tasks.map(task => {
        const state = task.state ?? (task.begun ? "begun" : "open");
        const overdue = task.due && task.due < Date.now() && state !== "new" && state !== "accepted";
        return <a key={task.id} data-task={task.id} href={addressOf("tasks", task.id)}
          className={"task " + state + (overdue ? " over" : "")}>
          <b>{task.title}</b><small>{T.states[state]}{task.due ? " · " + T.until(time(task.due)) : ""}</small>
        </a>;
      })}</div> : <p className="soft">{T.noTasks}</p>}
    </Fragment>)}
  </>;
}
