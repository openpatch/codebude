// The blocks for the EV3 as Blockly's JSON, in German and English. What they mean is in compiler.js.
import { DEVICES, MOTORS, SENSORS } from "./project.js";

export const COLOURS = { start: "#e0a800", drive: "#d9408c", motor: "#2f7fe0", show: "#8a5cd6", sound: "#b84fb8", control: "#e08a00", sensor: "#1f9ac4", operator: "#3a9e4c", variable: "#d9661f", own: "#d14b63" };
const PATHS = {
  play: "M7 4l13 8-13 8z",
  drive: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM3 12h7M14 12h7M12 14v7",
  large: "M3 8h9v8H3zM12 6h4v12h-4M19 8.500a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7zM6 8v8",
  medium: "M3 9h11v6H3zM14 10.500h4v3h-4M18 7v10h3V7zM7 9v6",
  color: "M3 7h12v10H3zM15 9h4v6h-4M19 6.500l2-1.500M21 12h1.500M19 17.500l2 1.500M9 9.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5z",
  ultrasonic: "M2 6h20v9H2zM7 8a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5zM17 8a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5zM9 15v4h6v-4",
  touch: "M3 7h12v10H3zM15 10h5v4h-5M20 8v8M7 10h4v4H7z",
  gyro: "M5 5h14v14H5zM8.500 13.500a4 4 0 1 1 6.500 1M15 11v3.500h-3.500",
  infrared: "M3 7h11v10H3zM17 9a4 4 0 0 1 0 6M19.500 7a7 7 0 0 1 0 10M8.500 9.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5z",
  screen: "M4 4h16v13H4zM8 21h8M8 8h8M8 12h5", light: "M12 3a6 6 0 0 0-3.500 10.900V17h7v-3.100A6 6 0 0 0 12 3zM9.500 20.500h5", sound: "M4 9h4l5-4v14l-5-4H4zM16.500 9a4 4 0 0 1 0 6M19 6.500a8 8 0 0 1 0 11", clock: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3.500 2", brick: "M6 2h12v20H6zM8 4.500h8v6H8zM12 13.500v5M9.500 16h5",
};
/** The symbol of a device as an address, in this colour. */
export const symbol = (name, colour = "#fff", width = 1.8) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="${colour}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"><path d="${PATHS[name] ?? PATHS.brick}"/></svg>`)}`;
export const symbolPath = name => PATHS[name] ?? PATHS.brick;

