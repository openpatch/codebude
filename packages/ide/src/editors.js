// The editors for pictures, sounds and maps, with their texts and looks. Only loaded when a file of these kinds is opened on a full page.
import { MapEditor, newMap } from "./edit-map.js";
import { PictureEditor, encode, newPicture, pixelsOf } from "./edit-picture.js";
import { SoundEditor, silence, soundOf, writeWav } from "./edit-sound.js";

/** What a new file holds. */
export const emptyFile = kind => kind === "map" ? newMap() : kind === "image" ? newPicture() : writeWav(silence());

/** Bytes of a file of another kind as a PNG or a WAV. */
export async function convert(kind, bytes, url) {
  if (kind === "sound") return writeWav(await soundOf(bytes));
  // an <img> also knows SVG
  const image = new Image();
  image.crossOrigin = "anonymous";
  image.src = url;
  await image.decode();
  const w = image.naturalWidth || 256, h = image.naturalHeight || 256, scale = Math.min(1, 4096 / Math.max(w, h));
  return encode(pixelsOf(image, Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale))));
}

/** `content`: the text of a map, otherwise bytes. Rejects if it cannot be edited. */
export function openEditor(kind, content, options) {
  return { map: MapEditor, image: PictureEditor, sound: SoundEditor }[kind].open(content, { ...options, T: options.isGerman ? de : en });
}

