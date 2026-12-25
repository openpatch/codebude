// Programs for the interpreter in LEGO's EV3 firmware (.rbf files), written from the description in its published source (bytecodes.h).
export const OP = {
  NOP: 0x01, PROGRAM_STOP: 0x02, PROGRAM_START: 0x03, OBJECT_STOP: 0x04, OBJECT_START: 0x05, OBJECT_END: 0x0a,
  ADDF: 0x13, SUB32: 0x16, SUBF: 0x17, MULF: 0x1b, DIVF: 0x1f, ADD32: 0x12, MOVE8_F: 0x33, MOVE16_F: 0x37, MOVE32_32: 0x3a, MOVE32_F: 0x3b, MOVE8_8: 0x30, MOVEF_8: 0x3c, MOVEF_16: 0x3d, MOVEF_32: 0x3e, MOVEF_F: 0x3f,
  JR: 0x40, JR_FALSE: 0x41, JR_TRUE: 0x42, JR_LTF: 0x67, JR_GT32: 0x6a, JR_LTEQ32: 0x76, JR_GTF: 0x6b, JR_EQF: 0x6f, JR_EQ8: 0x6c, JR_NEQ8: 0x70,
  STRINGS: 0x7d, UI_READ: 0x81, UI_WRITE: 0x82, UI_BUTTON: 0x83, UI_DRAW: 0x84, TIMER_WAIT: 0x85, TIMER_READY: 0x86, TIMER_READ: 0x87, MATH: 0x8d, RANDOM: 0x8e, SOUND: 0x94, SOUND_READY: 0x96,
  INPUT_DEVICE_LIST: 0x98, INPUT_DEVICE: 0x99, INPUT_READSI: 0x9d,
  OUTPUT_RESET: 0xa2, OUTPUT_STOP: 0xa3, OUTPUT_POWER: 0xa4, OUTPUT_SPEED: 0xa5, OUTPUT_START: 0xa6, OUTPUT_READ: 0xa8, OUTPUT_READY: 0xaa,
  OUTPUT_STEP_SPEED: 0xae, OUTPUT_TIME_SPEED: 0xaf, OUTPUT_STEP_SYNC: 0xb0, OUTPUT_TIME_SYNC: 0xb1, OUTPUT_CLR_COUNT: 0xb2, OUTPUT_GET_COUNT: 0xb3, FILE: 0xc0,
};
/** The parts of instructions that have several. */
export const SUB = {
  INPUT_DEVICE: { GET_TYPEMODE: 5, READY_SI: 29 }, UI_WRITE: { LED: 27 }, UI_BUTTON: { PRESSED: 9 }, SOUND: { BREAK: 0, TONE: 1 }, STRINGS: { VALUE_FORMATTED: 11 },
  UI_DRAW: { UPDATE: 0, TEXT: 5, FILLRECT: 9, SELECT_FONT: 17, TOPLINE: 18, FILLWINDOW: 19 },
  MATH: { FLOOR: 3, CEIL: 4, ROUND: 5, ABS: 6, SQRT: 8, SIN: 11, COS: 12, TAN: 13 }, FILE: { LOAD_IMAGE: 8 },
};

const bytesOf = (value, size) => Array.from({ length: size }, (_, i) => value >> 8 * i & 255);
/** A whole number as an operand. */
export function int(v) {
  if (v >= -31 && v <= 31) return [v & 0x3f];
  if (v >= -127 && v <= 127) return [0x81, v & 255];
  if (v >= -32767 && v <= 32767) return [0x82, ...bytesOf(v, 2)];
  return [0x83, ...bytesOf(v, 4)];
}
/** A number with a point as an operand. */
export function float(v) {
  const view = new DataView(new ArrayBuffer(4));
  view.setFloat32(0, v, true);
  return [0x83, ...new Uint8Array(view.buffer)];
}
/** The display knows only ASCII. */
export const plain = text => text.replace(/[äöüÄÖÜß]/g, c => ({ ä: "ae", ö: "oe", ü: "ue", Ä: "Ae", Ö: "Oe", Ü: "Ue", ß: "ss" })[c]).normalize("NFD").replace(/\p{M}/gu, "").replace(/[^\x20-\x7e]/g, "?");
export const string = text => [0x84, ...[...plain(text)].map(c => c.charCodeAt(0)), 0];
const variable = (short, long) => at => at < 32 ? [short | at] : at < 256 ? [long | 1, at] : [long | 2, ...bytesOf(at, 2)];
/** Variables, by the number of their first byte. */
export const local = variable(0x40, 0xc0), global = variable(0x60, 0xe0);

/** The instructions of one thread. */
export class Code {
  bytes = []; locals = 0; places = [];
  #labels = []; #jumps = [];

  op(code, ...operands) {
    this.bytes.push(code, ...operands.flat());
    return this;
  }
  label() { return this.#labels.push(null) - 1; }
  set(label) { this.#labels[label] = this.bytes.length; }
  /** Jumps are relative to the next instruction. */
  jump(code, operands, label) {
    this.op(code, ...operands, 0x82, 0, 0);
    this.#jumps.push([this.bytes.length, label]);
  }
  /** What follows belongs to this block. */
  mark(id) {
    if (this.places.at(-1)?.at === this.bytes.length) this.places.pop();
    this.places.push({ at: this.bytes.length, id });
  }
  /** Room for a variable of so many bytes. */
  room(size) {
    this.locals = Math.ceil(this.locals / Math.min(size, 4)) * Math.min(size, 4);
    this.locals += size;
    return this.locals - size;
  }
  finish() {
    for (const [end, label] of this.#jumps) this.bytes.splice(end - 2, 2, ...bytesOf(this.#labels[label] - end, 2));
    this.#jumps = [];
    return this.bytes;
  }
}

/** One file from the instructions of all threads; the first one starts with the program. */
export function link(threads, globals) {
  const head = 16 + 12 * threads.length, codes = threads.map(t => t.finish()), size = codes.reduce((sum, c) => sum + c.length, head);
  const out = new Uint8Array(size), view = new DataView(out.buffer), places = [];
  out.set([0x4c, 0x45, 0x47, 0x4f]); // "LEGO"
  view.setUint32(4, size, true);
  view.setUint16(8, 109, true); // the version of the instructions
  view.setUint16(10, threads.length, true);
  view.setUint32(12, globals, true);
  let at = head;
  threads.forEach((t, i) => {
    view.setUint32(16 + 12 * i, at, true);
    view.setUint32(24 + 12 * i, Math.ceil(t.locals / 4) * 4, true);
    out.set(codes[i], at);
    places.push(...t.places.map(p => ({ at: p.at + at, id: p.id })));
    at += codes[i].length;
  });
  return { bytes: out, places };
}