const PORTS = SENSORS.map(p => [p, p]), OUTPUTS = MOTORS.map(p => [p, p]);
const lists = {
  port: { en: PORTS, de: PORTS }, output: { en: OUTPUTS, de: OUTPUTS }, compare: { en: [["<", "LT"], ["=", "EQ"], [">", "GT"]] },
  ways: { en: [["rotations", "rotations"], ["degrees", "degrees"], ["seconds", "seconds"]], de: [["Umdrehungen", "rotations"], ["Grad", "degrees"], ["Sekunden", "seconds"]] },
  distances: { en: [["cm", "cm"], ["inches", "in"], ["rotations", "rotations"], ["degrees", "degrees"], ["seconds", "seconds"]], de: [["cm", "cm"], ["Zoll", "in"], ["Umdrehungen", "rotations"], ["Grad", "degrees"], ["Sekunden", "seconds"]] },
  length: { en: [["cm", "cm"], ["inches", "in"]], de: [["cm", "cm"], ["Zoll", "in"]] },
  forward: { en: [["forward ↑", "forward"], ["back ↓", "back"]], de: [["vorwärts ↑", "forward"], ["rückwärts ↓", "back"]] }, clock: { en: [["clockwise ↻", "cw"], ["counterclockwise ↺", "ccw"]], de: [["im Uhrzeigersinn ↻", "cw"], ["gegen den Uhrzeigersinn ↺", "ccw"]] },
  colours: { en: [["black", "black"], ["blue", "blue"], ["green", "green"], ["yellow", "yellow"], ["red", "red"], ["white", "white"], ["brown", "brown"], ["no colour", "none"]], de: [["schwarz", "black"], ["blau", "blue"], ["grün", "green"], ["gelb", "yellow"], ["rot", "red"], ["weiß", "white"], ["braun", "brown"], ["keine Farbe", "none"]] },
  pressed: { en: [["pressed", "pressed"], ["released", "released"]], de: [["gedrückt", "pressed"], ["losgelassen", "released"]] },
  buttons: { en: [["up", "up"], ["down", "down"], ["left", "left"], ["right", "right"], ["centre", "center"]], de: [["oben", "up"], ["unten", "down"], ["links", "left"], ["rechts", "right"], ["Mitte", "center"]] },
  lights: { en: [["green", "green"], ["red", "red"], ["orange", "orange"], ["green, blinking", "green_flash"], ["red, blinking", "red_flash"], ["orange, blinking", "orange_flash"], ["off", "off"]], de: [["grün", "green"], ["rot", "red"], ["orange", "orange"], ["grün blinkend", "green_flash"], ["rot blinkend", "red_flash"], ["orange blinkend", "orange_flash"], ["aus", "off"]] },
  stops: { en: [["and exit program", "all"], ["this stack", "stack"], ["the other stacks", "others"]], de: [["und Programm beenden", "all"], ["diesen Stapel", "stack"], ["die anderen Stapel", "others"]] },
  lines: { en: [1, 2, 3, 4, 5, 6, 7, 8].map(n => [`${n}`, `${n}`]) },
  sums: { en: [["+", "ADD"], ["−", "SUB"], ["×", "MUL"], ["÷", "DIV"]] },
  maths: { en: [["round", "ROUND"], ["round down", "FLOOR"], ["round up", "CEIL"], ["absolute value", "ABS"], ["square root", "SQRT"], ["sine", "SIN"], ["cosine", "COS"], ["tangent", "TAN"]], de: [["gerundet", "ROUND"], ["abgerundet", "FLOOR"], ["aufgerundet", "CEIL"], ["Betrag", "ABS"], ["Wurzel", "SQRT"], ["Sinus", "SIN"], ["Kosinus", "COS"], ["Tangens", "TAN"]] },
};
const list = (name, options) => ({ name, options }), hole = (name, value) => ({ name, value }), test = name => ({ name, test: true }), body = name => ({ name, body: true }), text = (name, value) => ({ name, text: value });
const LEFT = list("LEFT", "output"), RIGHT = list("RIGHT", "output"), PORT = list("PORT", "port"), OUTPUT = list("PORT", "output"), SPEED = hole("SPEED", 30), STEER = hole("STEER", 0);
/**
 * [type, category, shape, picture, English, German, ...parts]. Shapes: "hat", "" (a statement), "end" (nothing follows), "number", "test".
 * In the words, %1 and so on are the parts: a list, a hole for a number or a condition, a place for statements, a text.
 */
