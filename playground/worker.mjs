// The compiler, off the page's thread.
import { load } from "/wasm/jaja-compiler.wasm-runtime.js";
const c = (await load("/wasm/jaja-compiler.wasm")).exports.create(), entries = ["org.openpatch.scratch.internal.window.WindowHost", "org.openpatch.scratch.play.PlayPlatform", ...["tiled.Tiled", "ui.Ui", "drawing.Drawing", "actions.Actions", "gamepad.Gamepad"].map(n => "org.openpatch.scratch." + n + "Extension")];
const [sdk, library, runtime] = await Promise.all([fetch("/sdk.zip").then(r => r.arrayBuffer()), fetch("/library.json").then(r => r.json()), fetch("/runtime.js").then(r => r.text())]);
c.addZip(new Int8Array(sdk), true); for (const n in library) c.addSource(n, library[n]);
/** Which import a class needs, for the hint below. Java itself decides what must be imported. */
const homes = new Map(); for (const n in library) { const m = /^((?!.*\/internal\/)(?!org\/openpatch\/scratch\/play\/).*)\/(\w+)\.java$/.exec(n); if (m) homes.set(m[2], [...homes.get(m[2]) ?? [], n.slice(0, -5).replaceAll("/", ".")]); }
for (const [p, l] of [["java.util", "ArrayList Arrays Collection Collections Comparator Deque ArrayDeque HashMap HashSet Iterator LinkedHashMap LinkedHashSet LinkedList List Map NoSuchElementException Objects Optional PriorityQueue Queue Random Scanner Set Stack TreeMap TreeSet UUID Vector"], ["java.util.function", "BiFunction Consumer Function Predicate Supplier UnaryOperator BinaryOperator"], ["java.util.stream", "Collectors IntStream Stream"], ["java.io", "IOException Serializable"], ["java.time", "LocalDate LocalDateTime LocalTime"]]) for (const n of l.split(" ")) homes.set(n, [...homes.get(n) ?? [], p + "." + n]);
function hint(text) {
  const c = /symbol: +(?:class|variable) (\w+)/.exec(text)?.[1], found = homes.get(c); if (found) return `\n  Is an import missing? ${found.map(n => `import ${n};`).join("  or  ")}`;
  return /symbol: +method (assert\w+|fail)\(/.test(text) ? "\n  Is an import missing? import static org.junit.jupiter.api.Assertions.*;" : "";
}
function compile(files, main) {
  const t = performance.now(); for (const n in files) c.addSource(n, files[n]);
  try {
    const js = c.compile(runtime, "!org.openpatch.", false, [...entries, ...main]);
    return { js, jdk: js && c.jdkMembers(), ms: performance.now() - t, messages: c.messages().map(m => ({ error: m.error, code: m.code, file: m.file, line: m.line, column: m.column, text: m.error ? m.text.trimEnd() + hint(m.text) : m.text })) };
  } catch (e) { return { js: null, messages: [], crash: String(e.stack ?? e).slice(0, 2000) }; } finally { for (const n in files) c.removeSource(n); }
}
onmessage = e => postMessage({ id: e.data.id, ...compile(e.data.files, e.data.main) });
const base = compile({ "Warmup.java": "public class Warmup { public static void main(String[] a) { new org.openpatch.scratch.Window(1, 1).setStage(new org.openpatch.scratch.Stage()); } }" }, ["Warmup"]); postMessage({ ready: true, jdk: base.jdk, crash: base.crash, messages: base.messages });
