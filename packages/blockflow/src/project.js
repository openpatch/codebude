// A Scratch project as files, and back. Nothing here needs a browser.
//
//   Stage/code.scratch  the stage: blocks, variables for all sprites, monitors
//   Stage/meadow.png    a backdrop
//   Cat/code.scratch    a sprite: blocks, position, size, its variables, order and centres of its costumes
//   Cat/cat-a.png       a costume
//   Cat/meow.wav        a sound
//
// A picture in the folder of a sprite is one of its costumes even if the file code.scratch does not name it, and the same with sounds.
import { md5 } from "./md5.js";

/** What is in asset-library/sprites/ is a collection to choose from, and no part of the program. */
export const isSprite = path => /[^/]\/code\.scratch$/i.test(path) && !/^asset-library\/[^/]+\/.+\/code\.scratch$/i.test(path);
export const isPicture = path => /\.(png|svg|jpe?g|gif|bmp)$/i.test(path);
export const isSound = path => /\.(wav|mp3)$/i.test(path);
/** The folder with the costumes and sounds of a sprite. */
export const folderOf = path => path.replace(/code\.scratch$/i, "");
const baseOf = path => path.slice(path.lastIndexOf("/") + 1);
const dirOf = path => path.slice(0, path.lastIndexOf("/") + 1);
const withoutEnding = name => name.replace(/\.[^.]+$/, "");
const nameOfFile = path => withoutEnding(baseOf(path));
/** A sprite is called what its folder is called. */
const nameOfSprite = path => baseOf(folderOf(path).slice(0, -1));

/** What a program can use besides Scratch's own blocks. The others need the internet, a camera or a device. */
export const EXTENSIONS = ["pen", "music", "makeymakey"];
const OWN = new Set(["motion", "looks", "sound", "event", "control", "sensing", "operator", "data", "procedures", "argument", "math", "text", "colour", "note", "matrix"]);

const SPRITE = { currentCostume: 0, volume: 100, visible: true, x: 0, y: 0, size: 100, direction: 90, draggable: false, rotationStyle: "all around" };
const STAGE = { currentCostume: 0, volume: 100, tempo: 60, videoTransparency: 50, videoState: "off", textToSpeechLanguage: null };
const PARTS = ["variables", "lists", "broadcasts", "blocks", "comments"];
/** A project needs at least one backdrop, and a sprite one costume. */
const NOTHING = { stage: '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="360" viewBox="0 0 480 360"><rect width="480" height="360" fill="#fff"/></svg>', sprite: '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1" viewBox="0 0 1 1"></svg>' };

// ---- the text of a file code.scratch

