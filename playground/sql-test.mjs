// node playground/sql-test.mjs [folder for pictures, or -] [only]: SQL projects: results, tables from CSV and setup.sql, mistakes, the console, the diagram, completion.
import assert from "node:assert/strict";
import fs from "node:fs";
import { open } from "./ide-parts.mjs";

const { start, run, state, printed, shot, base, context, all } = await open("sql");
const setup = `-- the school
CREATE TABLE class (id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE);
CREATE TABLE pupil (
  id INTEGER PRIMARY KEY, name TEXT, age INTEGER,
  class_id INTEGER REFERENCES class(id)
);
INSERT INTO class VALUES (1, '7a'), (2, '7b');
INSERT INTO pupil VALUES (1, 'Ada', 12, 1), (2, 'Bo', 13, 1), (3, 'Cem', NULL, 2);
CREATE VIEW oldest AS SELECT name, max(age) AS age FROM pupil;
`;
const box = (p, text) => p.locator(`.sql:has-text(${JSON.stringify(text)})`).waitFor();
const type = async (p, text) => {
  await p.click(".prompt .cm-content");
  await p.keyboard.insertText(text);
  await p.keyboard.press("Escape");
  await p.keyboard.press("Enter");
};
const rows = p => p.locator(".sql section").evaluateAll(all => all.map(s => [...s.querySelectorAll("tr")].map(r => [...r.children].map(c => c.textContent).join("|"))));
const ide = "document.querySelector('codebude-ide')";

