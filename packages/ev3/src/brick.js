// A real EV3 with LEGO's own firmware: programs go to it over a USB cable (WebHID) or over Bluetooth (Web Serial).
// The commands are those of LEGO's "EV3 Communication Developer Kit"; MakeCode for the EV3 uses the same ones over Bluetooth.
import { OP, SUB, global, int, string } from "./bytecode.js";
import { MOTORS, SENSORS, deviceOf } from "./project.js";

const REPLY = 0x01, NO_REPLY = 0x80, DIRECT = 0x00, BEGIN_DOWNLOAD = 0x92, CONTINUE_DOWNLOAD = 0x93, PATIENCE = 5000;
const EV3 = { vendorId: 0x0694, productId: 0x0005 };
export const canUsb = () => !!globalThis.navigator?.hid, canBluetooth = () => !!globalThis.navigator?.serial;

/** `words`: which text of the IDE says what has happened. */
export class BrickError extends Error {
  constructor(words, detail = "") {
    super(detail || words);
    this.words = words;
  }
}

async function usb() {
  const device = (await navigator.hid.requestDevice({ filters: [EV3] }).catch(e => { throw new BrickError("noAccess", e.message); }))[0];
  if (!device) throw new BrickError("cancelled");
  try { if (!device.opened) await device.open(); } catch (e) { throw new BrickError("noAccess", e.message); }
  const report = device.collections.flatMap(c => c.outputReports ?? [])[0], size = report?.items?.reduce((sum, i) => sum + i.reportSize * i.reportCount, 0) / 8 || 1024;
  const line = {
    name: "USB", largest: size - 2,
    async send(packet) {
      const data = new Uint8Array(size);
      data.set(packet);
      await device.sendReport(report?.reportId ?? 0, data);
    },
    async close() {
      device.oninputreport = null;
      navigator.hid.removeEventListener("disconnect", gone);
      await device.close().catch(() => { });
    },
  };
  // reports are always full: the length at the beginning says what counts
  device.oninputreport = ({ data }) => line.onData?.(new Uint8Array(data.buffer, data.byteOffset, Math.min(data.byteLength, data.getUint16(0, true) + 2)).slice());
  const gone = e => { if (e.device === device) line.onGone?.(); };
  navigator.hid.addEventListener("disconnect", gone);
  return line;
}

async function bluetooth() {
  let port;
  try { port = await navigator.serial.requestPort(); } catch (e) { throw new BrickError(e.name === "NotFoundError" ? "cancelled" : "noAccess", e.message); }
  try { await port.open({ baudRate: 115200, bufferSize: 4096 }); } catch (e) { throw new BrickError("noAccess", e.message); }
  const writer = port.writable.getWriter(), reader = port.readable.getReader();
  let isOpen = true;
  const line = {
    name: "Bluetooth", largest: 1000,
    send: packet => writer.write(packet),
    async close() {
      isOpen = false;
      await reader.cancel().catch(() => { });
      writer.releaseLock();
      await port.close().catch(() => { });
    },
  };
  // a stream: packets come in pieces, or several at once
  (async () => {
    let have = new Uint8Array(0);
    try {
      for (let part; !(part = await reader.read()).done;) {
        const all = new Uint8Array(have.length + part.value.length);
        all.set(have);
        all.set(part.value, have.length);
        have = all;
        for (let size; have.length >= 2 && have.length >= (size = (have[0] | have[1] << 8) + 2); have = have.slice(size)) line.onData?.(have.slice(0, size));
      }
    } catch { }
    reader.releaseLock();
    if (isOpen) line.onGone?.();
  })();
  return line;
}

/** Everything the connections show, in one question. The sensors stay in the mode they are in. */
const LOOK = (() => {
  const code = [OP.INPUT_DEVICE_LIST, ...int(32), ...global(0), ...global(32)];
  for (let i = 0; i < 4; i++) code.push(OP.INPUT_READSI, ...int(0), ...int(i), ...int(0), ...int(-1), ...global(36 + 4 * i));
  for (let i = 0; i < 4; i++) code.push(OP.OUTPUT_GET_COUNT, ...int(0), ...int(i), ...global(52 + 4 * i));
  for (let i = 0; i < 4; i++) code.push(OP.INPUT_DEVICE, ...int(SUB.INPUT_DEVICE.GET_TYPEMODE), ...int(0), ...int(i), ...global(68 + 2 * i), ...global(69 + 2 * i));
  return { code, globals: 76 };
})();

export class Brick {
  name = null; devices = {}; values = {}; modes = {};
  #line = null; #count = 0; #answer = null; #queue = Promise.resolve(); #timer = 0; #onChange;

