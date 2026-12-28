// A real Calliope mini on a USB cable (WebUSB: Chrome, Edge and others made from Chromium). A chip beside the processor takes a .hex file and starts it.
// There are two kinds of this chip. What they are told follows MakeCode for the Calliope mini (editor/flash.ts) and, for DAPLink, dapjs.

/** `words`: which text the IDE shows: none, denied, busy, gone, silent, refused, noUsb. */
export class BoardError extends Error {
  constructor(words, message = words) {
    super(message);
    this.words = words;
  }
}
const DAPLINK = { vendorId: 0x0d28, productId: 0x0204 }, JLINK = { vendorId: 0x1366, productId: 0x1025 }, PATIENCE = 15000;
const isLike = (device, { vendorId, productId }) => device.vendorId === vendorId && device.productId === productId;
export const canUsb = () => !!globalThis.navigator?.usb;

/** The Calliope that was chosen before, or the one that somebody chooses now. Has to be called from a click. */
export async function chooseBoard() {
  if (!canUsb()) throw new BoardError("noUsb");
  try {
    const known = (await navigator.usb.getDevices()).filter(d => isLike(d, DAPLINK) || isLike(d, JLINK));
    return known.length === 1 ? known[0] : await navigator.usb.requestDevice({ filters: [DAPLINK, JLINK] });
  } catch (e) {
    // a page in a frame needs allow="usb"
    throw new BoardError(e.name === "NotFoundError" ? "none" : e.name === "SecurityError" ? "noUsb" : "refused", e.message);
  }
}

const inTime = (job, ms = PATIENCE) => {
  let timer;
  return Promise.race([job, new Promise((_, no) => { timer = setTimeout(() => no(new BoardError("silent")), ms); })]).finally(() => clearTimeout(timer));
};
const isFine = result => {
  if (result.status !== "ok") throw new BoardError("refused", "USB: " + result.status);
  return result;
};
const bytesOf = ({ data }) => new Uint8Array(data.buffer, data.byteOffset, data.byteLength);

/** DAPLink, in the Calliope mini 1 and 3: packets of 64 bytes, and each has an answer that begins with the same byte. */
async function daplink(device) {
  const found = device.configuration.interfaces.filter(({ alternates: [a] }) => a.interfaceClass === 0xff && [0, 3].includes(a.interfaceSubclass) && (!a.endpoints.length || a.endpoints.length === 2 && a.endpoints.every(e => e.packetSize === 64))).at(-1);
  if (!found) throw new BoardError("refused", "no interface for DAPLink");
  const index = found.interfaceNumber, { endpoints } = found.alternates[0], [into, out] = ["in", "out"].map(d => endpoints.find(e => e.direction === d)?.endpointNumber);
  await device.claimInterface(index);
  // older ones have no endpoints: then it goes like for a HID device
  const report = (request, value) => ({ requestType: "class", recipient: "interface", request, value, index });
  const read = async () => {
    for (;;) {
      const bytes = bytesOf(isFine(await (into ? device.transferIn(into, 64) : device.controlTransferIn(report(0x01, 0x100), 64))));
      if (bytes.length) return bytes;
    }
  };
  const ask = (...bytes) => inTime((async () => {
    const packet = new Uint8Array(bytes);
    isFine(await (out ? device.transferOut(out, packet) : device.controlTransferOut(report(0x09, 0x200), packet)));
    // an answer to something from before may still be there
    for (let i = 0; i < 8; i++) {
      const answer = await read();
      if (answer[0] === packet[0]) return answer;
    }
    throw new BoardError("silent", "answers to something else");
  })());
  await ask(0x00, 0x04); // the version of DAPLink
  await ask(0x11, 0x80, 0x96, 0x98, 0x00); // 10 MHz
  if (!(await ask(0x02, 0x00))[1]) throw new BoardError("refused", "DAP_Connect");
  const id = await ask(0x80); // which board: "9900" and so on
  return {
    variant: id[2] === 0x39 && id[3] === 0x39 && id[5] >= 0x33 ? "mbcodal" : "mbdal",
    async send(hex, onProgress) {
      if ((await ask(0x8a, 1, 0, 0, 0))[1]) throw new BoardError("refused", "it does not open");
      for (let i = 0; i < hex.length; i += 62) {
        const part = hex.subarray(i, i + 62);
        // what it answers here is no error either way: it also says that the file is complete
        await ask(0x8c, part.length, ...part);
        onProgress(Math.min(1, (i + 62) / hex.length));
      }
      const end = (await ask(0x8b))[1];
      await ask(0x89).catch(() => { }); // starts the program; some are away before they answer
      if (end) throw new BoardError("refused", "error " + end);
    },
  };
}

/** J-Link, in the Calliope mini 2: it takes the file in large parts and answers at the end. */
async function jlink(device) {
  const found = device.configuration.interfaces.find(i => i.interfaceNumber === 2), endpoints = found?.alternates[0].endpoints ?? [], [into, out] = ["in", "out"].map(d => endpoints.find(e => e.direction === d)?.endpointNumber);
  if (!into || !out) throw new BoardError("refused", "no interface for J-Link");
  await device.claimInterface(2);
  const tell = async bytes => isFine(await inTime(device.transferOut(out, new Uint8Array(bytes))));
  const ask = async (length, ...bytes) => {
    await tell(bytes);
    const answer = bytesOf(isFine(await inTime(device.transferIn(into, 4096), 60000)));
    if (answer.length !== length) throw new BoardError("refused", `${answer.length} bytes instead of ${length}`);
    return answer;
  };
  await ask(32, 0xed);
  if (!((await ask(4, 0x1c, 0))[0] & 1)) throw new BoardError("refused", "this J-Link takes no files");
  return {
    variant: "mbdal",
    async send(hex, onProgress) {
      for (let i = 0; i < hex.length; i += 4096) {
        const part = hex.subarray(i, i + 4096);
        await tell([0x1c, 5, part.length & 255, part.length >> 8, 0, 0, ...part]);
        onProgress(Math.min(1, (i + 4096) / hex.length));
      }
      const end = await ask(4, 0x1c, 6);
      if (end.some(b => b)) throw new BoardError("refused", "error " + end.join(" "));
    },
  };
}

/** Sends a program and starts it. `hexes`: the file for each kind of board, { mbdal, mbcodal }. */
export async function sendTo(device, hexes, onProgress = () => { }) {
  let isGone = false;
  const gone = e => { if (e.device === device) isGone = true; };
  navigator.usb.addEventListener("disconnect", gone);
  try {
    await inTime(device.open());
    if (!device.configuration) await device.selectConfiguration(1);
    const board = await (isLike(device, JLINK) ? jlink(device) : daplink(device));
    await board.send(new TextEncoder().encode(hexes[board.variant]), onProgress);
  } catch (e) {
    if (isGone || e.name === "NotFoundError") throw new BoardError("gone", e.message);
    if (e instanceof BoardError) throw e;
    throw new BoardError({ SecurityError: "denied", NetworkError: "busy", InvalidStateError: "busy" }[e.name] ?? "refused", e.message);
  } finally {
    navigator.usb.removeEventListener("disconnect", gone);
    // this also ends what is still waiting
    await device.close().catch(() => { });
  }
}
