// Sounds as { rate, channels: [Float32Array] } that never change, WAV files, and effects as in Scratch for Java Studio. Without the DOM.
// Ranges are [from, to): samples, `to` not included.

export const lengthOf = s => s.channels[0].length;
export const secondsOf = s => lengthOf(s) / s.rate;
export const silence = (rate = 44100, samples = 0, channels = 1) => ({ rate, channels: Array.from({ length: channels }, () => new Float32Array(samples)) });
const each = (s, f) => ({ rate: s.rate, channels: s.channels.map(f) });
const limit = v => Math.max(-1, Math.min(1, v));

/** A WAV file with whole or floating point samples; null if it holds something else. */
export function readWav(bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), name = at => at + 4 <= bytes.length ? String.fromCharCode(...bytes.subarray(at, at + 4)) : "";
  if (name(0) !== "RIFF" || name(8) !== "WAVE") return null;
  let format = null;
  for (let at = 12; at + 8 <= bytes.length;) {
    const id = name(at), size = v.getUint32(at + 4, true), from = at + 8;
    if (id === "fmt ") {
      let kind = v.getUint16(from, true);
      if (kind === 0xfffe && size >= 26) kind = v.getUint16(from + 24, true);
      format = { kind, count: v.getUint16(from + 2, true), rate: v.getUint32(from + 4, true), bits: v.getUint16(from + 14, true) };
    } else if (id === "data" && format) {
      const { kind, count, rate, bits } = format, step = bits / 8, read = {
        "1/8": i => (v.getUint8(i) - 128) / 128, "1/16": i => v.getInt16(i, true) / 32768, "1/24": i => (v.getUint16(i, true) | v.getInt8(i + 2) << 16) / 8388608,
        "1/32": i => v.getInt32(i, true) / 2147483648, "3/32": i => v.getFloat32(i, true), "3/64": i => v.getFloat64(i, true),
      }[`${kind}/${bits}`];
      if (!read || !count || !rate) return null;
      const samples = Math.floor(Math.min(size, bytes.length - from) / (step * count)), out = silence(rate, samples, count);
      out.channels.forEach((c, ch) => { for (let i = 0; i < samples; i++) c[i] = read(from + (i * count + ch) * step); });
      return out;
    }
    at = from + size + size % 2;
  }
  return null;
}

/** 16 bit, which every version of Scratch for Java plays. */
export function writeWav({ rate, channels }) {
  const count = channels.length, samples = channels[0].length, size = samples * count * 2, bytes = new Uint8Array(44 + size), v = new DataView(bytes.buffer);
  const text = (at, s) => { for (let i = 0; i < 4; i++) bytes[at + i] = s.charCodeAt(i); };
  text(0, "RIFF");
  v.setUint32(4, 36 + size, true);
  text(8, "WAVE");
  text(12, "fmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, count, true);
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * count * 2, true);
  v.setUint16(32, count * 2, true);
  v.setUint16(34, 16, true);
  text(36, "data");
  v.setUint32(40, size, true);
  const out = new Int16Array(bytes.buffer, 44);
  channels.forEach((c, ch) => { for (let i = 0; i < samples; i++) out[i * count + ch] = Math.max(-32768, Math.min(32767, Math.round(c[i] * 32767))); });
  return bytes;
}

export const part = (s, from, to) => each(s, c => c.slice(from, to));
/** Puts `other` in place of a range; an empty range only inserts. Its number of channels and its rate are adapted. */
export function replace(s, from, to, other = null) {
  if (other && other.rate !== s.rate) other = resample(other, other.rate / s.rate, s.rate);
  const added = other ? lengthOf(other) : 0;
  return each(s, (c, ch) => {
    const out = new Float32Array(c.length - (to - from) + added);
    out.set(c.subarray(0, from));
    if (other) out.set(other.channels[ch % other.channels.length], from);
    out.set(c.subarray(to), from + added);
    return out;
  });
}