await all([
  ["results of several statements, always from the beginning", async p => {
    await start(p, { "setup.sql": setup, "queries.sql": "SELECT p.name, c.name AS class FROM pupil p JOIN class c ON p.class_id = c.id ORDER BY p.id;\nUPDATE pupil SET age = age + 1; -- a comment\nSELECT name, age FROM pupil WHERE name <> 'x;y';\nDELETE FROM pupil WHERE id > 1;\nSELECT count(*) FROM pupil" });
    await box(p, "Cem");
    assert.deepEqual(await rows(p), [["name|class", "Ada|7a", "Bo|7a", "Cem|7b"], [], ["name|age", "Ada|13", "Bo|14", "Cem|NULL"], [], ["count(*)", "1"]]);
    await box(p, "3 rows changed");
    await box(p, "2 rows deleted");
    await shot(p, "sql-results");
    await run(p);
    await box(p, "Cem");
    // the console answers there, and goes on with the same database
    await type(p, "SELECT upper(name) AS u, age FROM pupil; INSERT INTO class (name) VALUES ('8a')");
    await printed(p, "1 row added");
    assert.deepEqual(await p.locator(".live-console tr").evaluateAll(all => all.map(r => r.cells[1].textContent.trim())), ["u", "ADA"]);
    await type(p, "SELECT count(*) AS classes FROM class");
    await printed(p, "classes\n1\t3");
    assert.equal(await p.locator(".sql section").count(), 5);
    await type(p, "SELECT nam FROM pupil");
    await printed(p, "There is no column nam");
    await p.locator(".sql .code").nth(2).click();
    assert.equal(await p.evaluate(`${ide}.cursor.line`), 3);
    assert.match(await p.evaluate(`${ide}.picture()`), /^data:image\/jpeg/);
  }],
  ["CSV files become tables; numbers, quotes, semicolons", async p => {
    await start(p, { "main.sql": "SELECT * FROM weather WHERE rain > 1.5;\nSELECT typeof(day), typeof(rain), typeof(plz) FROM weather LIMIT 1;\nSELECT * FROM people", "data/weather.csv": "\ufeffday;rain;plz;note\n1;2,5;01234;\"a;b\"\n2;0;80331;\n3;1,75;99999;x\n", "people.csv": "name,says\nAda,\"He said \"\"hi\"\"\"\n" });
    await box(p, "He said \"hi\"");
    assert.deepEqual(await rows(p), [["day|rain|plz|note", "1|2.5|01234|a;b", "3|1.75|99999|x"], ["typeof(day)|typeof(rain)|typeof(plz)", "integer|real|text"], ["name|says", "Ada|He said \"hi\""]]);
  }],
  ["mistakes are explained where they are, while typing and when running", async p => {
    await start(p, { "setup.sql": setup, "main.sql": "SELECT name FROM pupil;\nSELECT nme FROM pupil;" }, { run: false });
    const bad = async (text, title, place) => {
      await p.evaluate(`${ide}.setFile("main.sql", ${JSON.stringify(text)})`);
      await p.locator(`#problems button:has-text(${JSON.stringify(title)})`).waitFor();
      if (place) assert.match(await p.locator("#problems button").first().textContent(), place);
    };
    await bad("SELECT name FROM pupil;\nSELECT nme FROM pupil;", "There is no column nme", /line 2/);
    await bad("SELECT * FROM pupils", "There is no table pupils");
    await bad("SELECT name\nFROM pupil\nWERE age > 3", "SQL does not fit together at");
    await bad("SELECT * FROM pupil WHERE count(*) > 1", "cannot stand in WHERE");
    await bad("INSERT INTO class VALUES (1, 'x')", "has this value already");
    await bad("INSERT INTO pupil VALUES (9, 'x', 1, 77)", "The foreign key leads nowhere");
    await bad("SELECT 'abc FROM pupil", "SQL does not know");
    await bad("SELECT (1", "The statement is not finished");
    await shot(p, "sql-mistakes");
    await run(p);
    await printed(p, "The statement is not finished");
    await p.evaluate(`${ide}.setFile("setup.sql", "CREATE TABL x (a);")`);
    await run(p);
    await printed(p, "setup.sql:1");
  }],
  ["looks: readable in dark and light, comments as titles, mistakes in their place, copying", async p => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await start(p, { "setup.sql": setup, "main.sql": "-- All pupils\nSELECT name, age FROM pupil;\n\n-- not above\n\nSELECT 1; -- behind\nSELECT 2;\n-- Wrong\nSELECT nme FROM pupil;" });
    await box(p, "There is no column nme");
    assert.deepEqual(await p.locator(".sql h3").allTextContents(), ["All pupils", "Wrong"]);
    assert.equal(await p.locator(".sql .bad .code").textContent(), "SELECT nme FROM pupil");
    await printed(p, "main.sql:9 ");
    for (const theme of ["light", "dark"]) {
      await p.evaluate(t => document.querySelector("codebude-ide").setAttribute("theme", t), theme);
      const contrasts = await p.evaluate(() => {
        const root = document.querySelector("codebude-ide").shadowRoot, c = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
        const light = (...colours) => {
          c.clearRect(0, 0, 1, 1);
          for (const colour of colours) { c.fillStyle = colour; c.fillRect(0, 0, 1, 1); }
          const [r, g, b] = [...c.getImageData(0, 0, 1, 1).data].slice(0, 3).map(v => (v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
          return 0.2126 * r + 0.7152 * g + 0.0722 * b;
        };
        return [".sql td", ".sql th", ".sql h3", ".sql .code", ".sql .code b", ".sql footer span", ".sql .copy", ".sql .bad p", ".sql .bad strong"].map(s => {
          const n = root.querySelector(s), backs = [];
          for (let b = n; b; b = b.parentElement) backs.unshift(getComputedStyle(b).backgroundColor);
          const [x, y] = [light(...backs), light(...backs, getComputedStyle(n).color)].sort((a, b) => b - a);
          return [s, (x + 0.05) / (y + 0.05)];
        });
      });
      for (const [s, contrast] of contrasts) assert.ok(contrast >= 4.5, `${theme}: ${s} ${contrast}`);
      await shot(p, `sql-${theme}`);
    }
    const [stage, sql] = await p.evaluate(() => ["#stage", ".sql"].map(s => JSON.stringify(document.querySelector("codebude-ide").shadowRoot.querySelector(s).getBoundingClientRect())));
    assert.equal(sql, stage);
    await p.locator(".sql .copy").first().click();
    assert.equal(await p.evaluate(() => navigator.clipboard.readText()), "name\tage\nAda\t12\nBo\t13\nCem\t");
    // typing: completion, an open bracket, what was typed before
    await p.click(".prompt .cm-content");
    await p.keyboard.type("SELECT count(*) FROM pup", { delay: 15 });
    await p.locator(".prompt .cm-tooltip-autocomplete li:has-text('pupil')").waitFor();
    await p.waitForTimeout(150);
    await p.keyboard.press("Enter");
    await p.keyboard.press("Enter");
    await printed(p, "count(*)\n1\t3");
    await shot(p, "sql-console");
    await p.keyboard.press("ArrowUp");
    assert.equal(await p.locator(".prompt .cm-content").textContent(), "SELECT count(*) FROM pupil");
    await p.click(".prompt .icon-button");
    assert.equal((await state(p)).console, "");
  }],
  ["an endless query is ended", async p => {
    await start(p, { "main.sql": "WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n) SELECT max(i) FROM n;" });
    await p.waitForTimeout(800);
    assert.equal((await state(p)).running, true);
    await p.evaluate(`${ide}.stop()`);
    await p.waitForFunction(() => !document.querySelector("codebude-ide").state.running);
    await p.evaluate(`${ide}.setFile("main.sql", "SELECT 42 AS answer")`);
    await run(p);
    await box(p, "42");
  }],
  ["diagram of the tables, export as SQLite file and that file as database", async p => {
    await start(p, { "setup.sql": setup, "main.sql": "SELECT 1" }, { run: false });
    await p.waitForTimeout(100);
    await p.evaluate(`${ide}.view = "classes"`);
    for (const t of ["class_id", "oldest", "name: TEXT"]) await p.locator(`#diagram:has-text(${JSON.stringify(t)})`).waitFor();
    await shot(p, "sql-tables");
    const [file] = await Promise.all([p.waitForEvent("download"), p.evaluate(`void ${ide}.command("export-database")`)]), bytes = fs.readFileSync(await file.path());
    assert.equal(bytes.subarray(0, 15).toString(), "SQLite format 3");
    await start(p, { "main.sql": "SELECT name FROM pupil WHERE id = 1" }, { assets: { "school.sqlite": bytes.toString("base64") } });
    await box(p, "Ada");
  }],
  ["completion: keywords, tables, columns", async p => {
    await start(p, { "setup.sql": setup, "main.sql": "" }, { run: false });
    await p.evaluate(`${ide}.showFile("main.sql")`);
    await p.waitForFunction(() => document.querySelector("codebude-ide").state.errors === 0);
    await p.waitForTimeout(1200);
    await p.click(".cm-content");
    for (const [text, wanted] of [["SEL", "SELECT"], ["SELECT * FROM pup", "pupil"], ["SELECT pupil.ag", "age"]]) {
      await p.keyboard.type(text, { delay: 20 });
      await p.locator(`.cm-tooltip-autocomplete li:has-text("${wanted}")`).first().waitFor();
      await p.keyboard.press("Escape");
      await p.keyboard.press("Enter");
    }
  }],
  ["compact, player and German", async p => {
    const files = { "setup.sql": setup, "main.sql": "SELECT * FROM pupil" };
    await start(p, files, { layout: "", lang: "de" });
    await box(p, "Cem");
    await box(p, "3 Zeilen");
    await shot(p, "sql-compact");
    await start(p, files, { layout: "player" });
    await box(p, "Cem");
    await shot(p, "sql-player");
  }],
]);
