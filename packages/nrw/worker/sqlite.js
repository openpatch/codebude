// Bundled with the same sql.js and SQLite binary as the SQL editor.
import init from "../../sql/dist/sqlite.js";
import wasmBinary from "../../sql/dist/sql-wasm-browser.wasm";

const engine = init({ wasmBinary });
const connections = new Map(), databases = new Map();
const decoder = new TextDecoder();

// sql.js gives us column labels, but not sqlite3_column_decltype. SQLite
// preserves declared types through a view, even for an empty SELECT or aliases.
function declaredTypes(db, sql) {
  const view = "columns_" + Math.random().toString(36).slice(2);
  let created = false;
  try {
    db.run(`CREATE TEMP VIEW ${view} AS ${sql}`);
    created = true;
    return db.exec(`PRAGMA temp.table_info(${view})`)[0].values.map(row => row[2].split("(")[0].trim().toUpperCase());
  } catch {
    // PRAGMA, RETURNING and other statements cannot define a view.
    return [];
  } finally {
    if (created) db.run(`DROP VIEW temp.${view}`);
  }
}

function type(value) {
  if (typeof value === "bigint") return "INTEGER";
  if (typeof value === "number") return "REAL";
  if (value instanceof Uint8Array) return "BLOB";
  return value == null ? "NULL" : "TEXT";
}

function string(value) {
  if (value == null) return null;
  if (value instanceof Uint8Array) return decoder.decode(value);
  if (typeof value === "number" && Number.isInteger(value) && Math.abs(value) < 1e15) return value.toFixed(1);
  return String(value);
}

function execute(db, sql) {
  if (typeof sql !== "string" || !sql.trim()) throw new Error("Empty SQL statement");
  const statement = db.prepare(sql);
  try {
    const names = statement.getColumnNames(), rows = [];
    if (!names.length) {
      statement.step();
      return {};
    }
    const types = /^(select|with|values)\b/i.test(sql.trimStart()) ? declaredTypes(db, statement.getSQL()) : [];
    let cells = 0;
    while (statement.step()) {
      if ((cells += names.length) > 1000000) throw new Error("Result too large. Use LIMIT to select fewer rows.");
      const row = statement.get(null, { useBigInt: true });
      if (!rows.length) row.forEach((value, i) => { types[i] ||= type(value); });
      rows.push(row.map(string));
    }
    return { names, types: names.map((_, i) => types[i] || "NULL"), rows };
  } finally {
    statement.free();
  }
}

function snapshot(db) {
  try {
    return db.export();
  } catch (e) {
    // A write transaction can only be saved when COMMIT or RELEASE completes.
    if (!e.message.includes("SQLite is busy or locked")) throw e;
  }
}

async function handle({ id, op, connection, path, bytes, sql }) {
  const SQL = await engine;
  if (op === "open") {
    let store = path && databases.get(path);
    if (!store) {
      const db = new SQL.Database(bytes?.length ? new Uint8Array(bytes) : undefined);
      try {
        db.exec("PRAGMA schema_version");
      } catch (e) {
        db.close();
        throw e;
      }
      store = { db, path, users: 0 };
      if (path) databases.set(path, store);
    }
    store.users++;
    connections.set(id, store);
    return { result: {} };
  }

  const store = connections.get(connection);
  if (!store) throw new Error("Database closed");
  if (op === "close") {
    connections.delete(connection);
    if (!--store.users) {
      store.db.close();
      if (store.path) databases.delete(store.path);
    }
    return;
  }
  const result = execute(store.db, sql);
  if (!store.path || /^\s*(select|values|explain)\b/i.test(sql)) return { result };
  return { result, path: store.path, bytes: snapshot(store.db) };
}

addEventListener("message", async ({ data }) => {
  try {
    const answer = await handle(data);
    if (answer) postMessage({ id: data.id, ...answer }, answer.bytes ? [answer.bytes.buffer] : []);
  } catch (e) {
    postMessage({ id: data.id, result: { error: e.message || String(e) } });
  }
});
