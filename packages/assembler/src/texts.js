// What is wrong, and what everything means: in English and German.
import { COLOURS, KEYS } from "./assemble.js";

const PROBLEMS = {
  en: {
    noCommand: (word, found) => [`There is no command ${word}`, found ? `Did you mean ${found}?` : "A line begins with a command such as LOAD, or with a name and a colon."],
    noName: (name, found) => [`There is no name ${name}`, found ? `Did you mean ${found}?` : `Write "${name}:" in front of the line that it stands for.`],
    reserved: name => [`${name} already has a meaning`, "Choose another name."],
    twice: (name, line) => [`The name ${name} is there twice`, `It already stands for line ${line}.`],
    noOperand: name => [`${name} stands alone`, "Nothing comes after this command."],
    missingOperand: name => [`Something is missing after ${name}`, name === "SHL" || name === "SHR" ? `How many bits? For example ${name} 1.` : `Which cell? Write its address or its name, for example ${name} counter.`],
    noNumberHere: name => [`${name} needs a cell, not a number`, `Only LOAD can have #. Put the number in a cell of its own, for example "one: 1", and write ${name} one.`],
    noAddressHere: name => [`${name} cannot have brackets`, "Only LOAD and STORE can use a cell that holds an address."],
    openBracket: () => ["A bracket is not closed", "Write ] at the end, for example LOAD [pointer]."],
    badNumber: n => [`#${n} does not fit into a command`, `There are 12 bits for it: 0 to 4095. Put other numbers in a cell of their own, for example "big: ${n}", and write LOAD big.`],
    badCell: n => [`There is no cell ${n}`, "The cells have the addresses 0 to 4095."],
    badShift: n => [`Shifting by ${n} is not possible`, "A cell has 16 bits: 0 to 15 are possible."],
    badData: n => [`${n} does not fit into a cell`, "A cell has 16 bits: -32768 to 32767, or 0 to 65535 without a sign."],
    noValue: text => [`${text} cannot be read`, "After a command comes one cell. In a cell can be a number (12, -5, 0b1010, 0xff), a name, or a letter ('A')."],
    missingValue: () => ["A number is missing", "There has to be a number on both sides of a comma."],
    tooLong: n => ["The program is too long", `It has ${n} cells, but the screen begins at cell 2048.`],
    noCell: n => [`There is no cell ${n}`, "The cells have the addresses 0 to 4095. Look at the cell that should hold the address."],
    tooDeep: () => ["The memory for return addresses is full", "Too many CALL without a RET. Does a subprogram call itself for ever, or is it left with JUMP?"],
    noCall: () => ["RET without CALL", "There is no place to go back to. Is a HALT missing in front of the subprogram?"],
  },
  de: {
    noCommand: (word, found) => [`Den Befehl ${word} gibt es nicht`, found ? `Meinst du ${found}?` : "Eine Zeile beginnt mit einem Befehl wie LOAD oder mit einem Namen und einem Doppelpunkt."],
    noName: (name, found) => [`Den Namen ${name} gibt es nicht`, found ? `Meinst du ${found}?` : `Schreibe „${name}:“ vor die Zeile, für die er steht.`],
    reserved: name => [`${name} hat schon eine Bedeutung`, "Wähle einen anderen Namen."],
    twice: (name, line) => [`Den Namen ${name} gibt es zweimal`, `Er steht schon für Zeile ${line}.`],
    noOperand: name => [`${name} steht allein`, "Hinter diesem Befehl kommt nichts mehr."],
    missingOperand: name => [`Hinter ${name} fehlt etwas`, name === "SHL" || name === "SHR" ? `Um wie viele Bits? Zum Beispiel ${name} 1.` : `Welche Zelle? Schreibe ihre Adresse oder ihren Namen, zum Beispiel ${name} zaehler.`],
    noNumberHere: name => [`${name} braucht eine Zelle, keine Zahl`, `Nur bei LOAD geht #. Schreibe die Zahl in eine eigene Zelle, zum Beispiel „eins: 1“, und dann ${name} eins.`],
    noAddressHere: name => [`Bei ${name} gehen keine Klammern`, "Nur LOAD und STORE können eine Zelle benutzen, in der eine Adresse steht."],
    openBracket: () => ["Eine Klammer ist nicht geschlossen", "Schreibe ] ans Ende, zum Beispiel LOAD [zeiger]."],
    badNumber: n => [`#${n} passt nicht in einen Befehl`, `Dafür gibt es 12 Bit: 0 bis 4095. Schreibe andere Zahlen in eine eigene Zelle, zum Beispiel „gross: ${n}“, und dann LOAD gross.`],
    badCell: n => [`Eine Zelle ${n} gibt es nicht`, "Die Zellen haben die Adressen 0 bis 4095."],
    badShift: n => [`Um ${n} lässt sich nicht schieben`, "Eine Zelle hat 16 Bit: Möglich sind 0 bis 15."],
    badData: n => [`${n} passt nicht in eine Zelle`, "Eine Zelle hat 16 Bit: -32768 bis 32767, oder 0 bis 65535 ohne Vorzeichen."],
    noValue: text => [`${text} ist nicht zu verstehen`, "Hinter einem Befehl kommt eine Zelle. In einer Zelle kann eine Zahl stehen (12, -5, 0b1010, 0xff), ein Name oder ein Buchstabe ('A')."],
    missingValue: () => ["Hier fehlt eine Zahl", "Auf beiden Seiten eines Kommas muss eine Zahl stehen."],
    tooLong: n => ["Das Programm ist zu lang", `Es hat ${n} Zellen, aber bei Zelle 2048 beginnt der Bildschirm.`],
    noCell: n => [`Eine Zelle ${n} gibt es nicht`, "Die Zellen haben die Adressen 0 bis 4095. Sieh dir die Zelle an, in der die Adresse stehen soll."],
    tooDeep: () => ["Der Speicher für Rücksprungadressen ist voll", "Zu viele CALL ohne RET. Ruft sich ein Unterprogramm endlos selbst auf, oder wird es mit JUMP verlassen?"],
    noCall: () => ["RET ohne CALL", "Es gibt keine Stelle zum Zurückspringen. Fehlt vor dem Unterprogramm ein HALT?"],
  },
};
/** [what is wrong, what to do]. */
export const say = ({ code, about }, isGerman) => PROBLEMS[isGerman ? "de" : "en"][code](...about);
export const fixLabel = (word, isGerman) => isGerman ? `In ${word} ändern` : `Change to ${word}`;

