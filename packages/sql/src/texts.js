// What SQLite says, in plain words.
const en = {
  toCode: "Show in the code", copy: "Copy", copyAbout: "Copy the table, for example for a spreadsheet", copied: "Copied", notCopied: "Not possible",
  rows: n => n === 1 ? "1 row" : `${n} rows`, first: n => `the first ${n} are shown`, done: "Done", nothing: "There is no statement in this file yet.", tooLong: "This took too long, so it was ended. Does a join lack its condition?",
  changed: (n, w) => `${n === 1 ? "1 row" : `${n} rows`} ${{ insert: "added", replace: "added", update: "changed", delete: "deleted" }[w]}`, created: (kind, name) => `The ${kind} ${name} was created`,
  words: [
    [/no such table: (\S+)/, n => [`There is no table ${n}`, "Check the spelling. Tables come from setup.sql, which runs before every other file, from CSV files and from an SQLite database in the project."]],
    [/no such column: (\S+)/, n => [`There is no column ${n}`, "Check the spelling, and whether its table is named after FROM or JOIN. A text needs single quotation marks: 'text'."]],
    [/has no column named (\S+)/, n => [`The table has no column ${n}`, "Check the spelling."]],
    [/ambiguous column name: (\S+)/, n => [`Several tables have a column ${n}`, "Write the table before it: table.column."]],
    [/no such function: (\S+)/, n => [`There is no function ${n}`, "Check the spelling. SQLite knows COUNT, SUM, AVG, MIN, MAX, ROUND, LENGTH, UPPER, LOWER, SUBSTR, STRFTIME and more."]],
    [/near "([^"]+)": syntax error/, n => [`SQL does not fit together at ${n}`, "Look at the word before it, too: is a comma, a bracket or a keyword missing? The order is SELECT, FROM, JOIN, WHERE, GROUP BY, HAVING, ORDER BY, LIMIT."]],
    [/incomplete input/, () => ["The statement is not finished", "Is a closing bracket or quotation mark missing, or the rest of the statement?"]],
    [/unrecognized token: (.+)/, n => [`SQL does not know ${n}`, "Is a quotation mark missing? A text has single ones at both ends."]],
    [/UNIQUE constraint failed: (\S+)/, n => [`${n} has this value already`, "A key may occur only once."]],
    [/NOT NULL constraint failed: (\S+)/, n => [`${n} must have a value`, "The table does not allow NULL there."]],
    [/FOREIGN KEY constraint failed/, () => ["The foreign key leads nowhere", "The row it refers to has to exist first, and cannot be deleted while others refer to it."]],
    [/CHECK constraint failed: (.+)/, n => [`This value is not allowed: ${n}`, "The table has a condition for it."]],
    [/table (\S+) already exists/, n => [`There is a table ${n} already`, "Every run begins with a new database, so each table is created only once."]],
    [/misuse of aggregate/, () => ["COUNT, SUM, AVG, MIN and MAX cannot stand in WHERE", "Conditions for groups are written after HAVING."]],
    [/(\d+) values for (\d+) columns/, (a, b) => [`${a} values for ${b} columns`, "INSERT needs one value for each column, or the names of the columns after the table."]],
    [/./, () => ["SQLite reports a mistake", ""]],
  ],
};
const de = {
  toCode: "Im Code zeigen", copy: "Kopieren", copyAbout: "Tabelle kopieren, zum Beispiel für eine Tabellenkalkulation", copied: "Kopiert", notCopied: "Nicht möglich",
  rows: n => n === 1 ? "1 Zeile" : `${n} Zeilen`, first: n => `die ersten ${n} werden gezeigt`, done: "Erledigt", nothing: "In dieser Datei steht noch keine Anweisung.", tooLong: "Das hat zu lange gedauert und wurde beendet. Fehlt bei einem JOIN die Bedingung?",
  changed: (n, w) => `${n === 1 ? "1 Zeile" : `${n} Zeilen`} ${{ insert: "hinzugefügt", replace: "hinzugefügt", update: "geändert", delete: "gelöscht" }[w]}`, created: (kind, name) => `${{ table: "Die Tabelle", view: "Die Sicht", index: "Der Index", "unique index": "Der Index", trigger: "Der Trigger" }[kind]} ${name} wurde angelegt`,
  words: [
    [/no such table: (\S+)/, n => [`Es gibt keine Tabelle ${n}`, "Prüfe die Schreibweise. Tabellen kommen aus setup.sql, das vor jeder anderen Datei läuft, aus CSV-Dateien und aus einer SQLite-Datenbank im Projekt."]],
    [/no such column: (\S+)/, n => [`Es gibt keine Spalte ${n}`, "Prüfe die Schreibweise und ob ihre Tabelle hinter FROM oder JOIN steht. Ein Text braucht einfache Anführungszeichen: 'Text'."]],
    [/has no column named (\S+)/, n => [`Die Tabelle hat keine Spalte ${n}`, "Prüfe die Schreibweise."]],
    [/ambiguous column name: (\S+)/, n => [`Mehrere Tabellen haben eine Spalte ${n}`, "Schreibe die Tabelle davor: tabelle.spalte."]],
    [/no such function: (\S+)/, n => [`Es gibt keine Funktion ${n}`, "Prüfe die Schreibweise. SQLite kennt COUNT, SUM, AVG, MIN, MAX, ROUND, LENGTH, UPPER, LOWER, SUBSTR, STRFTIME und mehr."]],
    [/near "([^"]+)": syntax error/, n => [`Bei ${n} passt das SQL nicht zusammen`, "Sieh dir auch das Wort davor an: Fehlt ein Komma, eine Klammer oder ein Schlüsselwort? Die Reihenfolge ist SELECT, FROM, JOIN, WHERE, GROUP BY, HAVING, ORDER BY, LIMIT."]],
    [/incomplete input/, () => ["Die Anweisung ist nicht zu Ende", "Fehlt eine schließende Klammer, ein Anführungszeichen oder der Rest der Anweisung?"]],
    [/unrecognized token: (.+)/, n => [`${n} kennt SQL nicht`, "Fehlt ein Anführungszeichen? Ein Text hat an beiden Enden ein einfaches."]],
    [/UNIQUE constraint failed: (\S+)/, n => [`${n} hat diesen Wert schon`, "Ein Schlüssel darf nur einmal vorkommen."]],
    [/NOT NULL constraint failed: (\S+)/, n => [`${n} braucht einen Wert`, "Die Tabelle erlaubt dort kein NULL."]],
    [/FOREIGN KEY constraint failed/, () => ["Der Fremdschlüssel führt nirgendwohin", "Die Zeile, auf die er verweist, muss es schon geben. Sie lässt sich nicht löschen, solange andere auf sie verweisen."]],
    [/CHECK constraint failed: (.+)/, n => [`Dieser Wert ist nicht erlaubt: ${n}`, "Die Tabelle hat dafür eine Bedingung."]],
    [/table (\S+) already exists/, n => [`Eine Tabelle ${n} gibt es schon`, "Jeder Start beginnt mit einer neuen Datenbank, deshalb wird jede Tabelle nur einmal angelegt."]],
    [/misuse of aggregate/, () => ["COUNT, SUM, AVG, MIN und MAX können nicht in WHERE stehen", "Bedingungen für Gruppen stehen hinter HAVING."]],
    [/(\d+) values for (\d+) columns/, (a, b) => [`${a} Werte für ${b} Spalten`, "INSERT braucht einen Wert für jede Spalte, oder hinter der Tabelle die Namen der Spalten."]],
    [/./, () => ["SQLite meldet einen Fehler", ""]],
  ],
};
export const texts = isGerman => isGerman ? de : en;

/** An error of the worker as the IDE shows it. */
export function explain({ path, line, column, message }, isGerman) {
  const [pattern, say] = texts(isGerman).words.find(([p]) => p.test(message)), [title, about] = say(...pattern.exec(message).slice(1));
  return { file: path, line, column, text: message, title, about, error: true, imports: [], fixes: [] };
}