/** An empty text is a new sprite. Throws if the file is damaged. */
export function readSprite(text) {
  if (!String(text ?? "").trim()) return {};
  const sprite = JSON.parse(text);
  const isMap = x => x === undefined || x !== null && typeof x === "object" && !Array.isArray(x);
  if (!sprite || !isMap(sprite) || !PARTS.every(p => isMap(sprite[p])) || !["costumes", "sounds"].every(p => sprite[p] === undefined || Array.isArray(sprite[p]) && sprite[p].every(e => typeof e?.file === "string"))) throw new Error("This is no sprite");
  return sprite;
}
/** One line for each block, variable and costume: so versions of a file can be compared. */
export function writeSprite(sprite) {
  const inner = value => {
    if (Array.isArray(value) && value.length && typeof value[0] === "object") return `[\n${value.map(v => "    " + JSON.stringify(v)).join(",\n")}\n  ]`;
    if (value && typeof value === "object" && !Array.isArray(value) && Object.keys(value).length) return `{\n${Object.entries(value).map(([k, v]) => `    ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(",\n")}\n  }`;
    return JSON.stringify(value);
  };
  return `{\n${Object.entries(sprite).filter(([, v]) => v !== undefined).map(([k, v]) => `  ${JSON.stringify(k)}: ${inner(v)}`).join(",\n")}\n}\n`;
}

// ---- project.json to files

/** A name that is allowed for a file on every computer. */
export function fileName(name) {
  const clean = String(name).normalize("NFC").replace(/[\u0000-\u001f\u007f\\/:*?"<>|#%]+/g, "-").replace(/^[\s.]+|[\s.]+$/g, "").slice(0, 80).trim();
  return /^(con|prn|aux|nul|com\d|lpt\d)?$/i.test(clean) ? `_${clean}` : clean;
}
/** `name`, or `name 2`, `name 3` … if it is taken; computers may not tell Cat from cat. */
function free(name, taken) {
  let next = name;
  for (let i = 2; taken.has(next.toLowerCase()); i++) next = `${name} ${i}`;
  taken.add(next.toLowerCase());
  return next;
}

/**
 * The files of a project.json. `bytesOf(name)`: an asset by its name in the .sb3, or undefined.
 * → { files: { path: text }, assets: { path: bytes }, missing: [names of costumes and sounds without a file] }
 */
export function toFiles(project, bytesOf) {
  if (!Array.isArray(project?.targets)) throw new Error("This is no project of Scratch 3");
  const files = {}, assets = {}, missing = [], names = new Set(["stage"]);
  for (const target of [...project.targets].sort((a, b) => !!b.isStage - !!a.isStage)) {
    const { isStage, name, costumes = [], sounds = [], currentCostume = 0, ...rest } = target;
    const file = isStage ? "Stage" : free(fileName(name), names), taken = new Set(), kept = new Map();
    const put = (list, isCostume) => list.flatMap((entry, i) => {
      const { assetId, md5ext, dataFormat, name: called, rate, sampleCount, ...more } = entry, bytes = bytesOf(md5ext ?? `${assetId}.${dataFormat}`) ?? bytesOf(`${assetId}.${dataFormat}`);
      if (!bytes) return missing.push(`${name}: ${called}`), [];
      const base = free(fileName(called), taken), path = `${base}.${dataFormat}`;
      assets[`${file}/${path}`] = bytes;
      if (isCostume) kept.set(i, path);
      return [{ file: path, ...base === called ? {} : { name: called }, ...more }];
    });
    const sprite = { ...isStage ? { isStage: true } : file === name ? {} : { name }, ...rest, costumes: put(costumes, true), sounds: put(sounds, false) };
    if (kept.get(currentCostume)) sprite.costume = kept.get(currentCostume);
    for (const part of ["blocks", "comments"]) {
      const value = sprite[part];
      delete sprite[part];
      if (value && Object.keys(value).length) sprite[part] = value; // the long parts at the end
    }
    for (const part of ["variables", "lists", "broadcasts"]) if (sprite[part] && !Object.keys(sprite[part]).length) delete sprite[part];
    if (isStage && project.monitors?.length) sprite.monitors = project.monitors;
    files[`${file}/code.scratch`] = writeSprite(sprite);
  }
  if (!files["Stage/code.scratch"]) files["Stage/code.scratch"] = writeSprite({ isStage: true });
  return { files, assets, missing };
}

// ---- files to project.json

const sizeOf = bytes => {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), n = bytes.length;
  if (n > 24 && view.getUint32(0) === 0x89504e47) return [view.getUint32(16), view.getUint32(20)];
  if (n > 10 && bytes[0] === 0x47 && bytes[1] === 0x49) return [view.getUint16(6, true), view.getUint16(8, true)];
  if (n > 26 && bytes[0] === 0x42 && bytes[1] === 0x4d) return [view.getInt32(18, true), Math.abs(view.getInt32(22, true))];
  if (bytes[0] === 0xff && bytes[1] === 0xd8) for (let i = 2; i + 9 < n && bytes[i] === 0xff;) {
    const kind = bytes[i + 1];
    if (kind >= 0xc0 && kind <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(kind)) return [view.getUint16(i + 7), view.getUint16(i + 5)];
    i += 2 + view.getUint16(i + 2);
  }
  return null;
};
/** A picture nobody has said anything about: its middle is the centre, and it is not larger than the stage. */
export function placed(entry, bytes) {
  if (entry.rotationCenterX !== undefined && entry.rotationCenterY !== undefined) return entry;
  const size = sizeOf(bytes);
  if (!size) return entry;
  const bitmapResolution = entry.bitmapResolution ?? Math.max(1, Math.ceil(Math.max(size[0] / 480, size[1] / 360)));
  return { ...entry, bitmapResolution, rotationCenterX: size[0] / 2, rotationCenterY: size[1] / 2 };
}
const byName = (a, b) => a.localeCompare(b, "en", { numeric: true });
/** The costumes or sounds of a sprite in their order: first those it names, then the others in its folder. */
export function entriesOf(sprite, path, paths, isKind) {
  const folder = folderOf(path), here = new Set(paths.filter(p => dirOf(p) === folder && isKind(p)).map(baseOf)), named = (sprite[isKind === isPicture ? "costumes" : "sounds"] ?? []).filter(e => here.delete(e.file));
  return [...named, ...[...here].sort(byName).map(file => ({ file }))];
}
/**
 * A sprite from elsewhere for this project: { sprite, stage }, both texts. Variables, lists and messages for all sprites belong to the stage: its blocks get those with the same name,
 * and what is missing is added. If the stage must stay as it is (`stage` null), variables become the sprite's own.
 */
export function adopt(spriteText, stageText) {
  const { isStage, layerOrder, name, monitors, ...sprite } = readSprite(spriteText), stage = stageText === null ? null : readSprite(stageText), before = stage && JSON.stringify(stage), to = new Map();
  const known = (kind, [called, id]) => {
    if (typeof id !== "string") return id;
    if (kind !== "broadcasts" && sprite[kind]?.[id]) return id;
    const key = `${kind} ${id}`;
    if (to.has(key)) return to.get(key);
    const all = (stage ?? sprite)[kind] ??= {}, nameOf = value => kind === "broadcasts" ? value : value?.[0], same = Object.keys(all).find(k => String(nameOf(all[k])).toLowerCase() === String(called).toLowerCase() && (kind === "broadcasts" || nameOf(all[k]) === called));
    let next = same ?? id;
    if (!same) {
      for (let i = 2; Object.hasOwn(all, next); i++) next = `${id}-${i}`;
      all[next] = kind === "broadcasts" ? called : [called, kind === "lists" ? [] : 0];
    }
    to.set(key, next);
    return next;
  };
  const KINDS = { VARIABLE: "variables", LIST: "lists", BROADCAST_OPTION: "broadcasts" }, SHORT = { 11: "broadcasts", 12: "variables", 13: "lists" };
  const short = value => { if (Array.isArray(value) && SHORT[value[0]]) value[2] = known(SHORT[value[0]], [value[1], value[2]]); };
  for (const block of Object.values(sprite.blocks ?? {})) {
    if (Array.isArray(block)) {
      short(block);
      continue;
    }
    for (const [field, value] of Object.entries(block?.fields ?? {})) if (KINDS[field] && Array.isArray(value)) value[1] = known(KINDS[field], value);
    for (const input of Object.values(block?.inputs ?? {})) if (Array.isArray(input)) input.slice(1).forEach(short);
  }
  return { sprite: writeSprite(sprite), stage: stage && JSON.stringify(stage) !== before ? writeSprite(stage) : null };
}
/** The extensions that these blocks need. */
export function extensionsOf(blocks) {
  const all = Object.values(blocks ?? {}).filter(b => b && !Array.isArray(b) && typeof b.opcode === "string").map(b => b.opcode.split("_")[0]);
  return [...new Set(all)].filter(e => !OWN.has(e));
}
/** Where a project begins: the sprites with the stage first, then from back to front. Damaged files are left out. */
function spritesOf(files) {
  const all = [];
  for (const [path, text] of files) {
    if (!isSprite(path)) continue;
    try { all.push({ path, sprite: readSprite(text) }); } catch { }
  }
  const stage = all.find(s => s.sprite.isStage) ?? all.find(s => /(^|\/)Stage\/code\.scratch$/i.test(s.path));
  const rest = all.filter(s => s !== stage).sort((a, b) => (a.sprite.layerOrder ?? 1e6) - (b.sprite.layerOrder ?? 1e6) || byName(a.path, b.path));
  return [stage ?? { path: null, sprite: {} }, ...rest];
}

const ids = new WeakMap();
const idOf = bytes => {
  if (!ids.has(bytes)) ids.set(bytes, md5(bytes));
  return ids.get(bytes);
};

/**
 * `files`: Map of path to text or bytes.
 * → { project, assets: Map of the name in an .sb3 to { id, format, kind, bytes }, targets: [{ path, name, sprite }] in the order of the project }
 */
export function toProject(files) {
  const paths = [...files.keys()], assets = new Map(), names = new Set(["stage", "_stage_", "_mouse_", "_edge_", "_random_", "_myself_"]), needed = new Set(), targets = [];
  const project = { targets: [], monitors: [], extensions: [], meta: { semver: "3.0.0", vm: "16.1.0", agent: "Codebude" } };
  const keep = (bytes, format, kind) => {
    const id = idOf(bytes);
    assets.set(`${id}.${format}`, { id, format, kind, bytes });
    return { assetId: id, md5ext: `${id}.${format}`, dataFormat: format };
  };
  for (const [i, { path, sprite }] of spritesOf(files).entries()) {
    const isStage = i === 0, { costumes: _c, sounds: _s, costume, monitors, name: called, isStage: _i, ...rest } = sprite, name = isStage ? "Stage" : free(String(called ?? nameOfSprite(path)), names);
    const list = (isKind, kind) => !path ? [] : entriesOf(sprite, path, paths, isKind).flatMap(({ file, name: other, ...more }) => {
      const bytes = files.get(folderOf(path) + file), ending = file.slice(file.lastIndexOf(".") + 1).toLowerCase();
      if (!(bytes instanceof Uint8Array) && typeof bytes !== "string") return [];
      const data = typeof bytes === "string" ? new TextEncoder().encode(bytes) : bytes;
      if (!data.length) return []; // still on its way
      const isVector = ending === "svg", entry = kind === "sound" || isVector ? more : placed(more, data);
      return [{ file, name: other ?? withoutEnding(file), ...entry, ...keep(data, ending === "jpeg" ? "jpg" : ending, isVector ? "vector" : kind) }];
    });
    const costumes = list(isPicture, "bitmap"), current = costumes.findIndex(c => c.file === costume);
    if (!costumes.length) costumes.push({ name: isStage ? "backdrop1" : "costume1", bitmapResolution: 1, rotationCenterX: isStage ? 240 : 0, rotationCenterY: isStage ? 180 : 0, ...keep(NOTHING_BYTES[isStage ? "stage" : "sprite"], "svg", "vector") });
    const strip = entries => entries.map(({ file, ...entry }) => entry);
    const target = { isStage, name, ...Object.fromEntries(PARTS.map(p => [p, {}])), ...isStage ? STAGE : SPRITE, ...rest, currentCostume: Math.max(0, current), costumes: strip(costumes), sounds: strip(list(isSound, "sound")), layerOrder: i };
    project.targets.push(target);
    if (isStage && Array.isArray(monitors)) project.monitors = monitors;
    for (const e of extensionsOf(target.blocks)) needed.add(e);
    targets.push({ path, name, sprite });
  }
  const known = new Set(project.targets.map(t => t.name));
  project.monitors = project.monitors.filter(m => !m.spriteName || known.has(m.spriteName));
  project.extensions = [...needed];
  return { project, assets, targets };
}
const NOTHING_BYTES = Object.fromEntries(Object.entries(NOTHING).map(([k, v]) => [k, new TextEncoder().encode(v)]));

/** The entries of an .sb3: [[name, bytes]], to be zipped. */
export function toEntries(files) {
  const { project, assets } = toProject(files);
  return [["project.json", new TextEncoder().encode(JSON.stringify(project))], ...[...assets].map(([name, a]) => [name, a.bytes])];
}
/** The files of an unzipped .sb3, a Map of name to bytes. */
export function fromEntries(entries) {
  const at = new Map([...entries].map(([name, bytes]) => [baseOf(name), bytes])), json = at.get("project.json");
  if (!json) throw new Error("There is no project.json in this file");
  return toFiles(JSON.parse(new TextDecoder().decode(json)), name => at.get(name));
}

// ---- what the engine has changed

/** What of a target is edited with blocks; the values of variables are not among it, since a running program changes them. */
export const signature = target => JSON.stringify([target.blocks, target.comments, ...["variables", "lists"].map(p => Object.entries(target[p] ?? {}).map(([id, v]) => [id, v[0], v[2] ?? null])), target.broadcasts]);
/** The sprite with the blocks and variables of the engine. Position, size and values stay as they are in the file. */
export function taken(sprite, target) {
  const { blocks: _b, comments: _c, ...next } = sprite, values = (part, fresh) => Object.fromEntries(Object.entries(target[part] ?? {}).map(([id, v]) => [id, [v[0], sprite[part]?.[id]?.[1] ?? fresh, ...v.slice(2)]]));
  Object.assign(next, { variables: values("variables", 0), lists: values("lists", []), broadcasts: target.broadcasts, blocks: target.blocks, comments: target.comments });
  for (const p of PARTS) if (!next[p] || !Object.keys(next[p]).length) delete next[p];
  return next;
}

// ---- renaming

const MENUS = {
  costume: { looks_costume: "COSTUME" }, sound: { sound_sounds_menu: "SOUND_MENU" }, backdrop: { looks_backdrops: "BACKDROP", event_whenbackdropswitchesto: "BACKDROP" },
  sprite: { motion_goto_menu: "TO", motion_glideto_menu: "TO", motion_pointtowards_menu: "TOWARDS", sensing_touchingobjectmenu: "TOUCHINGOBJECTMENU", sensing_distancetomenu: "DISTANCETOMENU", sensing_of_object_menu: "OBJECT", control_create_clone_of_menu: "CLONE_OPTION" },
};
/**
 * What has to change in the files code.scratch when files are renamed: the menus in blocks name sprites, costumes and sounds.
 * `files`: Map before renaming; `names`: Map of old to new paths. → { new path: text }
 */
export function renamed(files, names) {
  const paths = [...files.keys()], all = new Map(spritesOf(files).filter(s => s.path).map((s, i) => [s.path, { ...s, isStage: i === 0, isChanged: false }])), nameOf = s => s.isStage ? "Stage" : s.sprite.name ?? nameOfSprite(s.path);
  const replace = (among, kind, from, to) => {
    if (from === to) return;
    for (const s of among) for (const b of Object.values(s.sprite.blocks ?? {})) {
      const field = b.fields?.[MENUS[kind][b.opcode]];
      if (field?.[0] !== from) continue;
      field[0] = to;
      s.isChanged = true;
    }
  };
  const everyone = [...all.values()];
  for (const [from, to] of names) {
    if (from === to) continue;
    const kind = isPicture(from) ? "costume" : isSound(from) ? "sound" : null, owner = everyone.find(s => folderOf(s.path) === dirOf(from)), next = owner && folderOf(names.get(owner.path) ?? owner.path);
    if (!kind || !owner || !(kind === "costume" ? isPicture : isSound)(to)) continue;
    const list = entriesOf(owner.sprite, owner.path, paths, kind === "costume" ? isPicture : isSound), entry = list.find(e => e.file === baseOf(from));
    if (dirOf(to) !== next || !entry || baseOf(to) === baseOf(from)) continue;
    const before = entry.name ?? withoutEnding(entry.file), key = kind === "costume" ? "costumes" : "sounds";
    if (owner.sprite.costume === entry.file) owner.sprite.costume = baseOf(to);
    // the order stays although the name is another one now
    owner.sprite[key] = list.map(e => e === entry ? { ...e, file: baseOf(to), name: undefined } : e);
    owner.isChanged = true;
    if (kind === "costume" && owner.isStage) replace(everyone, "backdrop", before, nameOfFile(to));
    else replace([owner], kind, before, nameOfFile(to));
  }
  for (const s of everyone) {
    const to = names.get(s.path);
    if (!to || s.isStage || !isSprite(to) || nameOfSprite(to) === nameOfSprite(s.path)) continue;
    const before = nameOf(s);
    delete s.sprite.name;
    s.isChanged = true;
    replace(everyone, "sprite", before, nameOfSprite(to));
    for (const { sprite } of everyone) for (const m of sprite.monitors ?? []) if (m.spriteName === before) {
      m.spriteName = nameOfSprite(to);
      everyone[0].isChanged = true;
    }
  }
  return Object.fromEntries(everyone.filter(s => s.isChanged).map(s => [names.get(s.path) ?? s.path, writeSprite(s.sprite)]));
}