/** What a command does, with every way to write it. */
const COMMANDS = {
  HALT: ["Ends the program.", "Beendet das Programm."],
  LOAD: ["LOAD n: copies cell n into the accumulator.\nLOAD #5: puts the number 5 itself into the accumulator.\nLOAD [n]: cell n holds an address; copies the cell with that address.", "LOAD n: kopiert Zelle n in den Akkumulator.\nLOAD #5: schreibt die Zahl 5 selbst in den Akkumulator.\nLOAD [n]: In Zelle n steht eine Adresse; kopiert die Zelle mit dieser Adresse."],
  ADD: ["Adds cell n to the accumulator.", "Addiert Zelle n zum Akkumulator."],
  SUB: ["Subtracts cell n from the accumulator.", "Zieht Zelle n vom Akkumulator ab."],
  STORE: ["STORE n: copies the accumulator into cell n.\nSTORE [n]: cell n holds an address; copies the accumulator into the cell with that address.", "STORE n: kopiert den Akkumulator in Zelle n.\nSTORE [n]: In Zelle n steht eine Adresse; kopiert den Akkumulator in die Zelle mit dieser Adresse."],
  JUMP: ["Goes on at cell n.", "Macht bei Zelle n weiter."],
  JZERO: ["Goes on at cell n if the accumulator is 0.", "Macht bei Zelle n weiter, wenn im Akkumulator 0 steht."],
  JNEG: ["Goes on at cell n if the accumulator is negative.", "Macht bei Zelle n weiter, wenn der Akkumulator negativ ist."],
  CALL: ["Goes on at cell n and remembers the way back: RET returns behind this line.", "Macht bei Zelle n weiter und merkt sich den Rückweg: RET kehrt hinter diese Zeile zurück."],
  RET: ["Goes back behind the last CALL.", "Kehrt hinter das letzte CALL zurück."],
  AND: ["Keeps only the bits that are also set in cell n.", "Behält nur die Bits, die auch in Zelle n gesetzt sind."],
  SHL: ["Shifts the accumulator n bits to the left. Every bit doubles it.", "Schiebt den Akkumulator um n Bit nach links. Jedes Bit verdoppelt ihn."],
  SHR: ["Shifts the accumulator n bits to the right. Every bit halves it.", "Schiebt den Akkumulator um n Bit nach rechts. Jedes Bit halbiert ihn."],
};
const PLACES = {
  SCREEN: ["The first pixel, top left. The screen has 32 rows of 32 pixels: SCREEN + 32 · y + x.", "Das erste Pixel, oben links. Der Bildschirm hat 32 Zeilen mit je 32 Pixeln: SCREEN + 32 · y + x."],
  KEY: ["Read: the key that is held down or was just pressed, or 0. LEFT, UP, RIGHT, DOWN, SPACE and ENTER have names, letters are 'A' to 'Z'.", "Lesen: die Taste, die gedrückt ist oder gerade gedrückt wurde, sonst 0. LEFT, UP, RIGHT, DOWN, SPACE und ENTER haben Namen, Buchstaben sind 'A' bis 'Z'."],
  RANDOM: ["Read: another random number every time. AND makes it smaller.", "Lesen: jedes Mal eine andere Zufallszahl. AND macht sie kleiner."],
  TIME: ["Read: thousandths of a second since the start.", "Lesen: Tausendstelsekunden seit dem Start."],
  INPUT: ["Read: waits for a number in the console.", "Lesen: wartet auf eine Zahl in der Konsole."],
  PRINT: ["Write: shows the number in the console.", "Schreiben: zeigt die Zahl in der Konsole."],
  CHAR: ["Write: shows the character with this number in the console.", "Schreiben: zeigt das Zeichen mit dieser Nummer in der Konsole."],
};
/** What a command or a name that is always there means, or null. */
export function about(name, isGerman) {
  const words = COMMANDS[name] ?? PLACES[name], i = isGerman ? 1 : 0;
  if (words) return words[i];
  if (COLOURS.includes(name)) return (isGerman ? "Farbe " : "Colour ") + COLOURS.indexOf(name);
  return name in KEYS ? (isGerman ? "Taste " : "Key ") + KEYS[name] : null;
}

