// A program of the mini PC as a file for the Game Boy: the player of gameboy/player.asm, with the cells of the program in it.
import { PORTS, SCREEN } from "./machine.js";
import { player } from "./gameboy-player.js";

const SIZE = 0x8000, PROGRAM = 0x4000, MESSAGES = 0x5800, TITLE = 0x134;
/** What the player says below the picture, in the order in which it expects it: noCell, tooDeep, noCall. At most 20 characters, only ASCII. */
const FAULTS = { en: ["No such cell", "Too many CALL", "RET without CALL"], de: ["Zelle fehlt", "Zu viele CALL", "RET ohne CALL"] };

/** Whether a program reads INPUT: a Game Boy has no keyboard for that. */
export const needsInput = ({ cells, constants }) => constants.has("INPUT") || cells.some(value => value === (0x1000 | PORTS.INPUT));

/** `cells`: as from `assemble`, without problems; `name`: for the header, 15 characters of it. */
export function gameBoy(cells, name, isGerman = false) {
  if (cells.length > SCREEN) throw new Error("too long");
  const rom = new Uint8Array(SIZE), view = new DataView(rom.buffer);
  rom.set(Uint8Array.from(atob(player), c => c.charCodeAt(0)));
  view.setUint16(PROGRAM, cells.length, true);
  cells.forEach((value, i) => view.setUint16(PROGRAM + 2 + 2 * i, value, true));
  const write = (text, at, length, fill) => { for (let i = 0; i < length; i++) rom[at + i] = i < text.length ? text.charCodeAt(i) : fill; };
  FAULTS[isGerman ? "de" : "en"].forEach((text, i) => write(text, MESSAGES + 20 * i, 20, 32));
  const title = name.toUpperCase().normalize("NFD").replace(/[^A-Z0-9 _-]/g, "").trim() || "MINI PC";
  write(title, TITLE, 15, 0);
  // a Game Boy compares the first of these sums and does not start when it is wrong
  let sum = 0;
  for (let i = TITLE; i < 0x14d; i++) sum = sum - rom[i] - 1 & 0xff;
  rom[0x14d] = sum;
  view.setUint16(0x14e, 0);
  view.setUint16(0x14e, rom.reduce((all, b) => all + b, 0) & 0xffff);
  return rom;
}
