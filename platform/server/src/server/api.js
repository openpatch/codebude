// What people may ask the server for. A request that is not for them gets the same answer as one for something that does not exist.
// The routes are in api/, one file for each area.
import { createAccess } from "./api/access.js";
import { createAccounts } from "./api/accounts.js";
import { createAdmin } from "./api/admin.js";
import { Attempts } from "./api/attempts.js";
import { HOUR, Refused, no } from "./api/checks.js";
import { createClasses } from "./api/classes.js";
import { createCollections } from "./api/collections.js";
import { createGallery } from "./api/gallery.js";
import { createLibrary } from "./api/library.js";
import { createNetwork } from "./api/network.js";
import { createProjects } from "./api/projects.js";
import { createTasks } from "./api/tasks.js";
import { hashOf } from "./data.js";
import { GITHUB, Unreachable } from "./remote.js";

export { Refused };

/** Who may use which routes of an area; those for `anyone` need no account. */
const ALLOWED = { anyone: [], users: ["student", "teacher", "admin"], teachers: ["teacher", "admin"], admins: ["admin"] };
/**
 * In this order: an area can use what the ones before it return beside their routes.
 * @type {((shared: any) => any)[]}
 */
const AREAS = [createAccounts, createProjects, createCollections, createLibrary, createNetwork, createTasks, createClasses, createGallery, createAdmin];

export function createApi(db, { setupCode = null, appFile = () => null, serverAssets = () => null, isLocalFine = false, github = GITHUB } = {}) {
  const shared = { db, stopNetworks: () => {}, attempts: new Attempts(), setupCode, appFile, serverAssets, isLocalFine, github, ...createAccess({ db }) };
  const areas = AREAS.map(create => {
    const { routes, ...more } = create(shared);
    Object.assign(shared, more);
    return routes;
  });

  const routes = areas.flatMap(area => Object.entries(area).flatMap(([who, list]) => Object.entries(list).map(([key, job]) => {
    const [method, address] = key.split(" "), names = [...address.matchAll(/:(\w+)/g)].map(m => m[1]);
    return { method, pattern: new RegExp(`^${address.replace(/:\w+/g, "([^/]+)")}$`), names, job, allowed: ALLOWED[who] };
  })));

  /** Answers `{ answer, cookie }`, `{ file, name }` or `{ bytes, type, tag, isForever }`; what is at an address forever is not asked for again. */
  return Object.assign(async function api({ method, address, query, body, token, from }) {
    const user = token ? db.get("SELECT users.* FROM sessions JOIN users ON users.id = sessions.user WHERE sessions.hash = ? AND sessions.ends > ?", hashOf(token), Date.now()) ?? null : null;
    for (const { method: m, pattern, names, job, allowed } of routes) {
      const found = m === method && pattern.exec(address);
      if (!found) continue;
      if (allowed.length) {
        if (!user) no(401, "session");
        if (!allowed.includes(user.role)) no(404, "missing");
        // the first password was on paper: nothing works before there is a new one
        if (user.fresh && user.role !== "student" && address !== "password") no(403, "fresh");
        if (Date.now() - user.seen > HOUR) db.run("UPDATE users SET seen = ? WHERE id = ?", Date.now(), user.id);
      }
      const answer = await Promise.resolve().then(() => job({ user, token, query, body: body ?? {}, address: from, ...Object.fromEntries(names.map((n, i) => [n, found[i + 1]])) })).catch(e => { throw e instanceof Unreachable ? new Refused(400, e.code) : e; });
      return answer?.cookie || answer?.file || answer?.bytes ? answer : { answer };
    }
    return no(404, "missing");
  }, {
    /** Bytes that somebody can still add. */
    spaceLeft: shared.spaceLeft,
    stopNetworks: shared.stopNetworks,
    /** Whose key for git this is. */
    userOfKey(key) {
      const row = /^cb-[\w-]{32}$/.test(key) && db.get("SELECT keys.id AS key, keys.used, users.* FROM keys JOIN users ON users.id = keys.user WHERE keys.hash = ? AND users.role <> 'student' AND users.fresh = 0", hashOf(key));
      if (!row) return null;
      if (Date.now() - (row.used ?? 0) > HOUR / 12) {
        db.run("UPDATE keys SET used = ? WHERE id = ?", Date.now(), row.key);
        db.run("UPDATE users SET seen = ? WHERE id = ?", Date.now(), row.id);
      }
      return row;
    },
  });
}
