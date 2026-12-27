// SQLite in a worker, so that a query that takes too long can be ended.
import { files } from "./files.js";
import initSqlJs from "./sqlite.js";

const MOST = 1000; // rows that are shown
let SQL, db = null;
const start = initSqlJs({ locateFile: name => files[name] });

const quoted = name => `"${name.replaceAll('"', '""')}"`;

/** A CSV file as rows of texts. */
function readCsv(text) {
  const first = text.replace(/^\ufeff/, "").split(/\r?\n/, 1)[0], count = c => first.split(c).length, by = [";", "\t", ","].reduce((a, b) => count(b) > count(a) ? b : a);
  const rows = [[]];
  let cell = "", isQuoted = false;
  text = text.replace(/^\ufeff/, "");
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (isQuoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') cell += text[++i];
      else isQuoted = false;
    } else if (c === '"' && !cell) isQuoted = true;
    else if (c === by || c === "\n") {
      rows.at(-1).push(cell);
      cell = "";
      if (c === "\n") rows.push([]);
    } else if (c !== "\r") cell += c;
  }
  if (cell || rows.at(-1).length) rows.at(-1).push(cell);
  return { rows: rows.filter(r => r.length > 1 || r[0]), by };
}
function addCsv(name, text) {
  const { rows: [head, ...rows], by } = readCsv(text);
  if (!head) return;
  // where a semicolon is between the values, numbers have a comma
  const number = v => by === ";" && /^-?\d+,\d+$/.test(v) ? v.replace(",", ".") : v;
  const columns = head.map((h, i) => h.trim() || "column" + (i + 1)), kinds = columns.map((_, i) => {
    const values = rows.map(r => number(r[i] ?? "")).filter(v => v !== "");
    return values.length && values.every(v => /^-?(0|[1-9]\d*)$/.test(v)) ? "INTEGER" : values.length && values.every(v => /^-?(0|[1-9]\d*)(\.\d+)?$/.test(v)) ? "REAL" : "TEXT";
  });
  const table = quoted(name);
  db.run(`CREATE TABLE ${table} (${columns.map((c, i) => `${quoted(c)} ${kinds[i]}`).join(", ")})`);
  const insert = db.prepare(`INSERT INTO ${table} VALUES (${columns.map(() => "?").join(", ")})`);
  db.run("BEGIN");
  for (const r of rows) insert.run(columns.map((_, i) => r[i] === undefined || r[i] === "" ? null : kinds[i] === "TEXT" ? r[i] : Number(number(r[i]))));
  db.run("COMMIT");
  insert.free();
}

/** All tables and views with their columns and foreign keys. */
function schema() {
  const rows = sql => db.exec(sql)[0]?.values ?? [];
  return rows("SELECT name, type FROM sqlite_schema WHERE type IN ('table', 'view') AND name NOT LIKE 'sqlite_%' ORDER BY rootpage, name").map(([name, type]) => ({
    name, type,
    columns: rows(`PRAGMA table_info(${quoted(name)})`).map(([, column, kind, notNull, , key]) => ({ name: column, type: kind, notNull: !!notNull, isKey: key > 0 })),
    links: rows(`PRAGMA foreign_key_list(${quoted(name)})`).map(r => ({ from: r[3], table: r[2], to: r[4] })),
  }));
}

/** Runs the statements of a text. `withRows`: else queries are only checked. */
function execute(path, text, withRows) {
  const results = [], statements = db.iterateStatements(text);
  let at = 0, title = "";
  const before = /^(?:\s|--[^\n]*(?:\n|$)|\/\*[^]*?\*\/|;)*/;
  const skip = () => {
    // spaces and comments before a statement
    const passed = before.exec(text.slice(at))[0];
    // the comment right above it says what it is for
    // not one that stands behind the statement before
    title = /\n((?:[ \t]*--[^\n]*\n)+)[ \t]*$/.exec((at ? "" : "\n") + passed)?.[1].replace(/^[ \t]*-+[ \t]?/gm, "").replace(/\s+/g, " ").trim() ?? "";
    at += passed.length;
  };
  for (;;) {
    skip();
    let s;
    try {
      const next = statements.next();
      if (next.done) return { results, error: null };
      s = next.value;
      // SQLite gives the comments above it, too
      const sql = s.getSQL().replace(before, ""), columns = s.getColumnNames(), changed = db.getRowsModified();
      const entry = { path, at, line: text.slice(0, at).split("\n").length, sql: sql.trim(), title, columns, rows: [], count: 0, changes: 0 };
      if (withRows || !columns.length) {
        while (s.step()) {
          if (entry.rows.length < MOST) entry.rows.push(s.get().map(v => v instanceof Uint8Array ? `(${v.length} bytes)` : v));
          entry.count++;
        }
      }
      if (/^(insert|update|delete|replace|with)\b/i.test(entry.sql) && !columns.length) entry.changes = db.getRowsModified();
      results.push(entry);
      const from = text.indexOf(sql.trim(), at);
      at = (from < 0 ? at : from) + sql.trim().length;
    } catch (e) {
      const message = String(e?.message ?? e), rest = text.slice(at), end = /;/.exec(rest)?.index ?? rest.length;
      // the word that SQLite names, as near as possible
      const word = /near "([^"]+)"/.exec(message)?.[1] ?? /(?:no such (?:column|table|function): |ambiguous column name: |has no column named )(?:[\w]+\.)?(\S+)/.exec(message)?.[1];
      let i = word ? new RegExp(`(?<![\\w])${word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\w])`, "i").exec(rest)?.index ?? -1 : -1;
      if (i > end && /near/.test(message)) i = rest.indexOf(word);
      const place = at + Math.max(0, i), before = text.slice(0, place).split("\n");
      return { results, error: { path, line: before.length, column: before.at(-1).length + 1, message, word: word ?? null, title, sql: rest.slice(0, end).trim(), at } };
    }
  }
}

/** A new database from the files of the project: an SQLite file, tables from CSV files, and what setup.sql does. */
function build({ database, tables, setup }) {
  db?.close();
  db = new SQL.Database(database ?? undefined);
  db.run("PRAGMA foreign_keys = ON");
  for (const [name, text] of tables) addCsv(name, text);
  return setup ? execute(setup.path, setup.text, true).error : null;
}

const tasks = {
  start: () => null,
  /** What is wrong in the files, and which tables there are. */
  check({ base, files }) {
    const errors = [], first = build(base);
    if (first) errors.push(first);
    const found = schema();
    if (!first) {
      for (const [path, text] of Object.entries(files)) {
        if (path === base.setup?.path) continue;
        build(base);
        const { error } = execute(path, text, false);
        if (error) errors.push(error);
        for (const t of schema()) if (!found.some(f => f.name === t.name)) found.push(t);
      }
    }
    return { errors, schema: found };
  },
  run({ base, path, text }) {
    const error = build(base);
    return error ? { results: [], error } : path === base.setup?.path ? { ...(build({ ...base, setup: null }), execute(path, text, true)) } : execute(path, text, true);
  },
  /** Goes on with the database of the last run. */
  evaluate: ({ text }) => execute(null, text, true),
  save: () => db.export(),
};

addEventListener("message", async ({ data }) => {
  try {
    SQL ??= await start;
    postMessage({ id: data.id, result: tasks[data.task](data) });
  } catch (e) { postMessage({ id: data.id, failure: String(e?.message ?? e) }); }
});