const BLOCKS = [
  ["ev3_start", "start", "hat", "play", "when program starts", "wenn das Programm startet"],
  ["ev3_drive_for", "drive", "", "drive", "move %1 for %2 %3 , steer %4", "fahre %1 für %2 %3 , Lenkung %4", list("DIRECTION", "forward"), hole("AMOUNT", 10), list("UNIT", "distances"), STEER],
  ["ev3_steer_for", "drive", "", "drive", "move with steering %1 for %2 %3 at %4 % speed", "fahre mit Lenkung %1 für %2 %3 mit %4 % Tempo", STEER, hole("AMOUNT", 10), list("UNIT", "distances"), SPEED],
  ["ev3_steer", "drive", "", "drive", "start moving, steering %1", "fahre los, Lenkung %1", STEER],
  ["ev3_steer_speed", "drive", "", "drive", "start moving, steering %1 , at %2 % speed", "fahre los, Lenkung %1 , mit %2 % Tempo", STEER, SPEED],
  ["ev3_drive_stop", "drive", "", "drive", "stop moving", "halte an"],
  ["ev3_drive_speed", "drive", "", "drive", "set movement speed to %1 %", "setze Fahrtempo auf %1 %", hole("SPEED", 50)],
  ["ev3_drive_motors", "drive", "", "drive", "set movement motors to %1 and %2", "setze Fahrmotoren auf %1 und %2", LEFT, RIGHT],

  ["ev3_motor_for", "motor", "", "large", "%1 run %2 for %3 %4", "%1 drehe %2 für %3 %4", OUTPUT, list("DIRECTION", "clock"), hole("AMOUNT", 1), list("UNIT", "ways")],
  ["ev3_motor_start", "motor", "", "large", "%1 start motor %2", "%1 starte Motor %2", OUTPUT, list("DIRECTION", "clock")],
  ["ev3_motor_start_speed", "motor", "", "large", "%1 start motor at %2 % speed", "%1 starte Motor mit %2 % Tempo", OUTPUT, SPEED],
  ["ev3_motor_stop", "motor", "", "large", "%1 stop motor", "%1 stoppe Motor", OUTPUT],
  ["ev3_motor_set_speed", "motor", "", "large", "%1 set speed to %2 %", "%1 setze Tempo auf %2 %", OUTPUT, hole("SPEED", 50)],
  ["ev3_motor_reset", "motor", "", "large", "%1 set degrees counted to 0", "%1 setze gezählte Grad auf 0", OUTPUT],
  ["ev3_motor_degrees", "motor", "number", "large", "%1 degrees counted", "%1 gezählte Grad", OUTPUT],
  ["ev3_motor_speed", "motor", "number", "large", "%1 speed", "%1 Tempo", OUTPUT],

  ["ev3_text", "show", "", "screen", "show text %1 in line %2", "zeige Text %1 in Zeile %2", text("TEXT", "Hello"), list("LINE", "lines")],
  ["ev3_show", "show", "", "screen", "show number %1 in line %2", "zeige Zahl %1 in Zeile %2", hole("VALUE", 0), list("LINE", "lines")],
  ["ev3_clear", "show", "", "screen", "clear display", "leere die Anzeige"],
  ["ev3_light", "show", "", "light", "set button light to %1", "setze Tastenlicht auf %1", list("LIGHT", "lights")],
  ["ev3_beep", "sound", "", "sound", "beep with %1 hertz for %2 seconds", "Ton mit %1 Hertz für %2 Sekunden", hole("FREQUENCY", 440), hole("TIME", 0.5)],

  ["ev3_wait", "control", "", null, "wait %1 seconds", "warte %1 Sekunden", hole("TIME", 1)],
  ["ev3_wait_until", "control", "", null, "wait until %1", "warte, bis %1", test("IF")],
  ["ev3_repeat", "control", "", null, "repeat %1 times %2 %3", "wiederhole %1 mal %2 %3", hole("TIMES", 10), { line: true }, body("DO")],
  ["ev3_forever", "control", "end", null, "forever %1 %2", "wiederhole fortlaufend %1 %2", { line: true }, body("DO")],
  ["ev3_until", "control", "", null, "repeat until %1 %2 %3", "wiederhole, bis %1 %2 %3", test("IF"), { line: true }, body("DO")],
  ["ev3_if", "control", "", null, "if %1 then %2 %3", "falls %1 , dann %2 %3", test("IF"), { line: true }, body("DO")],
  ["ev3_if_else", "control", "", null, "if %1 then %2 %3 else %4 %5", "falls %1 , dann %2 %3 sonst %4 %5", test("IF"), { line: true }, body("DO"), { line: true }, body("ELSE")],
  ["ev3_stop", "control", "stop", null, "stop %1", "stoppe %1", list("WHAT", "stops")],

  ["ev3_is_reflect", "sensor", "test", "color", "%1 is reflected light %2 %3 %", "%1 ist reflektiertes Licht %2 %3 %", PORT, list("OP", "compare"), hole("VALUE", 20)],
  ["ev3_is_color", "sensor", "test", "color", "%1 is colour %2", "%1 ist Farbe %2", PORT, list("COLOR", "colours")],
  ["ev3_reflect", "sensor", "number", "color", "%1 reflected light", "%1 reflektiertes Licht", PORT],
  ["ev3_ambient", "sensor", "number", "color", "%1 ambient light", "%1 Umgebungslicht", PORT],
  ["ev3_color", "sensor", "number", "color", "%1 number of the colour", "%1 Nummer der Farbe", PORT],
  ["ev3_is_distance", "sensor", "test", "ultrasonic", "%1 is distance %2 %3 %4", "%1 ist Abstand %2 %3 %4", PORT, list("OP", "compare"), hole("VALUE", 10), list("UNIT", "length")],
  ["ev3_distance", "sensor", "number", "ultrasonic", "%1 distance in cm", "%1 Abstand in cm", PORT],
  ["ev3_is_pressed", "sensor", "test", "touch", "%1 is touch sensor %2", "%1 ist Berührungssensor %2", PORT, list("STATE", "pressed")],
  ["ev3_angle", "sensor", "number", "gyro", "%1 angle", "%1 Winkel", PORT],
  ["ev3_gyro_reset", "sensor", "", "gyro", "%1 set angle to 0", "%1 setze Winkel auf 0", PORT],
  ["ev3_proximity", "sensor", "number", "infrared", "%1 proximity (infrared)", "%1 Nähe (Infrarot)", PORT],
  ["ev3_button", "sensor", "test", "brick", "is button %1 pressed", "ist Taste %1 gedrückt", list("BUTTON", "buttons")],
  ["ev3_timer", "sensor", "number", "clock", "timer in seconds", "Stoppuhr in Sekunden"],
  ["ev3_timer_reset", "sensor", "", "clock", "set timer to 0", "setze Stoppuhr auf 0"],

  ["ev3_add", "operator", "number", null, "%1 %2 %3", "%1 %2 %3", hole("A", 0), list("OP", "sums"), hole("B", 0)],
  ["ev3_random", "operator", "number", null, "random from %1 to %2", "Zufallszahl von %1 bis %2", hole("A", 1), hole("B", 10)],
  ["ev3_compare", "operator", "test", null, "%1 %2 %3", "%1 %2 %3", hole("A", 0), list("OP", "compare"), hole("B", 50)],
  ["ev3_and", "operator", "test", null, "%1 and %2", "%1 und %2", test("A"), test("B")],
  ["ev3_or", "operator", "test", null, "%1 or %2", "%1 oder %2", test("A"), test("B")],
  ["ev3_not", "operator", "test", null, "not %1", "nicht %1", test("A")],
  ["ev3_mod", "operator", "number", null, "remainder of %1 ÷ %2", "Rest von %1 ÷ %2", hole("A", 0), hole("B", 2)],
  ["ev3_math", "operator", "number", null, "%1 of %2", "%1 von %2", list("OP", "maths"), hole("A", 0)],

  ["ev3_set", "variable", "", null, "set %1 to %2", "setze %1 auf %2", { name: "VAR", variable: true }, hole("VALUE", 0)],
  ["ev3_change", "variable", "", null, "change %1 by %2", "ändere %1 um %2", { name: "VAR", variable: true }, hole("VALUE", 1)],
  ["ev3_get", "variable", "number", null, "%1", "%1", { name: "VAR", variable: true }],
  ["ev3_define", "own", "hat", null, "define %1", "definiere %1", text("NAME", "")],
  ["ev3_call", "own", "", null, "%1", "%1", { name: "NAME", label: true }],
];
export const CATEGORIES = {
  start: ["Start", "Start"], drive: ["Movement", "Fahren"], motor: ["Motors", "Motoren"], show: ["Display", "Anzeige"], sound: ["Sound", "Klang"], control: ["Control", "Steuerung"], sensor: ["Sensors", "Sensoren"], operator: ["Operators", "Operatoren"], variable: ["Variables", "Variablen"], own: ["My blocks", "Meine Blöcke"],
};