export const views = {
  en: {
    screen: "Screen", accumulator: "Accumulator", counter: "Program counter", instruction: "Instruction register", stack: "Return addresses from", phases: ["Fetch", "Decode", "Execute"], onePhase: "One phase", speed: "Speed", full: "full", perSecond: n => `${n.toLocaleString("en")} commands per second`,
    memory: "Memory", cell: "Cell", name: "Name", bits: "Bits", number: "Number", command: "As a command", parts: { program: "Program", screen: "Screen", devices: "Devices", stack: "Return addresses" }, jump: "Show", next: "next command", reads: n => `reads cell ${n}`, writes: n => `writes cell ${n}`,
    main: "main program", noNumber: "Type a whole number from -32768 to 65535.",
  },
  de: {
    screen: "Bildschirm", accumulator: "Akkumulator", counter: "Befehlszähler", instruction: "Befehlsregister", stack: "Rücksprungadressen ab", phases: ["Holen", "Dekodieren", "Ausführen"], onePhase: "Eine Phase", speed: "Tempo", full: "voll", perSecond: n => n === 1 ? "1 Befehl pro Sekunde" : `${n.toLocaleString("de")} Befehle pro Sekunde`,
    memory: "Speicher", cell: "Zelle", name: "Name", bits: "Bitmuster", number: "Zahl", command: "Als Befehl", parts: { program: "Programm", screen: "Bildschirm", devices: "Geräte", stack: "Rücksprungadressen" }, jump: "Zeigen", next: "nächster Befehl", reads: n => `liest Zelle ${n}`, writes: n => `schreibt in Zelle ${n}`,
    main: "Hauptprogramm", noNumber: "Gib eine ganze Zahl von -32768 bis 65535 ein.",
  },
};
