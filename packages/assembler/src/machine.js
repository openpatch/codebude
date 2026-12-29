// The mini PC: one accumulator, 4096 cells of 16 bits, and a screen, keys and more that are cells, too.

export const CELLS = 4096, SCREEN = 2048, SIDE = 32, DEVICES = SCREEN + SIDE * SIDE;
/** Cells that do something when they are read or written. */
export const PORTS = { KEY: DEVICES, RANDOM: DEVICES + 1, TIME: DEVICES + 2, INPUT: DEVICES + 3, PRINT: DEVICES + 4, CHAR: DEVICES + 5 };
/** The last cell that return addresses may use; they begin at the end of the memory. */
export const LOWEST_RETURN = DEVICES + 6;

/** By number: what the first 4 bits mean. `form`: how the operand is written, "" for a cell, "#" for a number, "[]" for a cell that holds the address. */
export const COMMANDS = [
  ["HALT", null], ["LOAD", ""], ["ADD", ""], ["SUB", ""], ["STORE", ""], ["JUMP", ""], ["JZERO", ""], ["JNEG", ""],
  ["LOAD", "#"], ["LOAD", "[]"], ["STORE", "[]"], ["CALL", ""], ["RET", null], ["AND", ""], ["SHL", ""], ["SHR", ""],
].map(([name, form], number) => ({ name, form, number }));
const [HALT, LOAD, ADD, SUB, STORE, JUMP, JZERO, JNEG, LOAD_NUMBER, LOAD_BY, STORE_BY, CALL, RET, AND, SHL, SHR] = COMMANDS.map(c => c.number);

/** A cell as a number with a sign, in two's complement. */
export const signed = value => value << 16 >> 16;
/** A cell as the command it would be. */
export function commandOf(value) {
  const { name, form } = COMMANDS[value >> 12], n = value & 0xfff;
  return form === null ? name : `${name} ${form === "#" ? "#" + n : form ? `[${n}]` : n}`;
}

/** What a program did that the machine cannot do. `code`: see texts.js. */
export class Fault extends Error {
  constructor(code, ...about) {
    super(code);
    this.code = code;
    this.about = about;
  }
}
/** The program waits for a number that has not been typed yet. */
const WAITS = Symbol("waits");

export const PHASES = ["fetch", "decode", "execute"];

export class Machine {
  memory = new Uint16Array(CELLS); accumulator = 0; counter = 0; instruction = 0; stack = CELLS;
  /** What comes next: 0 fetch, 1 decode, 2 execute. */
  phase = 0; isOver = false;
  /** Where the running command is, and the last cell that a command read or wrote: { address, isWritten }, or null. */
  at = 0; touched = null;
  /** The subprograms that are running: [{ from, to }], `from` the address of CALL. */
  calls = [];
  #ports;

  /** `ports`: key(), random(), time(), input() (null: nothing there yet), print(number), char(code). */
  constructor(cells, ports) {
    this.memory.set(cells);
    this.#ports = ports;
  }

  #address(value) {
    if (value >= CELLS) throw new Fault("noCell", signed(value));
    return value;
  }
  #read(address) {
    const { memory } = this, p = this.#ports;
    if (address >= PORTS.KEY && address <= PORTS.INPUT) {
      const value = address === PORTS.KEY ? p.key() : address === PORTS.RANDOM ? p.random() : address === PORTS.TIME ? p.time() : p.input();
      if (value === null) throw WAITS;
      memory[address] = value;
    }
    this.touched = { address, isWritten: false };
    return memory[address];
  }
  #write(address, value) {
    this.memory[address] = value;
    this.touched = { address, isWritten: true };
    if (address === PORTS.PRINT) this.#ports.print(signed(value));
    else if (address === PORTS.CHAR) this.#ports.char(value);
  }

  /** One of the three phases of a command. False: it waits for input, and nothing has changed. */
  advance() {
    if (this.isOver) return true;
    if (this.phase === 0) {
      this.at = this.#address(this.counter);
      this.instruction = this.memory[this.at];
      this.counter = this.at + 1;
      this.touched = null;
      this.phase = 1;
    } else if (this.phase === 1) this.phase = 2;
    else {
      try { this.#execute(this.instruction >> 12, this.instruction & 0xfff); } catch (e) {
        if (e === WAITS) return false;
        throw e;
      }
      this.phase = 0;
    }
    return true;
  }
  /** The rest of the command, or all of it. False as with `advance`. */
  step() {
    do if (!this.advance()) return false;
    while (this.phase);
    return true;
  }

  #execute(what, n) {
    switch (what) {
      case HALT: this.isOver = true; break;
      case LOAD: this.#set(this.#read(n)); break;
      case ADD: this.#set(this.accumulator + this.#read(n)); break;
      case SUB: this.#set(this.accumulator - this.#read(n)); break;
      case AND: this.#set(this.accumulator & this.#read(n)); break;
      case STORE: this.#write(n, this.accumulator); break;
      case JUMP: this.counter = n; break;
      case JZERO: if (this.accumulator === 0) this.counter = n; break;
      case JNEG: if (this.accumulator >= 0x8000) this.counter = n; break;
      case LOAD_NUMBER: this.#set(n); break;
      case LOAD_BY: this.#set(this.#read(this.#address(this.memory[n]))); break;
      case STORE_BY: this.#write(this.#address(this.memory[n]), this.accumulator); break;
      case SHL: this.#set(n > 15 ? 0 : this.accumulator << n); break;
      case SHR: this.#set(n > 15 ? 0 : this.accumulator >> n); break;
      case CALL:
        if (this.stack <= LOWEST_RETURN) throw new Fault("tooDeep");
        this.#write(--this.stack, this.counter);
        this.calls.push({ from: this.at, to: n });
        this.counter = n;
        break;
      case RET:
        if (this.stack >= CELLS) throw new Fault("noCall");
        this.counter = this.#address(this.#read(this.stack++));
        this.calls.pop();
        break;
    }
  }
  #set(value) { this.accumulator = value & 0xffff; }
}