/** The definitions for Blockly's defineBlocksWithJsonArray. */
export function definitions(isGerman) {
  const L = isGerman ? "de" : "en", pick = name => lists[name][L] ?? lists[name].en;
  return [
    { type: "ev3_number", message0: "%1", args0: [{ type: "field_number", name: "NUM", value: 0 }], output: "Number", colour: "#5b6b73" },
    ...BLOCKS.map(([type, category, shape, picture, en, de, ...parts]) => {
      // two things without words between them, and a single per cent sign, need care in Blockly
      let words = (isGerman ? de : en).replace(/%(?!\d)/g, "%%");
      const args = parts.map(p => p.options ? { type: "field_dropdown", name: p.name, options: pick(p.options) } : p.test ? { type: "input_value", name: p.name, check: "Boolean" } : p.body ? { type: "input_statement", name: p.name } : p.line ? { type: "input_dummy" }
        : p.variable ? { type: "field_variable", name: p.name, variable: isGerman ? "Zahl" : "number" } : p.label ? { type: "field_label_serializable", name: p.name } : p.text !== undefined ? { type: "field_input", name: p.name, text: isGerman && p.text === "Hello" ? "Hallo" : p.text } : { type: "input_value", name: p.name, check: "Number" });
      if (picture) {
        words = `%1 ${words.replace(/%(\d)/g, (_, n) => `%${Number(n) + 1}`)}`;
        args.unshift({ type: "field_image", src: symbol(picture), width: 24, height: 24, alt: "" });
      }
      return {
        type, message0: words, args0: args, colour: COLOURS[category], inputsInline: true,
        ...shape === "number" ? { output: "Number" } : shape === "test" ? { output: "Boolean" } : { ...shape === "hat" ? {} : { previousStatement: null }, ...shape === "end" ? {} : { nextStatement: null } },
        ...shape === "hat" ? { hat: "cap" } : {},
      };
    }),
  ];
}
/** The numbers that stand in the holes at first. */
function shadows(parts) {
  const inputs = {};
  for (const p of parts) if (p.value !== undefined) inputs[p.name] = { shadow: { type: "ev3_number", fields: { NUM: p.value } } };
  return inputs;
}
/** One block for the toolbox: { kind: "block", type, fields, inputs }. `ports`: what is connected; the block begins with a port that fits. */
export function forToolbox(type, project, fields = {}) {
  const [, category, , picture, , , ...parts] = BLOCKS.find(b => b[0] === type), fits = Object.keys(project.ports).find(p => category === "motor" ? DEVICES[project.ports[p].type].port === "motor" : project.ports[p].type === picture);
  if (fits && parts.some(p => p.name === "PORT")) fields = { PORT: fits, ...fields };
  if (type === "ev3_drive_motors") fields = { LEFT: project.drive[0], RIGHT: project.drive[1] };
  return { kind: "block", type, fields, inputs: shadows(parts) };
}
/** The toolbox; the categories of variables and of own blocks are filled by the editor. */
export function toolbox(isGerman, project) {
  return {
    kind: "categoryToolbox",
    contents: Object.entries(CATEGORIES).map(([id, names]) => ({
      kind: "category", name: names[isGerman ? 1 : 0], colour: COLOURS[id], toolboxitemid: `ev3-group-${id}`, cssConfig: { container: `blocklyToolboxCategoryContainer ev3-${id}` },
      ...id === "variable" || id === "own" ? { custom: `ev3_${id}` } : { contents: BLOCKS.filter(b => b[1] === id).map(b => forToolbox(b[0], project)) },
    })),
  };
}

