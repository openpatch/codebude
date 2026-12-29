// Turns text into cells. One line is one command, or one or more numbers; a name with a colon stands for the cell that follows.
import { CELLS, COMMANDS, PORTS, SCREEN } from "./machine.js";

export const COLOURS = ["BLACK", "WHITE", "RED", "GREEN", "BLUE", "YELLOW", "CYAN", "MAGENTA", "ORANGE", "BROWN", "PINK", "GRAY", "PURPLE", "LIME", "SKY", "NAVY"];
export const KEYS = { LEFT: 37, UP: 38, RIGHT: 39, DOWN: 40, SPACE: 32, ENTER: 13 };
/** Names that are always there. */
export const CONSTANTS = new Map(Object.entries({ SCREEN, ...PORTS, ...KEYS, ...Object.fromEntries(COLOURS.map((c, i) => [c, i])) }));
export const NAMES = [...new Set(COMMANDS.map(c => c.name))];
/** The commands of the small processor in the German Hyperbook, for those who come from there. */
const GERMAN = [[/^SPRINGE\s+BEI\s+NULL\b/i, "JZERO"], [/^SPRINGE\b/i, "JUMP"], [/^LADE\b/i, "LOAD"], [/^ADDIERE\b/i, "ADD"], [/^SUBTRAHIERE\b/i, "SUB"], [/^SPEICHERE\b/i, "STORE"], [/^STOPP\b/i, "HALT"]];

const NAME = String.raw`[\p{L}_][\p{L}\p{N}_]*`, NUMBER = String.raw`0x[\da-f]+|0b[01]+|\d+`;
const LABEL = new RegExp(`^\\s*(${NAME})\\s*:`, "u"), WORD = new RegExp(`^${NAME}`, "u");
const VALUE = new RegExp(`^(?:([+-]?)\\s*(${NUMBER})|'(.)'|(${NAME})(?:\\s*([+-])\\s*(${NUMBER}))?)$`, "iu");

/** The text of a line without its comment. */
function withoutComment(text) {
  let quote = "";
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quote) {
      if (c === quote) quote = "";
    } else if (c === ";") return text.slice(0, i);
    else if (c === '"' || c === "'" && text[i + 2] === "'") quote = c;
  }
  return text;
}

/** How many letters have to change to get from one word to the other; two that are swapped count once. */
function distance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (_, j) => i && j ? 0 : i + j));
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}
function similar(word, all) {
  const small = word.toLowerCase(), [best] = [...all].map(name => [distance(small, name.toLowerCase()), name]).sort((a, b) => a[0] - b[0]);
  return best && best[0] <= Math.max(1, Math.floor(word.length / 3)) ? best[1] : null;
}

/** Items between commas, not those in quotes: [[text, offset]]. */
function split(text) {
  const all = [];
  let from = 0, quote = false;
  for (let i = 0; i <= text.length; i++) {
    if (text[i] === '"') quote = !quote;
    if (i < text.length && (text[i] !== "," || quote)) continue;
    const part = text.slice(from, i);
    all.push([part.trim(), from + part.length - part.trimStart().length]);
    from = i + 1;
  }
  return all;
}

/**
 * `cells`: the numbers from cell 0 on; `lines[address]`: the line a cell comes from; `names`: Map of name to { address, from, line, isData };
 * `constants`: Set of the names among CONSTANTS that it uses; `uses`: [{ name, from }], every place of a name of the program; `problems`: [{ code, about, line, from, to, insert }], see texts.js. `insert`: what should be there instead, or null.
 */
