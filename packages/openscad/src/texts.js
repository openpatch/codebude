// OpenSCAD's messages in plain words: { title, about }.
const words = {
  en: [
    [/^Parser error: syntax error/, "OpenSCAD does not understand this", "Is a semicolon, a comma or a bracket missing, here or in the line before?"],
    [/^Ignoring unknown module '(.+?)'/, n => `There is no ${n}(…)`, "Check the spelling. Forms are called cube, sphere, cylinder; a module of your own begins with the word module."],
    [/^Ignoring unknown function '(.+?)'/, n => `There is no function ${n}`, "Check the spelling, or define it: function name(x) = …;"],
    [/^Ignoring unknown variable ["'](.+?)["']/, n => `The variable ${n} has no value`, "Check the spelling, or give it a value above: name = 10;"],
    [/^module (\w+)\(\) does not support child modules/, n => `Is a semicolon missing after ${n}(…)?`, "Without it, OpenSCAD takes what follows as a part of this form."],
    [/^Can't open (?:library|include file) '(.+?)'/, n => `There is no file ${n}`, "Check the name and the folder. Capital letters count. Of the known libraries, BOSL2 and MCAD are there."],
    [/^Recursion detected calling (?:function|module) '(.+?)'/, n => `${n} calls itself without an end`, "It needs a condition that ends it, for example with if or ?:."],
    [/^Assertion '(.+?)' failed(?:: "(.*?)")?/, (c, t) => t || `This is not true: ${c}`, "A condition that was written down with assert does not hold."],
    [/^undefined operation \((.+?)\)/, o => `This cannot be calculated: ${o}`, "undefined means that there is no value: is a variable misspelled, or is the index outside of the list?"],
    [/^variable (\w+) not specified as parameter/, n => `There is no parameter ${n} here`, "Check the spelling, or add it to the brackets of the module."],
    [/^(\w+) was assigned on line (\d+) but was overwritten/, (n, l) => `${n} has got a value twice, also in line ${l}`, "In OpenSCAD a variable has one value for the whole file: the last one counts, also above it."],
  ],
  de: [
    [/^Parser error: syntax error/, "OpenSCAD versteht das nicht", "Fehlt ein Semikolon, ein Komma oder eine Klammer, hier oder in der Zeile davor?"],
    [/^Ignoring unknown module '(.+?)'/, n => `${n}(…) gibt es nicht`, "Prüfe die Schreibweise. Körper heißen cube, sphere, cylinder; ein eigenes Modul beginnt mit dem Wort module."],
    [/^Ignoring unknown function '(.+?)'/, n => `Die Funktion ${n} gibt es nicht`, "Prüfe die Schreibweise oder lege sie an: function name(x) = …;"],
    [/^Ignoring unknown variable ["'](.+?)["']/, n => `Die Variable ${n} hat keinen Wert`, "Prüfe die Schreibweise oder gib ihr weiter oben einen Wert: name = 10;"],
    [/^module (\w+)\(\) does not support child modules/, n => `Fehlt nach ${n}(…) ein Semikolon?`, "Ohne Semikolon hält OpenSCAD das, was folgt, für einen Teil dieses Körpers."],
    [/^Can't open (?:library|include file) '(.+?)'/, n => `Die Datei ${n} gibt es nicht`, "Prüfe Name und Ordner. Groß- und Kleinschreibung zählt. Von den bekannten Bibliotheken sind BOSL2 und MCAD da."],
    [/^Recursion detected calling (?:function|module) '(.+?)'/, n => `${n} ruft sich ohne Ende selbst auf`, "Es braucht eine Bedingung, die das beendet, zum Beispiel mit if oder ?:."],
    [/^Assertion '(.+?)' failed(?:: "(.*?)")?/, (c, t) => t || `Das stimmt nicht: ${c}`, "Eine Bedingung, die mit assert aufgeschrieben ist, gilt nicht."],
    [/^undefined operation \((.+?)\)/, o => `Das lässt sich nicht berechnen: ${o}`, "undefined heißt, dass es keinen Wert gibt: Ist eine Variable falsch geschrieben, oder liegt der Index außerhalb der Liste?"],
    [/^variable (\w+) not specified as parameter/, n => `Einen Parameter ${n} gibt es hier nicht`, "Prüfe die Schreibweise oder ergänze ihn in den Klammern des Moduls."],
    [/^(\w+) was assigned on line (\d+) but was overwritten/, (n, l) => `${n} hat zweimal einen Wert bekommen, auch in Zeile ${l}`, "In OpenSCAD hat eine Variable in der ganzen Datei einen einzigen Wert: Der letzte zählt, auch weiter oben."],
  ],
};
export const texts = {
  en: { values: "Values", again: "As in the code", all: ["All", "The whole model"], front: ["Front", "From the front"], right: ["Right", "From the right"], top: ["Top", "From above"], save: k => `Save as ${k.toUpperCase()} file`, empty: "Nothing to see yet: the program has made no form.", grid: n => `1 square = ${n} mm`, slow: "This took too long, so it was ended. Is there a very large number of forms, or a very high $fn?", crash: "OpenSCAD itself has stopped. Try it with fewer or simpler forms.", model: "3D model. Arrow keys turn it, + and - zoom." },
  de: { values: "Werte", again: "Wie im Code", all: ["Ganz", "Das ganze Modell"], front: ["Vorn", "Von vorn"], right: ["Rechts", "Von rechts"], top: ["Oben", "Von oben"], save: k => `Als ${k.toUpperCase()}-Datei speichern`, empty: "Noch ist nichts zu sehen: Das Programm hat keinen Körper gebaut.", grid: n => `1 Kästchen = ${n} mm`, slow: "Das hat zu lange gedauert und wurde beendet. Sind es sehr viele Körper, oder ist $fn sehr groß?", crash: "OpenSCAD selbst ist stehen geblieben. Versuche es mit weniger oder einfacheren Körpern.", model: "3D-Modell. Pfeiltasten drehen es, + und - zoomen." },
};

const NOISE = /^(DEPRECATED: Imported file|Could not initialize localization|Fontconfig|Geometr|CGAL|Total rendering|Top level object|Current top level object|\s|Status:|Genus:|Vertices:|Facets:|Convex:|TRACE:|Rendering|Exporting|$)/;
/** What OpenSCAD has printed: [{ kind: "echo" | "warning" | "error", text, file, line, title, about }]. */
export function told(lines, isGerman) {
  const found = [], seen = new Set();
  for (const all of lines) {
    if (NOISE.test(all) || seen.has(all) && !all.startsWith("ECHO")) continue;
    seen.add(all);
    const [, sort, rest] = /^(ECHO|WARNING|ERROR|DEPRECATED): ([^]*)$/.exec(all) ?? [all, null, all];
    if (!sort) continue;
    if (sort === "ECHO") {
      found.push({ kind: "echo", text: rest });
      continue;
    }
    const [, text, file, line] = /^([^]*?)\.? in file (?:\/project\/)?(.+?), line (\d+)\s*$/.exec(rest) ?? [rest, rest];
    const [pattern, title, about] = words[isGerman ? "de" : "en"].find(([p]) => p.test(text)) ?? [], groups = pattern?.exec(text).slice(1) ?? [];
    found.push({ kind: sort === "ERROR" ? "error" : "warning", text, file, line: line && Number(line), title: pattern ? typeof title === "string" ? title : title(...groups) : text, about: about ?? "" });
  }
  return found;
}
/** Warnings that mean that something is missing in the model are shown in the code, like errors. */
export const isMistake = m => m.kind === "error" || m.kind === "warning" && /^(Ignoring unknown|Can't open|module \w+\(\) does not support|variable \w+ not specified)/.test(m.text);
