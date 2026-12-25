// Plays an exported program on a page of its own: no compiler, no server. `game-page.js` puts this and the program into one file.
import { loadAsset, each } from "../../jaja/src/assets.js";
import { Session } from "../../jaja/src/session.js";
import { StoredFiles } from "../../jaja/src/storage.js";
import { askLine } from "./ask-line.js";
import { isTouch, keyPad } from "./touch.js";

const german = /^de\b/i.test(navigator.language);
const T = german
  ? { inputHere: "Hier eingeben, dann Enter", start: "Starten", again: "Noch einmal", full: "Vollbild", loading: "Wird geladen …", error: "Das Programm ist abgestürzt.", old: "Dieser Browser ist zu alt für dieses Programm. Nimm den neuesten Firefox, Edge, Chrome oder Safari.", ended: "Programm beendet" }
  : { inputHere: "Type here, then Enter", start: "Start", again: "Again", full: "Full screen", loading: "Loading …", error: "The program has crashed.", old: "This browser is too old for this program. Use the newest Firefox, Edge, Chrome or Safari.", ended: "The program has ended" };

const $ = id => document.getElementById(id);
const importText = async text => {
  const url = URL.createObjectURL(new Blob([text], { type: "text/javascript" }));
  try { return await import(url); } finally { URL.revokeObjectURL(url); }
};

async function unpack() {
  const text = $("program").textContent.trim(), packed = new Uint8Array(text.length / 4 * 3 - (text.endsWith("==") ? 2 : text.endsWith("=") ? 1 : 0));
  // in pieces: the whole text at once would need several times its size
  for (let i = 0, at = 0; i < text.length; i += 65536) {
    const part = atob(text.slice(i, i + 65536));
    for (let k = 0; k < part.length; k++) packed[at++] = part.charCodeAt(k);
  }
  $("program").remove();
  const all = new Uint8Array(await new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer());
  const size = new DataView(all.buffer).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(all.subarray(4, 4 + size)));
  const maps = head.files.map(() => new Map()), entries = [];
  let at = 4 + size;
  head.files.forEach((list, i) => { for (const [path, length] of list) entries.push([maps[i], path, all.slice(at, at += length)]); });
  await each(entries, async ([map, path, bytes]) => map.set(path, await loadAsset(path, bytes)));
  return { ...head, maps, parts: await Promise.all(head.libraries.map(l => l.part ? importText(l.part) : {})) };
}

const print = (text, kind) => {
  const span = document.createElement("span");
  span.className = kind;
  span.textContent = text;
  const asked = $("console").querySelector(".asked");
  asked ? asked.before(span) : $("console").append(span);
  while ($("console").childNodes.length > 2000) $("console").firstChild.remove();
  $("console").scrollTop = 1e9;
};

let session = null, program = null;
function show(message) {
  $("message").textContent = message;
  $("cover").hidden = false;
}

async function start() {
  session?.dispose();
  $("cover").hidden = true;
  $("stage").replaceChildren();
  $("console").replaceChildren();
  $("console").hidden = false;
  document.body.classList.remove("graphics");
  const { js, jdk, main, folder, services, libraries, maps, parts, keys } = program;
  const over = (text, kind) => {
    $("start").textContent = T.again;
    show(text);
    $("cover").classList.toggle("crashed", kind === "error");
  };
  session = new Session({ js, jdk, files: program.sources, mains: [main], tests: [], classes: null }, {
    main, folder, files: new StoredFiles("codebude-game/" + program.id),
    onOutput: print,
    askLine(answer) {
      const isHidden = $("console").hidden;
      $("console").hidden = false;
      askLine($("console"), T.inputHere, line => {
        // the game goes on
        $("console").hidden = isHidden;
        if (isHidden) $("stage").querySelector("canvas")?.focus();
        answer(line);
      }).focus();
    },
    onScreen(canvas, { width, height }) {
      document.body.classList.add("graphics");
      $("console").hidden = true;
      canvas.style.setProperty("--ratio", width / height);
      $("stage").replaceChildren(canvas, ...isTouch() && keys.length ? [keyPad(keys, canvas)] : []);
      canvas.focus();
    },
    onFullScreen: on => fullScreen(on),
    onEnd(state, error) {
      $("console").querySelector(".asked")?.remove();
      if (state === "error") {
        $("console").hidden = false;
        print(`${error.missing ?? error.message}\n${error.stack.map(s => `  ${s.name} (${s.file}:${s.line})\n`).join("")}`, "err");
        over(T.error, "error");
      } else over(T.ended);
    },
  }, maps, libraries.map((l, i) => ({ ...l, create: parts[i].create })), services);
  await session.start();
}

async function fullScreen(on = !document.fullscreenElement) {
  try { await (on ? document.documentElement.requestFullscreen() : document.fullscreenElement && document.exitFullscreen()); } catch { }
}
addEventListener("fullscreenchange", () => {
  if (session) session.fullScreen = !!document.fullscreenElement;
  $("stage").querySelector("canvas")?.focus();
});

$("full").title = $("full").ariaLabel = T.full;
$("full").hidden = !document.fullscreenEnabled;
$("full").onclick = () => fullScreen();
$("start").textContent = T.start;
$("start").disabled = true;
show(T.loading);
try {
  program = await unpack();
  $("message").textContent = "";
  $("start").disabled = false;
  $("start").focus();
  $("start").onclick = () => start().catch(e => {
    console.error(e);
    show(`${T.error} ${e.message}`);
  });
} catch (e) {
  console.error(e);
  show(T.old);
}
document.documentElement.dataset.ready = "";
/** For tests. */
globalThis.codebudePlayer = { get state() { return session?.state ?? null; } };
