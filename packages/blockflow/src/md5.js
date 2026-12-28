// MD5, the names of costumes and sounds in an .sb3. Browsers do not have it; it protects nothing here.
const SHIFT = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21], ADD = Int32Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32));

export function md5(bytes) {
  const length = bytes.length, data = new Uint8Array((length + 8 >> 6) + 1 << 6), view = new DataView(data.buffer), state = Int32Array.of(0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476), m = new Int32Array(16);
  data.set(bytes);
  data[length] = 128;
  view.setUint32(data.length - 8, length * 8 >>> 0, true);
  view.setUint32(data.length - 4, Math.floor(length / 2 ** 29), true);
  for (let at = 0; at < data.length; at += 64) {
    for (let i = 0; i < 16; i++) m[i] = view.getInt32(at + i * 4, true);
    let [a, b, c, d] = state;
    for (let i = 0; i < 64; i++) {
      const round = i >> 4, f = round === 0 ? b & c | ~b & d : round === 1 ? d & b | ~d & c : round === 2 ? b ^ c ^ d : c ^ (b | ~d), g = [i, 5 * i + 1, 3 * i + 5, 7 * i][round] & 15;
      const sum = a + f + ADD[i] + m[g] | 0, by = SHIFT[round * 4 + (i & 3)];
      a = d;
      d = c;
      c = b;
      b = b + (sum << by | sum >>> 32 - by) | 0;
    }
    state[0] += a;
    state[1] += b;
    state[2] += c;
    state[3] += d;
  }
  return [...new Uint8Array(state.buffer)].map(x => x.toString(16).padStart(2, "0")).join("");
}
