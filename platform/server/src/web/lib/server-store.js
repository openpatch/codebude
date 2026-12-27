// Projects on a server with accounts: the same interface as store.js. Everything is written into this browser first and sent a
// moment later, so that nothing is lost when the connection is. What is only on the server is loaded when it is opened (`stub`).
import { fromBase64, toBase64 } from "../standalone/codebude-files.js";
import { root } from "../routes";
import { browserStore } from "./store.js";

const SOON = 2500, AGAIN = 15000;

export class Problem extends Error {
  /** `code`: what the server calls it; "offline" if it did not answer. */
  constructor(status, code) {
    super(code);
    this.status = status;
    this.code = code;
  }
}
export const talkTo = address => async (method, path, body, options = {}) => {
  let answer;
  try {
    answer = await fetch(new URL(path, address), { method, ...method === "GET" ? {} : { headers: { "content-type": "application/json" }, body: JSON.stringify(body ?? {}) }, ...options });
  } catch { throw new Problem(0, "offline"); }
  const isJson = /json/.test(answer.headers.get("content-type") ?? "");
  // a proxy whose server is away answers with a page of its own
  if (!answer.ok && (!isJson || answer.status >= 502)) throw new Problem(answer.status, answer.status === 413 ? "large" : "offline");
  const value = await answer.json();
  if (!answer.ok) throw new Problem(answer.status, value.error);
  return value;
};

const APP = root.href;
/** The pictures of the examples lie beside the app: the server gets their address as seen from there. */
const encode = assets => Object.fromEntries(Object.entries(assets).map(([p, a]) => [p, a instanceof Uint8Array ? { data: toBase64(a) } : typeof a === "string" && a.startsWith(APP) ? a.slice(APP.length) : a]));
/** And the IDE the whole one. */
export const located = assets => Object.fromEntries(Object.entries(assets).map(([p, a]) => [p, typeof a === "string" ? new URL(a, APP).href : a]));
export const encodeProject = ({ files, assets, libraries }) => ({ files, assets: encode(assets), ...libraries ? { libraries } : {} });
const decode = assets => Object.fromEntries(Object.entries(assets).map(([p, a]) => [p, typeof a === "string" ? a : fromBase64(a.data)]));
/** What files of a task are to become, for its teacher: { files, assets }. */
export const decodeSolution = solution => ({ files: { ...solution?.files }, assets: located(decode(solution?.assets ?? {})) });
/** What <codebude-ide> opens, from what the server sent. */
export const decodeProject = ({ files, assets, libraries = null, roles = {} }) => {
  const having = role => Object.keys(roles).filter(p => role.includes(roles[p]));
  return { libraries, files, assets: decode(assets), hidden: having(["hidden", "teacher", "target"]), readonly: having(["readonly"]), template: having(["target"]).sort()[0] ?? null };
};