const change = (s, from, to, f) => each(s, c => {
  const out = c.slice();
  for (let i = from; i < to; i++) out[i] = limit(f(c[i], i));
  return out;
});
export const louder = (s, from, to, factor) => change(s, from, to, v => v * factor);
export const fadeIn = (s, from, to) => change(s, from, to, (v, i) => v * (i - from) / Math.max(1, to - from - 1));
export const fadeOut = (s, from, to) => change(s, from, to, (v, i) => v * (1 - (i - from) / Math.max(1, to - from - 1)));
export function normalize(s, from, to) {
  let peak = 0;
  for (const c of s.channels) for (let i = from; i < to; i++) peak = Math.max(peak, Math.abs(c[i]));
  return peak <= 0.00001 ? s : louder(s, from, to, 0.988 / peak);
}
export const reverse = (s, from, to) => each(s, c => {
  const out = c.slice();
  out.subarray(from, to).reverse();
  return out;
});

/** y[n] = x[n] + feedback * y[n - delay] */
function comb(s, from, to, delaySeconds, feedback, tailSeconds, keepPeak) {
  const all = lengthOf(s), delay = Math.max(1, Math.round(delaySeconds * s.rate)), tail = from === 0 && to === all ? Math.round(tailSeconds * s.rate) : 0, end = to + tail;
  return each(s, c => {
    const out = new Float32Array(all + tail);
    out.set(c);
    let before = 0, after = 0;
    for (let i = from; i < end; i++) before = Math.max(before, Math.abs(out[i]));
    for (let i = from + delay; i < end; i++) out[i] += feedback * out[i - delay];
    for (let i = from; i < end; i++) after = Math.max(after, Math.abs(out[i]));
    const scale = keepPeak && after > 0 ? Math.max(before, 0.001) / after : after > 1 ? 1 / after : 1;
    for (let i = from; i < end; i++) out[i] = limit(out[i] * scale);
    return out;
  });
}
/** Repeats every 250 ms, each time half as loud. */
export const echo = (s, from, to) => comb(s, from, to, 0.25, 0.5, 1, false);
/** Rings at 120 Hz. */
export const robot = (s, from, to) => comb(s, from, to, 1 / 120, 0.9, 0, true);

/** Factor 2: twice as fast and an octave higher. */
export function resample(s, factor, rate = s.rate) {
  const all = lengthOf(s), samples = all && Math.max(1, Math.round(all / factor));
  return {
    rate, channels: s.channels.map(c => Float32Array.from({ length: samples }, (_, i) => {
      const at = i * factor, i0 = Math.min(all - 1, Math.floor(at)), part = at - i0;
      return c[i0] * (1 - part) + c[Math.min(all - 1, i0 + 1)] * part;
    })),
  };
}

/** Factor 2: twice as fast at the same pitch. Short overlapping pieces, each moved so that its wave continues the one before (WSOLA). */
function stretch(s, factor) {
  const count = lengthOf(s), samples = Math.max(1, Math.round(count / factor)), frame = Math.max(4, Math.round(s.rate * 0.04) & ~1), hop = frame / 2, tolerance = Math.max(1, Math.round(s.rate * 0.01));
  if (count < frame + 2 * tolerance) return resample(s, factor);
  const mono = new Float32Array(count), window = Float32Array.from({ length: frame }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / frame)), out = s.channels.map(() => new Float32Array(samples + frame)), weight = new Float32Array(samples + frame);
  for (const c of s.channels) for (let i = 0; i < count; i++) mono[i] += c[i];
  let previous = 0;
  for (let at = 0; at < samples; at += hop) {
    const nominal = Math.round(at * factor), natural = previous + hop;
    let start = nominal;
    if (at > 0) {
      let best = -Infinity;
      for (let candidate = Math.max(0, nominal - tolerance); candidate <= nominal + tolerance && candidate + hop <= count && natural + hop <= count; candidate++) {
        let score = 0;
        for (let i = 0; i < hop; i += 2) score += mono[candidate + i] * mono[natural + i];
        if (score > best) [best, start] = [score, candidate];
      }
    }
    for (let i = 0; i < frame; i++) {
      weight[at + i] += window[i];
      if (start + i < count) for (let ch = 0; ch < out.length; ch++) out[ch][at + i] += s.channels[ch][start + i] * window[i];
    }
    previous = start;
  }
  return { rate: s.rate, channels: out.map(c => c.subarray(0, samples).map((v, i) => limit(weight[i] > 0.1 ? v / weight[i] : v))) };
}
export const faster = (s, from, to, factor) => replace(s, from, to, stretch(part(s, from, to), factor));
