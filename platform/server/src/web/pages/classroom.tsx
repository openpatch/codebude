import type { schoolWords } from "../school-words.js";
import { addressOf } from "../routes";

type Student = { id: string; name: string };
type Task = { id: string; title: string; start: number; due?: number; isNewer: boolean; published: boolean };
type Work = { user: string; task: string; time: number };
type Submission = Work & { id: string; state: "accepted" | "new" | "returned"; late: boolean; results?: { all: number; passed: number } };
type ClassroomData = {
  id: string; name: string; open: boolean; code: string;
  tasks: Task[]; submissions: Submission[]; works: Work[];
};
type Props = {
  T: typeof schoolWords.en; room: ClassroomData; students: Student[]; names: Record<string, string>;
  time: (value: number) => string; student: (s: Student) => void;
  create: () => void; add: () => void; rename: () => void; remove: () => void;
  roster: () => void; download: () => void; newCode: () => void; toggle: () => void;
};

// The server lists the most recent submission first for each student and task.
function latest<T extends Work>(items: T[]) {
  const index = new Map<string, T>();
  for (const item of items) {
    const key = item.task + "/" + item.user;
    if (!index.has(key)) index.set(key, item);
  }
  return index;
}

export function Classroom({ T, room, students, names, time, student, create, add, rename, remove, roster, download, newCode, toggle }: Props) {
  const submissions = latest(room.submissions), works = latest(room.works);
  function cell(id: string) {
    const result = submissions.get(id), work = works.get(id);
    if (!result) return work
      ? <td key={id}><a className="begun" title={time(work.time)} href={addressOf("work", id)}>{T.states.begun}</a></td>
      : <td key={id} title={T.states.open}>–</td>;
    return <td key={id}>
      <a className={result.state} title={time(result.time)} href={addressOf("submissions", result.id)}>
        {T.states[result.state]}<small>{[result.results && T.tests(result.results), result.late && T.late].filter(Boolean).join(" · ")}</small>
      </a>
    </td>;
  }
  return <>
    <div className="title"><h1>{room.name}</h1><div className="actions">
      <button className="main" onClick={create}>{T.newTask}</button>
      <button onClick={add}>{T.addStudents}</button>
      <a className="back" href={addressOf("studios", room.id)}>{T.studioLink}</a>
    </div></div>
    <div className="code">
      <span>{room.open ? T.joinOpen : T.joinClosed}</span>
      {room.open && <><b>{room.code}</b><button onClick={newCode}>{T.newCode}</button></>}
      <button onClick={toggle}>{room.open ? T.close : T.open}</button>
    </div>
    <div className="actions">
      <button onClick={roster}>{T.nameList}</button><button onClick={download}>{T.download}</button>
      <button onClick={rename}>{T.rename}</button><button onClick={remove}>{T.deleteClass}</button>
    </div>
    <div className="scroll"><table className="overview">
      <thead><tr><th>{T.students}</th>{room.tasks.map(task => {
        const future = task.start > Date.now();
        const details = [task.published ? future && T.starts(time(task.start)) : T.draft,
          task.due && T.until(time(task.due)), task.isNewer && T.newer];
        return <th key={task.id}>
          <a title={T.editTask} href={addressOf("tasks", task.id)}>{task.title}<small>{details.filter(Boolean).join(" · ")}</small></a>
          {task.published && !future && <a className="live" href={addressOf("live", task.id)}>{T.live}</a>}
        </th>;
      })}</tr></thead>
      <tbody>{students.map(s => <tr key={s.id}>
        <th><button onClick={() => student(s)}>{names[s.id] ?? s.name}{names[s.id] && <small>{s.name}</small>}</button></th>
        {room.tasks.map(task => cell(task.id + "/" + s.id))}
      </tr>)}</tbody>
    </table></div>
    {!students.length && <p className="soft">{T.noStudents}</p>}
  </>;
}