const en = {
  ok: "OK", cancel: "Cancel", undo: "Undo (Ctrl+Z)", redo: "Redo (Ctrl+Y)", bigger: "Larger", smaller: "Smaller", fit: "Show everything", grid: "Grid", tools: "Tools", delete: "Delete", width: "Width", height: "Height", name: "Name", value: "Value",
  copyCode: "Copy code", codeCopied: code => `Copied: ${code.split("\n")[0]}`,
  picture: "Picture", select: "Select", pencil: "Pencil", eraser: "Eraser", fill: "Fill", line: "Line", rectangle: "Rectangle", ellipse: "Ellipse", text: "Text", picker: "Pick a colour", hitbox: "Hitbox", centre: "Rotation centre",
  colour: "Colour", opacity: "Opacity", brush: "Brush", filled: "Filled", flipX: "Flip left and right", flipY: "Flip up and down", turn: "Turn by 90°", resize: "Change the size …", crop: "Crop to the selection", scaleContent: "Scale the picture", textSize: "Size in pixels",
  selected: (w, h) => `${w} × ${h} selected`, textHint: "Click where the text begins", hitboxHint: "Click to add corners, drag them, right click removes. Then copy the code.", centreHint: "Click the point the sprite turns around. Then copy the code.",
  wave: "The sound over time", play: "Play", pause: "Pause", toStart: "To the start", loop: "Play again and again", record: "Record", stopRecording: "Stop recording", edit: "Edit", cut: "Cut", copy: "Copy", paste: "Paste", trim: "Keep only this", silence: "Add silence …", milliseconds: "Milliseconds",
  volume: "Volume", louder: "Louder", softer: "Softer", fadeIn: "Fade in", fadeOut: "Fade out", normalize: "As loud as possible", effects: "Effects", faster: "Faster", slower: "Slower", reverse: "Backwards", echo: "Echo", robot: "Robot", mono: "mono", stereo: "stereo",
  onSelection: t => `Changes apply to the selection (${t}).`, onAll: "Changes apply to the whole sound. Drag over the wave to select a part.", emptySound: "empty", emptyHint: "This sound is empty. Record something, or paste a part of another sound.",
  recording: t => `Recording: ${t}`, noRecording: "Nothing was recorded.", noMicrophone: "The microphone cannot be used. Allow it for this page in the browser.",
  map: "Map", brushTiles: "Place tiles", rectangleTiles: "Fill a rectangle", pickTile: "Pick a tile", selectTiles: "Select tiles", selectObject: "Select and move objects", newRectangle: "New rectangle", newEllipse: "New ellipse", newPoint: "New point", newPolygon: "New polygon",
  layers: "Layers", layerKinds: { tiles: "tiles", objects: "objects", image: "picture" }, visible: name => `Show "${name}"`, addTiles: "New layer for tiles", addObjects: "New layer for objects", layerUp: "Move the layer up", layerDown: "Move the layer down", renameLayer: "Rename the layer", removeLayer: "Delete the layer",
  tileset: "Tiles", addTileset: "Add tiles from a picture", tileWidth: "Width of a tile", tileHeight: "Height of a tile", noPictures: "Add a picture with tiles to the project first.", tilesTooLarge: (w, h) => `The picture has only ${w} × ${h} pixels.`, resizeMap: "Change the size of the map …", columns: "Columns", rows: "Rows",
  noTileset: "Add tiles from a picture first: + beside \"Tiles\".", needTileLayer: "Choose or add a layer for tiles.", needObjectLayer: "Choose or add a layer for objects.", polygonHint: "Click the corners; Enter or the first corner closes it.", cell: (x, y) => `column ${x}, row ${y}`, missing: paths => `Not found: ${paths.join(", ")}`,
  object: "Object", type: "Type", properties: "Properties", addProperty: "Add a property", removeObject: "Delete the object",
};
const de = {
  ok: "OK", cancel: "Abbrechen", undo: "Rückgängig (Strg+Z)", redo: "Wiederholen (Strg+Y)", bigger: "Größer", smaller: "Kleiner", fit: "Alles zeigen", grid: "Gitter", tools: "Werkzeuge", delete: "Löschen", width: "Breite", height: "Höhe", name: "Name", value: "Wert",
  copyCode: "Code kopieren", codeCopied: code => `Kopiert: ${code.split("\n")[0]}`,
  picture: "Bild", select: "Auswählen", pencil: "Stift", eraser: "Radierer", fill: "Füllen", line: "Linie", rectangle: "Rechteck", ellipse: "Ellipse", text: "Text", picker: "Farbe aufnehmen", hitbox: "Hitbox", centre: "Drehpunkt",
  colour: "Farbe", opacity: "Deckkraft", brush: "Pinsel", filled: "Gefüllt", flipX: "Links und rechts tauschen", flipY: "Oben und unten tauschen", turn: "Um 90° drehen", resize: "Größe ändern …", crop: "Auf die Auswahl zuschneiden", scaleContent: "Bild mitskalieren", textSize: "Größe in Pixeln",
  selected: (w, h) => `${w} × ${h} ausgewählt`, textHint: "Klicke dorthin, wo der Text beginnt", hitboxHint: "Klicken setzt Ecken, Ziehen verschiebt, Rechtsklick entfernt sie. Danach den Code kopieren.", centreHint: "Klicke auf den Punkt, um den sich die Figur dreht. Danach den Code kopieren.",
  wave: "Der Klang im Zeitverlauf", play: "Abspielen", pause: "Pause", toStart: "Zum Anfang", loop: "Immer wieder abspielen", record: "Aufnehmen", stopRecording: "Aufnahme beenden", edit: "Bearbeiten", cut: "Ausschneiden", copy: "Kopieren", paste: "Einfügen", trim: "Nur das behalten", silence: "Stille einfügen …", milliseconds: "Millisekunden",
  volume: "Lautstärke", louder: "Lauter", softer: "Leiser", fadeIn: "Einblenden", fadeOut: "Ausblenden", normalize: "So laut wie möglich", effects: "Effekte", faster: "Schneller", slower: "Langsamer", reverse: "Rückwärts", echo: "Echo", robot: "Roboter", mono: "mono", stereo: "stereo",
  onSelection: t => `Änderungen gelten für die Auswahl (${t}).`, onAll: "Änderungen gelten für den ganzen Klang. Ziehe über die Welle, um einen Teil auszuwählen.", emptySound: "leer", emptyHint: "Dieser Klang ist leer. Nimm etwas auf oder füge einen Teil eines anderen Klangs ein.",
  recording: t => `Aufnahme: ${t}`, noRecording: "Es wurde nichts aufgenommen.", noMicrophone: "Das Mikrofon lässt sich nicht benutzen. Erlaube es für diese Seite im Browser.",
  map: "Karte", brushTiles: "Kacheln setzen", rectangleTiles: "Rechteck füllen", pickTile: "Kachel aufnehmen", selectTiles: "Kacheln auswählen", selectObject: "Objekte auswählen und verschieben", newRectangle: "Neues Rechteck", newEllipse: "Neue Ellipse", newPoint: "Neuer Punkt", newPolygon: "Neues Vieleck",
  layers: "Ebenen", layerKinds: { tiles: "Kacheln", objects: "Objekte", image: "Bild" }, visible: name => `„${name}“ zeigen`, addTiles: "Neue Ebene für Kacheln", addObjects: "Neue Ebene für Objekte", layerUp: "Ebene nach oben", layerDown: "Ebene nach unten", renameLayer: "Ebene umbenennen", removeLayer: "Ebene löschen",
  tileset: "Kacheln", addTileset: "Kacheln aus einem Bild hinzufügen", tileWidth: "Breite einer Kachel", tileHeight: "Höhe einer Kachel", noPictures: "Füge zuerst ein Bild mit Kacheln zum Projekt hinzu.", tilesTooLarge: (w, h) => `Das Bild hat nur ${w} × ${h} Pixel.`, resizeMap: "Größe der Karte ändern …", columns: "Spalten", rows: "Zeilen",
  noTileset: "Füge zuerst Kacheln aus einem Bild hinzu: + neben „Kacheln“.", needTileLayer: "Wähle eine Ebene für Kacheln oder lege eine an.", needObjectLayer: "Wähle eine Ebene für Objekte oder lege eine an.", polygonHint: "Klicke auf die Ecken; Enter oder die erste Ecke schließt es.", cell: (x, y) => `Spalte ${x}, Zeile ${y}`, missing: paths => `Nicht gefunden: ${paths.join(", ")}`,
  object: "Objekt", type: "Typ", properties: "Eigenschaften", addProperty: "Eigenschaft hinzufügen", removeObject: "Objekt löschen",
};

