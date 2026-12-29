// Whose is it? What is not for somebody does not exist for them.
import { id, no } from "./checks.js";

const SPACE = 300 * 2 ** 20;

export function createAccess({ db }) {
  /** Bytes that somebody can still add. */
  const spaceLeft = user => SPACE - db.spaceOf(user.id);
  const checkSpace = (user, packed) => { if (db.spaceOf(user.id) + (packed?.size ?? 0) > SPACE) no(413, "space"); };
  const classOf = (user, wanted) => db.get("SELECT * FROM classes WHERE id = ? AND teacher = ?", id(wanted), user.id) ?? no(404, "missing");
  const taskFor = (user, wanted) => {
    const task = db.get("SELECT tasks.*, classes.teacher, classes.name AS className FROM tasks JOIN classes ON classes.id = tasks.class WHERE tasks.id = ?", id(wanted));
    if (task && (task.teacher === user.id || task.published && !(task.start > Date.now()) && db.get("SELECT 1 FROM members WHERE class = ? AND user = ?", task.class, user.id))) return task;
    return no(404, "missing");
  };
  const ownTask = (user, wanted) => {
    const task = taskFor(user, wanted);
    return task.teacher === user.id ? task : no(404, "missing");
  };
  const projectOf = (user, wanted) => db.get("SELECT * FROM projects WHERE user = ? AND id = ?", user.id, id(wanted)) ?? no(404, "missing");
  return { spaceLeft, checkSpace, classOf, taskFor, ownTask, projectOf };
}
