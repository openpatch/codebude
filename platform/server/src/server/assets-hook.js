// Runs before a push to the collections of assets is accepted (see asset-repository.js): refuses what cannot be, and says in the terminal what will be there.
import { LARGEST_ASSET, MOST_COLLECTIONS, MOST_FILES } from "./assets.js";
import { readAssets } from "./asset-repository.js";

const words = {
  en: {
    branch: b => `Codebude has only the branch main, not ${b}: git push origin ${b}:main`, gone: "The branch main cannot be deleted.", refused: "Nothing has been changed:",
    link: f => `${f} is a link or another repository`, large: f => `${f} is larger than 20 MB`, many: c => `${c} has more than ${MOST_FILES} files`, taken: c => `there is already a collection for everybody with the name ${c}`, collections: `there are more than ${MOST_COLLECTIONS} collections`, space: (n, left) => `the new files have ${n} MB, and you have ${left} MB left`,
    left: n => n === 1 ? "1 file is only in git:" : `${n} files are only in git:`, unfit: f => `${f}: not in pictures/, costumes/, backdrops/, sounds/, sprites/<name>/ or files/ of a collection, or of another type`, folder: f => `${f}: this name of a folder cannot be the name of a collection`, more: n => `and ${n} more`,
    count: (c, f) => `${c === 1 ? "1 collection" : `${c} collections`} with ${f === 1 ? "1 file" : `${f} files`}`,
  },
  de: {
    branch: b => `Codebude hat nur den Zweig main, nicht ${b}: git push origin ${b}:main`, gone: "Der Zweig main lässt sich nicht löschen.", refused: "Nichts wurde geändert:",
    link: f => `${f} ist ein Link oder ein anderes Repository`, large: f => `${f} ist größer als 20 MB`, many: c => `${c} hat mehr als ${MOST_FILES} Dateien`, taken: c => `eine Sammlung für alle mit dem Namen ${c} gibt es schon`, collections: `es sind mehr als ${MOST_COLLECTIONS} Sammlungen`, space: (n, left) => `die neuen Dateien haben ${n} MB, und du hast noch ${left} MB frei`,
    left: n => n === 1 ? "1 Datei ist nur in git:" : `${n} Dateien sind nur in git:`, unfit: f => `${f}: nicht in pictures/, costumes/, backdrops/, sounds/, sprites/<Name>/ oder files/ einer Sammlung, oder von einem anderen Typ`, folder: f => `${f}: Dieser Ordnername kann kein Name einer Sammlung sein`, more: n => `und ${n} weitere`,
    count: (c, f) => `${c === 1 ? "1 Sammlung" : `${c} Sammlungen`} mit ${f === 1 ? "1 Datei" : `${f} Dateien`}`,
  },
}[process.env.CODEBUDE_LANGUAGE === "de" ? "de" : "en"];

let input = "";
for await (const part of process.stdin) input += part;
const { space, own, taken } = JSON.parse(process.env.CODEBUDE_ASSETS), folder = process.env.GIT_DIR ?? ".", isNone = commit => /^0+$/.test(commit), say = lines => { for (const l of lines) console.log(l); };
const refuse = (...lines) => {
  say(lines);
  process.exit(1);
};
for (const [from, to, ref] of input.trim().split("\n").map(l => l.split(" "))) {
  if (ref !== "refs/heads/main") refuse(words.branch(ref.replace(/^refs\/(heads|tags)\//, "")));
  if (isNone(to)) refuse(words.gone);
  const all = await readAssets(folder, to), known = new Set([...(isNone(from) ? new Map() : await readAssets(folder, from)).values()].map(f => f.name));
  const found = [...all.values()].filter(f => !f.why), collections = Map.groupBy(found, f => f.collection), fresh = new Map([...all.values()].filter(f => !known.has(f.name)).map(f => [f.name, f.size])), size = fresh.values().reduce((n, s) => n + s, 0), inMB = n => (n / 2 ** 20).toFixed(1);
  const problems = [
    ...[...all.values()].filter(f => f.why === "link").map(f => words.link(f.at)), ...[...all.values()].filter(f => f.size > LARGEST_ASSET).map(f => words.large(f.at)), ...[...collections].filter(([, files]) => files.length > MOST_FILES).map(([c]) => words.many(c)), ...[...collections.keys()].filter(c => taken.includes(c)).map(words.taken),
    ...new Set([...own, ...collections.keys()]).size > MOST_COLLECTIONS && [...collections.keys()].some(c => !own.includes(c)) ? [words.collections] : [], ...size > Math.max(0, space) ? [words.space(inMB(size), inMB(Math.max(0, space)))] : [],
  ];
  if (problems.length) refuse(words.refused, ...problems.slice(0, 10).map(p => `  ${p}`), ...problems.length > 10 ? [`  ${words.more(problems.length - 10)}`] : []);
  console.log(`Codebude: ${words.count(collections.size, found.length)}`);
  const left = [...all.values()].filter(f => ["unfit", "folder"].includes(f.why) && !f.at.split("/").some(x => x.startsWith(".")) && !/\/(README|LICENSE)[^/]*$/i.test(f.at));
  if (left.length) say([words.left(left.length), ...left.slice(0, 10).map(f => `  ${words[f.why](f.at)}`), ...left.length > 10 ? [`  ${words.more(left.length - 10)}`] : []]);
}
