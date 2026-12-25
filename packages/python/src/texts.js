// Python's messages in plain words.
const en = {
  use: n => `Use ${n}`, addColon: "Add the colon", addImport: n => `Add "import ${n}"`,
  name: n => `Nothing has the name ${n}`, nameAbout: "Check the spelling, also capital letters. A text needs quotation marks.", mean: n => `Did you mean ${n}?`, needsImport: n => `${n} has to be imported first: import ${n}`,
  local: n => `${n} has no value yet here`, localAbout: "Inside the function it is a variable of its own, because something is assigned to it there. Give it as a parameter, or write \"global\" and its name at the beginning of the function.",
  module: n => `There is no module ${n}`, moduleAbout: "Is it a file of your own? Then it needs exactly this name with .py. Programs can use the standard library and numpy, pandas, matplotlib, PIL, pygame, sympy and turtle here.", tkinter: "Windows with tkinter cannot be shown in a browser. Use turtle or pygame.", network: "Programs cannot reach the internet from here.",
  syntax: [
    [/^expected ':'/, "There is a colon missing", "Lines with if, for, while, def, class, else … end with a colon."],
    [/'(.)' was never closed/, (_, b) => `The bracket ${b} is not closed`, "Each opened bracket needs a closing one. The place of the closing bracket is often further down."],
    [/unmatched '(.)'/, (_, b) => `The bracket ${b} closes nothing`, "Remove it, or add the opening one."],
    [/closing parenthesis '(.)' does not match opening parenthesis '(.)'/, (_, b, a) => `${b} does not fit to ${a}`, "The bracket that was opened last is closed first."],
    [/unterminated (triple-quoted )?(f-)?string/, "The text is not closed", "A text needs the same quotation mark at its beginning and its end."],
    [/Missing parentheses in call to 'print'/, "print needs brackets", "Write print(\"…\")."],
    [/expected an indented block after (.*?) on line (\d+)/, "The indented part is missing", (_, what, line) => `What belongs to line ${line} has to be indented, usually by 4 spaces. If nothing is to happen, write pass.`],
    [/unexpected indent/, "This line is indented too far", "Only lines that belong to if, for, while, def or class are indented."],
    [/unindent does not match|inconsistent use of tabs/, "The indentation does not fit", "Lines that belong together begin at the same place. Do not mix tabs and spaces."],
    [/Maybe you meant '==' or ':=' instead of '='/, "A comparison needs two equals signs", "= gives a value to a variable, == compares two values."],
    [/cannot assign to/, "Nothing can be assigned to this", "On the left of = there has to be a variable. To compare, write ==."],
    [/invalid decimal literal|leading zeros/, "This is not a number", "Numbers have a point, not a comma, and do not begin with 0. Names do not begin with a digit."],
    [/invalid character|invalid non-printable/, "Python does not know this character", "Often typographic quotation marks or dashes that were copied from a text. Type them again."],
    [/Perhaps you forgot a comma/, "Is there a comma missing?", "Values in brackets are separated by commas."],
    [/'(return|break|continue|yield|await)' (?:outside|not)/, (_, w) => `${w} cannot stand here`, "return belongs into a function, break and continue into a loop."],
    [/./, "Python does not understand this", "Is a bracket, a quotation mark, a colon or an operator missing, here or in the line before?"],
  ],
  crash: [
    [/^NameError: (?:name|cannot access free variable) '([^']+)'/, n => `Nothing has the name ${n} here. Check the spelling; a text needs quotation marks.`],
    [/^UnboundLocalError: .*?'([^']+)'/, n => `${n} is a variable of the function here and has no value yet. Give it as a parameter, or write "global ${n}" at the beginning of the function.`],
    [/^ZeroDivisionError/, () => "Nothing can be divided by 0. Check the value before."],
    [/^IndexError/, () => "There is nothing at this position. The first position is 0, the last one is len(…) - 1."],
    [/^KeyError: (.+)/, k => `The dictionary has no entry ${k}. Check with "in", or use .get(…).`],
    [/^TypeError: can only concatenate str|^TypeError: unsupported operand type.*'(?:int|float)' and 'str'|^TypeError: unsupported operand type.*'str' and '(?:int|float)'/, () => "A text and a number cannot be added. str(…) makes a text of a number, int(…) or float(…) a number of a text. input() always gives a text."],
    [/^TypeError: .*'(?:<|>|<=|>=)' not supported between instances of '(\w+)' and '(\w+)'/, (a, b) => `${a} and ${b} cannot be compared. input() always gives a text; int(…) makes a number of it.`],
    [/^TypeError: .*missing \d+ required positional argument/, () => "The call has too few values in its brackets."],
    [/^TypeError: .*takes .* positional arguments? but/, () => "The call has too many values in its brackets. Does a method lack self as its first parameter?"],
    [/^TypeError: '(\w+)' object is not callable/, t => `Something of the kind ${t} is called like a function. Is a variable named like a function, or an operator missing before the bracket?`],
    [/^TypeError: 'NoneType'|^AttributeError: 'NoneType'/, () => "There is no value here, only None. Often a function does not return anything: does it have a return?"],
    [/^TypeError: '(\w+)' object is not (subscriptable|iterable)/, t => `Something of the kind ${t} has no parts to go through or to choose from.`],
    [/^AttributeError: .* has no attribute '([^']+)'/, n => `There is no ${n} here. Check the spelling. An attribute exists only after self.${n} = … was run.`],
    [/^ValueError: invalid literal for int|^ValueError: could not convert string to float/, () => "This text is not a number, so it cannot be converted."],
    [/^RecursionError/, () => "A function calls itself without an end. When does it stop?"],
    [/^FileNotFoundError/, () => "There is no such file in the project. Check its name and folder, also capital letters."],
    [/^ModuleNotFoundError: No module named '([^'.]+)/, n => `There is no module ${n} here.`],
    [/^EOFError/, () => "The program waits for an input, but there is none any more."],
    [/^RuntimeError: can't start new thread/, () => "Threads do not work in a browser."],
    [/^RuntimeError: input\(\)/, () => "Please update your browser."],
    [/^MemoryError/, () => "The program needs more memory than there is."],
  ],
};
const de = {
  use: n => `${n} verwenden`, addColon: "Doppelpunkt ergänzen", addImport: n => `„import ${n}“ ergänzen`,
  name: n => `Nichts hat den Namen ${n}`, nameAbout: "Prüfe die Schreibweise, auch Groß- und Kleinbuchstaben. Ein Text braucht Anführungszeichen.", mean: n => `Meinst du ${n}?`, needsImport: n => `${n} muss erst importiert werden: import ${n}`,
  local: n => `${n} hat hier noch keinen Wert`, localAbout: "In der Funktion ist es eine eigene Variable, weil ihr dort etwas zugewiesen wird. Übergib sie als Parameter oder schreibe an den Anfang der Funktion „global“ und ihren Namen.",
  module: n => `Es gibt kein Modul ${n}`, moduleAbout: "Ist es eine eigene Datei? Dann muss sie genau so heißen, mit .py. Programme können hier die Standardbibliothek und numpy, pandas, matplotlib, PIL, pygame, sympy und turtle benutzen.", tkinter: "Fenster mit tkinter lassen sich im Browser nicht zeigen. Nimm turtle oder pygame.", network: "Programme erreichen von hier aus das Internet nicht.",
  syntax: [
    [/^expected ':'/, "Hier fehlt ein Doppelpunkt", "Zeilen mit if, for, while, def, class, else … enden mit einem Doppelpunkt."],
    [/'(.)' was never closed/, (_, b) => `Die Klammer ${b} wird nicht geschlossen`, "Jede geöffnete Klammer braucht eine schließende. Oft gehört sie weiter unten hin."],
    [/unmatched '(.)'/, (_, b) => `Die Klammer ${b} schließt nichts`, "Entferne sie oder ergänze die öffnende."],
    [/closing parenthesis '(.)' does not match opening parenthesis '(.)'/, (_, b, a) => `${b} passt nicht zu ${a}`, "Die Klammer, die zuletzt geöffnet wurde, wird zuerst geschlossen."],
    [/unterminated (triple-quoted )?(f-)?string/, "Der Text wird nicht geschlossen", "Ein Text braucht am Anfang und am Ende das gleiche Anführungszeichen."],
    [/Missing parentheses in call to 'print'/, "print braucht Klammern", "Schreibe print(\"…\")."],
    [/expected an indented block after (.*?) on line (\d+)/, "Der eingerückte Teil fehlt", (_, what, line) => `Was zu Zeile ${line} gehört, muss eingerückt sein, meist mit 4 Leerzeichen. Soll nichts passieren, schreibe pass.`],
    [/unexpected indent/, "Diese Zeile ist zu weit eingerückt", "Eingerückt wird nur, was zu if, for, while, def oder class gehört."],
    [/unindent does not match|inconsistent use of tabs/, "Die Einrückung passt nicht", "Zeilen, die zusammengehören, beginnen an derselben Stelle. Mische keine Tabulatoren und Leerzeichen."],
    [/Maybe you meant '==' or ':=' instead of '='/, "Ein Vergleich braucht zwei Gleichheitszeichen", "= gibt einer Variablen einen Wert, == vergleicht zwei Werte."],
    [/cannot assign to/, "Hieran lässt sich nichts zuweisen", "Links von = muss eine Variable stehen. Zum Vergleichen schreibe ==."],
    [/invalid decimal literal|leading zeros/, "Das ist keine Zahl", "Zahlen haben einen Punkt statt eines Kommas und beginnen nicht mit 0. Namen beginnen nicht mit einer Ziffer."],
    [/invalid character|invalid non-printable/, "Dieses Zeichen kennt Python nicht", "Oft sind es typografische Anführungszeichen oder Striche, die aus einem Text kopiert wurden. Tippe sie neu."],
    [/Perhaps you forgot a comma/, "Fehlt hier ein Komma?", "Werte in Klammern werden durch Kommas getrennt."],
    [/'(return|break|continue|yield|await)' (?:outside|not)/, (_, w) => `${w} kann hier nicht stehen`, "return gehört in eine Funktion, break und continue in eine Schleife."],
    [/./, "Das versteht Python nicht", "Fehlt eine Klammer, ein Anführungszeichen, ein Doppelpunkt oder ein Rechenzeichen, hier oder in der Zeile davor?"],
  ],
  crash: [
    [/^NameError: (?:name|cannot access free variable) '([^']+)'/, n => `Nichts hat hier den Namen ${n}. Prüfe die Schreibweise; ein Text braucht Anführungszeichen.`],
    [/^UnboundLocalError: .*?'([^']+)'/, n => `${n} ist hier eine Variable der Funktion und hat noch keinen Wert. Übergib sie als Parameter oder schreibe „global ${n}“ an den Anfang der Funktion.`],
    [/^ZeroDivisionError/, () => "Durch 0 lässt sich nicht teilen. Prüfe den Wert vorher."],
    [/^IndexError/, () => "An dieser Stelle ist nichts. Die erste Stelle ist 0, die letzte len(…) - 1."],
    [/^KeyError: (.+)/, k => `Das Dictionary hat keinen Eintrag ${k}. Prüfe es mit „in“ oder nimm .get(…).`],
    [/^TypeError: can only concatenate str|^TypeError: unsupported operand type.*'(?:int|float)' and 'str'|^TypeError: unsupported operand type.*'str' and '(?:int|float)'/, () => "Text und Zahl lassen sich nicht addieren. str(…) macht aus einer Zahl einen Text, int(…) oder float(…) aus einem Text eine Zahl. input() liefert immer einen Text."],
    [/^TypeError: .*'(?:<|>|<=|>=)' not supported between instances of '(\w+)' and '(\w+)'/, (a, b) => `${a} und ${b} lassen sich nicht vergleichen. input() liefert immer einen Text; int(…) macht daraus eine Zahl.`],
    [/^TypeError: .*missing \d+ required positional argument/, () => "Beim Aufruf stehen zu wenige Werte in den Klammern."],
    [/^TypeError: .*takes .* positional arguments? but/, () => "Beim Aufruf stehen zu viele Werte in den Klammern. Fehlt einer Methode self als erster Parameter?"],
    [/^TypeError: '(\w+)' object is not callable/, t => `Etwas von der Art ${t} wird wie eine Funktion aufgerufen. Heißt eine Variable wie eine Funktion, oder fehlt vor der Klammer ein Rechenzeichen?`],
    [/^TypeError: 'NoneType'|^AttributeError: 'NoneType'/, () => "Hier ist kein Wert, nur None. Oft gibt eine Funktion nichts zurück: Hat sie ein return?"],
    [/^TypeError: '(\w+)' object is not (subscriptable|iterable)/, t => `Etwas von der Art ${t} hat keine Teile, die man durchgehen oder auswählen könnte.`],
    [/^AttributeError: .* has no attribute '([^']+)'/, n => `${n} gibt es hier nicht. Prüfe die Schreibweise. Ein Attribut gibt es erst, wenn self.${n} = … ausgeführt wurde.`],
    [/^ValueError: invalid literal for int|^ValueError: could not convert string to float/, () => "Dieser Text ist keine Zahl und lässt sich deshalb nicht umwandeln."],
    [/^RecursionError/, () => "Eine Funktion ruft sich ohne Ende selbst auf. Wann hört sie auf?"],
    [/^FileNotFoundError/, () => "Diese Datei gibt es im Projekt nicht. Prüfe Namen und Ordner, auch Groß- und Kleinbuchstaben."],
    [/^ModuleNotFoundError: No module named '([^'.]+)/, n => `Ein Modul ${n} gibt es hier nicht.`],
    [/^EOFError/, () => "Das Programm wartet auf eine Eingabe, aber es kommt keine mehr."],
    [/^RuntimeError: can't start new thread/, () => "Threads funktionieren im Browser nicht."],
    [/^RuntimeError: input\(\)/, () => "Bitte aktualisiere deinen Browser."],
    [/^MemoryError/, () => "Das Programm braucht mehr Speicher, als da ist."],
  ],
};
const texts = isGerman => isGerman ? de : en;

