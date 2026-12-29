// Runs after a push (see library.js) and says in the terminal what is in the library now.
import { newest, readTasks } from "./library.js";

const words = {
  en: {
    count: n => n === 1 ? "1 task in your library" : `${n} tasks in your library`, none: "No task yet: each one is a folder with a file task.md, and with start/ for what the students get.", branch: b => `Codebude reads only the branch main, not ${b}: git push origin ${b}:main`,
    twice: (f, o) => `${f} has the same name as ${o}: only the second one counts`, large: f => `too large or too long a name: ${f}`, type: f => `unknown type "${f}"; there are java, python, web, p5, sql, typst, openscad, pythonscad, ev3, calliope, blockflow, assembler`, empty: () => "nothing in start/, given/ or tests/",
  },
  de: {
    count: n => n === 1 ? "1 Aufgabe in deiner Bibliothek" : `${n} Aufgaben in deiner Bibliothek`, none: "Noch keine Aufgabe: Jede ist ein Ordner mit einer Datei task.md und mit start/ für das, was die Lernenden bekommen.", branch: b => `Codebude liest nur den Zweig main, nicht ${b}: git push origin ${b}:main`,
    twice: (f, o) => `${f} heißt wie ${o}: Nur die zweite zählt`, large: f => `zu groß oder zu langer Name: ${f}`, type: f => `unbekannter Typ „${f}“; es gibt java, python, web, p5, sql, typst, openscad, pythonscad, ev3, calliope, blockflow, assembler`, empty: () => "nichts in start/, given/ oder tests/",
  },
}[process.env.CODEBUDE_LANGUAGE === "de" ? "de" : "en"];

let input = "";
for await (const part of process.stdin) input += part;
const branches = input.split("\n").map(l => l.split(" ")[2]).filter(r => r?.startsWith("refs/heads/")).map(r => r.slice(11)), folder = process.env.GIT_DIR ?? ".";
if (branches.includes("main")) {
  const tasks = [...(await readTasks(folder, await newest(folder))).tasks.values()];
  console.log(tasks.length ? `Codebude: ${words.count(tasks.length)}` : `Codebude: ${words.none}`);
  for (const t of tasks) for (const { code, file, other } of t.problems.slice(0, 5)) console.log(`  ${t.path}: ${words[code](file, other)}`);
} else if (branches.length) console.log(words.branch(branches[0]));