const SAID = {
  en: {
    noStart: () => ["There is no start", "Take the yellow block \"when program starts\" from \"Start\" and put your blocks below it."],
    nothingThere: (port, type) => [`Nothing is connected to port ${port}`, `This block needs ${NEEDS.en[type]}. Click on the port at the top and choose it, or choose another port in the block.`],
    otherDevice: (port, type) => [`Something else is connected to port ${port}`, `This block needs ${NEEDS.en[type]}. Click on the port at the top to change it, or choose another port in the block.`],
    sameMotor: port => ["Two motors are needed for driving", `Both are ${port}. Choose the ports of the left and the right wheel.`],
    noBlock: name => [`There is no block "${name}" any more`, "Make it again in \"My blocks\", or remove this one."],
    callsItself: name => [`"${name}" uses itself`, "It would never end. Use a loop instead."],
    twice: name => [`There are two definitions of "${name}"`, "Only one of them is used. Give the other one a new name."],
    tooLong: () => ["The program is too long for the EV3", "Own blocks are put in each time they are used. Use loops, or fewer blocks."],
    unknown: type => [`This block is not known: ${type}`, "It comes from a newer version of Codebude."], broken: () => ["This file is damaged", "It cannot be read as a robot program."],
  },
  de: {
    noStart: () => ["Es fehlt ein Anfang", "Nimm den gelben Block „wenn das Programm startet“ aus „Start“ und hänge deine Blöcke darunter."],
    nothingThere: (port, type) => [`An Anschluss ${port} ist nichts`, `Dieser Block braucht ${NEEDS.de[type]}. Klicke oben auf den Anschluss und wähle es aus, oder wähle im Block einen anderen Anschluss.`],
    otherDevice: (port, type) => [`An Anschluss ${port} ist etwas anderes`, `Dieser Block braucht ${NEEDS.de[type]}. Klicke oben auf den Anschluss, um das zu ändern, oder wähle im Block einen anderen Anschluss.`],
    sameMotor: port => ["Zum Fahren braucht es zwei Motoren", `Beide sind ${port}. Wähle die Anschlüsse des linken und des rechten Rads.`],
    noBlock: name => [`Den Block „${name}“ gibt es nicht mehr`, "Lege ihn unter „Meine Blöcke“ neu an oder entferne diesen hier."],
    callsItself: name => [`„${name}“ benutzt sich selbst`, "Das würde nie enden. Nimm stattdessen eine Schleife."],
    twice: name => [`„${name}“ ist zweimal definiert`, "Nur eine Definition wird benutzt. Gib der anderen einen neuen Namen."],
    tooLong: () => ["Das Programm ist zu lang für den EV3", "Eigene Blöcke werden bei jeder Verwendung eingesetzt. Nimm Schleifen oder weniger Blöcke."],
    unknown: type => [`Dieser Block ist unbekannt: ${type}`, "Er stammt aus einer neueren Version von Codebude."], broken: () => ["Diese Datei ist beschädigt", "Sie lässt sich nicht als Roboterprogramm lesen."],
  },
};
const NEEDS = {
  en: { motor: "a motor", color: "a colour sensor", ultrasonic: "an ultrasonic sensor", touch: "a touch sensor", gyro: "a gyro sensor", infrared: "an infrared sensor" },
  de: { motor: "einen Motor", color: "einen Farbsensor", ultrasonic: "einen Ultraschallsensor", touch: "einen Berührungssensor", gyro: "einen Kreiselsensor", infrared: "einen Infrarotsensor" },
};
/** A problem of the compiler in words: [title, what to do]. */
export const say = ({ words, about }, isGerman) => SAID[isGerman ? "de" : "en"][words](...about);
