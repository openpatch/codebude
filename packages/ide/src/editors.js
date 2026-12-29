// The editors for pictures, sounds and maps, with their texts and looks. Only loaded when a file of these kinds is opened on a full page.
import { MapEditor, newMap } from "./edit-map.js";
import { PictureEditor, encode, newPicture, pixelsOf } from "./edit-picture.js";
import { readMap } from "./tiled.js";
import { PaletteEditor, newPalette } from "./edit-palette.js";
import { SvgEditor, newDrawing } from "./edit-svg.js";
import { ShaderEditor, newShader } from "./edit-shader.js";
import { SoundEditor, silence, soundOf, writeWav } from "./edit-sound.js";

/** A canvas with a map: its layers for tiles, or only those named. */
export async function drawMap(path, text, files, names = null) {
  const map = await readMap(path, text, files), canvas = document.createElement("canvas");
  for (const l of map.layers) l.visible = l.objects.length === 0 && (names ? names.includes(l.name) : l.visible);
  map.draw(canvas);
  return canvas;
}

/** What a new file holds. */
export { askFields } from "./edit-parts.js";
export { chooseAsset, fileOf, loadCode, loadAsset, loadFile, nameIn, librariesIn, readLibraries } from "./asset-library.js";
export { browseAssets, realName } from "./asset-browser.js";
import { browserStyle } from "./asset-browser.js";
import { libraryStyle } from "./asset-library.js";
export const emptyFile = (kind, path = "", isBackdrop = false) => /\.svg$/i.test(path) ? isBackdrop ? newDrawing(480, 360) : newDrawing() : kind === "map" ? newMap() : kind === "palette" ? newPalette() : kind === "shader" ? newShader() : kind === "image" ? newPicture() : writeWav(silence());

/** Bytes of a file of another kind as a PNG or a WAV. `density`: pixels of the PNG for each of an SVG. */
export async function convert(kind, bytes, url, density = 1) {
  if (kind === "sound") return writeWav(await soundOf(bytes));
  // an <img> also knows SVG
  const image = new Image();
  image.crossOrigin = "anonymous";
  image.src = url;
  await image.decode();
  const w = image.naturalWidth || 256, h = image.naturalHeight || 256, scale = Math.min(density, 4096 / Math.max(w, h));
  return encode(pixelsOf(image, Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale))));
}

const isDrawing = (kind, options) => kind === "image" && /\.svg$/i.test(options.path);
/** `content`: the text of a map, otherwise bytes. Rejects if it cannot be edited. */
export function openEditor(kind, content, options) {
  return (isDrawing(kind, options) ? SvgEditor : { map: MapEditor, palette: PaletteEditor, shader: ShaderEditor, image: PictureEditor, sound: SoundEditor }[kind]).open(content, { ...options, T: options.isGerman ? de : en });
}

