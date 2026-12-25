// What Typst says, in plain words. Its own hints are kept.
const en = {
  words: [
    [/^unclosed delimiter/, () => ["Something is opened here and not closed", "Each *, _, $, quotation mark or bracket needs its partner. To write the sign itself, put a \\ before it."]],
    [/^unexpected closing (.+)/, () => ["This bracket closes nothing", "Remove it, or add the opening one."]],
    [/^expected expression/, () => ["A value is missing", "After #, =, a comma or an operator, Typst expects a value or a function."]],
    [/^expected (.+)/, n => [`Typst expects ${n} here`, "Is something missing, here or in the line before?"]],
    [/^unknown variable: (\S+?)(?:,|$)/, n => [`Nothing has the name ${n}`, "Check the spelling. Own names are made with #let. In formulas, words need quotation marks."]],
    [/^unexpected argument: (\S+)/, n => [`This function has no argument ${n}`, "Check the spelling."]],
    [/^unexpected argument/, () => ["The function gets too many values", "Look at the values in its brackets."]],
    [/^missing argument: (\S+)/, n => [`The argument ${n} is missing`, "The function needs this value."]],
    [/^label `<(.+?)>` does not exist/, n => [`There is no label <${n}>`, "Write it after the heading or figure that you mean."]],
    [/^(?:failed to load file|file not found)/, () => ["This file is not in the project", "Check the name and the folder. Capital letters count."]],
    [/^(?:failed to load package|package not found)/, () => ["The package was not loaded", "Packages come from the internet. Without a connection, or on a server of a school, they cannot be used."]],
    [/^cannot (add|subtract|multiply|divide|compare)/, () => ["These values do not fit together", "Numbers, lengths and texts are different kinds. str(…) makes a text of a number."]],
    [/./, () => ["Typst reports a mistake", ""]],
  ],
};
const de = {
  words: [
    [/^unclosed delimiter/, () => ["Hier wird etwas geöffnet und nicht geschlossen", "Jedes *, _, $, Anführungszeichen und jede Klammer braucht das Gegenstück. Für das Zeichen selbst schreibe ein \\ davor."]],
    [/^unexpected closing (.+)/, () => ["Diese Klammer schließt nichts", "Entferne sie oder ergänze die öffnende."]],
    [/^expected expression/, () => ["Hier fehlt ein Wert", "Hinter #, =, einem Komma oder einem Rechenzeichen erwartet Typst einen Wert oder eine Funktion."]],
    [/^expected (.+)/, n => [`Hier erwartet Typst: ${n}`, "Fehlt etwas, hier oder in der Zeile davor?"]],
    [/^unknown variable: (\S+?)(?:,|$)/, n => [`Nichts hat den Namen ${n}`, "Prüfe die Schreibweise. Eigene Namen legst du mit #let an. In Formeln brauchen Wörter Anführungszeichen."]],
    [/^unexpected argument: (\S+)/, n => [`Diese Funktion hat kein Argument ${n}`, "Prüfe die Schreibweise."]],
    [/^unexpected argument/, () => ["Die Funktion bekommt zu viele Werte", "Sieh dir die Werte in ihren Klammern an."]],
    [/^missing argument: (\S+)/, n => [`Das Argument ${n} fehlt`, "Die Funktion braucht diesen Wert."]],
    [/^label `<(.+?)>` does not exist/, n => [`Es gibt keine Marke <${n}>`, "Schreibe sie hinter die Überschrift oder Abbildung, die du meinst."]],
    [/^(?:failed to load file|file not found)/, () => ["Diese Datei ist nicht im Projekt", "Prüfe den Namen und den Ordner. Groß- und Kleinschreibung zählt."]],
    [/^(?:failed to load package|package not found)/, () => ["Das Paket wurde nicht geladen", "Pakete kommen aus dem Internet. Ohne Verbindung oder auf einem Schulserver lassen sie sich nicht benutzen."]],
    [/^cannot (add|subtract|multiply|divide|compare)/, () => ["Diese Werte passen nicht zusammen", "Zahlen, Längen und Texte sind verschiedene Arten. str(…) macht aus einer Zahl einen Text."]],
    [/./, () => ["Typst meldet einen Fehler", ""]],
  ],
};
/** A message of the worker as the IDE shows it. */
export function explain(m, isGerman) {
  const [pattern, say] = (isGerman ? de : en).words.find(([p]) => p.test(m.message)), [title, about] = say(...pattern.exec(m.message).slice(1));
  return { file: m.file, line: m.line, column: m.column, text: m.message.split(" (JsValue")[0].slice(0, 500), title, about, error: true, imports: [], fixes: [] };
}
