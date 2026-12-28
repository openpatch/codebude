// Shows files that are not code: Markdown, pictures, sounds, fonts, Tiled maps, text.
import { micromark } from "micromark";
import { gfmStrikethrough, gfmStrikethroughHtml } from "micromark-extension-gfm-strikethrough";
import { gfmTable, gfmTableHtml } from "micromark-extension-gfm-table";
import { gfmTaskListItem, gfmTaskListItemHtml } from "micromark-extension-gfm-task-list-item";
import { kindOf, resolvePath } from "./files.js";
import { readMap, readTiles } from "./tiled.js";

const make = (name, properties = {}, ...children) => {
  const e = Object.assign(document.createElement(name), properties);
  e.append(...children);
  return e;
};

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("picture"));
    image.src = url;
  });
}

/** micromark leaves out HTML and dangerous links, so a file cannot run scripts in the page. */
export function markdown(path, text, project) {
  const box = make("article", {
    className: "markdown",
    innerHTML: micromark(text, { extensions: [gfmTable(), gfmStrikethrough(), gfmTaskListItem()], htmlExtensions: [gfmTableHtml(), gfmStrikethroughHtml(), gfmTaskListItemHtml()] }),
  });
  const from = new Map([...box.querySelectorAll("img")].map(i => [i, i.getAttribute("src") ?? ""]));
  for (const image of from.keys()) {
    const at = resolvePath(path, from.get(image));
    if (at === null) continue;
    image.removeAttribute("src");
    project.url(at).then(url => { if (url) image.src = url; });
  }
  // ![](film.mp4) and ![](voice.mp3) can be played
  for (const image of box.querySelectorAll("img")) {
    const tag = /\.(mp4|webm|ogv)$/i.test(from.get(image)) ? "video" : /\.(mp3|wav|ogg|m4a)$/i.test(from.get(image)) ? "audio" : null;
    if (!tag) continue;
    const player = make(tag, { controls: true, preload: "metadata" }), at = resolvePath(path, from.get(image));
    if (image.alt) player.ariaLabel = image.alt;
    if (at === null) player.src = from.get(image);
    else project.url(at).then(url => { if (url) player.src = url; });
    image.replaceWith(player);
  }
  for (const a of box.querySelectorAll("a")) {
    const at = resolvePath(path, a.getAttribute("href"));
    if (at !== null && project.has(at)) {
      a.onclick = e => {
        e.preventDefault();
        project.open(at);
      };
    } else {
      a.target = "_blank";
      a.rel = "noopener noreferrer";
    }
  }
  return box;
}

async function map(path, text, project, T) {
  const files = {
    text: at => project.text(at),
    image: async at => {
      const url = await project.url(at);
      return url ? loadImage(url).catch(() => null) : null;
    },
  };
  const isMap = /\.tmx$/i.test(path), content = await (isMap ? readMap : readTiles)(path, text, files), canvas = make("canvas", { className: "map" });
  content.draw(canvas);
  canvas.role = "img";
  canvas.ariaLabel = path;
  const parts = [make("p", { className: "soft" }, isMap ? T.mapSize(content.columns, content.rows, content.tileWidth, content.tileHeight) : T.tilesetSize(content.count, content.tileWidth, content.tileHeight))];
  if (content.missing.length) parts.push(make("p", { className: "problem" }, T.missingFiles(content.missing)));
  if (content.layers?.length) {
    parts.push(make("fieldset", {}, make("legend", {}, T.layers), ...content.layers.map(l => {
      const input = make("input", { type: "checkbox", checked: l.visible });
      input.onchange = () => {
        l.visible = input.checked;
        content.draw(canvas);
      };
      return make("label", {}, input, ` ${l.name} `, make("span", { className: "soft" }, T.layerKinds[l.kind]));
    })));
  }
  parts.push(canvas);
  if (content.objects?.length) {
    const table = make("table", {}, make("tr", {}, ...[T.layer, T.objectName, T.objectType, "x", "y", T.size].map(t => make("th", {}, t))));
    for (const o of content.objects.slice(0, 300)) table.append(make("tr", {}, ...[o.layer, o.name, o.type, Math.round(o.x), Math.round(o.y), o.w || o.h ? `${Math.round(o.w)} × ${Math.round(o.h)}` : ""].map(t => make("td", {}, String(t)))));
    parts.push(make("details", {}, make("summary", {}, T.mapObjects(content.objects.length)), table));
  }
  return parts;
}

/**
 * The elements that show a file. `project`: `text(path)` and `url(path)` (both may give null), `has(path)`, `open(path)`.
 */
export async function preview(path, project, T) {
  const kind = kindOf(path);
  if (kind === "markdown") return [markdown(path, await project.text(path) ?? "", project)];
  if (kind === "map") {
    try {
      return await map(path, await project.text(path) ?? "", project, T);
    } catch (e) {
      return [make("p", { className: "problem" }, T.noMap(e.message))];
    }
  }
  const isWritten = ["text", "palette", "shader"].includes(kind), url = isWritten ? "text" : await project.url(path);
  if (!url) return [make("p", { className: "problem" }, T.missingFiles([path]))];
  if (kind === "image") {
    const image = await loadImage(url).catch(() => null);
    if (!image) return [make("p", { className: "problem" }, T.noPreview)];
    image.alt = path;
    // small pixel art is shown larger, with sharp pixels
    const scale = Math.max(1, Math.min(8, Math.floor(160 / Math.max(image.naturalWidth, image.naturalHeight, 1))));
    if (scale > 1) {
      image.style.width = image.naturalWidth * scale + "px";
      image.style.imageRendering = "pixelated";
    }
    return [make("p", { className: "soft" }, `${image.naturalWidth} × ${image.naturalHeight}`), image];
  }
  if (kind === "sound") return [make("audio", { controls: true, src: url })];
  if (kind === "font") {
    const name = "codebude-preview-" + Math.random().toString(36).slice(2);
    try {
      const font = await new FontFace(name, `url("${url}")`).load();
      document.fonts.add(font);
    } catch {
      return [make("p", { className: "problem" }, T.noPreview)];
    }
    return [48, 24, 16].map(size => {
      const p = make("p", {}, "ABCDEFG abcdefg ÄÖÜ äöüß 0123456789 .,!?");
      p.style.font = `${size}px "${name}"`;
      return p;
    });
  }
  if (kind === "text" || kind === "palette" || kind === "shader") return [make("pre", {}, (await project.text(path) ?? "").slice(0, 200000))];
  return [make("p", { className: "soft" }, T.noPreview)];
}
