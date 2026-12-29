// The gallery. What students show is first seen by their class, in its studio; a teacher decides whether everybody sees it, also without an account
import { hashOf, hashPassword, isPassword, newId } from "../data.js";
import { STARTS } from "../../shared/project-types.js";
import { base, folded, forStudent, id, name, no, parse } from "./checks.js";

const PAGE = 24;

export function createGallery({ db, attempts, checkSpace, projectOf }) {
  // SQLite itself knows only the capitals of English
  db.database.function("folded", { deterministic: true }, folded);
  const authorOf = "SELECT e.id, e.user, e.project, e.name, e.text, e.picture, e.time, e.state, e.note, e.task, e.class, e.teacher, e.content, users.name AS author, users.role FROM exhibits AS e JOIN users ON users.id = e.user";
  /** A studio with a password is open for who has entered it, its owner and admins. For a query with the user as `:user` and `:role`. */
  const OPEN = "(s.password IS NULL OR s.teacher = :user OR :role = 'admin' OR EXISTS (SELECT 1 FROM opened WHERE studio = s.id AND user = :user))";
  /** What is only in studios with a password is seen by those who may enter one of them, its author and the author's teachers. */
  const SEEN = `(e.state = 'accepted' AND (e.user = :user OR EXISTS (SELECT 1 FROM shown JOIN studios AS s ON s.id = shown.studio WHERE shown.exhibit = e.id AND ${OPEN}) OR NOT EXISTS (SELECT 1 FROM shown JOIN studios AS s ON s.id = shown.studio WHERE shown.exhibit = e.id AND s.password IS NOT NULL)))`;
  /** In the studio of a class: seen by its teacher and students. Of a task only by who has handed it in, too: it may be the solution. */
  const IN_CLASS = `(e.state IN ('new', 'accepted') AND (EXISTS (SELECT 1 FROM classes WHERE id = e.class AND (teacher = :user OR :role = 'admin')) OR e.user = :user
    OR EXISTS (SELECT 1 FROM members WHERE class = e.class AND user = :user) AND (e.task IS NULL OR NOT EXISTS (SELECT 1 FROM tasks WHERE id = e.task) OR EXISTS (SELECT 1 FROM submissions WHERE task = e.task AND user = :user))))`;
  /** Without an account, both are empty. */
  const me = user => ({ user: user?.id ?? "", role: user?.role ?? "" });
  const openStudios = user => db.all(`SELECT s.id, s.name FROM studios AS s WHERE ${OPEN}`, me(user));
  const studiosOf = (user, exhibit) => db.all(`SELECT s.id, s.name FROM studios AS s JOIN shown ON shown.studio = s.id WHERE shown.exhibit = :exhibit AND ${OPEN} ORDER BY s.name`, { ...me(user), exhibit });
  /** The classes somebody is in, or teaches: each has a studio. */
  const classesOf = user => !user ? [] : user.role === "student" ? db.all("SELECT classes.id, classes.name FROM classes JOIN members ON members.class = classes.id WHERE members.user = ? ORDER BY classes.name", user.id) : db.all("SELECT id, name FROM classes WHERE teacher = ? ORDER BY name", user.id);
  /** Teachers decide about their own work and their students'. What a student leaves behind stays with who had accepted it. */
  const decides = (user, e) => !!user && user.role !== "student" && (user.role === "admin" || e.user === user.id || e.teacher === user.id || !!db.get("SELECT 1 FROM members JOIN classes ON classes.id = members.class WHERE members.user = ? AND classes.teacher = ?", e.user, user.id));
  const exhibitFor = (user, wanted) => {
    const e = db.get(`${authorOf} WHERE e.id = ?`, id(wanted));
    return e && (e.user === user?.id || decides(user, e) || db.get(`SELECT 1 FROM exhibits AS e WHERE e.id = :id AND (${SEEN} OR ${IN_CLASS})`, { ...me(user), id: e.id })) ? e : no(404, "missing");
  };
  /** What nobody has decided about yet. */
  const waitingFor = user => !user || user.role === "student" ? [] : db.all(`${authorOf} WHERE e.state = 'new' AND e.teacher IS NULL AND (?1 = 'admin' OR e.user = ?2 OR e.user IN (SELECT members.user FROM members JOIN classes ON classes.id = members.class WHERE classes.teacher = ?2)) ORDER BY e.time LIMIT 200`, user.role, user.id);
  /** Pictures are not in the lists: they have an address of their own, which changes with the picture, so that browsers can keep it. */
  const versionOf = picture => hashOf(picture).slice(0, 16);
  /** Teachers have real names, which are only for those with an account. */
  const cardOf = (user, e) => ({ id: e.id, name: e.name, picture: e.picture && `/api/gallery/${e.id}/picture?v=${versionOf(e.picture)}`, time: e.time, author: user || e.role === "student" ? e.author : "", ...user ? { user: e.user } : {} });
  const picture = value => value === null || value === undefined ? null : typeof value === "string" && value.length <= 150000 && /^data:image\/(jpeg|png|webp);base64,[\w+/]+=*$/.test(value) ? value : no(400, "invalid");
  const about = value => String(value ?? "").trim().slice(0, 2000);
  /** An accepted version takes the place of the one that was shown before, so that its address and studios stay. */
  const accept = (user, e) => {
    const before = db.get("SELECT id FROM exhibits WHERE user = ? AND project = ? AND state = 'accepted' AND id <> ?", e.user, e.project, e.id);
    if (before) {
      db.run("UPDATE exhibits SET (task, class, name, text, picture, content, time) = (SELECT task, class, name, text, picture, content, time FROM exhibits WHERE id = ?) WHERE id = ?", e.id, before.id);
      db.run("INSERT OR IGNORE INTO shown SELECT studio, ? FROM shown WHERE exhibit = ?", before.id, e.id);
      db.run("DELETE FROM exhibits WHERE id = ?", e.id);
    }
    const kept = before?.id ?? e.id;
    db.run("UPDATE exhibits SET state = 'accepted', note = NULL, teacher = ? WHERE id = ?", user.id, kept);
    return kept;
  };
  /** Pictures and sounds that lie in the project here already are not sent again: `{ kept: true }` stands for what the project has at the same path, in the version `rev`. */
  const withKept = async (project, content, rev) => {
    const isKept = a => a?.kept === true, assets = content?.assets;
    if (!assets || typeof assets !== "object" || !Object.values(assets).some(isKept)) return content;
    if (project.rev !== rev) no(409, "changed");
    const task = project.task && db.get("SELECT base, roles FROM tasks WHERE id = ?", project.task), [first, changes] = await Promise.all([db.content(task ? task.base : project.base), db.content(project.changes)]);
    const before = (task ? forStudent(first, parse(task.roles)) : first).assets ?? {}, own = (o, p) => o && Object.hasOwn(o, p) ? o[p] : undefined;
    const find = p => {
      const changed = own(changes?.assets, p), found = changed ? changed.from === undefined ? changed : own(before, changed.from) : changes?.removed?.includes(p) || own(changes?.files, p) !== undefined ? null : own(before, p);
      return typeof found?.data === "string" ? { data: found.data } : no(409, "changed");
    };
    return { ...content, assets: Object.fromEntries(Object.entries(assets).map(([p, a]) => [p, isKept(a) ? find(p) : a])) };
  };
  // the first password was on paper: until there is a new one, nobody is known
  const known = user => user?.fresh && user.role !== "student" ? null : user;
  const studioOf = (user, wanted) => db.get("SELECT * FROM studios WHERE id = ? AND (teacher = ? OR ? = 'admin')", id(wanted), user.id, user.role) ?? no(404, "missing");
  const studioPassword = value => typeof value !== "string" || value.length > 200 ? no(400, "invalid") : value.length < 4 ? no(400, "studioShort") : hashPassword(value);

  const anyone = {
    /** `studio`: only what is in it, or in the class with this id. */
    "GET gallery": ({ user: who, query }) => {
      const user = known(who), words = folded((query.get("search") ?? "").slice(0, 60)).trim(), studio = query.get("studio"), from = Math.min(Math.max(0, Math.floor(Number(query.get("from"))) || 0), 1e9);
      const group = studio && (classesOf(user).find(c => c.id === studio) ?? (user?.role === "admin" ? db.get("SELECT id, name FROM classes WHERE id = ?", id(studio)) : null));
      const found = studio && !group ? db.get("SELECT * FROM studios WHERE id = ?", id(studio)) ?? no(404, "missing") : null;
      const mayEnter = new Set(openStudios(user).map(s => s.id)), isClosed = !!found && !mayEnter.has(found.id);
      if (isClosed && !user) no(401, "session");
      // of a project that everybody sees, the class sees the newest version
      const isOld = "EXISTS (SELECT 1 FROM exhibits AS n WHERE n.user = e.user AND n.project = e.project AND n.state = 'new' AND n.class = e.class AND e.state = 'accepted')";
      // the page is found first, without the pictures of all the others
      const list = isClosed ? [] : db.all(`${authorOf} WHERE e.rowid IN (SELECT e.rowid FROM exhibits AS e WHERE ${group ? `e.class = :studio AND ${IN_CLASS} AND NOT ${isOld}` : `${SEEN} ${found ? "AND e.id IN (SELECT exhibit FROM shown WHERE studio = :studio)" : ""}`}
        ${words ? "AND instr(folded(e.name || ' ' || e.text || ' ' || (SELECT CASE WHEN :user <> '' OR role = 'student' THEN name ELSE '' END FROM users WHERE id = e.user)), :words)" : ""}
        ORDER BY e.time DESC, e.rowid DESC LIMIT ${PAGE + 1} OFFSET :from) ORDER BY e.time DESC, e.rowid DESC`, { ...me(user), from, ...studio ? { studio } : {}, ...words ? { words } : {} });
      return {
        items: list.slice(0, PAGE).map(e => ({ ...cardOf(user, e), ...group && e.state === "accepted" ? { isPublic: true } : {} })), more: list.length > PAGE,
        studio: group ? { id: group.id, name: group.name, text: "", isClass: true, isClosed: false, isMine: false } : found && { id: found.id, name: found.name, text: isClosed ? "" : found.text, isClosed, isPrivate: !!found.password, isMine: found.teacher === user?.id || user?.role === "admin" },
        classes: classesOf(user),
        // a password can only be entered with an account
        studios: db.all("SELECT id, name, password IS NOT NULL AS isPrivate, (SELECT count(*) FROM shown JOIN exhibits ON exhibits.id = shown.exhibit WHERE studio = studios.id AND state = 'accepted') AS n FROM studios ORDER BY name")
          .filter(s => user || !s.isPrivate).map(s => ({ id: s.id, name: s.name, isPrivate: !!s.isPrivate, ...mayEnter.has(s.id) ? { n: s.n } : { isClosed: true } })),
        waiting: from ? [] : waitingFor(user).map(e => cardOf(user, e)),
      };
    },
    /** For whoever may see the project. */
    "GET gallery/:id/picture": ({ user, id: wanted, query }) => {
      const [, type, code] = /^data:([\w/]+);base64,(.+)$/.exec(exhibitFor(known(user), wanted).picture ?? "") ?? no(404, "missing"), tag = versionOf(`data:${type};base64,${code}`);
      return { bytes: Buffer.from(code, "base64"), type, tag, isForever: query.get("v") === tag };
    },
    "GET gallery/:id": async ({ user: who, id: wanted }) => {
      const user = known(who), e = exhibitFor(user, wanted), mayDecide = decides(user, e), isMine = e.user === user?.id, group = user && e.class && db.get("SELECT id, name FROM classes WHERE id = ?", e.class);
      return {
        ...cardOf(user, e), text: e.text, state: e.state, isMine, mayDecide, studios: studiosOf(user, e.id), content: await db.content(e.content), ...isMine || mayDecide ? { note: e.note } : {},
        // the name of the class is not for everybody
        ...group && (mayDecide || classesOf(user).some(c => c.id === group.id)) ? { class: group } : {},
        ...mayDecide ? { isDecided: !!e.teacher, task: e.task && db.get("SELECT title FROM tasks WHERE id = ?", e.task)?.title, isUpdate: e.state !== "accepted" && !!db.get("SELECT 1 FROM exhibits WHERE user = ? AND project = ? AND state = 'accepted'", e.user, e.project) } : {},
      };
    },
  };
  const users = {
    /** With its password, once; a new password asks everybody again. */
    "POST studios/:id/open": async ({ user, id: wanted, body, address }) => {
      const studio = db.get("SELECT * FROM studios WHERE id = ?", id(wanted)) ?? no(404, "missing");
      if (!studio.password) return {};
      const isRight = attempts.start([[`studio ${studio.id} ${user.id}`, 10], [`studios ${address}`, 300]]);
      if (!await isPassword(String(body.password ?? "").slice(0, 200), studio.password)) no(403, "studio");
      isRight();
      // it may have been changed while this was computed
      db.run("INSERT OR IGNORE INTO opened SELECT id, ? FROM studios WHERE id = ? AND password = ?", user.id, studio.id, studio.password);
      return {};
    },
    /** Out of the gallery: by whoever made it, or a teacher. */
    "DELETE gallery/:id": ({ user, id }) => {
      const e = exhibitFor(user, id);
      if (e.user !== user.id && !decides(user, e)) no(404, "missing");
      db.run("DELETE FROM exhibits WHERE id = ?", e.id);
      return {};
    },
    /** What is shown of a project, and what waits. */
    "GET projects/:id/gallery": ({ user, id: wanted }) => db.all("SELECT id, name, text, time, state, note FROM exhibits WHERE user = ? AND project = ? ORDER BY state = 'accepted'", user.id, id(wanted)),
    "POST projects/:id/gallery": async ({ user, id: wanted, body }) => {
      const project = projectOf(user, wanted), classes = classesOf(user), group = !project.task ? null : db.get("SELECT class FROM tasks WHERE id = ?", project.task)?.class, n = name(body.name), words = about(body.text), shot = picture(body.picture), content = base(await withKept(project, body.content, body.rev)), task = project.task && db.get("SELECT roles FROM tasks WHERE id = ?", project.task);
      if (task) {
        // others are not to see what belongs to the teacher
        const r = parse(task.roles);
        for (const o of [content.files, content.assets]) for (const p in o) if (["teacher", "hidden", "target"].includes(r[p])) delete o[p];
      }
      if (!Object.keys(content.files).some(p => STARTS[Object.keys(STARTS).find(t => content.libraries?.includes(t)) ?? "java"].test(p))) no(400, "invalid");
      const packed = await db.pack(content);
      return db.all_or_nothing(() => {
        checkSpace(user, packed);
        // to the class of the task, else to the one that was chosen
        const to = user.role !== "student" ? null : (classes.find(c => c.id === group) ?? classes.find(c => c.id === body.class) ?? classes[0] ?? no(400, "noClass")).id;
        db.run("DELETE FROM exhibits WHERE user = ? AND project = ? AND state <> 'accepted'", user.id, wanted);
        const e = { id: newId(), user: user.id, project: wanted };
        db.run("INSERT INTO exhibits VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'new', NULL, NULL, ?)", e.id, user.id, wanted, project.task, n, words, shot, db.keep(packed), Date.now(), to);
        return user.role === "student" ? { id: e.id, state: "new" } : { id: accept(user, e), state: "accepted" };
      });
    },
  };
  const teachers = {
    /** Another picture, and nothing else. */
    "POST gallery/:id/picture": ({ user, id, body }) => {
      const e = exhibitFor(user, id);
      if (!decides(user, e)) no(404, "missing");
      db.run("UPDATE exhibits SET picture = ? WHERE id = ?", picture(body.picture) ?? no(400, "invalid"), e.id);
      return {};
    },
    /** `state`: "accepted" (for everybody), "new" (only for the class) or "returned" with a `note`; `studios`: all it is in from now on. */
    "PATCH gallery/:id": ({ user, id: wanted, body }) => {
      const e = exhibitFor(user, wanted);
      if (!decides(user, e)) no(404, "missing");
      if (body.state !== undefined && !["accepted", "new", "returned"].includes(body.state)) no(400, "invalid");
      return db.all_or_nothing(() => {
        let kept = e.id;
        if (body.state === "accepted" && e.state !== "accepted") kept = accept(user, e);
        else if (body.state === "returned") {
          db.run("DELETE FROM exhibits WHERE user = ? AND project = ? AND state <> 'accepted' AND id <> ?", e.user, e.project, e.id);
          db.run("UPDATE exhibits SET state = 'returned', note = ?, teacher = ? WHERE id = ?", about(body.note), user.id, e.id);
        } else if (body.state === "new") {
          // a newer version is there already
          const newer = e.state === "accepted" && db.get("SELECT id FROM exhibits WHERE user = ? AND project = ? AND state = 'new'", e.user, e.project);
          if (newer) db.run("DELETE FROM exhibits WHERE id = ?", e.id);
          kept = newer?.id ?? e.id;
          db.run("UPDATE exhibits SET state = 'new', note = NULL, teacher = ? WHERE id = ?", user.id, kept);
        }
        if (body.studios !== undefined) {
          if (!Array.isArray(body.studios) || body.studios.length > 100) no(400, "invalid");
          // studios this teacher cannot enter stay as they are: otherwise something private would be public
          const chosen = new Set(body.studios.map(id));
          for (const s of openStudios(user)) chosen.has(s.id) ? db.run("INSERT OR IGNORE INTO shown VALUES (?, ?)", s.id, kept) : db.run("DELETE FROM shown WHERE studio = ? AND exhibit = ?", s.id, kept);
        }
        return { id: kept };
      });
    },
    "POST studios": async ({ user, body }) => {
      const studio = newId(), n = name(body.name), hash = body.password ? await studioPassword(body.password) : null;
      db.run("INSERT INTO studios VALUES (?, ?, ?, ?, ?, ?)", studio, n, about(body.text), user.id, Date.now(), hash);
      return { id: studio };
    },
    /** `password`: a new one, "" for none; without it, everything stays. */
    "PATCH studios/:id": async ({ user, id, body }) => {
      studioOf(user, id);
      const n = name(body.name), hash = body.password ? await studioPassword(body.password) : null;
      db.all_or_nothing(() => {
        db.run("UPDATE studios SET name = ?, text = ? WHERE id = ?", n, about(body.text), id);
        if (body.password === undefined || body.password === null) return;
        db.run("UPDATE studios SET password = ? WHERE id = ?", hash, id);
        db.run("DELETE FROM opened WHERE studio = ?", id);
      });
      return {};
    },
    /** The projects in it stay in the gallery. What only those with a password could see goes back to the class, so that nothing becomes public by itself. */
    "DELETE studios/:id": ({ user, id }) => {
      const studio = studioOf(user, id);
      db.all_or_nothing(() => {
        if (studio.password) db.run("UPDATE exhibits SET state = 'new', teacher = NULL WHERE state = 'accepted' AND id IN (SELECT exhibit FROM shown WHERE studio = ?1) AND id NOT IN (SELECT exhibit FROM shown WHERE studio <> ?1)", id);
        db.run("DELETE FROM studios WHERE id = ?", id);
      });
      return {};
    },
  };
  return { routes: { anyone, users, teachers } };
}