  /** `onChange()`: connected, disconnected, new values. */
  constructor(onChange = () => { }) { this.#onChange = onChange; }
  get isConnected() { return !!this.#line; }

  /** `how`: "usb" or "bluetooth". Has to be called from a click: the browser asks which device. */
  async connect(how) {
    await this.disconnect();
    const line = await (how === "usb" ? usb() : bluetooth());
    line.onData = data => this.#received(data);
    line.onGone = () => this.disconnect();
    this.#line = line;
    try { await this.look(); } catch (e) {
      await this.disconnect();
      throw e instanceof BrickError ? e : new BrickError("noAnswer", e.message);
    }
    this.name = line.name;
    this.#watch();
    this.#onChange();
  }
  async disconnect() {
    const line = this.#line;
    if (!line) return;
    clearTimeout(this.#timer);
    this.#line = this.name = null;
    this.devices = {};
    this.values = {};
    this.#answer?.no(new BrickError("gone"));
    await line.close().catch(() => { });
    this.#onChange();
  }
  #watch() {
    this.#timer = setTimeout(async () => {
      try { await this.look(); } catch (e) {
        if (e.words === "gone") return;
        return void this.disconnect();
      }
      if (!this.#line) return;
      this.#onChange();
      this.#watch();
    }, 250);
  }

  #received(data) {
    const { number, yes } = this.#answer ?? {};
    // answers to something older do not count
    if (data.length >= 5 && (data[2] | data[3] << 8) === number) yes(data);
  }
  /** One question after the other. */
  #ask(type, content, wantsAnswer = true) {
    const done = this.#queue.then(async () => {
      const line = this.#line;
      if (!line) throw new BrickError("gone");
      const number = this.#count = this.#count + 1 & 0xffff, packet = new Uint8Array(5 + content.length), size = packet.length - 2;
      packet.set([size & 255, size >> 8, number & 255, number >> 8, type]);
      packet.set(content, 5);
      if (!wantsAnswer) return void await line.send(packet);
      let timer;
      try {
        return await new Promise((yes, no) => {
          this.#answer = { number, yes, no };
          timer = setTimeout(() => no(new BrickError("noAnswer")), PATIENCE);
          line.send(packet).catch(e => no(new BrickError("gone", e.message)));
        });
      } finally {
        clearTimeout(timer);
        this.#answer = null;
      }
    });
    this.#queue = done.catch(() => { });
    return done;
  }
  /** Lets the EV3 run a few instructions; gives the bytes of their variables. */
  async #direct(code, globals = 0) {
    const answer = await this.#ask(DIRECT, [globals & 255, globals >> 8, ...code]);
    if (answer[4] !== 0x02) throw new BrickError("refused");
    return new DataView(answer.buffer, answer.byteOffset + 5, answer.length - 5);
  }
  async #system(command, content) {
    const answer = await this.#ask(REPLY, [command, ...content]), status = answer[6];
    // 8: the file is complete
    if (answer[5] !== command || status !== 0 && status !== 8) throw new BrickError(status === 9 || status === 10 ? "full" : "refused", `status ${status}`);
    return answer;
  }

  /** What is connected, and what it measures. */
  async look() {
    const v = await this.#direct(LOOK.code, LOOK.globals), devices = {}, values = {}, modes = {};
    SENSORS.forEach((p, i) => {
      const type = deviceOf(v.getUint8(i)), n = v.getFloat32(36 + 4 * i, true);
      if (!type) return;
      devices[p] = type;
      modes[p] = v.getInt8(69 + 2 * i);
      if (!Number.isNaN(n)) values[p] = n;
    });
    MOTORS.forEach((p, i) => {
      const type = deviceOf(v.getUint8(16 + i));
      if (!type) return;
      devices[p] = type;
      values[p] = v.getInt32(52 + 4 * i, true);
    });
    Object.assign(this, { devices, values, modes });
  }
  /** Writes a file. `onProgress(share)`. */
  async upload(path, bytes, onProgress = () => { }) {
    const size = [0, 8, 16, 24].map(s => bytes.length >> s & 255), handle = (await this.#system(BEGIN_DOWNLOAD, [...size, ...new TextEncoder().encode(path), 0]))[7];
    const part = Math.min(1000, this.#line.largest - 7);
    for (let at = 0; at < bytes.length; at += part) {
      await this.#system(CONTINUE_DOWNLOAD, [handle, ...bytes.subarray(at, at + part)]);
      onProgress(Math.min(1, (at + part) / bytes.length));
    }
  }
  /** Sends a program and starts it. `name`: how it is called on the EV3. */
  async start(name, bytes, onProgress) {
    const path = `../prjs/Codebude/${fileName(name)}.rbf`;
    await this.stop();
    await this.upload(path, bytes, onProgress);
    // slot 1 is for programs of the user
    await this.#ask(NO_REPLY, [8, 0, OP.FILE, ...int(SUB.FILE.LOAD_IMAGE), ...int(1), ...string(path), ...global(0), ...global(4), OP.PROGRAM_START, ...int(1), ...global(0), ...global(4), ...int(0)], false);
  }
  /** Ends the program and lets all motors go. */
  async stop() { await this.#direct([OP.PROGRAM_STOP, ...int(1), OP.OUTPUT_STOP, ...int(0), ...int(15), ...int(0), OP.SOUND, ...int(SUB.SOUND.BREAK)]); }
}

/** A name that the EV3 can show and store. */
export const fileName = name => name.replace(/[äöüÄÖÜß]/g, c => ({ ä: "ae", ö: "oe", ü: "ue", Ä: "Ae", Ö: "Oe", Ü: "Ue", ß: "ss" })[c]).normalize("NFD").replace(/[^A-Za-z0-9 _-]/g, "").trim().replace(/\s+/g, "_").slice(0, 24) || "Program";