export function assemble(text) {
  const cells = [], lines = [], names = new Map(), constants = new Set(), uses = [], problems = [], open = [];
  let start = 0, number = 0;
  for (const line of text.split("\n")) {
    number++;
    const at = number, problem = (code, about, from, to, insert = null) => problems.push({ code, about, line: at, from, to, insert });
    let rest = withoutComment(line.replace(/\r$/, "")), from = start, labels = 0;
    start += line.length + 1;
    for (let m; m = LABEL.exec(rest); labels++) {
      const name = m[1], here = from + m[0].indexOf(name);
      if (NAMES.includes(name.toUpperCase()) || CONSTANTS.has(name)) problem("reserved", [name], here, here + name.length);
      else if (names.has(name)) problem("twice", [name, names.get(name).line], here, here + name.length);
      else names.set(name, { address: cells.length, from: here, line: at, isData: false });
      uses.push({ name, from: here });
      from += m[0].length;
      rest = rest.slice(m[0].length);
    }
    from += rest.length - rest.trimStart().length;
    rest = rest.trim();
    if (!rest) continue;
    const put = (value = 0) => {
      lines.push(at);
      return cells.push(value) - 1;
    };
    /** Puts a value into a cell, at once or when all names are known. `check(value)`: the number for the cell, or undefined after a problem. */
    const later = (value, where, check, isAlone = false) => {
      const m = VALUE.exec(value), cell = put();
      if (!m) return problem(value ? "noValue" : "missingValue", [value], where, where + Math.max(1, value.length));
      const [, sign, digits, letter, name, plus, more] = m;
      if (CONSTANTS.has(name)) constants.add(name);
      else if (name) uses.push({ name, from: where });
      open.push(() => {
        let n = digits ? Number(digits) * (sign === "-" ? -1 : 1) : letter ? letter.charCodeAt(0) : null;
        if (name) {
          n = CONSTANTS.get(name) ?? names.get(name)?.address;
          if (n === undefined) {
            const command = isAlone && (similar(name, NAMES) ?? GERMAN.find(([german]) => german.test(name))?.[1]);
            if (command) return problem("noCommand", [name, command], where, where + name.length, command);
            const found = similar(name, [...names.keys(), ...CONSTANTS.keys()]);
            return problem("noName", [name, found], where, where + name.length, found);
          }
          if (more) n += Number(more) * (plus === "-" ? -1 : 1);
        }
        const result = check(n, value, where);
        if (result !== undefined) cells[cell] = result & 0xffff;
      });
    };

    const word = WORD.exec(rest)?.[0] ?? "", after = rest.slice(word.length), operand = after.trim(), where = from + word.length + after.length - after.trimStart().length;
    const known = COMMANDS.filter(c => c.name === word.toUpperCase());
    if (known.length) {
      const bad = (code, ...about) => {
        problem(code, [known[0].name, ...about], operand ? where : from, operand ? where + operand.length : from + word.length);
        put();
      };
      if (known[0].form === null) {
        if (operand) bad("noOperand");
        else put(known[0].number << 12);
        continue;
      }
      if (!operand) {
        bad("missingOperand");
        continue;
      }
      const isNumber = operand[0] === "#", isBy = operand[0] === "[", form = isNumber ? "#" : isBy ? "[]" : "", command = known.find(c => c.form === form);
      if (isBy && !operand.endsWith("]")) {
        bad("openBracket");
        continue;
      }
      if (!command) {
        bad(isNumber ? "noNumberHere" : "noAddressHere");
        continue;
      }
      const inside = operand.slice(form ? 1 : 0, isBy ? -1 : undefined), value = inside.trim(), isShift = /^SH/.test(command.name);
      later(value, where + (form ? 1 : 0) + inside.length - inside.trimStart().length, (n, value, at) => {
        if (n >= 0 && n < (isShift ? 16 : CELLS)) return command.number << 12 | n;
        problem(isShift ? "badShift" : isNumber ? "badNumber" : "badCell", [n], at, at + value.length);
      });
      continue;
    }

    // not a command: numbers, names or text for the cells
    if (word && after && !/^\s*[,+-]/.test(after)) {
      const german = GERMAN.find(([words]) => words.test(rest)), length = german ? german[0].exec(rest)[0].length : word.length, found = german?.[1] ?? similar(word, NAMES);
      problem("noCommand", [rest.slice(0, length), found], from, from + length, found);
      put();
      continue;
    }
    for (const name of names.values()) if (name.address === cells.length) name.isData = true;
    for (const [item, offset] of split(rest)) {
      const text = /^"([^"]*)"$/.exec(item);
      if (text) for (const c of text[1]) put(c.charCodeAt(0));
      else later(item, from + offset, (n, value, at) => {
        if (n >= -0x8000 && n <= 0xffff) return n;
        problem("badData", [n], at, at + value.length);
      }, !labels && item === rest);
    }
  }
  for (const job of open) job();
  if (cells.length > SCREEN) problems.push({ code: "tooLong", about: [cells.length], line: lines[SCREEN], from: 0, to: 0, insert: null });
  problems.sort((a, b) => a.line - b.line || a.from - b.from);
  return { cells, lines, names, constants, uses, problems };
}