export const editorStyle = `
#preview.editing { padding: 0; overflow: hidden; display: flex; }
#preview .tool { flex: 1; min-width: 0; min-height: 0; display: flex; flex-direction: column; font-size: 13px; }
.tool-bar { flex: none; display: flex; flex-wrap: wrap; align-items: center; gap: 2px; padding: 4px 6px; border-bottom: 1px solid var(--line); background: var(--panel); }
.tool button { display: inline-flex; align-items: center; justify-content: center; gap: 5px; min-width: 28px; height: 28px; padding: 0 5px; border: 1px solid transparent; border-radius: 6px; background: none; white-space: nowrap; }
.tool button:hover:not(:disabled) { background: var(--hover); }
.tool button[aria-pressed="true"] { background: color-mix(in srgb, var(--accent) 18%, transparent); color: var(--accent); }
.tool .icon { width: 17px; height: 17px; }
.tool .gap { width: 1px; height: 18px; margin: 0 5px; background: var(--line); }
.tool button.wide { padding: 0 9px; border-color: var(--line); background: var(--background); }
.tool button.go { background: var(--accent); border-color: transparent; color: var(--on-accent); }
.tool button.red { color: var(--error); }
.tool button:is(.go, .red):hover:not(:disabled) { filter: brightness(1.08); }
.tool :is(input:not([type="checkbox"], [type="range"], [type="color"]), select) { min-width: 0; height: 28px; padding: 0 6px; border: 1px solid var(--line); border-radius: 6px; background: var(--background); color: var(--text); font: inherit; }
.tool input[type="color"] { width: 38px; height: 28px; padding: 1px; border: 1px solid var(--line); border-radius: 6px; background: var(--background); }
.tool input[type="range"] { width: 84px; accent-color: var(--accent); }
.tool .options { gap: 4px 8px; }
.tool .options label { display: inline-flex; align-items: center; gap: 4px; }
.swatches { display: grid; grid-template-columns: repeat(8, 17px); gap: 2px; }
.tool .swatches button { min-width: 0; width: 17px; height: 13px; padding: 0; border: 1px solid rgb(0 0 0 / .25); border-radius: 3px; }
.tool-middle { flex: 1; min-height: 0; display: flex; }
.tool-rail { flex: none; display: flex; flex-direction: column; gap: 2px; padding: 5px; overflow-y: auto; scrollbar-width: none; border-inline-end: 1px solid var(--line); background: var(--panel); }
.tool-rail button { flex: none; }
.tool .surface { flex: 1; min-width: 0; min-height: 0; width: 0; touch-action: none; cursor: crosshair; background: var(--canvas, var(--panel)); -webkit-user-select: none; user-select: none; }
.tool-status { flex: none; min-height: 25px; padding: 3px 10px; border-top: 1px solid var(--line); background: var(--panel); color: var(--soft); font-size: 12.5px; }
.tool dialog.fields { width: min(340px, 90vw); font-size: 15px; }
.tool dialog label { margin-top: 10px; }
.tool dialog label.check { display: flex; align-items: center; gap: 4px; }
.tool dialog label.check input { display: inline; width: auto; margin: 0; }
.tool dialog select { display: block; width: 100%; margin-top: 4px; height: 34px; }
.tool dialog .choices { margin-top: 16px; }
.tool dialog button { height: 32px; padding: 0 14px; border: 1px solid var(--line); }
.tool dialog button.main { background: var(--accent); color: var(--on-accent); }

.sound-editor .surface { width: 100%; min-height: 110px; cursor: text; background: var(--background); }
.effects { flex: none; max-height: 55%; overflow: auto; display: flex; flex-wrap: wrap; gap: 8px; padding: 8px 10px; border-top: 1px solid var(--line); background: var(--panel); }
#preview .effects .scope { flex-basis: 100%; margin: 0; color: var(--soft); }
.effects .group { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; }
.effects .group b { flex-basis: 100%; font-size: 12px; color: var(--soft); }
.effects .group button { border-color: var(--line); background: var(--background); padding: 0 9px; }

.tool-side { flex: 0 0 210px; min-width: 0; display: flex; flex-direction: column; gap: 5px; padding: 7px; overflow-y: auto; border-inline-start: 1px solid var(--line); background: var(--panel); }
.tool-side > * { flex: none; }
.tool-side .tool-bar { padding: 0; border: 0; }
.tool-side input[type="range"] { width: 100%; }
.layers { max-height: 150px; overflow: auto; border: 1px solid var(--line); border-radius: 6px; background: var(--background); }
.layers [role="option"] { display: flex; align-items: center; gap: 4px; padding-inline-start: 6px; }
.layers [aria-selected="true"] { background: var(--selection); }
.tool .layers button { flex: 1; min-width: 0; justify-content: start; padding: 0 4px; overflow: hidden; }
.layers small { color: var(--soft); }
.tool-side .row { display: flex; gap: 4px; margin-top: 4px; }
.tool-side .row > :is(select, input, label) { flex: 1; min-width: 0; width: 0; }
.tiles-box { max-height: 260px; margin-top: 5px; overflow: auto; border: 1px solid var(--line); border-radius: 6px; background: var(--background); }
#preview .tiles { display: block; cursor: pointer; image-rendering: pixelated; touch-action: pan-x pan-y; -webkit-user-select: none; user-select: none; }
#preview .tiles[hidden] { display: none; }
.object-form { padding-top: 7px; border-top: 1px solid var(--line); }
.object-form label { display: block; margin-top: 4px; }
.object-form label span { display: block; font-size: 12px; color: var(--soft); }
.object-form label input { width: 100%; }
.object-form > b:not(:first-child) { display: block; margin-top: 9px; }
#preview.editing { container: editor / inline-size; }
.tool .surface:focus-visible { outline-width: 1px; }
/* beside the stage, or on a tablet: the layers and tiles go below the map */
@container editor (max-width: 480px) {
  .map-editor .tool-middle { display: grid; grid-template: minmax(0, 1fr) minmax(0, 42%) / auto minmax(0, 1fr); }
  .map-editor .surface { width: 100%; height: 100%; }
  .tool-side { grid-column: 1 / 3; border-inline-start: 0; border-top: 1px solid var(--line); }
}
@container jaja (max-width: 760px) { .tool { min-height: 420px; } }
@media (pointer: coarse) {
  .tool button { min-width: 36px; height: 36px; }
  .tool .swatches button { min-width: 0; width: 26px; height: 22px; }
  .swatches { grid-template-columns: repeat(8, 26px); }
}
`;
