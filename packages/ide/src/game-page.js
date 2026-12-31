// A program as one HTML file that runs by itself: from a disk, from any website, or on itch.io.
import { keysOf } from "./touch.js";

const html = text => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");
const base64 = async bytes => {
  const url = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(new Blob([bytes]));
  });
  return url.slice(url.indexOf(",") + 1);
};
const style = `
html, body { height: 100%; margin: 0; }
body { display: grid; background: #10201c; color: #f5f5f5; font: 17px/1.45 system-ui, sans-serif; overflow: hidden; }
[hidden] { display: none !important; }
#stage, #console, #cover { grid-area: 1 / 1; min-width: 0; min-height: 0; }
#stage { display: grid; place-items: center; }
#stage .jaja-ui { max-height: 100dvh; overflow: auto; padding: 60px 16px 16px; }
#stage canvas { width: min(100vw, 100vh * var(--ratio)) !important; width: min(100vw, 100dvh * var(--ratio)) !important; height: auto; display: block; outline: none; touch-action: none; }
#console { margin: 0; padding: 20px; overflow: auto; white-space: pre-wrap; font: 15px/1.45 ui-monospace, Consolas, monospace; }
.graphics #console { z-index: 1; background: rgb(0 0 0 / .8); }
#console .asked { width: min(100%, 24em); padding: 2px 8px; border: 1px solid currentColor; border-radius: 5px; background: none; color: inherit; font: inherit; }
.err { color: #ff9c9c; }
#cover { z-index: 2; display: grid; place-content: center; justify-items: center; gap: 14px; padding: 20px; background: rgb(0 40 34 / .82); text-align: center; }
#cover.crashed, body:not(.graphics) #console:not(:empty) ~ #cover { place-content: end center; background: none; }
h1 { margin: 0; font-size: clamp(26px, 6vw, 48px); }
.crashed h1, body:not(.graphics) #console:not(:empty) ~ #cover h1 { display: none; }
p { margin: 0; }
#cover button { font: inherit; font-size: 20px; font-weight: 700; padding: 12px 36px; border: 0; border-radius: 999px; background: #b5e3d8; color: #004c45; cursor: pointer; }
#cover button:disabled { display: none; }
#cover button:focus-visible, #full:focus-visible { outline: 3px solid #fff; outline-offset: 2px; }
small, small a { color: #b5e3d8; }
#full { position: fixed; z-index: 3; top: 10px; right: 10px; width: 40px; height: 40px; border: 0; border-radius: 8px; background: rgb(0 0 0 / .35); color: #fff; font-size: 20px; cursor: pointer; opacity: .6; }
#full:hover { opacity: 1; }
:fullscreen #full { display: none; }
.keypad { position: fixed; z-index: 1; inset: auto 0 0; display: flex; flex-wrap: wrap; gap: 8px; padding: 16px max(16px, env(safe-area-inset-right)) max(16px, env(safe-area-inset-bottom)) max(16px, env(safe-area-inset-left)); pointer-events: none; -webkit-user-select: none; user-select: none; }
.keypad button { min-width: 64px; height: 60px; border: 1px solid rgb(255 255 255 / .5); border-radius: 12px; background: rgb(0 0 0 / .45); color: #fff; font-size: 24px; touch-action: none; pointer-events: auto; -webkit-touch-callout: none; }
.keypad .first { margin-inline-start: auto; }`;

/** `pack`: what `Jaja.pack` returned; `player`: the text of the player; `licenses`: a notice for the parts by others. */
export async function gamePage(pack, { title, player, licenses, lang }) {
  const { sources, files, ...rest } = pack;
  const head = new TextEncoder().encode(JSON.stringify({
    ...rest, id: crypto.randomUUID(), keys: keysOf(sources), sources: Object.fromEntries(Object.keys(sources).map(f => [f, ""])),
    files: files.map(list => list.map(([path, bytes]) => [path, bytes.length])),
  }));
  const size = new Uint8Array(4);
  new DataView(size.buffer).setUint32(0, head.length, true);
  const packed = await new Response(new Blob([size, head, ...files.flat().map(f => f[1])]).stream().pipeThrough(new CompressionStream("deflate-raw"))).arrayBuffer();
  // inside a script element, these two would end it or change how it is read
  const script = player.replace(/<\/(script)/gi, "<\\/$1").replaceAll("<!--", "<\\!--");
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${html(title)}</title>
<!--
${licenses.replaceAll("--", "- -")}
-->
<style>${style}</style>
</head>
<body>
<div id="stage"></div>
<pre id="console" aria-live="polite"></pre>
<div id="cover"><h1>${html(title)}</h1><p id="message" role="status"></p><button id="start"></button><small>Java · <a href="https://codebude.openpatch.org/" target="_blank" rel="noopener">Codebude</a></small></div>
<button id="full" hidden>⛶</button>
<script id="program" type="application/octet-stream">${await base64(packed)}</script>
<script type="module">${script}</script>
</body>
</html>
`;
}