const en = {
  drawing: "Drawing", selectShape: "Select and move", points: "Change points", polygon: "Polygon", fillColour: "Fill", strokeColour: "Line", strokeWidth: "Width", toFront: "To the front", toBack: "To the back", shapeUp: "One step up", shapeDown: "One step down", group: "Group (Ctrl+G)", ungroup: "Undo the group (Ctrl+Shift+G)", duplicate: "Duplicate (Ctrl+D)", fitPage: "Fit the page to the drawing", toPixels: "Turn into a picture of pixels (PNG)", letterSize: "Size of the letters",
  pointsHint: "Drag points and the round handles. Double click on the line adds a point, on a point makes it round or a corner; Delete removes it.", pointsNone: "Click on a shape to see its points.", pencilHint: "Draw. A line that ends where it began becomes a shape.", inGroup: "Inside a group. Esc leads out.", shapeHint: "Click a shape to move, turn or colour it. Double click shows its points or goes into a group.", emptyDrawing: "Choose a tool at the left and draw.", cleaned: "Scripts and links to other servers in this file are left out.",
  viewControls: "View", pictureMenu: "Picture", mapMenu: "Map", inClass: "Class", inOnePicture: "Frames in this picture", inFiles: "A file for each frame", selectHint: "Drag over a part to move, turn, copy or cut it out.", flipBrushX: "Flip the chosen tiles left and right", flipBrushY: "Flip the chosen tiles up and down", inCode: "In the code", paletteSettings: "Name and columns …",
  copyColour: "Duplicate the colour (Ctrl+D)", removeColour: "Delete the colour", colourLeft: "Move the colour forward", colourRight: "Move the colour back", blend: "Blend", blendSteps: "Colours between the two", paletteName: "Name of the palette", paletteColumns: "Colours in a row; 0: as many as fit", hex: "The colour as #rrggbb", colourName: "Name of the colour", addColour: "Add a colour", sortHue: "Sort by hue", sortBrightness: "Sort by brightness", fromPicture: "Add colours from a picture …", fromPalette: "Add colours from a palette …",
  paletteHint: n => `${n} colours  ·  Drag a colour to another place. Shift+click a second one to blend between the two.`, badHex: t => `"${t}" is not a colour like #ff8800.`, coloursAdded: n => n === 1 ? "1 colour added" : `${n} colours added`, nothingToAdd: "There is no such file in the project.",
  shaderSource: "The shader's text", shaderPicture: "The picture through the shader", testPicture: "Test picture", shaderPause: "Let the time stand still", noShaders: "This browser cannot show shaders (WebGL 2).", shaderLine: (n, text) => `Line ${n}: ${text}`, uniformByCode: name => `${name}: only set by the code`,
  useMap: "Use in a stage", useMapStage: "The stage", useMapDone: name => `${name} shows this map now.`, useMapKnown: name => `${name} already has this map.`, noStage: "The project has no stage yet.", overview: "Overview: click to go there", stands: "What there is stands", anchors: ["top left", "top", "top right", "left", "in the middle", "right", "bottom left", "bottom", "bottom right"], scratchAt: (x, y) => `on the stage x ${x}, y ${y}`,
  microphone: "Microphone", defaultMicrophone: "Usual microphone", partCostume: "As a costume …", partCostumeDone: (name, costume) => `${name} has the costume "${costume}" now.`,
  ok: "OK", cancel: "Cancel", undo: "Undo (Ctrl+Z)", redo: "Redo (Ctrl+Y)", bigger: "Larger", smaller: "Smaller", fit: "Show everything", grid: "Grid", tools: "Tools", delete: "Delete", width: "Width", height: "Height", name: "Name", value: "Value",
  copyCode: "Copy code", codeCopied: code => `Copied: ${code.split("\n")[0]}`,
  picture: "Picture", select: "Select", pencil: "Pencil", eraser: "Eraser", fill: "Fill", line: "Line", rectangle: "Rectangle", ellipse: "Ellipse", text: "Text", picker: "Pick a colour", hitbox: "Hitbox", centre: "Origin (point it turns around)",
  colour: "Colour", opacity: "Opacity", brush: "Brush", filled: "Filled", flipX: "Flip left and right", flipY: "Flip up and down", turn: "Turn by 90°", resize: "Change the size …", crop: "Crop to the selection", scaleContent: "Scale the picture", textSize: "Size in pixels",
  selected: (w, h) => `${w} × ${h} selected`, textHint: "Click where the text begins", hitboxHint: "Click adds a corner, on a side between two. Drag moves it, right click removes it.", hitboxNone: "Dashed: without a hitbox of its own, the box around the painted pixels counts for touching. Click to set corners.", hitboxElse: "The code makes this hitbox in its own way. Writing replaces it.", crossed: "Two sides cross each other. Drag a corner so that they do not.", fitHitbox: "Around the picture", centreMiddle: "Middle", centreFeet: "At the feet", markReset: "Back to the default, also in the code", markByHand: "This call is part of other code. Change it there.", turningHint: "As it turns on the stage", centreHint: "Click the point of the picture that stands at the sprite's x and y. It also turns around it.",
  palette: "Palette", basicColours: "Basic colours", pictureColours: "Colours of the picture", newPalette: "New palette file …", keepColour: "Add the colour to the palette", colourKnown: "The palette already has this colour.",
  angle: "Turn the selection: degrees clockwise. Or drag the round handle above it; Shift goes in steps of 15°", angleShort: "Turn", turnMethod: "How turned pixels are found", fastTurn: "Simple", pixelLetters: "Letters of whole pixels",
  slice: "Nine-slice", sliceHint: "Drag the four lines: what is inside is stretched, the corners stay as they are.", facing: "Show where the sprite faces: to the right", markWritten: (name, code) => `Written into ${name}: ${code}`,
  addLayer: "New layer", copyLayer: "Duplicate the layer", mergeLayer: "Merge with the layer below", layerNumber: n => `Layer ${n}`, copyOfLayer: name => `${name} copy`, layerOpacity: "Opacity",
  frameFiles: "Frames", framesOfFiles: "Files with numbers, such as walk1.png and walk2.png, make an animation.", makeFrames: "Make frames of this picture", addFrame: "Add an empty frame at the end", copyFrame: "Duplicate this frame", frameLeft: "Move this frame to the left", frameRight: "Move this frame to the right",
  deleteFrame: "Delete this frame", deleteFrameQuestion: path => `Delete ${path}? The frames behind it move up.`, onion: "Shows the frames before this one in red and those after it in blue", onionShort: "Onion skin", onionBefore: "Frames before this one", onionAfter: "Frames after this one",
  animation: "Animation", pickFrames: "Choose the frames of the animation", newAnimation: "New animation", animationName: "Name of the animation", animationClass: "The class that gets the code", tile: "Tile", perSecond: "Frames per second", perSecondShort: "per second", frames: "Frames of the animation",
  framesHint: "Click the frames in the picture in their order, or drag along a row. Shift adds one again.", frameAt: (i, n) => `Frame ${i}: tile ${n}. Drag it, or use the arrow keys, to move it`, removeFrame: "Take this frame out", noFrames: "Take all frames out", tileNumber: n => `Tile ${n}`, outside: n => `The picture has only ${n} tiles of this size.`,
  writeCode: "Write into the code", written: (name, call) => `Written into ${name}. Show it in run() with: ${call}`, noSprites: "There is no class for a sprite yet.", nameTaken: name => `The class already has an animation "${name}".`,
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
  drawing: "Zeichnung", selectShape: "Auswählen und verschieben", points: "Punkte verändern", polygon: "Vieleck", fillColour: "Füllung", strokeColour: "Linie", strokeWidth: "Breite", toFront: "Ganz nach vorn", toBack: "Ganz nach hinten", shapeUp: "Eine Stufe nach vorn", shapeDown: "Eine Stufe nach hinten", group: "Gruppieren (Strg+G)", ungroup: "Gruppe auflösen (Strg+Umschalt+G)", duplicate: "Verdoppeln (Strg+D)", fitPage: "Seite an die Zeichnung anpassen", toPixels: "In ein Pixelbild (PNG) umwandeln", letterSize: "Größe der Buchstaben",
  pointsHint: "Ziehe die Punkte und die runden Griffe. Doppelklick auf die Linie setzt einen Punkt, auf einen Punkt macht ihn rund oder eckig; Entf löscht ihn.", pointsNone: "Klicke auf eine Form, um ihre Punkte zu sehen.", pencilHint: "Zeichne. Eine Linie, die dort endet, wo sie anfing, wird zu einer Form.", inGroup: "In einer Gruppe. Esc führt hinaus.", shapeHint: "Klicke auf eine Form, um sie zu verschieben, zu drehen oder zu färben. Doppelklick zeigt ihre Punkte oder führt in eine Gruppe.", emptyDrawing: "Wähle links ein Werkzeug und zeichne.", cleaned: "Skripte und Verweise auf andere Server in dieser Datei sind weggelassen.",
  viewControls: "Ansicht", pictureMenu: "Bild", mapMenu: "Karte", inClass: "Klasse", inOnePicture: "Frames in diesem Bild", inFiles: "Eine Datei je Frame", selectHint: "Ziehe über einen Teil, um ihn zu verschieben, zu drehen, zu kopieren oder auszuschneiden.", flipBrushX: "Gewählte Kacheln links und rechts vertauschen", flipBrushY: "Gewählte Kacheln oben und unten vertauschen", inCode: "Im Code", paletteSettings: "Name und Spalten …",
  copyColour: "Farbe verdoppeln (Strg+D)", removeColour: "Farbe löschen", colourLeft: "Farbe nach vorn", colourRight: "Farbe nach hinten", blend: "Verlauf", blendSteps: "Farben zwischen den beiden", paletteName: "Name der Palette", paletteColumns: "Farben in einer Reihe; 0: so viele wie passen", hex: "Die Farbe als #rrggbb", colourName: "Name der Farbe", addColour: "Farbe hinzufügen", sortHue: "Nach Farbton ordnen", sortBrightness: "Nach Helligkeit ordnen", fromPicture: "Farben aus einem Bild …", fromPalette: "Farben aus einer Palette …",
  paletteHint: n => `${n} Farben  ·  Ziehe eine Farbe an eine andere Stelle. Umschalt+Klick auf eine zweite: Verlauf zwischen den beiden.`, badHex: t => `„${t}“ ist keine Farbe wie #ff8800.`, coloursAdded: n => n === 1 ? "1 Farbe hinzugefügt" : `${n} Farben hinzugefügt`, nothingToAdd: "Im Projekt gibt es keine solche Datei.",
  shaderSource: "Der Text des Shaders", shaderPicture: "Das Bild durch den Shader", testPicture: "Testbild", shaderPause: "Die Zeit anhalten", noShaders: "Dieser Browser kann keine Shader zeigen (WebGL 2).", shaderLine: (n, text) => `Zeile ${n}: ${text}`, uniformByCode: name => `${name}: setzt nur der Code`,
  useMap: "Auf einer Bühne zeigen", useMapStage: "Die Bühne", useMapDone: name => `${name} zeigt jetzt diese Karte.`, useMapKnown: name => `${name} hat diese Karte schon.`, noStage: "Das Projekt hat noch keine Bühne.", overview: "Übersicht: Klicken springt dorthin", stands: "Was da ist, steht", anchors: ["oben links", "oben", "oben rechts", "links", "in der Mitte", "rechts", "unten links", "unten", "unten rechts"], scratchAt: (x, y) => `auf der Bühne x ${x}, y ${y}`,
  microphone: "Mikrofon", defaultMicrophone: "Übliches Mikrofon", partCostume: "Als Kostüm …", partCostumeDone: (name, costume) => `${name} hat jetzt das Kostüm „${costume}“.`,
  ok: "OK", cancel: "Abbrechen", undo: "Rückgängig (Strg+Z)", redo: "Wiederholen (Strg+Y)", bigger: "Größer", smaller: "Kleiner", fit: "Alles zeigen", grid: "Gitter", tools: "Werkzeuge", delete: "Löschen", width: "Breite", height: "Höhe", name: "Name", value: "Wert",
  copyCode: "Code kopieren", codeCopied: code => `Kopiert: ${code.split("\n")[0]}`,
  picture: "Bild", select: "Auswählen", pencil: "Stift", eraser: "Radierer", fill: "Füllen", line: "Linie", rectangle: "Rechteck", ellipse: "Ellipse", text: "Text", picker: "Farbe aufnehmen", hitbox: "Hitbox", centre: "Ursprung (Drehpunkt)",
  colour: "Farbe", opacity: "Deckkraft", brush: "Pinsel", filled: "Gefüllt", flipX: "Links und rechts tauschen", flipY: "Oben und unten tauschen", turn: "Um 90° drehen", resize: "Größe ändern …", crop: "Auf die Auswahl zuschneiden", scaleContent: "Bild mitskalieren", textSize: "Größe in Pixeln",
  selected: (w, h) => `${w} × ${h} ausgewählt`, textHint: "Klicke dorthin, wo der Text beginnt", hitboxHint: "Klicken setzt eine Ecke, auf einer Seite zwischen zwei andere. Ziehen verschiebt, Rechtsklick entfernt sie.", hitboxNone: "Gestrichelt: Ohne eigene Hitbox zählt beim Berühren das Rechteck um die gemalten Pixel. Klicke, um Ecken zu setzen.", hitboxElse: "Der Code baut diese Hitbox auf eigene Weise. Hineinschreiben ersetzt sie.", crossed: "Zwei Seiten kreuzen sich. Ziehe eine Ecke, bis sie es nicht mehr tun.", fitHitbox: "Um das Bild", centreMiddle: "Mitte", centreFeet: "An den Füßen", markReset: "Zurück zum Üblichen, auch im Code", markByHand: "Dieser Aufruf steckt in anderem Code. Ändere ihn dort.", turningHint: "So dreht es sich auf der Bühne", centreHint: "Klicke auf den Punkt des Bildes, der bei x und y der Figur steht. Um ihn dreht sie sich auch.",
  palette: "Palette", basicColours: "Grundfarben", pictureColours: "Farben des Bildes", newPalette: "Neue Palettendatei …", keepColour: "Farbe in die Palette aufnehmen", colourKnown: "Diese Farbe ist schon in der Palette.",
  angle: "Auswahl drehen: Grad im Uhrzeigersinn. Oder ziehe den runden Griff darüber; mit Umschalt in Schritten von 15°", angleShort: "Drehen", turnMethod: "Wie gedrehte Pixel berechnet werden", fastTurn: "Einfach", pixelLetters: "Buchstaben aus ganzen Pixeln",
  slice: "Neun Teile (Nine-Slice)", sliceHint: "Ziehe die vier Linien: Was innen liegt, wird gedehnt, die Ecken bleiben, wie sie sind.", facing: "Zeigen, wohin die Figur schaut: nach rechts", markWritten: (name, code) => `In ${name} geschrieben: ${code}`,
  addLayer: "Neue Ebene", copyLayer: "Ebene verdoppeln", mergeLayer: "Mit der Ebene darunter vereinen", layerNumber: n => `Ebene ${n}`, copyOfLayer: name => `${name} Kopie`, layerOpacity: "Deckkraft",
  frameFiles: "Einzelbilder", framesOfFiles: "Dateien mit Nummern, etwa laufen1.png und laufen2.png, ergeben eine Animation.", makeFrames: "Einzelbilder aus diesem Bild machen", addFrame: "Am Ende ein leeres Bild anfügen", copyFrame: "Dieses Bild verdoppeln", frameLeft: "Dieses Bild nach links", frameRight: "Dieses Bild nach rechts",
  deleteFrame: "Dieses Bild löschen", deleteFrameQuestion: path => `${path} löschen? Die Bilder dahinter rücken auf.`, onion: "Zeigt die Bilder davor in Rot und die danach in Blau", onionShort: "Zwiebelhaut", onionBefore: "Bilder vor diesem", onionAfter: "Bilder nach diesem",
  animation: "Animation", pickFrames: "Bilder der Animation auswählen", newAnimation: "Neue Animation", animationName: "Name der Animation", animationClass: "Die Klasse, die den Code bekommt", tile: "Kachel", perSecond: "Bilder pro Sekunde", perSecondShort: "pro Sekunde", frames: "Bilder der Animation",
  framesHint: "Klicke die Bilder der Reihe nach an oder ziehe über eine Reihe. Mit Umschalt kommt eins noch einmal dazu.", frameAt: (i, n) => `Bild ${i}: Kachel ${n}. Ziehe es an eine andere Stelle oder nimm die Pfeiltasten`, removeFrame: "Dieses Bild herausnehmen", noFrames: "Alle Bilder herausnehmen", tileNumber: n => `Kachel ${n}`, outside: n => `Das Bild hat nur ${n} Kacheln dieser Größe.`,
  writeCode: "In den Code schreiben", written: (name, call) => `In ${name} geschrieben. Zeige sie in run() mit: ${call}`, noSprites: "Es gibt noch keine Klasse für eine Figur.", nameTaken: name => `Die Klasse hat schon eine Animation „${name}“.`,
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

export const editorStyle = `${libraryStyle}${browserStyle}
#preview.editing { padding: 0; overflow: hidden; display: flex; }
#preview .tool { flex: 1; min-width: 0; min-height: 0; display: flex; flex-direction: column; font-size: 13px; }
.tool-bar { flex: none; display: flex; flex-wrap: wrap; align-items: center; gap: 2px; padding: 4px 6px; border-bottom: 1px solid var(--line); background: var(--panel); }
.tool button { display: inline-flex; align-items: center; justify-content: center; gap: 5px; min-width: 28px; height: 28px; padding: 0 5px; border: 1px solid transparent; border-radius: 6px; background: none; white-space: nowrap; }
.tool button:hover:not(:disabled, .go, .red) { background: var(--hover); }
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
.svg-place { position: relative; flex: 1; min-width: 0; min-height: 0; overflow: hidden; background: var(--canvas, var(--panel)); }
.tool .svg-place .surface { position: absolute; inset: 0; width: 100%; height: 100%; background: none; }
.svg-art { position: absolute; pointer-events: none; color: #000; background: repeating-conic-gradient(#dcdfe4 0 25%, #fff 0 50%) 0 0 / 16px 16px; }
.svg-editor .options input[type="number"] { width: 62px; }
.svg-editor .options label[hidden] { display: none; }
.tool-foot { flex: none; display: flex; align-items: center; border-top: 1px solid var(--line); background: var(--panel); }
.tool-foot .tool-status { flex: 1; min-width: 0; border: 0; }
.view-controls { flex: none; display: flex; gap: 1px; padding: 2px 5px; }
.tool .view-controls button { min-width: 26px; height: 24px; }
.tool button.menu-button { padding-inline-end: 3px; }
.tool .menu-button .icon { width: 16px; height: 16px; }
.tool-rail hr { width: 22px; margin: 4px auto; border: 0; border-top: 1px solid var(--line); }
.tool .options .help { color: var(--soft); padding-inline-start: 4px; }
.tool .options > span:has(> .space) { flex: 1; }
.animation-kinds { flex-basis: 100%; display: flex; gap: 2px; }
.tool .animation-kinds button { border-radius: 6px; padding: 0 9px; }
.tool-status { flex: none; min-height: 25px; padding: 3px 10px; border-top: 1px solid var(--line); background: var(--panel); color: var(--soft); font-size: 12.5px; }
.tool dialog.fields { width: min(340px, 90vw); font-size: 15px; }
.tool dialog label { margin-top: 10px; }
.tool dialog label.check { display: flex; align-items: center; gap: 4px; }
.tool dialog label.check input { display: inline; width: auto; margin: 0; }
.tool dialog select { display: block; width: 100%; margin-top: 4px; height: 34px; }
.tool dialog .choices { margin-top: 16px; }
.tool dialog button { height: 32px; padding: 0 14px; border: 1px solid var(--line); }
.tool dialog button.main { background: var(--accent); color: var(--on-accent); }

.tool-bar.options > span { display: contents; }
.tool-bar.options > span[hidden], .tool-side[hidden] { display: none; }
.tool .options { min-height: 40px; }
.tool .turns input { width: 62px; }
.swatches { max-height: 46px; overflow-y: auto; }
.tool .options select { max-width: 150px; }
.picture-editor .tool-side { flex-basis: 178px; }
.layers button.eye { flex: none; min-width: 26px; }
.layers button.eye[aria-pressed="false"] { opacity: .5; }
.tool-middle { position: relative; container: middle / size; }
/* too low for one column of tools */
@container middle (max-height: 360px) {
  .tool-rail { display: grid; grid-template-columns: auto auto; align-content: start; }
  .tool-rail hr { grid-column: 1 / 3; width: 80%; }
}
.turning { position: absolute; top: 8px; inset-inline-end: 8px; margin: 0; padding: 6px; border: 1px solid var(--line); border-radius: 8px; background: var(--panel); pointer-events: none; text-align: center; }
.turning[hidden] { display: none; }
.turning canvas { display: block; width: 120px; height: 120px; }
.turning figcaption { max-width: 120px; font-size: 11px; color: var(--soft); }
@media (max-height: 560px) { .turning { display: none; } }
.marks input[type="number"] { width: 62px; }
.marks [hidden] { display: none !important; }
.opacity { display: flex; align-items: center; gap: 5px; }
.frames-panel .frame { cursor: pointer; padding: 0; }
.frames-panel .frame.mine { border-color: var(--accent); }
#preview .frames-panel .frame canvas { width: 52px; height: 52px; }
.onion input { width: 46px !important; }
.animation-parts [hidden] { display: none !important; }
.animation-panel { flex-wrap: wrap; flex: none; display: flex; gap: 10px; padding: 8px; border-top: 1px solid var(--line); background: var(--panel); }
.animation-panel[hidden], .tool button[hidden], .tool select[hidden] { display: none; }
.animation-preview { flex: none; display: flex; flex-direction: column; gap: 5px; }
#preview .animation-preview canvas { width: 92px; height: 92px; border: 1px solid var(--line); border-radius: 6px; background: var(--background); }
.animation-panel label { display: inline-flex; align-items: center; gap: 4px; white-space: nowrap; color: var(--soft); font-size: 12px; }
.animation-preview label { max-width: 94px; flex-wrap: wrap; }
.tool .animation-panel input[type="number"] { width: 54px; }
.tool .animation-panel input[type="text"] { flex: 1 1 100px; max-width: 200px; }
.animation-parts { flex: 1 1 0 !important; flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 6px; }
.animation-parts > div:not(.frames) { display: flex; flex-wrap: wrap; align-items: center; gap: 5px; }
.animation-parts select { max-width: 190px; }
.animation-parts .space { flex: 1; }
.frames { flex: 1; min-height: 64px; display: flex; gap: 5px; padding: 3px; overflow-x: auto; border: 1px solid var(--line); border-radius: 6px; background: var(--background); }
#preview .frames p { margin: auto; padding: 0 8px; color: var(--soft); text-align: center; }
.frame { position: relative; flex: none; display: flex; flex-direction: column; align-items: center; padding: 2px; border: 1px solid transparent; border-radius: 5px; cursor: grab; touch-action: none; -webkit-user-select: none; user-select: none; }
.frame.now { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 14%, transparent); }
.frame.moved { z-index: 1; opacity: .8; cursor: grabbing; }
#preview .frame canvas { width: 44px; height: 44px; }
.frame small { color: var(--soft); line-height: 1.1; }
.tool .frame button { position: absolute; top: 0; inset-inline-end: 0; min-width: 18px; width: 18px; height: 18px; padding: 0; border-radius: 50%; background: var(--panel); opacity: 0; }
.tool .frame:is(:hover, :focus-within) button { opacity: 1; }
.tool .frames-panel .frame button { position: static; width: auto; height: auto; flex-direction: column; gap: 1px; padding: 2px; border-radius: 5px; opacity: 1; background: none; }

.palette-editor .colours { flex: 1; min-height: 120px; overflow: auto; display: grid; gap: 4px; padding: 14px; align-content: start; }
.tool .colours button { min-width: 0; width: 100%; height: auto; aspect-ratio: 1; padding: 0; border: 1px solid rgb(0 0 0 / .25); border-radius: 6px; cursor: grab; touch-action: pan-y; }
.tool .colours button[aria-selected="true"] { outline: 3px solid var(--accent); outline-offset: 1px; background: inherit; }
.tool .colours button.second { outline: 3px dashed var(--accent); outline-offset: 1px; }
.tool .colours button.target { box-shadow: -4px 0 0 var(--accent); }
.palette-editor .options input[type="text"] { width: 120px; }
.palette-editor .options input[maxlength] { width: 78px; font-family: ui-monospace, monospace; }
.palette-editor .options input[type="number"] { width: 58px; }
.shader-parts { flex: 1; min-height: 0; display: flex; }
.shader-parts textarea { flex: 1; min-width: 0; padding: 10px 12px; border: 0; outline-offset: -2px; resize: none; background: var(--background); color: inherit; font: 13.5px/1.5 ui-monospace, "Cascadia Mono", Consolas, monospace; tab-size: 2; }
.shader-side { flex: 0 0 300px; min-width: 0; overflow: auto; padding: 12px; border-inline-start: 1px solid var(--line); background: var(--panel); }
.shader-picture { display: grid; place-items: center; padding: 8px; border: 1px solid var(--line); border-radius: 8px; background: repeating-conic-gradient(#d9dce1 0% 25%, #fff 0% 50%) 0 0 / 16px 16px; }
#preview .shader-picture canvas { max-width: 100%; max-height: 320px; image-rendering: pixelated; }
.uniforms { display: grid; gap: 6px; margin-top: 12px; }
.uniforms label { display: flex; align-items: center; gap: 5px; }
.uniforms label span { flex: 1; font-family: ui-monospace, monospace; font-size: 13px; }
.uniforms input[type="number"] { width: 62px; }
#preview .uniforms p { margin: 0; color: var(--soft); font-size: 12px; }
.shader-problems { flex: none; max-height: 30%; overflow: auto; border-top: 1px solid var(--line); background: var(--panel); }
#preview .shader-problems p { margin: 0; padding: 6px 12px; font-size: 13px; }
@container editor (max-width: 560px) { .shader-parts { flex-direction: column; } .shader-parts textarea { min-height: 180px; } .shader-side { flex: 1 1 200px; border: 0; border-top: 1px solid var(--line); } }
.overview { position: absolute; right: 228px; bottom: 8px; border: 1px solid var(--line); border-radius: 6px; background: var(--panel); cursor: pointer; touch-action: none; }
#preview .overview { max-width: 150px; max-height: 110px; }
.overview[hidden] { display: none; }
@container editor (max-width: 480px) { .overview { display: none; } }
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
/* little height: the picture keeps some of it, and the rest is scrolled */
.tool-middle { min-height: 170px; }
#preview.editing .tool { overflow-y: auto; }
/* beside the stage, or on a tablet: the layers and tiles go below the map */
@container editor (max-width: 480px) {
  .map-editor .tool-middle { display: grid; grid-template: minmax(0, 1fr) minmax(0, 42%) / auto minmax(0, 1fr); }
  .map-editor .surface { width: 100%; height: 100%; }
  .tool-side { grid-column: 1 / 3; border-inline-start: 0; border-top: 1px solid var(--line); }
}
@media (pointer: coarse) {
  .tool button { min-width: 36px; height: 36px; }
  .tool .view-controls button { min-width: 32px; height: 32px; }
  .tool .swatches button { min-width: 0; width: 26px; height: 22px; }
  .swatches { grid-template-columns: repeat(8, 26px); }
  .tool .frame button { min-width: 22px; width: 22px; height: 22px; opacity: 1; }
}
`;