/** `on`: { state(), replaced(project), problem(code), blocked() } */
export async function serverStore(api, user, on) {
  const local = await browserStore(on.blocked, "codebude-" + user.id);
  let projects = [], isOnline = true, timer = 0;
  const queue = new Map(), edits = new WeakMap(), sent = new Set();
  const online = value => {
    if (isOnline === value) return;
    isOnline = value;
    on.state();
  };
  const call = async (...what) => {
    try {
      const answer = await api(...what);
      online(true);
      return answer;
    } catch (e) {
      online(e.code !== "offline");
      throw e;
    }
  };
  const later = (time = SOON) => {
    clearTimeout(timer);
    timer = setTimeout(flush, time);
  };
  const take = (project, full) => {
    Object.assign(project, { name: full.name, task: full.task, time: full.time, rev: full.rev, base: full.base, changes: full.changes, ...decodeProject(full), dirty: false });
    delete project.stub;
    return local.put(project);
  };

  async function send(project, options) {
    if (!project.dirty || !projects.includes(project)) return;
    const before = edits.get(project) ?? 0, { id, name, time, changes, task } = project;
    const answer = await call("PUT", `projects/${id}`, { name, time, changes, rev: project.rev ?? 0, ...task ? { task } : {}, ...task || project.rev && !project.isRebased ? {} : { base: encodeProject(project) } }, options);
    if (answer.project && (edits.get(project) ?? 0) === before) {
      await take(project, answer.project);
      return on.replaced(project);
    }
    project.rev = answer.rev;
    if (!task || project.base === undefined) project.base = answer.base;
    if ((edits.get(project) ?? 0) === before) project.dirty = project.isRebased = false;
    await local.put(project);
    for (const v of (await local.versions(id)).reverse()) {
      await call("POST", `projects/${id}/versions`, { name: v.name, time: v.time, changes: v.changes });
      await local.deleteVersion(v.id);
    }
  }
  /** One after the other for each project; different ones do not wait for each other. */
  const push = (project, options) => {
    const job = (queue.get(project.id) ?? Promise.resolve()).then(() => send(project, options)).catch(e => {
      if (e.status === 404 && (project.rev || project.task)) {
        // deleted on another device, or no longer in the class: what is here becomes a project of its own
        project.rev = 0;
        project.task = null;
        if (sent.has(project.id)) return;
        sent.add(project.id);
        return send(project, options).catch(problem);
      }
      problem(e);
    });
    queue.set(project.id, job);
    return job;
  };
  const problem = e => {
    if (!(e instanceof Problem)) console.error(e);
    if (e.code === "offline") later(AGAIN);
    else on.problem(e.code ?? "server");
  };
  const dirty = () => projects.filter(p => p.dirty);
  async function flush(options) {
    clearTimeout(timer);
    const before = new Map(dirty().map(p => [p, edits.get(p)]));
    await Promise.all(dirty().map(p => push(p, options)));
    on.state();
    // what came in meanwhile goes soon; what was refused is tried again later
    if (dirty().length && isOnline) later(dirty().some(p => edits.get(p) !== before.get(p)) ? SOON : AGAIN);
  }

  const store = {
    isLasting: true,
    get isOnline() { return isOnline; },
    get unsent() { return dirty().length; },
    async projects() {
      const kept = await local.projects();
      try {
        const list = await call("GET", "projects"), mine = new Map(kept.map(p => [p.id, p]));
        projects = list.map(p => {
          const have = mine.get(p.id);
          mine.delete(p.id);
          if (have?.dirty || have && have.rev === p.rev && have.base === p.base) return Object.assign(have, { name: have.dirty ? have.name : p.name });
          return { ...p, files: {}, assets: {}, changes: null, stub: true };
        });
        // not on the server: made here without a connection, or deleted on another device
        for (const p of mine.values()) if (p.dirty) projects.push(p);
        else await local.delete(p.id);
        if (dirty().length) later(200);
      } catch (e) {
        if (e.code !== "offline") throw e;
        projects = kept;
        later(AGAIN);
      }
      return projects;
    },
    /** What others or this person elsewhere have changed. `current` is open: it is loaded at once. */
    async refresh(current) {
      let list;
      try { list = await call("GET", "projects"); } catch (e) { return problem(e); }
      const there = new Map(list.map(p => [p.id, p]));
      for (const p of [...projects]) {
        const now = there.get(p.id);
        there.delete(p.id);
        if (p.dirty) continue;
        if (!now) {
          if (p === current) continue;
          projects.splice(projects.indexOf(p), 1);
          await local.delete(p.id);
        } else if (now.rev !== p.rev || now.base !== p.base) {
          if (p !== current) Object.assign(p, now, { stub: true });
          else {
            const before = edits.get(p) ?? 0, full = await call("GET", `projects/${p.id}`);
            if ((edits.get(p) ?? 0) !== before || p.dirty) continue;
            await take(p, full);
            on.replaced(p);
          }
        }
      }
      for (const p of there.values()) if (!projects.some(q => q.id === p.id)) projects.push({ ...p, files: {}, assets: {}, changes: null, stub: true });
      if (dirty().length) later(200);
    },
    /** Loads what is only on the server. */
    async load(project) {
      if (!project.stub) return;
      try { await take(project, await call("GET", `projects/${project.id}`)); } catch (e) {
        const kept = e.code === "offline" && (await local.projects()).find(p => p.id === project.id);
        if (!kept) throw e;
        Object.assign(project, kept);
        delete project.stub;
      }
    },
    async put(project) {
      project.dirty = true;
      edits.set(project, (edits.get(project) ?? 0) + 1);
      await local.put(project);
      on.state();
      later();
    },
    /** Only with a connection: otherwise it would come back from the server. */
    async delete(id) {
      await queue.get(id);
      try { await call("DELETE", `projects/${id}`); } catch (e) { if (e.status !== 404) throw e; }
      await local.delete(id);
    },
    async versions(id) {
      const mine = await local.versions(id);
      try { return [...mine, ...await call("GET", `projects/${id}/versions`)].sort((a, b) => b.time - a.time); } catch (e) {
        if (e.code !== "offline" && e.status !== 404) throw e;
        return mine;
      }
    },
    async addVersion(id, changes, name = null) {
      try { await call("POST", `projects/${id}/versions`, { name, changes, time: Date.now() }); } catch (e) {
        if (e.code !== "offline" && e.status !== 404) throw e;
        await local.addVersion(id, changes, name); // sent with the project
        const project = projects.find(p => p.id === id);
        if (project) await store.put(project);
      }
    },
    async deleteVersion(id) {
      await local.deleteVersion(id);
      await call("DELETE", `versions/${id}`);
    },
    flush, call,
    async erase() {
      clearTimeout(timer);
      projects = [];
      await local.erase();
    },
  };
  addEventListener("online", () => later(500));
  return store;
}
