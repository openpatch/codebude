// Tasks: what students get and hand in, and what the teacher says about it.
import { hashOf, newId } from "../data.js";
import { changes, counts, forStudent, id, no, parse, results, roles, taskBase, text, times } from "./checks.js";

export function createTasks({ db, checkSpace, classOf, taskFor, ownTask, networkIP, resetNetwork, freeWorks, offer, offerOf, keepOffer, originOf, tasksOf }) {
  /** With what the student has done about each comment. */
  const feedbackOf = s => {
    const found = parse(s.feedback), marks = parse(s.marks) ?? {};
    return found && { ...found, comments: found.comments.map((c, i) => {
      const id = c.id ?? `n${i}`, { isDone, ...now } = Object.hasOwn(marks, id) ? marks[id] : {};
      return { ...c, id, ...isDone ? { isDone } : {}, ...now.line ? { now } : {} };
    }) };
  };
  const feedback = value => {
    if (value === null || value === undefined) return null;
    if (!Array.isArray(value.comments ?? []) || (value.comments ?? []).length > 500) no(400, "invalid");
    return JSON.stringify({
      text: String(value.text ?? "").slice(0, 20000),
      comments: (value.comments ?? []).map(c => ({ id: typeof c?.id === "string" && /^[\w-]{1,40}$/.test(c.id) ? c.id : newId(), file: String(c?.file ?? "").slice(0, 300), line: Math.max(1, Math.round(Number(c?.line)) || 1), code: String(c?.code ?? "").slice(0, 300), text: String(c?.text ?? "").slice(0, 5000) })),
    });
  };
  async function saveTask({ user, id, body }, old) {
    const row = old ? null : classOf(user, id), project = taskBase(body), packed = await db.pack(project), [start, due] = times(body), given = offer(user, body.offer);
    // made from the library: later versions of it are told
    const origin = !old && typeof body.origin?.path === "string" && /^[0-9a-f]{40,64}$/.test(body.origin.version) ? [body.origin.path.slice(0, 1000), body.origin.version] : [null, null];
    const network = body.network === true && (!project.libraries || project.libraries.includes("nrw"));
    const values = [text(body.title, 100, "name"), String(body.text ?? "").slice(0, 100000), start, due, +!!body.published, +network, packed.hash, roles(body.roles, { ...project.files, ...project.assets })];
    return db.all_or_nothing(() => {
      checkSpace(user, packed);
      db.keep(packed);
      if (old) {
        db.run("UPDATE tasks SET title = ?, text = ?, start = ?, due = ?, published = ?, network = ?, base = ?, roles = ? WHERE id = ?", ...values, old.id);
        if (!network || !body.published || start > Date.now() || due && due <= Date.now()) resetNetwork(old.id);
        keepOffer(old.id, given);
        return { id: old.id, networkIP: networkIP(ownTask(user, old.id), user) };
      }
      const task = newId();
      db.run("INSERT INTO tasks (title, text, start, due, published, network, base, roles, id, class, created, origin, version) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", ...values, task, row.id, Date.now(), ...origin);
      keepOffer(task, given);
      return { id: task, networkIP: networkIP(ownTask(user, task), user) };
    });
  }

  const users = {
    "GET tasks/:id": async ({ user, id }) => {
      const task = taskFor(user, id), isMine = task.teacher === user.id, kept = await db.content(task.base), r = parse(task.roles), library = isMine ? originOf(task, await tasksOf(user)) : null;
      return { id: task.id, class: task.class, className: task.className, title: task.title, text: task.text, start: task.start, due: task.due, published: !!task.published, network: !!task.network, networkIP: networkIP(task, user), base: hashOf(task.base + task.roles), ...isMine ? { ...kept, roles: r, library, offer: offerOf(task) } : forStudent(kept, r) };
    },
    "GET tasks/:id/submissions": ({ user, id }) => {
      const task = taskFor(user, id);
      return db.all("SELECT * FROM submissions WHERE task = ? AND user = ? ORDER BY time DESC, rowid DESC", task.id, user.id)
        .map(s => ({ id: s.id, time: s.time, state: s.state, results: counts(s.checked ?? s.results), late: !!task.due && s.time > task.due, feedback: s.state === "new" ? null : feedbackOf(s) }));
    },
    /** What the student has done about the comments: { id: { file, line, code, isDone } }. */
    "PATCH submissions/:id/marks": ({ user, id: wanted, body }) => {
      const s = db.get("SELECT * FROM submissions WHERE id = ? AND user = ? AND state <> 'new'", id(wanted), user.id) ?? no(404, "missing"), marks = {};
      for (const { id } of feedbackOf(s)?.comments ?? []) {
        const m = body.marks !== null && typeof body.marks === "object" && Object.hasOwn(body.marks, id) ? body.marks[id] : null;
        if (m) marks[id] = { ...m.isDone === true ? { isDone: true } : {}, ...Number.isInteger(m.line) && m.line > 0 ? { file: String(m.file ?? "").slice(0, 300), line: m.line, code: String(m.code ?? "").slice(0, 300) } : {} };
      }
      db.run("UPDATE submissions SET marks = ? WHERE id = ?", JSON.stringify(marks), s.id);
      return {};
    },
    /** The student has run the tests: { passed, all }. */
    "POST tasks/:id/progress": ({ user, id, body }) => {
      const task = taskFor(user, id), [passed, all] = [body.passed, body.all];
      if (!Number.isInteger(all) || !Number.isInteger(passed) || passed < 0 || passed > all || all > 500) no(400, "invalid");
      db.run("UPDATE projects SET progress = ? WHERE user = ? AND task = ?", JSON.stringify({ passed, all, at: Date.now() }), user.id, task.id);
      return {};
    },
    "POST tasks/:id/submissions": async ({ user, id, body }) => {
      const packed = await db.pack(changes(body.changes)), found = results(body.results);
      return db.all_or_nothing(() => {
        const task = taskFor(user, id), last = db.get("SELECT * FROM submissions WHERE task = ? AND user = ? ORDER BY time DESC, rowid DESC", task.id, user.id);
        if (user.role !== "student") no(400, "teacher");
        checkSpace(user, packed);
        const hash = db.keep(packed);
        if (last && last.changes === hash && last.base === task.base) no(409, "submitted");
        const submission = newId();
        db.run("INSERT INTO submissions VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, 'new', NULL, NULL, NULL)", submission, task.id, user.id, Date.now(), task.base, task.roles, hash, found);
        return { id: submission };
      });
    },
  };
  const teachers = {
    "POST classes/:id/tasks": ctx => saveTask(ctx, null),
    "PUT tasks/:id": ctx => saveTask(ctx, ownTask(ctx.user, ctx.id)),
    "DELETE tasks/:id": async ({ user, id }) => {
      const free = await freeWorks([ownTask(user, id)]);
      db.all_or_nothing(() => {
        free();
        resetNetwork(id);
        db.run("DELETE FROM tasks WHERE id = ?", id);
      });
      return {};
    },
    "GET tasks/:id/live": ({ user, id }) => {
      const task = ownTask(user, id);
      return {
        id, title: task.title, class: task.class, className: task.className, due: task.due, now: Date.now(),
        students: db.all(`SELECT users.id, users.name, projects.received, projects.progress, projects.id AS project FROM members JOIN users ON users.id = members.user LEFT JOIN projects ON projects.user = users.id AND projects.task = ?1
          WHERE members.class = ?2 AND users.role = 'student' ORDER BY users.folded`, id, task.class).map(({ project, progress, received, ...s }) => {
          const last = db.get("SELECT id, time, state, results, checked FROM submissions WHERE task = ? AND user = ? ORDER BY time DESC, rowid DESC", id, s.id);
          return { ...s, work: project ? { received, progress: parse(progress) } : null, submission: last ? { id: last.id, time: last.time, state: last.state, results: counts(last.checked ?? last.results) } : null };
        }),
      };
    },
    /** What a student has written so far. With `rev`, only if there is something newer. */
    "GET tasks/:id/works/:other": async ({ user, id, other, query }) => {
      const task = ownTask(user, id), work = db.get("SELECT projects.*, users.name AS student FROM projects JOIN users ON users.id = projects.user JOIN members ON members.user = users.id AND members.class = ? WHERE projects.task = ? AND projects.user = ?", task.class, id, other) ?? no(404, "missing");
      const about = { rev: work.rev, received: work.received, progress: parse(work.progress), now: Date.now() };
      if (query.get("rev") === String(work.rev)) return about;
      return { ...about, task: id, class: task.class, title: task.title, user: work.user, student: work.student, ...await db.content(task.base), roles: parse(task.roles), changes: await db.content(work.changes) };
    },
    "GET submissions/:id": async ({ user, id: wanted }) => {
      const s = db.get("SELECT s.*, users.name AS student, tasks.title, tasks.due, tasks.class FROM submissions AS s JOIN users ON users.id = s.user JOIN tasks ON tasks.id = s.task JOIN classes ON classes.id = tasks.class WHERE s.id = ? AND classes.teacher = ?", id(wanted), user.id) ?? no(404, "missing");
      return { id: s.id, task: s.task, class: s.class, title: s.title, user: s.user, student: s.student, time: s.time, late: !!s.due && s.time > s.due, state: s.state, results: parse(s.results), checked: parse(s.checked), feedback: feedbackOf(s), ...await db.content(s.base), roles: parse(s.roles), changes: await db.content(s.changes),
        all: db.all("SELECT id, time, state FROM submissions WHERE task = ? AND user = ? ORDER BY time DESC, rowid DESC", s.task, s.user),
        // what was said about the version before this one
        before: feedbackOf(db.get("SELECT o.* FROM submissions AS o JOIN submissions AS n ON n.id = ? WHERE o.task = n.task AND o.user = n.user AND o.rowid < n.rowid AND o.feedback IS NOT NULL ORDER BY o.rowid DESC", s.id) ?? {})?.comments ?? [] };
    },
    "PATCH submissions/:id": ({ user, id: wanted, body }) => {
      const s = db.get("SELECT s.* FROM submissions AS s JOIN tasks ON tasks.id = s.task JOIN classes ON classes.id = tasks.class WHERE s.id = ? AND classes.teacher = ?", id(wanted), user.id) ?? no(404, "missing");
      if (body.state !== undefined && !["new", "returned", "accepted"].includes(body.state)) no(400, "invalid");
      const said = body.feedback === undefined ? s.feedback : feedback(body.feedback), marks = parse(s.marks);
      if (marks && said !== s.feedback) {
        // what is said differently now is not done
        const before = new Map(feedbackOf(s)?.comments.map(c => [c.id, c.text]));
        for (const c of parse(said)?.comments ?? []) if (before.get(c.id) !== c.text) delete marks[c.id]?.isDone;
        db.run("UPDATE submissions SET marks = ? WHERE id = ?", JSON.stringify(marks), s.id);
      }
      db.run("UPDATE submissions SET state = ?, feedback = ?, checked = ?, answered = ? WHERE id = ?", body.state ?? s.state, said, body.checked === undefined ? s.checked : results(body.checked), body.state ? Date.now() : s.answered, s.id);
      return {};
    },
  };
  return { routes: { users, teachers } };
}
