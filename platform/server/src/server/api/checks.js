// What comes in is checked here; and what a request may refuse with.
export class Refused extends Error {
  /** `code`: the app has words for it. */
  constructor(status, code) {
    super(code);
    this.status = status;
  }
}
export const no = (status, code) => { throw new Refused(status, code); };

export const HOUR = 36e5;

export const text = (value, longest, code = "invalid") => typeof value === "string" && value.trim() && value.length <= longest ? value.trim() : no(400, code);
export const name = value => text(typeof value === "string" ? value.replace(/\s+/g, " ").replace(/\p{C}/gu, "") : value, 60, "name");
export const folded = value => value.normalize("NFKC").toLowerCase();
export const password = value => typeof value !== "string" || value.length > 200 ? no(400, "invalid") : value.length < 8 ? no(400, "short") : value;
export const id = value => typeof value === "string" && /^[\w-]{1,80}$/.test(value) ? value : no(400, "invalid");
export const time = value => Number.isFinite(value) ? Math.min(Math.max(0, Math.round(value)), Date.now()) : Date.now();
export const isPath = p => p.length <= 300 && !p.startsWith("/") && p.split("/").every(x => x && x !== "..");
export const isMap = (o, fits) => o !== null && typeof o === "object" && !Array.isArray(o) && Object.keys(o).length <= 3000 && Object.entries(o).every(([p, v]) => isPath(p) && fits(v));
/** A picture of the examples is an address next to the app, everything else is in the project. */
export const isAsset = a => typeof a === "string" ? !/^([a-z][\w+.-]*:|\/|\\)/i.test(a) : typeof a?.data === "string";
/** Without `libraries`, a project may use all there are. */
export const isLibraries = l => l === undefined || l === null || Array.isArray(l) && l.length <= 20 && l.every(n => typeof n === "string" && /^[a-z][\w-]{0,30}$/.test(n));
export const base = value => isMap(value?.files, v => typeof v === "string") && isMap(value.assets ?? {}, isAsset) && isLibraries(value.libraries) ? { files: value.files, assets: value.assets ?? {}, ...value.libraries ? { libraries: value.libraries } : {} } : no(400, "invalid");
export function changes(value) {
  if (value === null || value === undefined) return null;
  const fits = typeof value === "object" && isMap(value.files ?? {}, v => typeof v === "string") && isMap(value.written ?? {}, v => typeof v === "string") && Array.isArray(value.removed ?? [])
    && isMap(value.assets ?? {}, a => typeof a?.data === "string" || typeof a?.from === "string" || typeof a?.url === "string" && !/^\s*(javascript|https?:|\/\/)/i.test(a.url));
  return fits ? value : no(400, "invalid");
}
export function results(value) {
  if (value === null || value === undefined) return null;
  if (!Array.isArray(value) || value.length > 500) no(400, "invalid");
  return JSON.stringify(value.map(r => Object.fromEntries(["suite", "test", "name", "state", "message"].map(k => [k, String(r?.[k] ?? "").slice(0, 1000)]))));
}
/** Who sees which file of a task: only what differs from "can be changed" is kept. */
export const roles = (value, files) => JSON.stringify(Object.fromEntries(Object.entries(value ?? {}).filter(([p, r]) => p in files && ["readonly", "hidden", "teacher", "target"].includes(r))));
export const parse = value => JSON.parse(value ?? "null");
export const counts = value => {
  const list = parse(value);
  return list && { passed: list.filter(r => r.state === "passed").length, all: list.length };
};

/** A task's project. `solution`: { files, assets } that are to become of files with the same names. Whoever sends a task to a student goes through `forStudent`. */
export function taskBase(value) {
  const project = base(value), r = value.roles ?? {}, { files = {}, assets = {} } = value.solution ?? {}, all = { ...project.files, ...project.assets };
  if (!isMap(files, v => typeof v === "string") || !isMap(assets, isAsset)) no(400, "invalid");
  const fitting = o => Object.fromEntries(Object.entries(o).filter(([p]) => Object.hasOwn(all, p) && r[p] !== "teacher")), solution = { files: fitting(files), assets: fitting(assets) };
  return { ...project, ...Object.keys({ ...solution.files, ...solution.assets }).length ? { solution } : {} };
}
/** The project of a task in the library. */
export const fromItem = ({ files, assets, libraries, solution }) => ({ files, assets, ...libraries ? { libraries } : {}, ...solution ? { solution } : {} });

export const isTutorial = p => /^tutorial(\.(de|en))?\.md$/i.test(p);
/** The project a student gets: without the files that are only for teachers. */
export const forStudent = ({ files, assets, libraries }, r) => {
  const mine = o => Object.fromEntries(Object.entries(o).filter(([p]) => r[p] !== "teacher"));
  const found = { files: mine(files), assets: mine(assets), libraries }, unseen = Object.keys({ ...found.files, ...found.assets }).filter(isTutorial); // it is a card
  return { ...found, roles: { ...Object.fromEntries(Object.entries(r).filter(([, x]) => x !== "teacher")), ...Object.fromEntries(unseen.map(p => [p, "hidden"])) } };
};

export const times = body => {
  const [start, due] = [body.start, body.due].map(t => Number.isFinite(t) ? Math.round(t) : null);
  if (start !== null && due !== null && start >= due) no(400, "times");
  return [start, due];
};
