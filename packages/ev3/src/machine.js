// Runs programs for the EV3 in the browser: the part of the firmware's interpreter that programs of compiler.js need. playground/ev3-test.mjs compares it with LEGO's own.
import { OP, SUB } from "./bytecode.js";

/** Instructions of a thread before the next one has its turn. */
const TURN = 200;
const clampTo = (v, max) => Math.trunc(Math.min(max, Math.max(-max, v)));

/** printf's %g for the numbers a program shows. */
export function shown(v) {
  if (Number.isNaN(v)) return "nan";
  if (!Number.isFinite(v)) return v > 0 ? "inf" : "-inf";
  if (v === 0) return Object.is(v, -0) ? "-0" : "0";
  // C rounds a half to the even digit
  const small = Math.floor(Math.log10(Math.abs(v))), scaled = Math.abs(v) * 10 ** (5 - small), below = Math.floor(scaled);
  if (scaled - below === 0.5 && below % 2 === 0) v = Math.sign(v) * below / 10 ** (5 - small);
  const [digits, e] = v.toExponential(5).split("e"), exponent = Number(e);
  if (exponent < -4 || exponent >= 6) return `${String(Number(digits))}e${exponent < 0 ? "-" : "+"}${String(Math.abs(exponent)).padStart(2, "0")}`;
  const text = v.toFixed(5 - exponent);
  return text.includes(".") ? text.replace(/\.?0+$/, "") : text;
}

export class Machine {
  isOver = false;
  #code; #robot; #threads; #globals; #at = 0; #random;

