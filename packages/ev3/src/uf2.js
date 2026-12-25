// With firmware 1.10E and later the EV3 is a drive when it is plugged in. It takes programs as .uf2 files (https://github.com/microsoft/uf2, a file container).
export function uf2(path, bytes) {
  const count = Math.ceil(bytes.length / 256), out = new Uint8Array(count * 512), name = new TextEncoder().encode(path);
  for (let i = 0; i < count; i++) {
    const block = out.subarray(i * 512, i * 512 + 512), view = new DataView(out.buffer, i * 512, 512);
    // magic, magic, "a file, not flash memory", address, bytes in this block, number, how many, size of the file
    [0x0a324655, 0x9e5d5157, 0x1000, i * 256, 256, i, count, bytes.length].forEach((w, k) => view.setUint32(k * 4, w, true));
    block.fill(0xff, 32, 288);
    block.set(bytes.subarray(i * 256, i * 256 + 256), 32);
    block.set(name, 288);
    view.setUint32(508, 0x0ab16f30, true);
  }
  return out;
}