const offset = (text, line, column) => text.split("\n").slice(0, line - 1).reduce((n, l) => n + l.length + 1, 0) + column - 1;

/** A message of codebude_look.py as the IDE shows it. */
export function explain(m, files, isGerman) {
  const T = texts(isGerman), text = files[m.file] ?? "", at = offset(text, m.line, m.column), message = (title, about, fixes = []) => ({ file: m.file, line: m.line, column: m.column, text: m.text, title, about, error: true, imports: [], fixes });
  if (m.kind === "syntax") {
    const [pattern, title, about] = T.syntax.find(([p]) => p.test(m.text)), found = pattern.exec(m.text), say = t => typeof t === "function" ? t(...found) : t, line = text.split("\n")[m.line - 1] ?? "";
    const end = at - m.column + 1 + line.replace(/\s*(#.*)?$/, "").length;
    return message(say(title), say(about), /^expected ':'/.test(m.text) ? [{ label: T.addColon, from: end, to: end, insert: ":" }] : []);
  }
  const change = m.close ? [{ label: T.use(m.close), from: at + Math.max(0, text.slice(at).indexOf(m.name)), to: at + Math.max(0, text.slice(at).indexOf(m.name)) + m.name.length, insert: m.close }] : [];
  if (m.kind === "module") return message(T.module(m.name), m.close ? T.mean(m.close) : /^(tkinter|customtkinter|tkinterdnd2)$/.test(m.name) ? T.tkinter : /^(requests|urllib3|httpx|aiohttp)$/.test(m.name) ? T.network : T.moduleAbout, change);
  if (m.kind === "local") return message(T.local(m.name), T.localAbout);
  if (m.module) return message(T.name(m.name), T.needsImport(m.module), [{ label: T.addImport(m.module), from: 0, to: 0, insert: `import ${m.module}\n` }]);
  return message(T.name(m.name), m.close ? T.mean(m.close) : T.nameAbout, change);
}

/** What a crash means, or "". */
export function explainCrash(text, isGerman) {
  for (const [pattern, say] of texts(isGerman).crash) {
    const found = pattern.exec(text);
    if (found) return say(...found.slice(1));
  }
  return "";
}