  /** `robot`: what the instructions do, see robot.js. */
  constructor(bytes, robot, random = Math.random) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    this.#code = view;
    this.#robot = robot;
    this.#random = random;
    this.#globals = new DataView(new ArrayBuffer(view.getUint32(12, true) + 8));
    this.#threads = Array.from({ length: view.getUint16(10, true) }, (_, i) => ({ ip: view.getUint32(16 + 12 * i, true), locals: new DataView(new ArrayBuffer(view.getUint32(24 + 12 * i, true) + 8)), runs: i === 0 }));
  }

  /** Where the threads are. */
  get places() { return this.#threads.filter(t => t.runs).map(t => t.ip); }
  number(at) { return this.#globals.getFloat32(at, true); }

  /** One turn for every thread; true when all wait for something. */
  turn() {
    let waits = true;
    for (const t of this.#threads) {
      if (!t.runs || this.isOver) continue;
      let left = TURN;
      while (left-- && t.runs && !this.isOver) if (!this.#step(t)) break;
      if (left <= 0) waits = false;
    }
    if (!this.#threads.some(t => t.runs)) this.isOver = true;
    return waits;
  }

  // ---- operands

  #byte(t) { return this.#code.getUint8(t.ip++); }
  /** { view, at } of a variable, or { value } of a constant. */
  #operand(t) {
    const b = this.#byte(t);
    if (!(b & 0x80)) return b & 0x40 ? { view: b & 0x20 ? this.#globals : t.locals, at: b & 31 } : { value: b << 26 >> 26 };
    const size = [0, 1, 2, 4][b & 3];
    if (b & 0x40) {
      let at = 0;
      for (let i = 0; i < size; i++) at |= this.#byte(t) << 8 * i;
      return { view: b & 0x20 ? this.#globals : t.locals, at };
    }
    if ((b & 7) === 4) {
      let text = "";
      for (let c; c = this.#byte(t);) text += String.fromCharCode(c);
      return { text };
    }
    const at = t.ip;
    t.ip += size;
    return size === 1 ? { value: this.#code.getInt8(at) } : size === 2 ? { value: this.#code.getInt16(at, true) } : { value: this.#code.getInt32(at, true), float: this.#code.getFloat32(at, true) };
  }
  #int(t, size) {
    const o = this.#operand(t);
    if (!o.view) return o.value;
    return size === 1 ? o.view.getInt8(o.at) : size === 2 ? o.view.getInt16(o.at, true) : o.view.getInt32(o.at, true);
  }
  #float(t) {
    const o = this.#operand(t);
    return o.view ? o.view.getFloat32(o.at, true) : o.float;
  }
  #setInt(t, size, v) {
    const { view, at } = this.#operand(t);
    if (size === 1) view.setInt8(at, v);
    else if (size === 2) view.setInt16(at, v, true);
    else view.setInt32(at, v, true);
  }
  #setFloat(t, v) {
    const { view, at } = this.#operand(t);
    view.setFloat32(at, v, true);
  }
  #text(t) {
    const o = this.#operand(t);
    if (!o.view) return o.text;
    let text = "";
    for (let at = o.at, c; c = o.view.getUint8(at); at++) text += String.fromCharCode(c);
    return text;
  }
  #jump(t, condition) {
    const by = this.#int(t, 2);
    if (condition) t.ip += by;
  }

  /** One instruction; false when the thread has to wait. */
  #step(t) {
    const start = t.ip, code = this.#byte(t), r = this.#robot, S = SUB;
    const byte = () => this.#int(t, 1), short = () => this.#int(t, 2), long = () => this.#int(t, 4), float = () => this.#float(t);
    const again = () => {
      t.ip = start;
      return false;
    };
    switch (code) {
      case OP.NOP: break;
      case OP.OBJECT_END: t.runs = false; return false;
      case OP.OBJECT_STOP: this.#threads[short() - 1].runs = false; break;
      case OP.OBJECT_START: this.#threads[short() - 1].runs = true; break;
      case OP.PROGRAM_STOP: short(); this.isOver = true; return false;

      case OP.ADDF: this.#setFloat(t, float() + float()); break;
      case OP.SUBF: this.#setFloat(t, float() - float()); break;
      case OP.MULF: this.#setFloat(t, float() * float()); break;
      case OP.DIVF: this.#setFloat(t, float() / float()); break;
      case OP.ADD32: this.#setInt(t, 4, long() + long()); break;
      case OP.SUB32: this.#setInt(t, 4, long() - long()); break;
      case OP.MOVE8_8: this.#setInt(t, 1, byte()); break;
      case OP.MOVE8_F: { const v = byte(); this.#setFloat(t, v === -128 ? NaN : v); break; }
      case OP.MOVE16_F: { const v = short(); this.#setFloat(t, v === -32768 ? NaN : v); break; }
      case OP.MOVE32_32: this.#setInt(t, 4, long()); break;
      case OP.MOVE32_F: { const v = long(); this.#setFloat(t, v === -2147483648 ? NaN : v); break; }
      case OP.MOVEF_F: this.#setFloat(t, float()); break;
      case OP.MOVEF_8: { const v = float(); this.#setInt(t, 1, Number.isNaN(v) ? -128 : clampTo(v, 127)); break; }
      case OP.MOVEF_16: { const v = float(); this.#setInt(t, 2, Number.isNaN(v) ? -32768 : clampTo(v, 32767)); break; }
      case OP.MOVEF_32: { const v = float(); this.#setInt(t, 4, Number.isNaN(v) ? -2147483648 : clampTo(v, 2147483647)); break; }

      case OP.JR: this.#jump(t, true); break;
      case OP.JR_FALSE: this.#jump(t, byte() === 0); break;
      case OP.JR_TRUE: this.#jump(t, byte() !== 0); break;
      case OP.JR_LTF: this.#jump(t, float() < float()); break;
      case OP.JR_GTF: this.#jump(t, float() > float()); break;
      case OP.JR_EQF: this.#jump(t, float() === float()); break;
      case OP.JR_EQ8: this.#jump(t, byte() === byte()); break;
      case OP.JR_NEQ8: this.#jump(t, byte() !== byte()); break;
      case OP.JR_GT32: this.#jump(t, long() > long()); break;
      case OP.JR_LTEQ32: this.#jump(t, long() <= long()); break;

      case OP.MATH: {
        const what = byte(), v = float(), M = S.MATH, angle = v * Math.PI / 180;
        this.#setFloat(t, what === M.FLOOR ? Math.floor(v) : what === M.CEIL ? Math.ceil(v) : what === M.ROUND ? (v < 0 ? Math.ceil(v - 0.5) : Math.floor(v + 0.5)) : what === M.ABS ? Math.abs(v) : what === M.SQRT ? Math.sqrt(v)
          : what === M.SIN ? Math.sin(angle) : what === M.COS ? Math.cos(angle) : what === M.TAN ? Math.tan(angle) : NaN);
        break;
      }
      case OP.RANDOM: { const low = short(), high = short(); this.#setInt(t, 2, Math.trunc((Math.floor(this.#random() * 32768) * (high - low) + 16383) / 32767) + low); break; }
      case OP.STRINGS: {
        byte();
        const v = float();
        this.#text(t);
        const size = byte(), { view, at } = this.#operand(t), text = shown(v).slice(0, size - 1);
        [...text, "\0"].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
        break;
      }
      case OP.TIMER_WAIT: { const ms = long(); this.#setInt(t, 4, Math.floor(r.now) + ms); break; }
      case OP.TIMER_READY: if (Math.floor(r.now) < long()) return again(); break;
      case OP.TIMER_READ: this.#setInt(t, 4, Math.floor(r.now)); break;

      case OP.UI_WRITE: byte(); r.light(byte()); break;
      case OP.UI_BUTTON: byte(); this.#setInt(t, 1, r.isPressed(byte()) ? 1 : 0); break;
      case OP.UI_DRAW: {
        const what = byte(), D = S.UI_DRAW;
        if (what === D.UPDATE) r.display.update();
        else if (what === D.TEXT) r.display.text(byte(), short(), short(), this.#text(t));
        else if (what === D.FILLRECT) r.display.fill(byte(), short(), short(), short(), short());
        else if (what === D.FILLWINDOW) {
          const colour = byte(), y = short(), h = short();
          r.display.fill(colour, 0, y, 178, h || 128 - y);
        } else byte();
        break;
      }
      case OP.SOUND: if (byte() === S.SOUND.TONE) r.tone(byte(), short(), short()); else r.silence(); break;
      case OP.SOUND_READY: if (r.isSounding) return again(); break;

      case OP.INPUT_DEVICE: {
        byte(), byte();
        const port = byte();
        byte();
        const mode = byte(), v = r.measure(port, mode);
        byte();
        if (v === undefined) return again(); // the sensor changes its mode
        this.#setFloat(t, v);
        break;
      }
      case OP.OUTPUT_STOP: byte(); r.motors.stop(byte(), byte()); break;
      case OP.OUTPUT_SPEED: byte(); r.motors.speed(byte(), byte()); break;
      case OP.OUTPUT_START: byte(); r.motors.start(byte()); break;
      case OP.OUTPUT_READ: { byte(); const m = r.motors.read(byte()); this.#setInt(t, 1, Math.round(m.speed)); this.#setInt(t, 4, Math.round(m.degrees)); break; }
      case OP.OUTPUT_READY: byte(); if (r.motors.isBusy(byte())) return again(); break;
      case OP.OUTPUT_STEP_SPEED: byte(); r.motors.turn(byte(), byte(), long() + long() + long(), byte()); break;
      case OP.OUTPUT_TIME_SPEED: byte(); r.motors.time(byte(), byte(), long() + long() + long(), byte()); break;
      case OP.OUTPUT_STEP_SYNC: byte(); r.motors.together(byte(), byte(), short(), long(), false, byte()); break;
      case OP.OUTPUT_TIME_SYNC: byte(); r.motors.together(byte(), byte(), short(), long(), true, byte()); break;
      case OP.OUTPUT_CLR_COUNT: byte(); r.motors.reset(byte()); break;
      case OP.OUTPUT_GET_COUNT: byte(); this.#setInt(t, 4, Math.round(r.motors.count(byte()))); break;
      default: throw new Error(`unknown instruction 0x${code.toString(16)} at ${start}`);
    }
    return true;
  }
}
