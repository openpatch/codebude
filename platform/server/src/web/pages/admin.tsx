import { addressOf } from "../routes";
import type { schoolWords } from "../school-words.js";

type Teacher = { id: string; name: string; role: string; fresh: boolean; seen: number };
type Props = {
  T: typeof schoolWords.en; data: { name: string; months: number; teachers: Teacher[]; students: number; size: number };
  user: string; time: (value: number) => string;
  rename: (name: string) => void; retain: (months: number) => void;
  reset: (teacher: Teacher) => void; remove: (teacher: Teacher) => void; add: () => void;
};

export function Admin({ T, data, user, time, rename, retain, reset, remove, add }: Props) {
  return <>
    <h1>{T.admin}</h1><p className="soft">{T.numbers(data.students, (data.size / 2 ** 20).toFixed(1))}</p>
    <div className="fields narrow">
      <label><span>{T.school}</span><input key={data.name} defaultValue={data.name} maxLength={80}
        onBlur={e => { if (data.name !== e.target.value) rename(e.target.value); }} /></label>
      <label><span>{T.months}</span><select value={data.months} onChange={e => retain(Number(e.target.value))}>
        {[0, 6, 12, 24, 36].map(n => <option key={n} value={n}>{T.monthsOf(n)}</option>)}
      </select></label>
    </div>
    <h2>{T.teachers}</h2><table className="people"><tbody>{data.teachers.map(t =>
      <tr key={t.id}>
        <th>{t.name}</th>
        <td>{[t.role === "admin" && T.admins, t.fresh ? T.neverSeen : T.lastSeen(time(t.seen))].filter(Boolean).join(" · ")}</td>
        <td className="actions">{t.id !== user && <>
          <button onClick={() => reset(t)}>{T.resetPassword}</button>
          <button onClick={() => remove(t)}>{T.remove}</button>
        </>}</td>
      </tr>)}</tbody></table>
    <p className="actions"><button onClick={add}>{T.addTeacher}</button></p>
    <h2>{T.backup}</h2><p>{T.backupText}</p>
    <p className="actions"><a href={addressOf("home") + "api/admin/backup"} download>{T.backup}</a></p>
  </>;
}
